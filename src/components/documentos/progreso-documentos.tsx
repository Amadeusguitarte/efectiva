import type { ResumenDocumentos } from "@/lib/documentos/estados";
import { cn } from "cn";

/** Barra de avance «X de N aprobados» con el desglose por estado. */
export function ProgresoDocumentos({
  resumen,
  className,
}: {
  resumen: ResumenDocumentos;
  className?: string;
}) {
  const porcentaje = Math.round(resumen.progreso * 100);
  const detalle = [
    resumen.pendientes
      ? { texto: `${resumen.pendientes} por cargar`, clase: "bg-muted-foreground" }
      : null,
    resumen.rechazados
      ? { texto: `${resumen.rechazados} para corregir`, clase: "bg-destructive" }
      : null,
    resumen.enRevision ? { texto: `${resumen.enRevision} en revisión`, clase: "bg-info" } : null,
    resumen.aprobados ? { texto: `${resumen.aprobados} aprobados`, clase: "bg-success" } : null,
  ].filter((d) => d !== null);

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="text-2xl font-bold text-foreground tabular-nums">
            {resumen.aprobados}
          </span>{" "}
          de {resumen.total} aprobados
        </p>
        <span className="text-sm font-semibold text-primary tabular-nums">{porcentaje} %</span>
      </div>
      <div
        role="progressbar"
        aria-label="Documentos aprobados"
        aria-valuemin={0}
        aria-valuemax={resumen.total}
        aria-valuenow={resumen.aprobados}
        className="flex h-2.5 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full bg-success" style={{ width: `${porcentaje}%` }} />
        <div
          className="h-full bg-info/60"
          style={{ width: `${resumen.total ? (resumen.enRevision / resumen.total) * 100 : 0}%` }}
        />
      </div>
      {detalle.length ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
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
