import "server-only";

import { requerirAdmin } from "@/lib/auth/sesion";
import { completarChat } from "@/lib/crm/ia";
import { obtenerConfiguracionIA } from "@/lib/datos/crm";
import { obtenerDiagnosticoCliente } from "@/lib/datos/diagnostico";
import { obtenerRedaccionPropuesta, type IntentoIA } from "@/lib/datos/redaccion";
import {
  CAMPOS_REDACCION,
  construirContenidoPropuesta,
  nombreArchivoPropuesta,
  REDACCION_VACIA,
  redactarBorrador,
  TRATAMIENTOS,
  type CampoRedaccion,
  type Tratamiento,
} from "@/lib/propuestas/contenido";
import {
  construirMensajesPropuesta,
  huellaRedaccion,
  interpretarRedaccionIA,
  leerAjustesPropuesta,
  textosSugeridos,
  type AjustesPropuesta,
  type RedaccionIA,
  type SugerenciasPropuesta,
} from "@/lib/propuestas/ia";
import { renderizarPropuestaPdf, type FirmaPropuesta } from "@/lib/propuestas/pdf/documento";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

/**
 * Propuesta con IA: ajustes (prompt y firma), estado de la redacción de cada cliente y la
 * redacción misma. Solo para el equipo; nada de esto llega al cliente.
 */

export const MIGRACION_PROPUESTA_IA = "20261215100000_propuesta_ia.sql";
export const MENSAJE_MIGRACION_IA = `Falta aplicar la migración ${MIGRACION_PROPUESTA_IA} en Supabase.`;

/** Una redacción que no terminó en este tiempo se da por perdida (mismo plazo que la base). */
const REDACCION_COLGADA_MS = 4 * 60 * 1000;

export const BUCKET_CONFIGURACION = "configuracion";

export async function obtenerAjustesPropuesta(): Promise<
  AjustesPropuesta & { pendienteMigracion: boolean }
> {
  await requerirAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("crm_ajustes")
    .select("valor, updated_at")
    .eq("clave", "propuesta")
    .maybeSingle();
  if (error) throw error;
  // La fila la crea la migración: si no está, la migración no se ha aplicado.
  return { ...leerAjustesPropuesta(data), pendienteMigracion: !data };
}

/** Firma escaneada de la abogada para el PDF, o null si no se ha cargado. */
export async function obtenerFirmaAbogada(
  firmaPath: string | null,
): Promise<FirmaPropuesta | null> {
  await requerirAdmin();
  if (!firmaPath) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET_CONFIGURACION).download(firmaPath);
  if (error || !data) {
    console.error("No se pudo leer la firma de la propuesta:", error?.message);
    return null;
  }
  return {
    data: Buffer.from(await data.arrayBuffer()),
    format: /\.png$/i.test(firmaPath) ? "png" : "jpg",
  };
}

/** Enlace temporal para ver la firma en Configuración. */
export async function obtenerUrlFirma(firmaPath: string | null): Promise<string | null> {
  await requerirAdmin();
  if (!firmaPath) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage
    .from(BUCKET_CONFIGURACION)
    .createSignedUrl(firmaPath, 300);
  return data?.signedUrl ?? null;
}

// ---------------------------------------------------------------------------
// Estado de la redacción de un cliente
// ---------------------------------------------------------------------------

export type EstadoRedaccionIA =
  /** No se puede usar la IA (falta el prompt, la clave o la migración). */
  | { tipo: "no_disponible"; motivo: string }
  /** La matriz tiene errores: la IA redactará cuando se corrijan. */
  | { tipo: "bloqueada"; motivo: string }
  /** Los datos cambiaron y la redacción automática está activa: hay que redactar. */
  | { tipo: "pendiente" }
  /** Los datos cambiaron, pero la redacción automática está apagada. */
  | { tipo: "manual" }
  | { tipo: "redactando"; desde: string }
  | {
      tipo: "lista";
      redaccion: RedaccionIA;
      proveedor: string | null;
      modelo: string | null;
      redactadaAt: string | null;
    }
  | { tipo: "error"; mensaje: string };

