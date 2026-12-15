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
