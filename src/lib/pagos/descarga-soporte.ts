import "server-only";

import { NextResponse } from "next/server";

import { requerirAdmin } from "@/lib/auth/sesion";
import { createClient } from "@/lib/supabase/server";
import { BUCKET_SOPORTES } from "@/lib/validaciones/pagos";

const SEGUNDOS_VALIDEZ = 60;

export function noEncontrado() {
  return new NextResponse("Soporte no disponible.", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Abre un soporte del bucket privado «soportes-pago» con una URL firmada de corta duración.
 * Solo el equipo (las políticas de Storage tampoco dejan leerlos a los clientes).
 */
export async function descargarSoporte(
  buscar: () => Promise<{ ruta: string; nombre: string | null } | null>,
) {
  await requerirAdmin();

  const soporte = await buscar();
  if (!soporte) return noEncontrado();

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET_SOPORTES)
    .createSignedUrl(soporte.ruta, SEGUNDOS_VALIDEZ, { download: soporte.nombre ?? true });
  if (error || !data) return noEncontrado();

  const respuesta = NextResponse.redirect(data.signedUrl);
  respuesta.headers.set("Cache-Control", "no-store");
  return respuesta;
}
