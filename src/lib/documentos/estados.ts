import type { TonoEstado } from "@/lib/propuestas/estados";

/**
 * Estados de un documento requerido. Los nombres que ve el cliente y el equipo son los del Word
 * «MÓDULO DE DOCUMENTOS – PORTAL DEL CLIENTE»: Pendiente, Cargado, En revisión, Completo y
 * Requiere corrección.
 */

export const ESTADOS_DOCUMENTO = [
  "pendiente",
  "cargado",
  "en_revision",
  "aprobado",
  "rechazado",
] as const;
export type EstadoDocumento = (typeof ESTADOS_DOCUMENTO)[number];

export const INFO_ESTADO_DOCUMENTO: Record<
  EstadoDocumento,
  { etiqueta: string; descripcion: string; tono: TonoEstado }
> = {
  pendiente: {
    etiqueta: "Pendiente",
    descripcion: "Todavía no lo has subido.",
    tono: "warning",
  },
  cargado: {
    etiqueta: "Cargado",
    descripcion: "Ya lo recibimos. Pronto lo revisaremos.",
    tono: "info",
  },
  en_revision: {
    etiqueta: "En revisión",
    descripcion: "Nuestro equipo lo está revisando.",
    tono: "info",
  },
  aprobado: {
    etiqueta: "Completo",
    descripcion: "Está correcto. No tienes que hacer nada más con este documento.",
    tono: "success",
  },
  rechazado: {
    etiqueta: "Requiere corrección",
    descripcion: "Lee la observación y vuelve a subirlo.",
    tono: "danger",
  },
};

export type ResumenDocumentos = {
  total: number;
  /** Completos (aprobados): son los que cuentan para la barra de avance. */
  aprobados: number;
  /** Cargados o en revisión: esperan al equipo. */
  enRevision: number;
  pendientes: number;
  rechazados: number;
  /** Lo que el cliente todavía debe hacer (pendientes y por corregir). */
  porCargar: number;
  /** Fracción completa, de 0 a 1. */
  progreso: number;
};

/** El avance se calcula sobre los documentos obligatorios aprobados (Word, sección 18). */
export function resumirDocumentos(
  documentos: { estado: EstadoDocumento; obligatorio?: boolean }[],
): ResumenDocumentos {
  const cuentan = documentos.filter((d) => d.obligatorio !== false);
  const contar = (...estados: EstadoDocumento[]) =>
    cuentan.filter((d) => estados.includes(d.estado)).length;
  const total = cuentan.length;
  const aprobados = contar("aprobado");
  const pendientes = contar("pendiente");
  const rechazados = contar("rechazado");
  return {
    total,
    aprobados,
    enRevision: contar("cargado", "en_revision"),
    pendientes,
    rechazados,
    porCargar: pendientes + rechazados,
    progreso: total === 0 ? 0 : aprobados / total,
  };
}

/** Necesita una acción del cliente. */
export function requiereAccionDelCliente(estado: EstadoDocumento): boolean {
  return estado === "pendiente" || estado === "rechazado";
}

/** Espera revisión del equipo (contador del menú y bandeja). */
export function esperaRevision(estado: EstadoDocumento): boolean {
  return estado === "cargado" || estado === "en_revision";
}
