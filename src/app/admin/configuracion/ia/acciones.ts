"use server";

import { revalidatePath } from "next/cache";

import { erroresDeValidacion, valoresTexto, type EstadoAccion } from "@/lib/acciones";
import { requerirAdmin } from "@/lib/auth/sesion";
import { BUCKET_CONFIGURACION, MENSAJE_MIGRACION_IA } from "@/lib/datos/propuesta-ia";
import { leerAjustesPropuesta } from "@/lib/propuestas/ia";
import { createClient } from "@/lib/supabase/server";
import {
  CAMPOS_AJUSTES_PROPUESTA,
  FIRMA_MAXIMA_BYTES,
  ajustesPropuestaSchema,
  formatoImagenFirma,
  rutaFirma,
} from "@/lib/validaciones/propuesta-ia";

/**
 * Ajustes de la propuesta con IA (Configuración → IA → Propuestas): el prompt oficial, la
 * redacción automática y la firma escaneada de la abogada para el PDF.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function leerAjustes(supabase: Supabase) {
  const { data, error } = await supabase
    .from("crm_ajustes")
    .select("valor, updated_at")
    .eq("clave", "propuesta")
    .maybeSingle();
  if (error) throw error;
  return data ? leerAjustesPropuesta(data) : null;
}

async function escribirAjustes(
  supabase: Supabase,
  adminId: string,
  valor: { activo: boolean; prompt: string; firma_path: string | null },
) {
  return supabase
    .from("crm_ajustes")
    .update({ valor, actualizado_por: adminId })
    .eq("clave", "propuesta");
}

function revalidar() {
  revalidatePath("/admin/configuracion", "layout");
  revalidatePath("/admin/clientes", "layout");
}

export async function guardarAjustesPropuesta(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();
  const valores = valoresTexto(formData, CAMPOS_AJUSTES_PROPUESTA);
  const datos = ajustesPropuestaSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  if (datos.data.activo && !datos.data.prompt) {
    return {
      ok: false,
      mensaje: "Pega el prompt oficial antes de activar la redacción automática.",
      errores: { prompt: ["Falta el prompt."] },
      valores,
    };
  }

  const supabase = await createClient();
  const actuales = await leerAjustes(supabase);
  if (!actuales) return { ok: false, mensaje: MENSAJE_MIGRACION_IA, valores };

  const { error } = await escribirAjustes(supabase, admin.id, {
    activo: datos.data.activo,
    prompt: datos.data.prompt,
    firma_path: actuales.firmaPath,
  });
  if (error) {
    console.error("Error al guardar los ajustes de la propuesta:", error.message);
    return { ok: false, mensaje: "No pudimos guardar los ajustes.", valores };
  }

  revalidar();
  return { ok: true, mensaje: "Ajustes de la propuesta guardados.", valores };
}

export async function subirFirmaPropuesta(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();
  const archivo = formData.get("firma");
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { ok: false, mensaje: "Elige la imagen de la firma.", errores: { firma: ["Falta."] } };
  }
  if (archivo.size > FIRMA_MAXIMA_BYTES) {
    return {
      ok: false,
      mensaje: "La imagen pesa demasiado.",
      errores: { firma: ["Máximo 800 KB."] },
    };
  }

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const formato = formatoImagenFirma(bytes);
  if (!formato) {
    return {
      ok: false,
      mensaje: "La firma debe ser una imagen PNG o JPG.",
      errores: { firma: ["Formato no admitido."] },
    };
  }

  const supabase = await createClient();
  const actuales = await leerAjustes(supabase);
  if (!actuales) return { ok: false, mensaje: MENSAJE_MIGRACION_IA };

  const ruta = rutaFirma(formato);
  const { error: errorSubida } = await supabase.storage
    .from(BUCKET_CONFIGURACION)
    .upload(ruta, bytes, {
      contentType: formato === "png" ? "image/png" : "image/jpeg",
      upsert: false,
    });
  if (errorSubida) {
    console.error("Error al subir la firma:", errorSubida.message);
    return { ok: false, mensaje: "No pudimos subir la firma. Inténtalo de nuevo." };
  }

  const { error } = await escribirAjustes(supabase, admin.id, {
    activo: actuales.activo,
    prompt: actuales.prompt,
    firma_path: ruta,
  });
  if (error) {
    console.error("Error al registrar la firma:", error.message);
    await supabase.storage.from(BUCKET_CONFIGURACION).remove([ruta]);
    return { ok: false, mensaje: "No pudimos registrar la firma." };
  }
  if (actuales.firmaPath && actuales.firmaPath !== ruta) {
    await supabase.storage.from(BUCKET_CONFIGURACION).remove([actuales.firmaPath]);
  }

  revalidar();
  return { ok: true, mensaje: "Firma guardada. Saldrá en las propuestas que se generen." };
}

export async function quitarFirmaPropuesta(): Promise<EstadoAccion> {
  const admin = await requerirAdmin();
  const supabase = await createClient();
  const actuales = await leerAjustes(supabase);
  if (!actuales) return { ok: false, mensaje: MENSAJE_MIGRACION_IA };
  if (!actuales.firmaPath) return { ok: true, mensaje: "No había firma cargada." };

  const { error } = await escribirAjustes(supabase, admin.id, {
    activo: actuales.activo,
    prompt: actuales.prompt,
    firma_path: null,
  });
  if (error) {
    console.error("Error al quitar la firma:", error.message);
    return { ok: false, mensaje: "No pudimos quitar la firma." };
  }
  await supabase.storage.from(BUCKET_CONFIGURACION).remove([actuales.firmaPath]);

  revalidar();
  return { ok: true, mensaje: "Firma eliminada. El PDF deja el espacio para firmar a mano." };
}
