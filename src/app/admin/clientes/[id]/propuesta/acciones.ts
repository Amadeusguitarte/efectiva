"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { erroresDeValidacion, valoresTexto, type EstadoAccion } from "@/lib/acciones";
import { requerirAdmin } from "@/lib/auth/sesion";
import { esColumnaPendiente } from "@/lib/datos/diagnostico";
import {
  generarPdfPropuesta,
  obtenerPropuestaCliente,
  redactarPropuestaConIA,
  type ResultadoRedaccionIA,
} from "@/lib/datos/propuesta-ia";
import { esErrorTablaPendiente } from "@/lib/datos/redaccion";
import { esTextoSugerido } from "@/lib/propuestas/contenido";
import { BUCKET_PROPUESTAS, rutaDocumentoPropuesta } from "@/lib/propuestas/documentos";
import { createClient } from "@/lib/supabase/server";
import {
  CAMPOS_FORMULARIO_REDACCION,
  entregaPropuestaSchema,
  redaccionSchema,
} from "@/lib/validaciones/redaccion";

const MENSAJE_ENTREGA_PREDETERMINADO =
  "Tu propuesta está lista. Descárgala, revísala con calma y escríbenos si tienes cualquier duda.";

function revalidarPropuesta(clienteId: string) {
  revalidatePath(`/admin/clientes/${clienteId}`, "layout");
}

/**
 * Guarda la redacción de la propuesta. Un texto igual al sugerido (el de la IA o el automático)
 * se guarda como null, de modo que siga actualizándose solo cuando cambie la matriz; lo que el
 * equipo edita prevalece siempre sobre la IA.
 */
export async function guardarRedaccion(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();
  if (!z.uuid().safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresTexto(formData, CAMPOS_FORMULARIO_REDACCION);
  const datos = redaccionSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const propuesta = await obtenerPropuestaCliente(clienteId);
  if (!propuesta) return { ok: false, mensaje: "Cliente no encontrado.", valores };

  const sugeridos = propuesta.porTratamiento[datos.data.tratamiento].sugeridos;
  const propio = (texto: string | null, sugerido: string) =>
    esTextoSugerido(texto, sugerido) ? null : texto;

  const fila = {
    cliente_id: clienteId,
    tratamiento: datos.data.tratamiento,
    situacion_economica: propio(datos.data.situacion_economica, sugeridos.situacionEconomica),
    situacion_legal: propio(datos.data.situacion_legal, sugeridos.situacionLegal),
    recomendacion: propio(datos.data.recomendacion, sugeridos.recomendacion),
    honorarios: propio(datos.data.honorarios, sugeridos.honorarios),
    actualizado_por: admin.id,
  };

  const supabase = await createClient();
  let { error } = await supabase.from("propuesta_redacciones").upsert(
    {
      ...fila,
      analisis_acreencias: propio(datos.data.analisis_acreencias, sugeridos.analisisAcreencias),
      equipo_actualizado_at: new Date().toISOString(),
    },
    { onConflict: "cliente_id" },
  );
  // Sin la migración de la propuesta con IA se guarda lo que admite el esquema anterior.
  if (error && esColumnaPendiente(error)) {
    ({ error } = await supabase
      .from("propuesta_redacciones")
      .upsert(fila, { onConflict: "cliente_id" }));
  }

  if (error) {
    if (esErrorTablaPendiente(error)) {
      return {
        ok: false,
        mensaje:
          "Falta aplicar la migración 20260923120000_redaccion_propuesta.sql en Supabase. Mientras tanto el PDF se genera con el texto sugerido.",
        valores,
      };
    }
    console.error("Error al guardar la redacción:", error.message);
    return { ok: false, mensaje: "No pudimos guardar la redacción. Inténtalo de nuevo.", valores };
  }

  revalidarPropuesta(clienteId);
  return { ok: true, mensaje: "Redacción guardada. Ya puedes generar el PDF.", valores };
}

/**
 * Pide a la IA que redacte la propuesta con el prompt oficial. La página la llama sola cuando los
 * datos cambiaron (si la redacción automática está activa) y con `forzar` desde el botón
 * «Redactar de nuevo con IA».
 */
export async function redactarConIa(
  clienteId: string,
  forzar: boolean,
): Promise<ResultadoRedaccionIA> {
  await requerirAdmin();
  if (!z.uuid().safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const resultado = await redactarPropuestaConIA(clienteId, { forzar: forzar === true });
  revalidarPropuesta(clienteId);
  return resultado;
}

/**
 * Entrega la propuesta en un clic: genera el PDF final (con la firma), lo guarda como documento
 * de la propuesta, la marca como finalizada y la deja disponible en el portal del cliente.
 */
export async function entregarPropuesta(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!z.uuid().safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresTexto(formData, ["mensaje_cliente"]);
  const datos = entregaPropuestaSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const propuesta = await obtenerPropuestaCliente(clienteId);
  if (!propuesta) return { ok: false, mensaje: "Cliente no encontrado.", valores };
  if (propuesta.estadoIA.tipo === "redactando" || propuesta.estadoIA.tipo === "pendiente") {
    return {
      ok: false,
      mensaje: "Espera a que la IA termine de redactar la propuesta antes de entregarla.",
      valores,
    };
  }

  const generado = await generarPdfPropuesta(clienteId);
  if (!generado.ok) return { ok: false, mensaje: generado.mensaje, valores };
  if (!generado.propuestaId) {
    return { ok: false, mensaje: "El cliente no tiene una propuesta registrada.", valores };
  }

  const supabase = await createClient();
  const { data: actual, error: errorLectura } = await supabase
    .from("propuestas")
    .select("id, cliente_id, documento_path")
    .eq("id", generado.propuestaId)
    .single();
  if (errorLectura || actual.cliente_id !== clienteId) {
    return { ok: false, mensaje: "No encontramos la propuesta.", valores };
  }

  const ruta = rutaDocumentoPropuesta(clienteId, actual.id, `${Date.now()}.pdf`);
  const { error: errorSubida } = await supabase.storage
    .from(BUCKET_PROPUESTAS)
    .upload(ruta, generado.pdf, { contentType: "application/pdf", upsert: false });
  if (errorSubida) {
    console.error("Error al guardar el PDF de la propuesta:", errorSubida.message);
    return { ok: false, mensaje: "No pudimos guardar el PDF. Inténtalo de nuevo.", valores };
  }

  const { error } = await supabase
    .from("propuestas")
    .update({
      documento_path: ruta,
      estado: "finalizada",
      mensaje_cliente: datos.data.mensaje_cliente ?? MENSAJE_ENTREGA_PREDETERMINADO,
    })
    .eq("id", actual.id);

  if (error) {
    console.error("Error al entregar la propuesta:", error.message);
    await supabase.storage.from(BUCKET_PROPUESTAS).remove([ruta]);
    return { ok: false, mensaje: "No pudimos entregar la propuesta. Inténtalo de nuevo.", valores };
  }

  // El documento anterior deja de ser necesario.
  if (actual.documento_path && actual.documento_path !== ruta) {
    await supabase.storage.from(BUCKET_PROPUESTAS).remove([actual.documento_path]);
  }

  revalidarPropuesta(clienteId);
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  return {
    ok: true,
    mensaje: "Propuesta entregada. El cliente ya puede descargarla en su portal.",
  };
}