function estadoRedaccion(
  ajustes: AjustesPropuesta & { pendienteMigracion: boolean },
  columnasIA: boolean,
  credenciales: { ok: true } | { ok: false; mensaje: string },
  listaParaPropuesta: boolean,
  intento: IntentoIA,
  huella: string | null,
  ahora: number,
): EstadoRedaccionIA {
  if (ajustes.pendienteMigracion || !columnasIA) {
    return { tipo: "no_disponible", motivo: MENSAJE_MIGRACION_IA };
  }
  if (!ajustes.prompt.trim() || !huella) {
    return {
      tipo: "no_disponible",
      motivo: "Falta el prompt oficial de la propuesta (Configuración → IA → Propuestas).",
    };
  }
  if (!credenciales.ok) return { tipo: "no_disponible", motivo: credenciales.mensaje };

  const enCurso =
    intento.estado === "redactando" &&
    intento.solicitadaAt !== null &&
    ahora - new Date(intento.solicitadaAt).getTime() < REDACCION_COLGADA_MS;
  if (enCurso) return { tipo: "redactando", desde: intento.solicitadaAt! };

  if (!listaParaPropuesta) {
    return {
      tipo: "bloqueada",
      motivo: "La IA redactará la propuesta cuando se corrijan las alertas de la matriz.",
    };
  }

  if (intento.huella === huella) {
    if (intento.estado === "lista" && intento.redaccion?.huella === huella) {
      return {
        tipo: "lista",
        redaccion: intento.redaccion,
        proveedor: intento.proveedor,
        modelo: intento.modelo,
        redactadaAt: intento.redactadaAt,
      };
    }
    if (intento.estado === "error") {
      return { tipo: "error", mensaje: intento.error ?? "La IA no pudo redactar la propuesta." };
    }
    if (intento.estado === "redactando") {
      return { tipo: "error", mensaje: "La redacción anterior no terminó. Inténtalo de nuevo." };
    }
  }
  return ajustes.activo ? { tipo: "pendiente" } : { tipo: "manual" };
}

/**
 * Todo lo que necesita la página de la propuesta (y el PDF): la matriz, la redacción del equipo,
 * los textos sugeridos para cada tratamiento (los de la IA cuando están vigentes) y el estado de
 * la redacción con IA.
 */
export async function obtenerPropuestaCliente(clienteId: string) {
  await requerirAdmin();
  const [diagnostico, guardada, ajustes, configuracion] = await Promise.all([
    obtenerDiagnosticoCliente(clienteId),
    obtenerRedaccionPropuesta(clienteId),
    obtenerAjustesPropuesta(),
    obtenerConfiguracionIA({ exigirActivo: false }),
  ]);
  if (!diagnostico) return null;

  const datos = diagnostico.datosPropuesta;
  const redaccion = guardada?.redaccion ?? REDACCION_VACIA;
  const intento = guardada?.ia ?? {
    estado: null,
    huella: null,
    redaccion: null,
    proveedor: null,
    modelo: null,
    error: null,
    solicitadaAt: null,
    redactadaAt: null,
  };
  const prompt = ajustes.prompt.trim();
  const huellaDe = (tratamiento: Tratamiento) =>
    prompt ? huellaRedaccion(datos, tratamiento, prompt) : null;

  const porTratamiento = Object.fromEntries(
    TRATAMIENTOS.map((tratamiento) => {
      const borrador = redactarBorrador(datos, tratamiento);
      const huella = huellaDe(tratamiento);
      const { textos, deIA } = textosSugeridos(borrador, intento.redaccion, huella ?? "");
      // Textos de la IA que no se sugieren (pidió revisión): el equipo puede usarlos a mano.
      const alternativas: Partial<Record<CampoRedaccion, string>> = {};
      const ia = intento.redaccion;
      if (ia && huella && ia.huella === huella) {
        for (const campo of CAMPOS_REDACCION) {
          if (!deIA[campo] && ia.textos[campo]) alternativas[campo] = ia.textos[campo];
        }
      }
      return [tratamiento, { sugeridos: textos, deIA, alternativas }];
    }),
  ) as Record<Tratamiento, SugerenciasPropuesta>;

  const estadoIA = estadoRedaccion(
    ajustes,
    guardada?.columnasIA ?? true,
    configuracion.ok ? { ok: true } : configuracion,
    diagnostico.existe && datos.listaParaPropuesta,
    intento,
    huellaDe(redaccion.tratamiento),
    Date.now(),
  );

  return {
    diagnostico,
    guardada,
    redaccion,
    porTratamiento,
    estadoIA,
    firmaPath: ajustes.firmaPath,
    /** Contenido final del PDF con la redacción del equipo y los textos sugeridos vigentes. */
    contenido: (fecha?: Date) =>
      construirContenidoPropuesta(
        datos,
        redaccion,
        fecha,
        porTratamiento[redaccion.tratamiento].sugeridos,
      ),
  };
}

export type PropuestaCliente = NonNullable<Awaited<ReturnType<typeof obtenerPropuestaCliente>>>;

export type PdfPropuesta =
  | { ok: true; pdf: Uint8Array<ArrayBuffer>; nombreArchivo: string; propuestaId: string | null }
  | { ok: false; status: 404 | 409; mensaje: string };

/** PDF final de la propuesta (redacción del equipo, textos sugeridos vigentes y firma). */
export async function generarPdfPropuesta(clienteId: string): Promise<PdfPropuesta> {
  await requerirAdmin();
  const propuesta = await obtenerPropuestaCliente(clienteId);
  if (!propuesta) return { ok: false, status: 404, mensaje: "Cliente no encontrado." };
  const { diagnostico } = propuesta;
  if (!diagnostico.existe) {
    return {
      ok: false,
      status: 409,
      mensaje: "Primero registra la matriz de diagnóstico del cliente.",
    };
  }
  const contenido = propuesta.contenido();
  if (contenido.errores.length > 0) {
    return {
      ok: false,
      status: 409,
      mensaje: `La matriz tiene errores por resolver antes de generar la propuesta:\n- ${contenido.errores.join("\n- ")}`,
    };
  }
  const firma = await obtenerFirmaAbogada(propuesta.firmaPath);
  return {
    ok: true,
    pdf: await renderizarPropuestaPdf(contenido, firma),
    nombreArchivo: nombreArchivoPropuesta(diagnostico.cliente.nombre),
    propuestaId: diagnostico.cliente.propuesta?.id ?? null,
  };
}

