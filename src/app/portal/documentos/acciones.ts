"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { siteConfig } from "@/config/site";
import { requerirCliente } from "@/lib/auth/sesion";
import {
  confirmarCarga,
  eliminarArchivo,
  prepararCarga,
  type ResultadoOperacion,
  type ResultadoPreparacion,
} from "@/lib/documentos/carga-servidor";
import { createClient } from "@/lib/supabase/server";

/**
 * Carga de documentos desde el portal. Cada acción valida la sesión de cliente y que haya aceptado
 * la política de tratamiento de datos (Ley 1581): sin autorización no se recibe ningún documento.
 * RLS limita todo a los documentos propios y no aprobados.
 */

const SIN_CONSENTIMIENTO =
  "Antes de cargar documentos debes aceptar la política de tratamiento de datos en «Mi proceso».";

async function sesionConConsentimiento() {
  const usuario = await requerirCliente();
  const supabase = await createClient();
  const { data } = await supabase
    .from("consentimientos")
    .select("id")
    .eq("perfil_id", usuario.id)
    .eq("tipo", "tratamiento_datos")
    .eq("version", siteConfig.legal.politicaDatosVersion)
    .maybeSingle();
  return { supabase, autorizado: Boolean(data) };
}

function refrescarPortal() {
  revalidatePath("/portal/documentos");
  revalidatePath("/portal");
}

export async function prepararCargaCliente(
  documentoId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoPreparacion> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };
  return prepararCarga(supabase, documentoId, archivo);
}

export async function confirmarCargaCliente(
  documentoId: string,
  cargaId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoOperacion> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };
  const resultado = await confirmarCarga(supabase, documentoId, cargaId, archivo);
  if (resultado.ok) refrescarPortal();
  return resultado;
}

export async function eliminarArchivoCliente(archivoId: string): Promise<ResultadoOperacion> {
  await requerirCliente();
  if (!z.uuid().safeParse(archivoId).success) return { ok: false, mensaje: "Archivo no válido." };
  const supabase = await createClient();
  const resultado = await eliminarArchivo(supabase, archivoId);
  if (resultado.ok) refrescarPortal();
  return resultado;
}
