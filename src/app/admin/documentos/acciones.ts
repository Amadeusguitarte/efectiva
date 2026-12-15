"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { erroresDeValidacion, valoresTexto, type EstadoAccion } from "@/lib/acciones";
import { requerirAdmin, requerirEquipo } from "@/lib/auth/sesion";
import { BUCKET_DOCUMENTOS_CLIENTES } from "@/lib/documentos/archivos";
import {
  confirmarCarga,
  eliminarArchivo,
  prepararCarga,
  type ResultadoOperacion,
  type ResultadoPreparacion,
} from "@/lib/documentos/carga-servidor";
import { createClient } from "@/lib/supabase/server";
import {
  nuevoDocumentoSchema,
  observacionSchema,
  rechazoSchema,
} from "@/lib/validaciones/documentos";

/**
 * Revisión y gestión de los documentos requeridos por el equipo. Cada acción valida la sesión:
 * administradores y abogados revisan, piden documentos y cargan en nombre del cliente; solo el
 * administrador quita documentos o borra archivos (igual que en las políticas de la base).
 */

const esUuid = (valor: string) => z.uuid().safeParse(valor).success;
const NO_ENCONTRADO = "No encontramos el documento. Recarga la página.";

function refrescar(clienteId: string) {
  revalidatePath(`/admin/clientes/${clienteId}`);
  revalidatePath("/admin/documentos");
  // El contador del menú vive en el layout del panel.
  revalidatePath("/admin", "layout");
  revalidatePath("/portal/documentos");
}

async function clienteDelDocumento(documentoId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("documentos_requeridos")
    .select("cliente_id, estado")
    .eq("id", documentoId)
    .maybeSingle();
  return { supabase, documento: data };
}

/** Vuelve a crear los documentos de la lista base que falten (los 10 del proceso). */
export async function restablecerListaBase(clienteId: string): Promise<ResultadoOperacion> {
  await requerirEquipo();
  if (!esUuid(clienteId)) return { ok: false, mensaje: "Cliente no válido." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("documentos_crear_lista_base", {
    p_cliente: clienteId,
  });
  if (error) {
    console.error("Error al restablecer la lista base:", error.message);
    return { ok: false, mensaje: "No pudimos restablecer la lista. Inténtalo de nuevo." };
  }
  refrescar(clienteId);
  return {
    ok: true,
    mensaje: data
      ? `Agregamos ${data === 1 ? "1 documento" : `${data} documentos`} de la lista base.`
      : "La lista base ya estaba completa.",
  };
}

const CAMPOS_NUEVO = ["tipo", "nombre", "referencia", "instrucciones", "obligatorio"] as const;

/** El equipo pide un documento adicional, con sus propias instrucciones. */
export async function pedirDocumento(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const usuario = await requerirEquipo();
  if (!esUuid(clienteId)) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresTexto(formData, CAMPOS_NUEVO);
  const datos = nuevoDocumentoSchema.safeParse({
    ...valores,
    referencia: valores.referencia ?? "",
    instrucciones: valores.instrucciones ?? "",
    obligatorio: valores.obligatorio === "on",
  });
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const supabase = await createClient();
  const { error } = await supabase.from("documentos_requeridos").insert({
    ...datos.data,
    cliente_id: clienteId,
    origen: "equipo",
    orden: 500,
    creado_por: usuario.id,
  });
  if (error) {
    console.error("Error al pedir el documento:", error.message);
    return { ok: false, mensaje: "No pudimos agregar el documento. Inténtalo de nuevo.", valores };
  }

  refrescar(clienteId);
  return { ok: true, mensaje: `Pedimos «${datos.data.nombre}» al cliente.` };
}

export async function aprobarDocumento(documentoId: string): Promise<ResultadoOperacion> {
  await requerirEquipo();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };
  const { supabase, documento } = await clienteDelDocumento(documentoId);
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO };

  const { error } = await supabase
    .from("documentos_requeridos")
    .update({ estado: "aprobado" })
    .eq("id", documentoId);
  if (error) {
    console.error("Error al aprobar el documento:", error.message);
    return { ok: false, mensaje: "No pudimos aprobar el documento." };
  }
  refrescar(documento.cliente_id);
  return { ok: true, mensaje: "Documento aprobado." };
}

export async function rechazarDocumento(
  documentoId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirEquipo();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };

  const valores = valoresTexto(formData, ["motivo"]);
  const datos = rechazoSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const { supabase, documento } = await clienteDelDocumento(documentoId);
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO, valores };

  const { error } = await supabase
    .from("documentos_requeridos")
    .update({ estado: "rechazado", motivo_rechazo: datos.data.motivo })
    .eq("id", documentoId);
  if (error) {
    console.error("Error al pedir la corrección:", error.message);
    return { ok: false, mensaje: "No pudimos pedir la corrección.", valores };
  }
  refrescar(documento.cliente_id);
  return {
    ok: true,
    mensaje: "Pedimos la corrección. El cliente verá el motivo en su portal y recibirá un aviso.",
  };
}

