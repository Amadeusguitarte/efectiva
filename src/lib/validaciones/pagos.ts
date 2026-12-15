import { z } from "zod";

import {
  CONCEPTOS_CUOTA,
  ESTADOS_PLAN,
  MEDIOS_PAGO,
  TIPOS_MOVIMIENTO,
} from "@/lib/pagos/catalogos";
import { esFechaIso } from "@/lib/pagos/fechas";

import "./comunes";

/** Tope de cualquier importe del módulo (las columnas son numeric(15, 2)). */
export const MAXIMO_PESOS_PAGOS = 999_999_999_999;
/** Cuotas que puede tener la programación de un plan. */
export const MAXIMO_CUOTAS = 300;

const soloDigitos = (texto: string) => texto.replace(/\D/g, "");

/** Importe escrito con separadores ("1.250.000" o "$ 1.250.000"): se guardan solo los dígitos. */
const pesosTexto = (mensajeVacio: string) =>
  z
    .string(mensajeVacio)
    .transform(soloDigitos)
    .refine((digitos) => digitos !== "", mensajeVacio)
    .transform(Number)
    .pipe(z.number().max(MAXIMO_PESOS_PAGOS, "El valor es demasiado grande."));

/** Importe opcional: vacío = null. */
const pesosOpcional = z
  .string()
  .optional()
  .transform((texto) => soloDigitos(texto ?? ""))
  .transform((digitos) => (digitos === "" ? null : Number(digitos)))
  .pipe(z.number().max(MAXIMO_PESOS_PAGOS, "El valor es demasiado grande.").nullable());

const fecha = (mensaje = "Escribe una fecha válida.") =>
  z.string(mensaje).trim().refine(esFechaIso, mensaje);

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .optional()
    .nullable()
    .transform((valor) => valor || null);

const entero = (minimo: number, maximo: number, mensaje: string) =>
  z
    .string(mensaje)
    .trim()
    .regex(/^\d+$/, mensaje)
    .transform(Number)
    .pipe(
      z.number().int(mensaje).min(minimo, `Mínimo ${minimo}.`).max(maximo, `Máximo ${maximo}.`),
    );

// ---------------------------------------------------------------------------
// Plan de pagos
// ---------------------------------------------------------------------------

export const CAMPOS_PLAN = [
  "fecha_ingreso",
  "valor_contrato",
  "cuota_inicial",
  "numero_cuotas",
  "valor_cuota",
  "valor_ultima_cuota",
  "primer_vencimiento",
  "dia_pago",
  "estado",
  "notas",
  "regenerar",
] as const;

export const planSchema = z
  .object({
    fecha_ingreso: fecha("Escribe la fecha de ingreso."),
    valor_contrato: pesosTexto("Escribe el valor del contrato."),
    cuota_inicial: pesosOpcional.transform((valor) => valor ?? 0),
    numero_cuotas: entero(1, 120, "Escribe el número de cuotas."),
    valor_cuota: pesosTexto("Escribe el valor de la cuota.").pipe(
      z.number().min(1, "La cuota debe ser mayor que cero."),
    ),
    valor_ultima_cuota: pesosOpcional.pipe(
      z.number().min(1, "La última cuota debe ser mayor que cero.").nullable(),
    ),
    primer_vencimiento: fecha("Escribe la fecha de la primera cuota."),
    dia_pago: entero(1, 31, "Escribe un día del mes entre 1 y 31."),
    estado: z.enum(ESTADOS_PLAN, "Selecciona un estado válido."),
    notas: textoOpcional(2000),
    /** Casilla «Volver a generar las cuotas». */
    regenerar: z
      .string()
      .optional()
      .transform((valor) => valor === "on" || valor === "true"),
  })
  .superRefine((plan, ctx) => {
    if (plan.primer_vencimiento < plan.fecha_ingreso) {
      ctx.addIssue({
        code: "custom",
        path: ["primer_vencimiento"],
        message: "La primera cuota no puede vencer antes de la fecha de ingreso.",
      });
    }
  });

export type PlanFormulario = z.infer<typeof planSchema>;

// ---------------------------------------------------------------------------
// Programación (cuotas editables)
// ---------------------------------------------------------------------------

export const cuotaSchema = z.object({
  orden: z.number().int().min(0).max(500),
  etiqueta: z
    .string("Escribe la cuota.")
    .trim()
    .min(1, "Escribe la cuota.")
    .max(40, "Máximo 40 caracteres."),
  vencimiento: fecha("Escribe la fecha de vencimiento."),
  valor: z
    .number("Escribe el valor.")
    .min(1, "El valor debe ser mayor que cero.")
    .max(MAXIMO_PESOS_PAGOS, "El valor es demasiado grande."),
  concepto: z.enum(CONCEPTOS_CUOTA, "Selecciona el concepto."),
  nota: textoOpcional(500),
});