// ---------------------------------------------------------------------------
// Redacción con IA
// ---------------------------------------------------------------------------

export type ResultadoRedaccionIA =
  | { ok: true; estado: "lista" | "en_curso" | "sin_cambios"; mensaje: string }
  | { ok: false; mensaje: string };

const MAX_TOKENS_PROPUESTA = 16_000;
const TIEMPO_MAXIMO_IA_MS = 180_000;

/**
 * Redacta los textos de la propuesta con el prompt oficial y los guarda como sugerencia (no
 * toca los textos que editó el equipo). Si los datos no cambiaron desde el último intento no
 * hace nada, salvo que se pida `forzar`. Lo usan la página (al abrirla), el botón «Redactar de
 * nuevo» y el guardado de la matriz (en segundo plano con `after()`).
 */
export async function redactarPropuestaConIA(
  clienteId: string,
  { forzar = false }: { forzar?: boolean } = {},
): Promise<ResultadoRedaccionIA> {
  await requerirAdmin();
  const propuesta = await obtenerPropuestaCliente(clienteId);
  if (!propuesta) return { ok: false, mensaje: "Cliente no encontrado." };

  const { estadoIA, diagnostico, redaccion } = propuesta;
  switch (estadoIA.tipo) {
    case "no_disponible":
    case "bloqueada":
      return { ok: false, mensaje: estadoIA.motivo };
    case "redactando":
      return { ok: true, estado: "en_curso", mensaje: "La IA ya está redactando la propuesta." };
    case "manual":
    case "pendiente":
      if (!forzar && estadoIA.tipo === "manual") {
        return { ok: false, mensaje: "La redacción automática con IA está desactivada." };
      }
      break;
    case "lista":
    case "error":
      if (!forzar) {
        return { ok: true, estado: "sin_cambios", mensaje: "La redacción ya está al día." };
      }
      break;
  }

  const [ajustes, configuracion] = await Promise.all([
    obtenerAjustesPropuesta(),
    obtenerConfiguracionIA({ exigirActivo: false }),
  ]);
  if (!configuracion.ok) return { ok: false, mensaje: configuracion.mensaje };

  const datos = diagnostico.datosPropuesta;
  const huella = huellaRedaccion(datos, redaccion.tratamiento, ajustes.prompt);
  const supabase = await createClient();

  const { data: reservada, error: errorReserva } = await supabase.rpc("reservar_redaccion_ia", {
    p_cliente_id: clienteId,
    p_huella: huella,
  });
  if (errorReserva) {
    console.error("No se pudo iniciar la redacción con IA:", errorReserva.message);
    return { ok: false, mensaje: "No se pudo iniciar la redacción con IA." };
  }
  if (!reservada) {
    return { ok: true, estado: "en_curso", mensaje: "La IA ya está redactando la propuesta." };
  }

  try {
    const respuesta = await completarChat(
      configuracion.config,
      construirMensajesPropuesta(ajustes.prompt, datos, redaccion.tratamiento),
      { maxTokens: MAX_TOKENS_PROPUESTA, temperatura: 0.3, timeoutMs: TIEMPO_MAXIMO_IA_MS },
    );
    const resultado = interpretarRedaccionIA(respuesta, datos, huella);
    const { error } = await supabase
      .from("propuesta_redacciones")
      .update({
        ia_estado: "lista",
        ia_textos: resultado as unknown as Json,
        ia_proveedor: configuracion.config.proveedor,
        ia_modelo: configuracion.config.modelo,
        ia_redactada_at: new Date().toISOString(),
        ia_error: null,
      })
      .eq("cliente_id", clienteId)
      .eq("ia_huella", huella);
    if (error) throw new Error(`No se pudo guardar la redacción: ${error.message}`);
    return {
      ok: true,
      estado: "lista",
      mensaje:
        resultado.estado === "ok"
          ? "La IA redactó la propuesta."
          : "La IA redactó la propuesta, pero hay observaciones por revisar.",
    };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : "Error desconocido.";
    console.error("Redacción con IA fallida:", mensaje);
    await supabase
      .from("propuesta_redacciones")
      .update({ ia_estado: "error", ia_error: mensaje.slice(0, 1000) })
      .eq("cliente_id", clienteId)
      .eq("ia_huella", huella);
    return { ok: false, mensaje: `La IA no pudo redactar la propuesta: ${mensaje}` };
  }
}
