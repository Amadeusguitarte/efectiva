import { z } from "zod";

import { PROMPT_MAXIMO } from "@/lib/propuestas/ia";

import "./comunes";

export const CAMPOS_AJUSTES_PROPUESTA = ["activo", "prompt"] as const;

export const ajustesPropuestaSchema = z.object({
  activo: z
    .string()
    .optional()
    .transform((valor) => valor === "on"),
  prompt: z
    .string()
    .trim()
    .max(PROMPT_MAXIMO, `Máximo ${PROMPT_MAXIMO.toLocaleString("es-CO")} caracteres.`),
});

/** La firma se sube con una Server Action (límite de 1 MB por petición). */
export const FIRMA_MAXIMA_BYTES = 800 * 1024;

export type FormatoFirma = "png" | "jpg";

/** Reconoce PNG y JPEG por su contenido, no por el nombre ni el tipo que declara el navegador. */
export function formatoImagenFirma(bytes: Uint8Array): FormatoFirma | null {
  if (
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "png";
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }
  return null;
}

/** Ruta de la firma en el bucket privado «configuracion». */
export function rutaFirma(formato: FormatoFirma, marca = Date.now()): string {
  return `firma/${marca}.${formato}`;
}