export const cuotasSchema = z
  .array(cuotaSchema)
  .min(1, "El plan debe tener al menos una cuota.")
  .max(MAXIMO_CUOTAS, `Máximo ${MAXIMO_CUOTAS} cuotas.`)
  .superRefine((cuotas, ctx) => {
    const vistos = new Set<number>();
    cuotas.forEach((cuota, indice) => {
      if (vistos.has(cuota.orden)) {
        ctx.addIssue({
          code: "custom",
          path: [indice, "orden"],
          message: "Hay dos cuotas con el mismo orden.",
        });
      }
      vistos.add(cuota.orden);
    });
  });

export type CuotaFormulario = z.infer<typeof cuotaSchema>;

// ---------------------------------------------------------------------------
// Pagos recibidos
// ---------------------------------------------------------------------------

export const CAMPOS_PAGO = [
  "fecha",
  "valor",
  "medio",
  "referencia",
  "nota",
  "soporte_ruta",
  "soporte_nombre",
] as const;

export const pagoSchema = z.object({
  fecha: fecha("Escribe la fecha del pago."),
  valor: pesosTexto("Escribe el valor pagado.").pipe(
    z.number().min(1, "El valor debe ser mayor que cero."),
  ),
  medio: z.enum(MEDIOS_PAGO, "Selecciona el medio de pago."),
  referencia: textoOpcional(120),
  nota: textoOpcional(500),
  soporte_ruta: textoOpcional(300),
  soporte_nombre: textoOpcional(200),
});

// ---------------------------------------------------------------------------
// Flujo de caja
// ---------------------------------------------------------------------------

export const CAMPOS_MOVIMIENTO = [
  "fecha",
  "tipo",
  "concepto",
  "categoria",
  "valor",
  "nota",
  "comprobante_ruta",
  "comprobante_nombre",
] as const;

export const movimientoSchema = z.object({
  fecha: fecha("Escribe la fecha del movimiento."),
  tipo: z.enum(TIPOS_MOVIMIENTO, "Indica si es un ingreso o un gasto."),
  concepto: z
    .string("Escribe el concepto.")
    .trim()
    .min(1, "Escribe el concepto.")
    .max(200, "Máximo 200 caracteres."),
  categoria: z
    .string()
    .trim()
    .max(60, "Máximo 60 caracteres.")
    .optional()
    .transform((valor) => valor || "Otro"),
  valor: pesosTexto("Escribe el valor.").pipe(
    z.number().min(1, "El valor debe ser mayor que cero."),
  ),
  nota: textoOpcional(500),
  comprobante_ruta: textoOpcional(300),
  comprobante_nombre: textoOpcional(200),
});

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

export const CAMPOS_AJUSTES = ["medios_pago", "dias_aviso"] as const;

export const ajustesPagosSchema = z.object({
  medios_pago: textoOpcional(4000),
  dias_aviso: entero(0, 60, "Escribe un número de días entre 0 y 60."),
});

// ---------------------------------------------------------------------------
// Soportes (bucket privado «soportes-pago»)
// ---------------------------------------------------------------------------

export const BUCKET_SOPORTES = "soportes-pago";
export const SOPORTE_MAX_BYTES = 10 * 1024 * 1024;

/** Tipos admitidos y su extensión (los mismos del bucket). */
export const TIPOS_SOPORTE = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
} as const;

export type TipoSoporte = keyof typeof TIPOS_SOPORTE;

export const esTipoSoporte = (tipo: string): tipo is TipoSoporte =>
  Object.prototype.hasOwnProperty.call(TIPOS_SOPORTE, tipo);

/** Carpeta del soporte: la del cliente para sus pagos, «caja» para el flujo de caja. */
export const carpetaSoporte = (destino: { clienteId: string } | "caja") =>
  destino === "caja" ? "caja" : destino.clienteId;

/** Ruta generada por el servidor: «<carpeta>/<marca de tiempo>-<aleatorio>.<ext>». */
export function esRutaSoporteValida(ruta: string, carpeta: string): boolean {
  const prefijo = `${carpeta}/`;
  return (
    ruta.startsWith(prefijo) &&
    /^\d{10,16}-[a-z0-9]{6,32}\.(pdf|jpg|png|webp|heic|heif)$/.test(ruta.slice(prefijo.length))
  );
}

/** Nombre original del archivo, sin rutas ni caracteres de control, para mostrarlo. */
export function nombreArchivoSeguro(nombre: string): string {
  const base = nombre.split(/[\\/]/).pop() ?? "";
  const limpio = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return limpio.slice(0, 200) || "soporte";
}
