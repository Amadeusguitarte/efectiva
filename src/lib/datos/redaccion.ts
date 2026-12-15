import "server-only";

import { requerirAdmin } from "@/lib/auth/sesion";
import { esColumnaPendiente } from "@/lib/datos/diagnostico";
import type { RedaccionPropuesta } from "@/lib/propuestas/contenido";
import { leerRedaccionIA, type RedaccionIA } from "@/lib/propuestas/ia";
import { createClient } from "@/lib/supabase/server";

/** La tabla aún no existe: falta aplicar la migración `20260923120000_redaccion_propuesta.sql`. */
export function esErrorTablaPendiente(error: { code?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205";
}

export const ESTADOS_IA = ["redactando", "lista", "error"] as const;
export type EstadoIA = (typeof ESTADOS_IA)[number];

/** Último intento de redacción con IA guardado para el cliente. */
export type IntentoIA = {
  estado: EstadoIA | null;
  /** Huella de los datos del último intento (terminado o no). */
  huella: string | null;
  redaccion: RedaccionIA | null;
  proveedor: string | null;
  modelo: string | null;
  error: string | null;
  solicitadaAt: string | null;
  redactadaAt: string | null;
};

const SIN_INTENTO: IntentoIA = {
  estado: null,
  huella: null,
  redaccion: null,
  proveedor: null,
  modelo: null,
  error: null,
  solicitadaAt: null,
  redactadaAt: null,
};

const esEstadoIA = (valor: unknown): valor is EstadoIA =>
  typeof valor === "string" && (ESTADOS_IA as readonly string[]).includes(valor);

/**
 * Redacción guardada para la propuesta de un cliente (textos del equipo y último borrador de la
 * IA), o null si todavía no hay fila. Si falta la migración de la IA, lee las columnas de siempre.
 */
export async function obtenerRedaccionPropuesta(clienteId: string) {
  await requerirAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("propuesta_redacciones")
    .select(
      `tratamiento, situacion_economica, analisis_acreencias, situacion_legal, recomendacion,
       honorarios, updated_at, equipo_actualizado_at, ia_estado, ia_huella, ia_textos,
       ia_proveedor, ia_modelo, ia_error, ia_solicitada_at, ia_redactada_at,
       autor:perfiles!propuesta_redacciones_actualizado_por_fkey(nombre_completo, email)`,
    )
    .eq("cliente_id", clienteId)
    .maybeSingle();

  if (error) {
    if (esColumnaPendiente(error)) return obtenerRedaccionSinIA(clienteId);
    if (esErrorTablaPendiente(error)) {
      console.warn("Falta aplicar la migración de propuesta_redacciones; se usa el borrador.");
      return null;
    }
    throw error;
  }
  if (!data) return null;

  const redaccion: RedaccionPropuesta = {
    tratamiento: data.tratamiento,
    situacionEconomica: data.situacion_economica,
    analisisAcreencias: data.analisis_acreencias,
    situacionLegal: data.situacion_legal,
    recomendacion: data.recomendacion,
    honorarios: data.honorarios,
  };

  return {
    redaccion,
    /** Cambia con cada escritura, también de la IA: sirve de versión del formulario. */
    versionAt: data.updated_at,
    /** Último guardado del equipo (null si solo ha escrito la IA). */
    actualizadoAt: data.equipo_actualizado_at,
    actualizadoPor: data.equipo_actualizado_at ? data.autor : null,
    columnasIA: true,
    ia: {
      estado: esEstadoIA(data.ia_estado) ? data.ia_estado : null,
      huella: data.ia_huella,
      redaccion: leerRedaccionIA(data.ia_textos),
      proveedor: data.ia_proveedor,
      modelo: data.ia_modelo,
      error: data.ia_error,
      solicitadaAt: data.ia_solicitada_at,
      redactadaAt: data.ia_redactada_at,
    } satisfies IntentoIA,
  };
}

/** Lectura previa a la migración `20261215100000_propuesta_ia.sql`. */
async function obtenerRedaccionSinIA(clienteId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("propuesta_redacciones")
    .select(
      `tratamiento, situacion_economica, situacion_legal, recomendacion, honorarios, updated_at,
       autor:perfiles!propuesta_redacciones_actualizado_por_fkey(nombre_completo, email)`,
    )
    .eq("cliente_id", clienteId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  console.warn("Falta aplicar la migración 20261215100000_propuesta_ia.sql.");
  return {
    redaccion: {
      tratamiento: data.tratamiento,
      situacionEconomica: data.situacion_economica,
      analisisAcreencias: null,
      situacionLegal: data.situacion_legal,
      recomendacion: data.recomendacion,
      honorarios: data.honorarios,
    } satisfies RedaccionPropuesta,
    versionAt: data.updated_at,
    actualizadoAt: data.updated_at as string | null,
    actualizadoPor: data.autor,
    columnasIA: false,
    ia: SIN_INTENTO,
  };
}

export type RedaccionCliente = NonNullable<Awaited<ReturnType<typeof obtenerRedaccionPropuesta>>>;
