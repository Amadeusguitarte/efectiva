import { z } from "zod";

import { TAMANO_MAXIMO_ARCHIVO, TIPOS_ARCHIVO } from "@/lib/documentos/archivos";
import { TIPOS_DOCUMENTO } from "@/lib/documentos/catalogo";

/** Validaciones de los documentos requeridos del cliente. */

const textoOpcional = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensaje)
    .transform((valor) => valor || null);

/** El equipo pide un documento a mano. */
export const nuevoDocumentoSchema = z.object({
  tipo: z.enum(TIPOS_DOCUMENTO, { error: "Elige el tipo de documento." }),
  nombre: z
    .string()
    .trim()
    .min(2, "Escribe el nombre del documento.")
    .max(160, "Máximo 160 caracteres."),
  referencia: textoOpcional(160, "Máximo 160 caracteres."),
  instrucciones: textoOpcional(2000, "Máximo 2000 caracteres."),
  obligatorio: z.boolean(),
});

export const rechazoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, "Explica al cliente qué debe corregir.")
    .max(500, "Máximo 500 caracteres."),
});

/** Observación del equipo que el cliente ve en su tarjeta (vacía = quitarla). */
export const observacionSchema = z.object({
  observacion: z
    .string()
    .trim()
    .max(1000, "Máximo 1000 caracteres.")
    .transform((valor) => valor || null),
});

// ---------------------------------------------------------------------------
// Respuestas del cliente (documentos con preguntas)
// ---------------------------------------------------------------------------

const siNo = z.enum(["si", "no"], { error: "Elige «Sí» o «No»." }).transform((v) => v === "si");

/** Convierte «450.000», «$ 450 000» o «450000» en 450000. */
export function leerValorEnPesos(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? Math.round(valor) : null;
  if (typeof valor !== "string") return null;
  const digitos = valor.replace(/[^0-9]/g, "");
  return digitos ? Number(digitos) : null;
}

export const respuestasProcesosSchema = z.object({ tiene: siNo });

export const respuestasSociedadSchema = z.object({
  actual: siNo,
  anterior: siNo,
});

export const obligacionAlimentariaSchema = z.object({
  beneficiario: z
    .string()
    .trim()
    .min(2, "Escribe el nombre de quien recibe la cuota.")
    .max(120, "Máximo 120 caracteres."),
  relacion: z
    .string()
    .trim()
    .min(2, "Escribe la relación, por ejemplo «hija» o «madre».")
    .max(60, "Máximo 60 caracteres."),
  valor_mensual: z
    .unknown()
    .transform(leerValorEnPesos)
    .pipe(
      z
        .number({ error: "Escribe el valor mensual en pesos." })
        .int()
        .min(1, "Escribe el valor mensual en pesos.")
        .max(1_000_000_000, "Revisa el valor."),
    ),
  observaciones: z.string().trim().max(500, "Máximo 500 caracteres.").default(""),
});

export const respuestasAlimentosSchema = z.discriminatedUnion("tiene", [
  z.object({ tiene: z.literal(false) }),
  z.object({
    tiene: z.literal(true),
    obligaciones: z
      .array(obligacionAlimentariaSchema)
      .min(1, "Agrega al menos una obligación.")
      .max(10, "Máximo 10 obligaciones."),
  }),
]);

/** Relato del cliente para la redacción con IA (la base exige entre 30 y 8000 caracteres). */
export const relatoInformeSchema = z.object({
  relato: z
    .string()
    .trim()
    .min(30, "Cuéntanos un poco más: escribe al menos unas tres líneas.")
    .max(8000, "Máximo 8000 caracteres."),
});

/** Texto final del informe que el cliente aprueba. */
export const aprobacionInformeSchema = z.object({
  redaccionId: z.uuid(),
  texto: z.string().trim().min(50, "El texto es muy corto.").max(20000, "Máximo 20000 caracteres."),
  confirmo: z.literal(true, {
    error: "Marca la casilla para confirmar que la información es verdadera.",
  }),
});

/** Lo que el navegador declara del archivo antes de subirlo (se vuelve a validar al confirmar). */
export const archivoPorCargarSchema = z.object({
  documentoId: z.uuid(),
  nombre: z.string().min(1).max(500),
  tipo: z.string().max(100),
  tamano: z.number().int().positive().max(TAMANO_MAXIMO_ARCHIVO),
});

export const confirmacionCargaSchema = z.object({
  documentoId: z.uuid(),
  cargaId: z.uuid(),
  nombre: z.string().min(1).max(500),
  tipo: z.enum(TIPOS_ARCHIVO),
  tamano: z.number().int().positive().max(TAMANO_MAXIMO_ARCHIVO),
});
