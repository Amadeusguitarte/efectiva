"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { erroresDeValidacion, valoresTexto, type EstadoAccion } from "@/lib/acciones";
import { requerirAdmin } from "@/lib/auth/sesion";
import { nombreArchivoSeguro } from "@/lib/documentos/archivos";
import { INFO_DOCUMENTO, esTipoDocumento } from "@/lib/documentos/catalogo";
import { BUCKET_FORMATOS, rutaArchivoRecurso, type ClaseRecurso } from "@/lib/documentos/recursos";
import { createClient } from "@/lib/supabase/server";
import {
  CAMPOS_FORMULARIO_GUIA,
  confirmacionRecursoSchema,
  guiaRecursoSchema,
  restablecerRecursoSchema,
  subidaRecursoSchema,
} from "@/lib/validaciones/recursos-documentos";

/**
 * Configuración → Formatos y guías: enlace, guía paso a paso y archivos propios del equipo para el
 * formato y el ejemplo de cada documento. Solo administradores (RLS de `documentos_recursos` y del
 * bucket `documentos-formatos` lo exige también).
 *
 * Subida: `prepararSubidaRecurso` decide la ruta y entrega una URL firmada → el navegador sube el
 * archivo directo a Storage → `confirmarSubidaRecurso` comprueba que llegó, lo registra y borra el
 * archivo anterior.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ResultadoRecurso = { ok: true; mensaje: string } | { ok: false; mensaje: string };
export type PreparacionRecurso =
  { ok: true; ruta: string; token: string; tipoMime: string } | { ok: false; mensaje: string };

const MENSAJE_MIGRACION =
  "Falta aplicar la migración del asistente de documentos (20261216110000_asistente_documental.sql).";

function esTablaPendiente(error: { code?: string } | null): boolean {
  return ["42P01", "PGRST205"].includes(error?.code ?? "");
}

function revalidar() {
  revalidatePath("/admin/configuracion/documentos");
  revalidatePath("/portal", "layout");
}

async function leerRutas(supabase: Supabase, tipo: string) {
  return supabase
    .from("documentos_recursos")
    .select("formato_ruta, ejemplo_ruta")
    .eq("tipo", tipo)
    .maybeSingle();
}

const columnaRuta = (clase: ClaseRecurso) =>
  clase === "formato" ? ("formato_ruta" as const) : ("ejemplo_ruta" as const);

function cambiosArchivo(clase: ClaseRecurso, ruta: string | null, nombre: string | null) {
  return clase === "formato"
    ? { formato_ruta: ruta, formato_nombre: nombre }
    : { ejemplo_ruta: ruta, ejemplo_nombre: nombre };
}

/** Pasos iguales a la guía de la aplicación: se guarda null para seguir usando el borrador. */
function igualQueBorrador(pasos: string[] | null, borrador: readonly string[] | undefined) {
  return (
    pasos !== null &&
    borrador !== undefined &&
    pasos.length === borrador.length &&
    pasos.every((paso, i) => paso === borrador[i])
  );
}

export async function guardarGuiaRecurso(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();
  const valores = valoresTexto(formData, CAMPOS_FORMULARIO_GUIA);
  const datos = guiaRecursoSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const { tipo, enlace, guia } = datos.data;
  const info = esTipoDocumento(tipo) ? INFO_DOCUMENTO[tipo] : null;

  const supabase = await createClient();
  const { error } = await supabase.from("documentos_recursos").upsert(
    {
      tipo,
      enlace: enlace && enlace !== info?.sitio?.url ? enlace : null,
      guia: igualQueBorrador(guia, info?.guia) ? null : guia,
      actualizado_por: admin.id,
    },
    { onConflict: "tipo" },
  );
  if (error) {
    if (esTablaPendiente(error)) return { ok: false, mensaje: MENSAJE_MIGRACION, valores };
    console.error("Error al guardar la guía del documento:", error.message);
    return { ok: false, mensaje: "No pudimos guardar los cambios. Inténtalo de nuevo.", valores };
  }

  revalidar();
  return { ok: true, mensaje: "Cambios guardados. El cliente ya los ve en su portal." };
}

