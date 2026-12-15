import type { ResumenDocumentos } from "@/lib/documentos/estados";
import { cn } from "cn";

/** Barra de avance «X de N completados» con el desglose por estado. */
export function ProgresoDocumentos({
  resumen,
  grande = false,
  className,
}: {
  resumen: ResumenDocumentos;
  /** Textos más grandes (portal del cliente). */
  grande?: boolean;
  className?: string;
}) {
  const porcentaje = Math.round(resumen.progreso * 100);
  const plural = (cantidad: number, singular: string, varios: string) =>
    `${cantidad} ${cantidad === 1 ? singular : varios}`;
  const detalle = [
    resumen.pendientes
      ? { texto: plural(resumen.pendientes, "pendiente", "pendientes"), clase: "bg-warning" }
      : null,
    resumen.rechazados
      ? { texto: `${resumen.rechazados} por corregir`, clase: "bg-destructive" }
      : null,
    resumen.enRevision ? { texto: `${resumen.enRevision} en revisión`, clase: "bg-info" } : null,
    resumen.aprobados
      ? { texto: plural(resumen.aprobados, "completo", "completos"), clase: "bg-success" }
      : null,
  ].filter((d) => d !== null);

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p className={cn("text-muted-foreground", grande ? "text-base" : "text-sm")}>
          <span
            className={cn(
              "font-bold text-foreground tabular-nums",
              grande ? "text-3xl" : "text-2xl",
            )}
          >
            {resumen.aprobados}
          </span>{" "}
          de {resumen.total} completados
        </p>
        <span
          className={cn("font-semibold text-primary tabular-nums", grande ? "text-lg" : "text-sm")}
        >
          {porcentaje} %
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Documentos completados"
        aria-valuemin={0}
        aria-valuemax={resumen.total}
        aria-valuenow={resumen.aprobados}
        className={cn("flex overflow-hidden rounded-full bg-muted", grande ? "h-3.5" : "h-2.5")}
      >
        <div className="h-full bg-success" style={{ width: `${porcentaje}%` }} />
        <div
          className="h-full bg-info/50"
          style={{ width: `${resumen.total ? (resumen.enRevision / resumen.total) * 100 : 0}%` }}
        />
      </div>
      {detalle.length ? (
        <ul
          className={cn(
            "flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground",
            grande ? "text-sm" : "text-xs",
          )}
        >
          {detalle.map((d) => (
            <li key={d.texto} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2 rounded-full", d.clase)} />
              {d.texto}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