/** Deshace la revisión: vuelve a «cargado» si tiene archivos o respuestas, o a «pendiente» si no. */
export async function reabrirDocumento(documentoId: string): Promise<ResultadoOperacion> {
  await requerirEquipo();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };
  const supabase = await createClient();
  const { data: documento } = await supabase
    .from("documentos_requeridos")
    .select("cliente_id, respondido_at, documentos_archivos(count)")
    .eq("id", documentoId)
    .maybeSingle();
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO };

  const conArchivos =
    (documento.documentos_archivos[0]?.count ?? 0) > 0 || documento.respondido_at !== null;
  const { error } = await supabase
    .from("documentos_requeridos")
    .update({
      estado: conArchivos ? "cargado" : "pendiente",
      revisado_por: null,
      revisado_at: null,
    })
    .eq("id", documentoId);
  if (error) {
    console.error("Error al reabrir el documento:", error.message);
    return { ok: false, mensaje: "No pudimos reabrir el documento." };
  }
  refrescar(documento.cliente_id);
  return {
    ok: true,
    mensaje: conArchivos ? "Documento de nuevo por revisar." : "Documento pendiente.",
  };
}

/** El equipo empieza a revisar: «Cargado» pasa a «En revisión». */
export async function marcarEnRevision(documentoId: string): Promise<ResultadoOperacion> {
  await requerirEquipo();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };
  const { supabase, documento } = await clienteDelDocumento(documentoId);
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO };
  if (documento.estado !== "cargado") return { ok: true };

  const { error } = await supabase
    .from("documentos_requeridos")
    .update({ estado: "en_revision" })
    .eq("id", documentoId)
    .eq("estado", "cargado");
  if (error) {
    console.error("Error al marcar en revisión:", error.message);
    return { ok: false, mensaje: "No pudimos actualizar el estado." };
  }
  refrescar(documento.cliente_id);
  return { ok: true, mensaje: "Documento en revisión." };
}

/** Observación que el cliente ve en la tarjeta del documento (vacía la quita). */
export async function guardarObservacion(
  documentoId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirEquipo();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };

  const valores = valoresTexto(formData, ["observacion"]);
  const datos = observacionSchema.safeParse({ observacion: valores.observacion ?? "" });
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const { supabase, documento } = await clienteDelDocumento(documentoId);
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO, valores };

  const { error } = await supabase
    .from("documentos_requeridos")
    .update({ observacion: datos.data.observacion })
    .eq("id", documentoId);
  if (error) {
    console.error("Error al guardar la observación:", error.message);
    return { ok: false, mensaje: "No pudimos guardar la observación.", valores };
  }
  refrescar(documento.cliente_id);
  return {
    ok: true,
    mensaje: datos.data.observacion
      ? "Observación guardada. El cliente la verá en su portal."
      : "Observación quitada.",
  };
}

/** Quita el requisito y borra sus archivos (de la base y de Storage). Solo administradores. */
export async function quitarDocumento(documentoId: string): Promise<ResultadoOperacion> {
  await requerirAdmin();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };
  const supabase = await createClient();
  const { data: documento } = await supabase
    .from("documentos_requeridos")
    .select("cliente_id, documentos_archivos(ruta)")
    .eq("id", documentoId)
    .maybeSingle();
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO };

  const { error } = await supabase.from("documentos_requeridos").delete().eq("id", documentoId);
  if (error) {
    console.error("Error al quitar el documento:", error.message);
    return { ok: false, mensaje: "No pudimos quitar el documento." };
  }
  const rutas = documento.documentos_archivos.map((a) => a.ruta);
  if (rutas.length) {
    const { error: errorStorage } = await supabase.storage
      .from(BUCKET_DOCUMENTOS_CLIENTES)
      .remove(rutas);
    if (errorStorage) console.error("No se pudieron borrar los archivos:", errorStorage.message);
  }
  refrescar(documento.cliente_id);
  return { ok: true, mensaje: "Documento quitado de la lista." };
}

// Carga en nombre del cliente (p. ej. lo que entregó por WhatsApp o en la oficina).

export async function prepararCargaEquipo(
  documentoId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoPreparacion> {
  await requerirEquipo();
  const supabase = await createClient();
  return prepararCarga(supabase, documentoId, archivo, { permitirAprobado: true });
}

export async function confirmarCargaEquipo(
  documentoId: string,
  cargaId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoOperacion> {
  await requerirEquipo();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };
  const { supabase, documento } = await clienteDelDocumento(documentoId);
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO };
  const resultado = await confirmarCarga(supabase, documentoId, cargaId, archivo);
  if (resultado.ok) refrescar(documento.cliente_id);
  return resultado;
}

export async function eliminarArchivoEquipo(archivoId: string): Promise<ResultadoOperacion> {
  await requerirAdmin();
  if (!esUuid(archivoId)) return { ok: false, mensaje: "Archivo no válido." };
  const supabase = await createClient();
  const { data: archivo } = await supabase
    .from("documentos_archivos")
    .select("cliente_id")
    .eq("id", archivoId)
    .maybeSingle();
  const resultado = await eliminarArchivo(supabase, archivoId);
  if (resultado.ok && archivo) refrescar(archivo.cliente_id);
  return resultado;
}
