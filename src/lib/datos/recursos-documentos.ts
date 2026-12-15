import "server-only";

import { requerirUsuario } from "@/lib/auth/sesion";
import type { ClaseRecurso, RecursoDocumento } from "@/lib/documentos/recursos";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export type { RecursoDocumento };

/** La tabla aún no existe: falta aplicar la migración `20261216110000_asistente_documental.sql`. */
function esTablaPendiente(error: { code?: string } | null): boolean {
  return ["42P01", "PGRST205"].includes(error?.code ?? "");
}

function leerGuia(valor: Json | null): string[] | null {
  if (!Array.isArray(valor)) return null;
  const pasos = valor.filter((paso): paso is string => typeof paso === "string" && paso !== "");
  return pasos.length ? pasos : null;
}

/**
 * Ajustes del equipo por tipo de documento (enlace, guía y nombres de los archivos propios).
 * Lo puede leer cualquier sesión: el portal los muestra al cliente. Los tipos sin fila usan los
 * borradores de la aplicación (`recursosVisibles` los combina).
 */
export async function listarRecursosDocumentos(): Promise<Record<string, RecursoDocumento>> {
  await requerirUsuario();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("documentos_recursos")
    .select("tipo, enlace, guia, formato_nombre, ejemplo_nombre, updated_at");
  if (error) {
    if (!esTablaPendiente(error)) {
      console.error("Error al leer los formatos y guías:", error.message);
    }
    return {};
  }

  return Object.fromEntries(
    (data ?? []).map((fila) => [
      fila.tipo,
      {
        tipo: fila.tipo,
        enlace: fila.enlace,
        guia: leerGuia(fila.guia),
        formatoNombre: fila.formato_nombre,
        ejemploNombre: fila.ejemplo_nombre,
        actualizadoAt: fila.updated_at,
      } satisfies RecursoDocumento,
    ]),
  );
}

/**
 * Ruta interna y nombre del archivo propio del equipo para el formato o el ejemplo de un tipo,
 * o null si usa el borrador. Solo para la ruta de descarga: nunca la pases a la interfaz.
 */
export async function rutaRecursoPersonalizado(
  tipo: string,
  clase: ClaseRecurso,
): Promise<{ ruta: string; nombre: string } | null> {
  await requerirUsuario();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("documentos_recursos")
    .select("formato_ruta, formato_nombre, ejemplo_ruta, ejemplo_nombre")
    .eq("tipo", tipo)
    .maybeSingle();
  if (error) {
    if (!esTablaPendiente(error)) {
      console.error("Error al leer el formato del documento:", error.message);
    }
    return null;
  }

  const ruta = clase === "formato" ? data?.formato_ruta : data?.ejemplo_ruta;
  const nombre = clase === "formato" ? data?.formato_nombre : data?.ejemplo_nombre;
  return ruta ? { ruta, nombre: nombre || ruta.split("/").pop() || "archivo" } : null;
}
