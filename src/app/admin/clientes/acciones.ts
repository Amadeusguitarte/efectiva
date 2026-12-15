"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { erroresDeValidacion, valoresTexto, type EstadoAccion } from "@/lib/acciones";
import { requerirAdmin } from "@/lib/auth/sesion";
import { esMigracionPendiente } from "@/lib/datos/admin";
import { BUCKET_DOCUMENTOS_CLIENTES } from "@/lib/documentos/archivos";
import { createClient } from "@/lib/supabase/server";
import {
  borradoClienteSchema,
  CAMPOS_BORRADO_CLIENTE,
  clienteDuplicado,
  clienteSchema,
  valoresFormularioCliente,
} from "@/lib/validaciones/cliente";
import { BUCKET_SOPORTES } from "@/lib/validaciones/pagos";
import {
  BUCKET_PROPUESTAS,
  esRutaDocumentoValida,
  rutaDocumentoPropuesta,
} from "@/lib/propuestas/documentos";
import { actualizarEstadoSchema, notaInternaSchema } from "@/lib/validaciones/propuesta";

export async function actualizarCliente(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!z.uuid().safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresFormularioCliente(formData);
  const datos = clienteSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const supabase = await createClient();
  const { error } = await supabase.from("clientes").update(datos.data).eq("id", clienteId);

  if (error) {
    const duplicado = clienteDuplicado(error);
    if (duplicado) return { ok: false, mensaje: duplicado.mensaje, valores };
    console.error("Error al actualizar cliente:", error.message);
    return { ok: false, mensaje: "No pudimos guardar los cambios. Inténtalo de nuevo.", valores };
  }

  revalidatePath(`/admin/clientes/${clienteId}`);
  revalidatePath("/admin/clientes");
  return { ok: true, mensaje: "Datos del cliente actualizados." };
}

export async function actualizarEstadoPropuesta(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirAdmin();

  const valores = valoresTexto(formData, ["propuesta_id", "estado", "mensaje_cliente"]);
  const datos = actualizarEstadoSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const supabase = await createClient();
  const { data: propuesta, error: errorLectura } = await supabase
    .from("propuestas")
    .select("cliente_id, documento_path")
    .eq("id", datos.data.propuesta_id)
    .single();

  if (errorLectura) return { ok: false, mensaje: "No encontramos la propuesta.", valores };

  if (datos.data.estado === "finalizada" && !propuesta.documento_path) {
    return {
      ok: false,
      mensaje: "Carga el documento final antes de marcar la propuesta como finalizada.",
      errores: { estado: ["Falta el documento final."] },
      valores,
    };
  }

  const { error } = await supabase
    .from("propuestas")
    .update({ estado: datos.data.estado, mensaje_cliente: datos.data.mensaje_cliente })
    .eq("id", datos.data.propuesta_id);

  if (error) {
    console.error("Error al actualizar la propuesta:", error.message);
    return { ok: false, mensaje: "No pudimos actualizar el estado. Inténtalo de nuevo.", valores };
  }

  revalidatePath(`/admin/clientes/${propuesta.cliente_id}`);
  revalidatePath("/admin", "layout");
  revalidatePath("/portal");
  return { ok: true, mensaje: "Estado actualizado. El cliente ya puede verlo en su portal." };
}

type ResultadoSubida = { ok: true; ruta: string; token: string } | { ok: false; mensaje: string };

/**
 * Autoriza la carga directa del PDF a Supabase Storage (evita el límite de tamaño de las
 * funciones del servidor). El navegador sube el archivo con el token devuelto.
 */
export async function prepararSubidaDocumento(propuestaId: string): Promise<ResultadoSubida> {
  await requerirAdmin();
  if (!z.uuid().safeParse(propuestaId).success)
    return { ok: false, mensaje: "Propuesta no válida." };

  const supabase = await createClient();
  const { data: propuesta } = await supabase
    .from("propuestas")
    .select("id, cliente_id")
    .eq("id", propuestaId)
    .single();
  if (!propuesta) return { ok: false, mensaje: "No encontramos la propuesta." };

  const ruta = rutaDocumentoPropuesta(propuesta.cliente_id, propuesta.id, `${Date.now()}.pdf`);
  const { data, error } = await supabase.storage
    .from(BUCKET_PROPUESTAS)
    .createSignedUploadUrl(ruta);

  if (error || !data) {
    console.error("Error al preparar la carga:", error?.message);
    return { ok: false, mensaje: "No pudimos preparar la carga del documento." };
  }

  return { ok: true, ruta: data.path, token: data.token };
}