export async function prepararSubidaRecurso(entrada: {
  tipo: string;
  clase: string;
  nombre: string;
  tipoMime: string;
  tamano: number;
}): Promise<PreparacionRecurso> {
  await requerirAdmin();
  const datos = subidaRecursoSchema.safeParse(entrada);
  if (!datos.success) {
    return { ok: false, mensaje: datos.error.issues[0]?.message ?? "Revisa el archivo." };
  }

  const { tipo, clase, tipoMime } = datos.data;
  const ruta = rutaArchivoRecurso(tipo, clase, randomUUID(), tipoMime);
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET_FORMATOS).createSignedUploadUrl(ruta);
  if (error || !data) {
    console.error("Error al preparar la subida del formato:", error?.message);
    return { ok: false, mensaje: "No pudimos preparar la subida. Inténtalo de nuevo." };
  }
  return { ok: true, ruta, token: data.token, tipoMime };
}

export async function confirmarSubidaRecurso(entrada: {
  tipo: string;
  clase: string;
  ruta: string;
  nombre: string;
}): Promise<ResultadoRecurso> {
  const admin = await requerirAdmin();
  const datos = confirmacionRecursoSchema.safeParse(entrada);
  if (!datos.success) return { ok: false, mensaje: "No pudimos registrar el archivo." };

  const { tipo, clase, ruta, nombre } = datos.data;
  const supabase = await createClient();
  const almacen = supabase.storage.from(BUCKET_FORMATOS);

  const { data: info, error: errorInfo } = await almacen.info(ruta);
  if (errorInfo || !info) {
    return { ok: false, mensaje: "No encontramos el archivo subido. Inténtalo de nuevo." };
  }

  const { data: anterior } = await leerRutas(supabase, tipo);
  const { error } = await supabase.from("documentos_recursos").upsert(
    {
      tipo,
      ...cambiosArchivo(clase, ruta, nombreArchivoSeguro(nombre)),
      actualizado_por: admin.id,
    },
    { onConflict: "tipo" },
  );
  if (error) {
    await almacen.remove([ruta]);
    if (esTablaPendiente(error)) return { ok: false, mensaje: MENSAJE_MIGRACION };
    console.error("Error al registrar el formato:", error.message);
    return { ok: false, mensaje: "No pudimos registrar el archivo. Inténtalo de nuevo." };
  }

  const rutaAnterior = anterior?.[columnaRuta(clase)];
  if (rutaAnterior && rutaAnterior !== ruta) {
    const { error: errorBorrado } = await almacen.remove([rutaAnterior]);
    if (errorBorrado) console.error("No se pudo borrar el formato anterior:", errorBorrado.message);
  }

  revalidar();
  return {
    ok: true,
    mensaje:
      clase === "formato"
        ? "Formato actualizado. Los clientes ya descargan este archivo."
        : "Ejemplo actualizado. Los clientes ya ven este archivo.",
  };
}

export async function restablecerRecurso(entrada: {
  tipo: string;
  clase: string;
}): Promise<ResultadoRecurso> {
  const admin = await requerirAdmin();
  const datos = restablecerRecursoSchema.safeParse(entrada);
  if (!datos.success) return { ok: false, mensaje: "No pudimos restablecer el archivo." };

  const { tipo, clase } = datos.data;
  const supabase = await createClient();
  const { data: anterior, error: errorLectura } = await leerRutas(supabase, tipo);
  if (errorLectura) {
    if (esTablaPendiente(errorLectura)) return { ok: false, mensaje: MENSAJE_MIGRACION };
    console.error("Error al leer el formato:", errorLectura.message);
    return { ok: false, mensaje: "No pudimos restablecer el archivo. Inténtalo de nuevo." };
  }

  const rutaAnterior = anterior?.[columnaRuta(clase)];
  if (rutaAnterior) {
    const { error } = await supabase
      .from("documentos_recursos")
      .update({ ...cambiosArchivo(clase, null, null), actualizado_por: admin.id })
      .eq("tipo", tipo);
    if (error) {
      console.error("Error al restablecer el formato:", error.message);
      return { ok: false, mensaje: "No pudimos restablecer el archivo. Inténtalo de nuevo." };
    }
    const { error: errorBorrado } = await supabase.storage
      .from(BUCKET_FORMATOS)
      .remove([rutaAnterior]);
    if (errorBorrado) console.error("No se pudo borrar el formato:", errorBorrado.message);
  }

  revalidar();
  return {
    ok: true,
    mensaje:
      clase === "formato"
        ? "Listo. Los clientes vuelven a descargar el formato de la aplicación."
        : "Listo. Los clientes vuelven a ver el ejemplo de la aplicación.",
  };
}
