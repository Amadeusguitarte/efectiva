import type { Enums } from "@/types/database";

/** Catálogos del módulo de pagos de honorarios (mismos valores que los enums de la base). */

export const MEDIOS_PAGO = [
  "nequi",
  "bancolombia",
  "banco_bogota",
  "efectivo",
  "transferencia",
  "otro",
] as const satisfies readonly Enums<"medio_pago">[];
export type MedioPago = (typeof MEDIOS_PAGO)[number];

export const INFO_MEDIO_PAGO: Record<MedioPago, string> = {
  nequi: "Nequi",
  bancolombia: "Bancolombia",
  banco_bogota: "Banco de Bogotá",
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  otro: "Otro",
};

export const CONCEPTOS_CUOTA = [
  "honorarios",
  "centro_conciliacion",
  "otro",
] as const satisfies readonly Enums<"concepto_cuota">[];
export type ConceptoCuota = (typeof CONCEPTOS_CUOTA)[number];

export const INFO_CONCEPTO_CUOTA: Record<ConceptoCuota, string> = {
  honorarios: "Honorarios",
  centro_conciliacion: "Centro de conciliación",
  otro: "Otro",
};

export const ESTADOS_PLAN = [
  "activo",
  "pagado",
  "cancelado",
] as const satisfies readonly Enums<"estado_plan_pago">[];
export type EstadoPlan = (typeof ESTADOS_PLAN)[number];

export const INFO_ESTADO_PLAN: Record<EstadoPlan, string> = {
  activo: "Activo",
  pagado: "Pagado",
  cancelado: "Cancelado",
};

export const TIPOS_MOVIMIENTO = [
  "ingreso",
  "gasto",
] as const satisfies readonly Enums<"tipo_movimiento_caja">[];
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

/** Categorías que el equipo ya usaba en la columna «Detalle» del flujo de caja. */
export const CATEGORIAS_CAJA = [
  "Cuota",
  "Intereses",
  "Impuestos",
  "Pauta",
  "Piezas gráficas",
  "Gastos mensuales",
  "Pago de honorarios",
  "Software",
  "Otro",
] as const;

/** Días antes del vencimiento en que una cuota pasa a «Próximo a vencer». */
export const DIAS_AVISO_POR_DEFECTO = 5;

export const esMedioPago = (valor: unknown): valor is MedioPago =>
  typeof valor === "string" && (MEDIOS_PAGO as readonly string[]).includes(valor);
