import { prepararSubidaSoporte } from "@/app/admin/pagos/acciones";
import { createClient } from "@/lib/supabase/client";
import {
  BUCKET_SOPORTES,
  esTipoSoporte,
  nombreArchivoSeguro,
  SOPORTE_MAX_BYTES,
} from "@/lib/validaciones/pagos";

/** Tipos que acepta el selector de archivos de los soportes. */
export const ACEPTA_SOPORTE =
  "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";

/** Problema del archivo elegido (tipo o tamaño), o null si se puede subir. */
export function revisarSoporte(archivo: File): string | null {
  if (!esTipoSoporte(archivo.type)) {
    return "El soporte debe ser un PDF o una imagen (JPG, PNG, WEBP o HEIC).";
  }
  if (archivo.size > SOPORTE_MAX_BYTES) return "El soporte supera el máximo de 10 MB.";
  return null;
}

/**
 * Sube el soporte directo al bucket privado con una URL firmada que autoriza el servidor y
 * devuelve la ruta y el nombre para registrarlo con el pago o el movimiento.
 */
export async function subirSoporte(
  destino: { clienteId: string } | "caja",
  archivo: File,
): Promise<{ ruta: string; nombre: string }> {
  const problema = revisarSoporte(archivo);
  if (problema) throw new Error(problema);

  const preparacion = await prepararSubidaSoporte(destino, {
    tipo: archivo.type,
    tamano: archivo.size,
  });
  if (!preparacion.ok) throw new Error(preparacion.mensaje);

  const { error } = await createClient()
    .storage.from(BUCKET_SOPORTES)
    .uploadToSignedUrl(preparacion.ruta, preparacion.token, archivo, {
      contentType: archivo.type,
    });
  if (error) throw new Error("No pudimos subir el soporte. Inténtalo de nuevo.");

  return { ruta: preparacion.ruta, nombre: nombreArchivoSeguro(archivo.name) };
}
