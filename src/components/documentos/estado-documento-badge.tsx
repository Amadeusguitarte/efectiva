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

const ESTILOS_PUNTO: Record<TonoEstado, string> = {
  neutral: "bg-muted-foreground",
  info: "bg-info",
  warning: "bg-warning",
  success: "bg-success",
  danger: "bg-destructive",
};

/** Estado de un documento requerido: el cliente y el equipo ven etiquetas distintas. */
export function EstadoDocumentoBadge({
  estado,
  vista = "cliente",
  className,
}: {
  estado: EstadoDocumento;
  vista?: "cliente" | "equipo";
  className?: string;
}) {
  const info = INFO_ESTADO_DOCUMENTO[estado];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        ESTILOS_TONO[info.tono],
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full", ESTILOS_PUNTO[info.tono])} />
      {vista === "equipo" ? info.etiquetaEquipo : info.etiqueta}
    </span>
  );
}
