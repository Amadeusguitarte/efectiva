import { CircleAlert, CircleCheck, Clock, Eye, Upload, type LucideIcon } from "lucide-react";

import { INFO_ESTADO_DOCUMENTO, type EstadoDocumento } from "@/lib/documentos/estados";
import type { TonoEstado } from "@/lib/propuestas/estados";
import { cn } from "cn";

const ESTILOS_TONO: Record<TonoEstado, string> = {
  neutral: "border-border bg-secondary text-secondary-foreground",
  info: "border-primary/20 bg-info-soft text-info",
  warning: "border-warning/25 bg-warning-soft text-warning",
  success: "border-success/25 bg-success-soft text-success",
  danger: "border-destructive/20 bg-danger-soft text-destructive",
};

const ICONOS: Record<EstadoDocumento, LucideIcon> = {
  pendiente: Clock,
  cargado: Upload,
  en_revision: Eye,
  aprobado: CircleCheck,
  rechazado: CircleAlert,
};

/**
 * Estado de un documento con ícono y texto (nunca solo color): Pendiente, Cargado, En revisión,
 * Completo o Requiere corrección. `grande` es para el portal del cliente.
 */
export function EstadoDocumentoBadge({
  estado,
  grande = false,
  className,
}: {
  estado: EstadoDocumento;
  grande?: boolean;
  className?: string;
}) {
  const info = INFO_ESTADO_DOCUMENTO[estado];
  const Icono = ICONOS[estado];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap",
        grande ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs",
        ESTILOS_TONO[info.tono],
        className,
      )}
    >
      <Icono aria-hidden className={grande ? "size-4" : "size-3.5"} />
      {info.etiqueta}
    </span>
  );
}
