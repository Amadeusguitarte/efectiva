import { z } from "zod";

import { TIPOS_CON_RECURSOS } from "@/lib/documentos/catalogo";
import {
  CLASES_RECURSO,
  MAXIMO_BYTES_GUIA,
  MAXIMO_CARACTERES_PASO,
  MAXIMO_PASOS_GUIA,
  RECURSO_MAX_BYTES,
  clasesDisponibles,
  esRutaRecursoValida,
  tipoMimeRecurso,
} from "@/lib/documentos/recursos";

import "./comunes";

/** Validaciones de Configuración → Formatos y guías (solo administradores). */

const tipoRecurso = z.enum(TIPOS_CON_RECURSOS as [string, ...string[]], {
  error: "Este documento no tiene formatos ni guías.",
});
const claseRecurso = z.enum(CLASES_RECURSO, { error: "Elige el formato o el ejemplo." });

/** El documento debe tener ese formato o ese ejemplo en el catálogo. */
function claseDelTipo(datos: { tipo: string; clase: string }) {
  return (clasesDisponibles(datos.tipo) as string[]).includes(datos.clase);
}
const MENSAJE_CLASE = { message: "Este documento no tiene esa opción.", path: ["clase"] };

export const CAMPOS_FORMULARIO_GUIA = ["tipo", "enlace", "guia"] as const;

/** Enlace y guía del documento. Vacíos = volver al texto de la aplicación. */
export const guiaRecursoSchema = z.object({
  tipo: tipoRecurso,
  enlace: z
    .string()
    .trim()
    .max(300, "Máximo 300 caracteres.")
    .transform((valor) => valor || null)
    .pipe(
      z
        .url({
          protocol: /^https$/,
          hostname: z.regexes.domain,
          error: "Escribe la dirección completa, empezando por https://",
        })
        .nullable(),
    ),
  guia: z
    .string()
    .transform((valor) =>
      valor
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((paso) => paso.trim())
        .filter(Boolean),
    )
    .refine((pasos) => pasos.length <= MAXIMO_PASOS_GUIA, `Máximo ${MAXIMO_PASOS_GUIA} pasos.`)
    .refine(
      (pasos) => pasos.every((paso) => paso.length <= MAXIMO_CARACTERES_PASO),
      `Cada paso puede tener máximo ${MAXIMO_CARACTERES_PASO} caracteres.`,
    )
    .refine(
      (pasos) => new TextEncoder().encode(JSON.stringify(pasos)).length <= MAXIMO_BYTES_GUIA,
      "La guía es demasiado larga. Acorta algunos pasos.",
    )
    .transform((pasos) => (pasos.length ? pasos : null)),
});

export type GuiaRecursoValidada = z.infer<typeof guiaRecursoSchema>;

/** Archivo que el equipo va a subir como formato o ejemplo. */
export const subidaRecursoSchema = z
  .object({
    tipo: tipoRecurso,
    clase: claseRecurso,
    nombre: z.string().trim().min(1, "El archivo no tiene nombre.").max(200),
    tipoMime: z.string().max(200),
    tamano: z
      .number()
      .int()
      .positive("El archivo está vacío.")
      .max(RECURSO_MAX_BYTES, "El archivo supera el máximo de 10 MB."),
  })
  .refine(claseDelTipo, MENSAJE_CLASE)
  .transform((datos, ctx) => {
    const tipoMime = tipoMimeRecurso(datos.nombre, datos.tipoMime);
    if (!tipoMime) {
      ctx.addIssue({
        code: "custom",
        path: ["tipoMime"],
        message: "Sube un PDF, un Word, un Excel o una imagen JPG o PNG.",
      });
      return z.NEVER;
    }
    return { ...datos, tipoMime };
  });

/** Confirmación de la subida: la ruta la decidió el servidor al prepararla. */
export const confirmacionRecursoSchema = z
  .object({
    tipo: tipoRecurso,
    clase: claseRecurso,
    ruta: z.string().max(300),
    nombre: z.string().trim().min(1).max(200),
  })
  .refine(claseDelTipo, MENSAJE_CLASE)
  .refine((datos) => esRutaRecursoValida(datos.ruta, datos.tipo, datos.clase), {
    message: "No reconocemos el archivo subido.",
    path: ["ruta"],
  });

/** Volver al borrador de la aplicación (borra el archivo propio del equipo). */
export const restablecerRecursoSchema = z
  .object({ tipo: tipoRecurso, clase: claseRecurso })
  .refine(claseDelTipo, MENSAJE_CLASE);
