import { leerAjustesIa } from "@/lib/crm/ajustes";
import { descifrar } from "@/lib/crm/cifrado";
import { completarChat, type ConfiguracionIA } from "@/lib/crm/ia";
import { construirMensajesInforme, limpiarTextoInforme } from "@/lib/documentos/informe-ia";

import type { EntornoWorker } from "./entorno";
import { crearRegistro, mensajeDeError } from "./registro";
import type { SupabaseWorker } from "./supabase";

/**
 * Redacción del informe de causas con IA. El cliente pide la redacción desde el portal
 * (`informe_solicitar_redaccion` deja la fila «pendiente»); aquí se toma, se llama a la IA
 * configurada en el panel y se deja el texto «lista» para que el cliente lo revise y apruebe.
 * Nunca se registra el contenido del relato en los logs: solo los ids.
 */

const log = crearRegistro("redacciones");

const REVISAR_CADA_MS = 4_000;
const POR_VUELTA = 3;
const TIEMPO_MAXIMO_IA_MS = 90_000;
/** Una fila «procesando» más vieja que esto se considera abandonada (p. ej. el worker se reinició). */
const ABANDONADA_MS = 5 * 60_000;
const MAX_INTENTOS = 3;

export const MENSAJE_NO_DISPONIBLE =
  "La ayuda para redactar no está disponible en este momento. Puedes descargar la plantilla o subir tu propio documento.";
export const MENSAJE_FALLO_IA =
  "No pudimos redactar tu informe en este momento. Inténtalo de nuevo en unos minutos, o descarga la plantilla o sube tu propio documento.";

type Pendiente = { id: string; cliente_id: string; relato: string };

async function cargarConfiguracion(
  sb: SupabaseWorker,
  entorno: EntornoWorker,
): Promise<ConfiguracionIA | null> {
  const { data, error } = await sb
    .from("crm_ajustes")
    .select("valor, secreto, updated_at")
    .eq("clave", "ia")
    .maybeSingle();
  if (error) {
    log.error("No se pudieron leer los ajustes de IA", error.message);
    return null;
  }
  const ajustes = leerAjustesIa(data ?? undefined);
  if (!ajustes.activo || !data?.secreto) return null;
  if (!entorno.claveCifrado) {
    log.aviso("Falta CRM_CLAVE_CIFRADO; no se puede leer la clave de la IA");
    return null;
  }
  try {
    return {
      proveedor: ajustes.proveedor,
      modelo: ajustes.modelo,
      apiKey: descifrar(data.secreto, entorno.claveCifrado),
    };
  } catch {
    log.error("No se pudo descifrar la clave de la IA (¿cambió CRM_CLAVE_CIFRADO?)");
    return null;
  }
}

async function marcarFallida(sb: SupabaseWorker, id: string, mensaje: string) {
  const { error } = await sb
    .from("documentos_redacciones")
    .update({ estado: "fallida", error: mensaje.slice(0, 500) })
    .eq("id", id);
  if (error) log.error("No se pudo marcar la redacción como fallida", { id, error: error.message });
}

/** Devuelve a la cola (o da por fallidas) las filas que quedaron «procesando» demasiado tiempo. */
async function recuperarAbandonadas(sb: SupabaseWorker) {
  const limite = new Date(Date.now() - ABANDONADA_MS).toISOString();
  const { data, error } = await sb
    .from("documentos_redacciones")
    .select("id, intentos")
    .eq("estado", "procesando")
    .lt("procesando_at", limite)
    .limit(20);
  if (error) {
    log.error("No se pudieron revisar las redacciones abandonadas", error.message);
    return;
  }
  for (const fila of data) {
    if (fila.intentos < MAX_INTENTOS) {
      await sb
        .from("documentos_redacciones")
        .update({ estado: "pendiente", procesando_at: null })
        .eq("id", fila.id)
        .eq("estado", "procesando");
      log.aviso("Redacción abandonada vuelve a la cola", { id: fila.id, intentos: fila.intentos });
    } else {
      await marcarFallida(sb, fila.id, MENSAJE_FALLO_IA);
      log.aviso("Redacción abandonada demasiadas veces; queda fallida", { id: fila.id });
    }
  }
}

/** Toma la fila solo si sigue «pendiente» (otro proceso no la tomó antes). */
async function reclamar(sb: SupabaseWorker, id: string, intentos: number): Promise<boolean> {
  const { data, error } = await sb
    .from("documentos_redacciones")
    .update({
      estado: "procesando",
      procesando_at: new Date().toISOString(),
      intentos: intentos + 1,
    })
    .eq("id", id)
    .eq("estado", "pendiente")
    .select("id");
  if (error) {
    log.error("No se pudo tomar la redacción", { id, error: error.message });
    return false;
  }
  return data.length > 0;
}

async function redactar(sb: SupabaseWorker, entorno: EntornoWorker, fila: Pendiente) {
  const config = await cargarConfiguracion(sb, entorno);
  if (!config) {
    await marcarFallida(sb, fila.id, MENSAJE_NO_DISPONIBLE);
    log.aviso("Redacción sin IA disponible", { id: fila.id });
    return;
  }

  const { data: cliente } = await sb
    .from("clientes")
    .select("nombre_completo")
    .eq("id", fila.cliente_id)
    .maybeSingle();

  try {
    const respuesta = await completarChat(
      config,
      construirMensajesInforme({ nombre: cliente?.nombre_completo ?? "", relato: fila.relato }),
      { maxTokens: 3_000, temperatura: 0.2, timeoutMs: TIEMPO_MAXIMO_IA_MS },
    );
    const texto = limpiarTextoInforme(respuesta);
    if (texto.length < 20) throw new Error("La IA devolvió un texto demasiado corto.");

    const { error } = await sb
      .from("documentos_redacciones")
      .update({ estado: "lista", texto, error: null })
      .eq("id", fila.id)
      .eq("estado", "procesando");
    if (error) throw new Error(`No se pudo guardar el texto: ${error.message}`);
    log.info("Redacción lista", { id: fila.id, proveedor: config.proveedor });
  } catch (error) {
    log.error(`Falló la redacción ${fila.id}`, mensajeDeError(error));
    await marcarFallida(sb, fila.id, MENSAJE_FALLO_IA);
  }
}

async function revisarCola(sb: SupabaseWorker, entorno: EntornoWorker) {
  await recuperarAbandonadas(sb);

  const { data, error } = await sb
    .from("documentos_redacciones")
    .select("id, cliente_id, relato, intentos")
    .eq("estado", "pendiente")
    .order("created_at", { ascending: true })
    .limit(POR_VUELTA);
  if (error) {
    log.error("No se pudo leer la cola de redacciones", error.message);
    return;
  }

  for (const fila of data) {
    if (!(await reclamar(sb, fila.id, fila.intentos))) continue;
    await redactar(sb, entorno, fila);
  }
}

export async function iniciarRedacciones(
  sb: SupabaseWorker,
  entorno: EntornoWorker,
): Promise<() => Promise<void>> {
  let revisando = false;

  const revisar = async () => {
    if (revisando) return;
    revisando = true;
    try {
      await revisarCola(sb, entorno);
    } catch (error) {
      log.error("Error al revisar las redacciones", error);
    } finally {
      revisando = false;
    }
  };

  const intervalo = setInterval(() => void revisar(), REVISAR_CADA_MS);
  void revisar();
  log.info("Redacción de informes iniciada (revisa la cola cada 4 s)");

  return async () => {
    clearInterval(intervalo);
  };
}