export async function confirmarDocumento(propuestaId: string, ruta: string): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!z.uuid().safeParse(propuestaId).success)
    return { ok: false, mensaje: "Propuesta no válida." };

  const supabase = await createClient();
  const { data: propuesta } = await supabase
    .from("propuestas")
    .select("id, cliente_id, documento_path")
    .eq("id", propuestaId)
    .single();
  if (!propuesta || !esRutaDocumentoValida(ruta, propuesta.cliente_id, propuesta.id)) {
    return { ok: false, mensaje: "La ruta del documento no es válida." };
  }

  const { data: existe } = await supabase.storage.from(BUCKET_PROPUESTAS).exists(ruta);
  if (!existe) return { ok: false, mensaje: "No encontramos el archivo cargado. Súbelo de nuevo." };

  const { error } = await supabase
    .from("propuestas")
    .update({ documento_path: ruta })
    .eq("id", propuestaId);

  if (error) {
    console.error("Error al registrar el documento:", error.message);
    return { ok: false, mensaje: "No pudimos registrar el documento." };
  }

  // El documento anterior deja de ser necesario.
  if (propuesta.documento_path && propuesta.documento_path !== ruta) {
    await supabase.storage.from(BUCKET_PROPUESTAS).remove([propuesta.documento_path]);
  }

  revalidatePath(`/admin/clientes/${propuesta.cliente_id}`);
  revalidatePath("/portal");
  return { ok: true, mensaje: "Documento cargado correctamente." };
}

export async function agregarNotaInterna(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();

  const valores = valoresTexto(formData, ["cliente_id", "contenido"]);
  const datos = notaInternaSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const supabase = await createClient();
  const { error } = await supabase
    .from("notas_internas")
    .insert({ ...datos.data, autor_id: admin.id });

  if (error) {
    console.error("Error al guardar la nota:", error.message);
    return { ok: false, mensaje: "No pudimos guardar la nota.", valores };
  }

  revalidatePath(`/admin/clientes/${datos.data.cliente_id}`);
  return { ok: true, mensaje: "Nota guardada." };
}

type ClienteSupabase = Awaited<ReturnType<typeof createClient>>;

/** Rutas de todos los archivos bajo una carpeta de Storage (las subcarpetas no traen id). */
async function archivosDeCarpeta(
  supabase: ClienteSupabase,
  bucket: string,
  carpeta: string,
  profundidad = 0,
): Promise<string[]> {
  const { data, error } = await supabase.storage.from(bucket).list(carpeta, { limit: 1000 });
  if (error || !data) return [];
  const rutas: string[] = [];
  for (const item of data) {
    const ruta = `${carpeta}/${item.name}`;
    if (item.id) rutas.push(ruta);
    else if (profundidad < 3)
      rutas.push(...(await archivosDeCarpeta(supabase, bucket, ruta, profundidad + 1)));
  }
  return rutas;
}

/**
 * Archivos del cliente en Storage: documentos, soportes de pago y PDF de la propuesta. En los
 * tres buckets la ruta empieza por el id del cliente. Si algo falla queda registrado, pero el
 * borrado del expediente ya ocurrió y no se revierte (los archivos huérfanos son privados).
 */
async function borrarArchivosDelCliente(supabase: ClienteSupabase, clienteId: string) {
  for (const bucket of [BUCKET_DOCUMENTOS_CLIENTES, BUCKET_SOPORTES, BUCKET_PROPUESTAS]) {
    const rutas = await archivosDeCarpeta(supabase, bucket, clienteId);
    if (!rutas.length) continue;
    const { error } = await supabase.storage.from(bucket).remove(rutas);
    if (error) {
      console.error(`No se pudieron borrar los archivos del cliente en ${bucket}:`, error.message);
    }
  }
}

/**
 * Elimina un cliente con todo su expediente. La base deja constancia en el historial de
 * borrados (quién, cuándo, por qué y qué tenía) y borra también su cuenta del portal.
 */
export async function eliminarCliente(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!z.uuid().safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresTexto(formData, CAMPOS_BORRADO_CLIENTE);
  const datos = borradoClienteSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const supabase = await createClient();
  const { error } = await supabase.rpc("borrar_cliente", {
    p_cliente_id: clienteId,
    p_motivo: datos.data.motivo,
  });
  if (error) {
    console.error("Error al eliminar el cliente:", error.message);
    const mensaje = esMigracionPendiente(error)
      ? "Falta aplicar la migración 20261215130000_borrado_clientes.sql en Supabase."
      : error.code === "P0002"
        ? "Este cliente ya no existe; puede que otra persona del equipo lo haya eliminado."
        : error.code === "42501"
          ? "Solo el equipo puede eliminar clientes."
          : "No pudimos eliminar el cliente. Inténtalo de nuevo.";
    return { ok: false, mensaje, valores };
  }

  await borrarArchivosDelCliente(supabase, clienteId);

  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  redirect("/admin/clientes/borrados?eliminado=1");
}
