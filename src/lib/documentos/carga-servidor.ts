import "server-only";

import { randomUUID } from "node:crypto";

import type { createClient } from "@/lib/supabase/server";
import { archivoPorCargarSchema, confirmacionCargaSchema } from "@/lib/validaciones/documentos";

import {
  BUCKET_DOCUMENTOS_CLIENTES,
  nombreArchivoSeguro,
  rutaArchivoDocumento,
  validarArchivo,
  type ResultadoOperacion,
  type ResultadoPreparacion,
} from "./archivos";

export type { ResultadoOperacion, ResultadoPreparacion };

/**
 * Carga de archivos de los documentos requeridos, compartida por el portal (cliente) y el panel
 * (equipo). Quien llama ya validó la sesión y el rol; aquí la base aplica RLS con esa misma
 * sesión, así que un cliente solo puede cargar en sus documentos no aprobados.
 *
 * Flujo: `prepararCarga` decide la ruta y entrega una URL firmada de subida → el navegador sube el
 * archivo directo a Storage (con barra de progreso) → `confirmarCarga` comprueba que el archivo
 * llegó y lo registra; el trigger de la base marca el documento como «cargado».
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

const NO_DISPONIBLE = "Este documento ya no está disponible. Recarga la página.";
const YA_APROBADO = "Este documento ya fue aprobado; no hace falta cargar más archivos.";

async function leerDocumento(supabase: Supabase, documentoId: string) {
  const { data, error } = await supabase
    .from("documentos_requeridos")
    .select("id, cliente_id, estado")
    .eq("id", documentoId)
    .maybeSingle();
  if (error) {
    console.error("Error al leer el documento requerido:", error.message);
    return null;
  }
  return data;
}

export async function prepararCarga(
  supabase: Supabase,
  documentoId: string,
  archivo: unknown,
  opciones: { permitirAprobado?: boolean } = {},
): Promise<ResultadoPreparacion> {
  const datos = archivoPorCargarSchema.safeParse({ documentoId, ...(archivo as object) });
  if (!datos.success) return { ok: false, mensaje: "No pudimos leer el archivo seleccionado." };

  const validacion = validarArchivo(datos.data);
  if (!validacion.ok) return validacion;

  const documento = await leerDocumento(supabase, datos.data.documentoId);
  if (!documento) return { ok: false, mensaje: NO_DISPONIBLE };
  if (documento.estado === "aprobado" && !opciones.permitirAprobado) {
    return { ok: false, mensaje: YA_APROBADO };
  }

  const cargaId = randomUUID();
  const ruta = rutaArchivoDocumento(documento.cliente_id, documento.id, cargaId, validacion.tipo);
  const { data, error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS_CLIENTES)
    .createSignedUploadUrl(ruta);
  if (error || !data) {
    console.error("Error al preparar la carga:", error?.message);
    return { ok: false, mensaje: "No pudimos preparar la carga. Inténtalo de nuevo." };
  }

  return { ok: true, url: data.signedUrl, cargaId, tipo: validacion.tipo };
}

export async function confirmarCarga(
  supabase: Supabase,
  documentoId: string,
  cargaId: string,
  archivo: unknown,
): Promise<ResultadoOperacion> {
  const datos = confirmacionCargaSchema.safeParse({ documentoId, cargaId, ...(archivo as object) });
  if (!datos.success) return { ok: false, mensaje: "No pudimos registrar el archivo." };

  const documento = await leerDocumento(supabase, datos.data.documentoId);
  if (!documento) return { ok: false, mensaje: NO_DISPONIBLE };

  const ruta = rutaArchivoDocumento(
    documento.cliente_id,
    documento.id,
    datos.data.cargaId,
    datos.data.tipo,
  );
  const almacen = supabase.storage.from(BUCKET_DOCUMENTOS_CLIENTES);
  const { data: info, error: errorInfo } = await almacen.info(ruta);
  if (errorInfo || !info) {
    return {
      ok: false,
      mensaje: "No encontramos el archivo cargado. Revisa tu conexión e inténtalo de nuevo.",
    };
  }

  const { error } = await supabase.from("documentos_archivos").insert({
    documento_id: documento.id,
    ruta,
    nombre_original: nombreArchivoSeguro(datos.data.nombre),
    tipo_mime: datos.data.tipo,
    tamano: info.size ?? datos.data.tamano,
  });
  if (error) {
    console.error("Error al registrar el archivo:", error.message);
    await almacen.remove([ruta]);
    return {
      ok: false,
      mensaje:
        documento.estado === "aprobado"
          ? YA_APROBADO
          : "No pudimos registrar el archivo. Inténtalo de nuevo.",
    };
  }
  return { ok: true };
}

export async function eliminarArchivo(
  supabase: Supabase,
  archivoId: string,
): Promise<ResultadoOperacion> {
  const { data: archivo, error: errorLectura } = await supabase
    .from("documentos_archivos")
    .select("id, ruta")
    .eq("id", archivoId)
    .maybeSingle();
  if (errorLectura || !archivo) return { ok: false, mensaje: "El archivo ya no existe." };

  const { data: borrados, error } = await supabase
    .from("documentos_archivos")
    .delete()
    .eq("id", archivo.id)
    .select("id");
  if (error || !borrados?.length) {
    return {
      ok: false,
      mensaje: "No puedes borrar archivos de un documento que ya fue aprobado.",
    };
  }

  const { error: errorStorage } = await supabase.storage
    .from(BUCKET_DOCUMENTOS_CLIENTES)
    .remove([archivo.ruta]);
  if (errorStorage) console.error("No se pudo borrar el archivo de Storage:", errorStorage.message);
  return { ok: true, mensaje: "Archivo eliminado." };
}
