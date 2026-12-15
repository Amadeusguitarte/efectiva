"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { erroresDeValidacion, valoresTexto, type EstadoAccion } from "@/lib/acciones";
import { requerirAdmin } from "@/lib/auth/sesion";
import { BUCKET_DOCUMENTOS_CLIENTES } from "@/lib/documentos/archivos";
import {
  confirmarCarga,
  eliminarArchivo,
  prepararCarga,
  type ResultadoOperacion,
  type ResultadoPreparacion,
} from "@/lib/documentos/carga-servidor";
import { documentosDesdeMatriz, planSincronizacion } from "@/lib/documentos/requisitos";
import { createClient } from "@/lib/supabase/server";
import { nuevoDocumentoSchema, rechazoSchema } from "@/lib/validaciones/documentos";

/** Gestión de los documentos requeridos por parte del equipo (rol admin en cada acción). */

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

/** Crea o actualiza la lista automática a partir de la matriz de diagnóstico, sin duplicar. */
export async function generarDocumentosDesdeMatriz(clienteId: string): Promise<ResultadoOperacion> {
  const usuario = await requerirAdmin();
  if (!esUuid(clienteId)) return { ok: false, mensaje: "Cliente no válido." };

  const supabase = await createClient();
  const { data: diagnostico, error: errorMatriz } = await supabase
    .from("diagnosticos")
    .select(
      "ocupacion, bienes, observaciones_juridicas, situacion_urgencia, obligaciones(orden, acreedor, concepto, tipo_garantia)",
    )
    .eq("cliente_id", clienteId)
    .maybeSingle();
  if (errorMatriz) {
    console.error("Error al leer la matriz para documentos:", errorMatriz.message);
    return { ok: false, mensaje: "No pudimos leer la matriz de diagnóstico." };
  }
  if (!diagnostico) {
    return {
      ok: false,
      mensaje: "Guarda primero la matriz de diagnóstico del cliente: de ahí sale la lista.",
    };
  }

  const sugeridos = documentosDesdeMatriz({
    ocupacion: diagnostico.ocupacion,
    bienes: diagnostico.bienes,
    observacionesJuridicas: diagnostico.observaciones_juridicas,
    situacionUrgencia: diagnostico.situacion_urgencia,
    obligaciones: [...diagnostico.obligaciones]
      .sort((a, b) => a.orden - b.orden)
      .map((o) => ({ acreedor: o.acreedor, concepto: o.concepto, tipoGarantia: o.tipo_garantia })),
  });

  const { data: existentes, error: errorLista } = await supabase
    .from("documentos_requeridos")
    .select("id, tipo, referencia, origen, estado, documentos_archivos(count)")
    .eq("cliente_id", clienteId);
  if (errorLista) {
    console.error("Error al leer los documentos del cliente:", errorLista.message);
    return { ok: false, mensaje: "No pudimos leer la lista actual de documentos." };
  }

  const plan = planSincronizacion(
    existentes.map((r) => ({
      id: r.id,
      tipo: r.tipo,
      referencia: r.referencia,
      origen: r.origen === "automatico" ? "automatico" : "equipo",
      estado: r.estado,
      archivos: r.documentos_archivos[0]?.count ?? 0,
    })),
    sugeridos,
  );

  if (plan.insertar.length) {
    const { error } = await supabase.from("documentos_requeridos").insert(
      plan.insertar.map((r) => ({
        cliente_id: clienteId,
        tipo: r.tipo,
        nombre: r.nombre,
        referencia: r.referencia,
        instrucciones: r.instrucciones,
        obligatorio: r.obligatorio,
        orden: r.orden,
        origen: "automatico",
        creado_por: usuario.id,
      })),
    );
    if (error) {
      console.error("Error al crear los documentos automáticos:", error.message);
      return { ok: false, mensaje: "No pudimos actualizar la lista. Inténtalo de nuevo." };
    }
  }
  if (plan.quitar.length) {
    const { error } = await supabase
      .from("documentos_requeridos")
      .delete()
      .in("id", plan.quitar)
      .eq("estado", "pendiente");
    if (error) console.error("Error al retirar documentos automáticos:", error.message);
  }

  refrescar(clienteId);
  if (!plan.insertar.length && !plan.quitar.length) {
    return { ok: true, mensaje: "La lista ya estaba al día con la matriz." };
  }
  const partes = [
    plan.insertar.length ? `${plan.insertar.length} agregado(s)` : null,
    plan.quitar.length ? `${plan.quitar.length} retirado(s) que ya no aplican` : null,
  ].filter(Boolean);
  return { ok: true, mensaje: `Lista actualizada: ${partes.join(" y ")}.` };
}

const CAMPOS_NUEVO = ["tipo", "nombre", "referencia", "instrucciones", "obligatorio"] as const;

/** El equipo pide un documento adicional, con sus propias instrucciones. */
export async function pedirDocumento(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const usuario = await requerirAdmin();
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
  await requerirAdmin();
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
  await requerirAdmin();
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
    console.error("Error al rechazar el documento:", error.message);
    return { ok: false, mensaje: "No pudimos rechazar el documento.", valores };
  }
  refrescar(documento.cliente_id);
  return { ok: true, mensaje: "Documento rechazado. El cliente verá el motivo en su portal." };
}

/** Deshace la revisión: vuelve a «por revisar» si tiene archivos, o a «pendiente» si no. */
export async function reabrirDocumento(documentoId: string): Promise<ResultadoOperacion> {
  await requerirAdmin();
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_ENCONTRADO };
  const supabase = await createClient();
  const { data: documento } = await supabase
    .from("documentos_requeridos")
    .select("cliente_id, documentos_archivos(count)")
    .eq("id", documentoId)
    .maybeSingle();
  if (!documento) return { ok: false, mensaje: NO_ENCONTRADO };

  const conArchivos = (documento.documentos_archivos[0]?.count ?? 0) > 0;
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

/** Quita el requisito y borra sus archivos (de la base y de Storage). */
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
  await requerirAdmin();
  const supabase = await createClient();
  return prepararCarga(supabase, documentoId, archivo, { permitirAprobado: true });
}

export async function confirmarCargaEquipo(
  documentoId: string,
  cargaId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoOperacion> {
  await requerirAdmin();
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
