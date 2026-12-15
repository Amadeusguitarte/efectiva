import type { TonoEstado } from "@/lib/propuestas/estados";

/** Estados de un documento requerido, tal como los ve el cliente y el equipo. */

export const ESTADOS_DOCUMENTO = ["pendiente", "cargado", "aprobado", "rechazado"] as const;
export type EstadoDocumento = (typeof ESTADOS_DOCUMENTO)[number];

export const INFO_ESTADO_DOCUMENTO: Record<
  EstadoDocumento,
  { etiqueta: string; etiquetaEquipo: string; descripcion: string; tono: TonoEstado }
> = {
  pendiente: {
    etiqueta: "Por cargar",
    etiquetaEquipo: "Pendiente",
    descripcion: "Aún no lo has cargado.",
    tono: "neutral",
  },
  cargado: {
    etiqueta: "En revisión",
    etiquetaEquipo: "Por revisar",
    descripcion: "Lo recibimos y nuestro equipo lo está revisando.",
    tono: "info",
  },
  aprobado: {
    etiqueta: "Aprobado",
    etiquetaEquipo: "Aprobado",
    descripcion: "Está correcto. No tienes que hacer nada más con este documento.",
    tono: "success",
  },
  rechazado: {
    etiqueta: "Cárgalo de nuevo",
    etiquetaEquipo: "Rechazado",
    descripcion: "Lee el motivo y vuelve a cargarlo corregido.",
    tono: "danger",
  },
};

export type ResumenDocumentos = {
  total: number;
  aprobados: number;
  enRevision: number;
  pendientes: number;
  rechazados: number;
  /** Lo que el cliente todavía debe cargar (pendientes y rechazados). */
  porCargar: number;
  /** Fracción aprobada, de 0 a 1. */
  progreso: number;
};

export function resumirDocumentos(documentos: { estado: EstadoDocumento }[]): ResumenDocumentos {
  const contar = (estado: EstadoDocumento) => documentos.filter((d) => d.estado === estado).length;
  const total = documentos.length;
  const aprobados = contar("aprobado");
  const pendientes = contar("pendiente");
  const rechazados = contar("rechazado");
  return {
    total,
    aprobados,
    enRevision: contar("cargado"),
    pendientes,
    rechazados,
    porCargar: pendientes + rechazados,
    progreso: total === 0 ? 0 : aprobados / total,
  };
}

/** Orden para mostrar al cliente: primero lo que debe hacer (rechazados y pendientes). */
const PRIORIDAD_CLIENTE: Record<EstadoDocumento, number> = {
  rechazado: 0,
  pendiente: 1,
  cargado: 2,
  aprobado: 3,
};

export function ordenarParaCliente<T extends { estado: EstadoDocumento; orden: number }>(
  documentos: T[],
): T[] {
  return [...documentos].sort(
    (a, b) => PRIORIDAD_CLIENTE[a.estado] - PRIORIDAD_CLIENTE[b.estado] || a.orden - b.orden,
  );
}
