import { Scale } from "lucide-react";

import { cn } from "cn";

/**
 * Franja de encabezado de cada página del portal: título grande, subtítulo, avance opcional y, a
 * la derecha, la zona azul con el lema. Queda fija bajo la barra superior al desplazarse.
 */
export function FranjaPortal({
  titulo,
  descripcion,
  progreso,
  className,
}: {
  titulo: string;
  descripcion?: string;
  progreso?: { completados: number; total: number };
  className?: string;
}) {
  const porcentaje =
    progreso && progreso.total > 0 ? Math.round((progreso.completados / progreso.total) * 100) : 0;

  return (
    <div
      className={cn("sticky top-16 z-30 -mx-4 mb-6 lg:-mx-8 print:static print:mx-0", className)}
    >
      <div className="flex min-h-24 border-b border-primary/10 bg-linear-to-r from-surface-blue to-background shadow-xs">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-10 gap-y-2 px-4 py-3 lg:px-8 lg:py-4">
          <div className="min-w-0">
            <h1 className="text-2xl leading-tight font-extrabold tracking-tight text-portal-titulo md:text-3xl lg:text-4xl">
              {titulo}
            </h1>
            {descripcion ? (
              <p className="mt-0.5 hidden text-base text-foreground/80 sm:block lg:text-lg">
                {descripcion}
              </p>
            ) : null}
          </div>

          {progreso ? (
            <div className="w-full max-w-xs sm:w-72">
              <p className="text-base text-foreground">
                <strong className="font-bold text-portal-titulo">
                  {progreso.completados} de {progreso.total}
                </strong>{" "}
                {progreso.completados === 1 ? "completado" : "completados"}
              </p>
              <div
                role="progressbar"
                aria-label="Documentos completados"
                aria-valuemin={0}
                aria-valuemax={progreso.total}
                aria-valuenow={progreso.completados}
                aria-valuetext={`${progreso.completados} de ${progreso.total} completados`}
                className="mt-1.5 h-3 overflow-hidden rounded-full border border-primary/25 bg-background"
              >
                <div
                  className="h-full rounded-full bg-linear-to-r from-primary to-portal-acento transition-[width] duration-500"
                  style={{ width: `${porcentaje}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative hidden w-80 shrink-0 items-center justify-end overflow-hidden bg-linear-to-r from-transparent via-portal-panel/85 to-portal-panel pr-8 md:flex xl:w-[22rem]">
          <Scale
            className="pointer-events-none absolute top-1/2 left-1/3 size-28 -translate-y-1/2 text-white/15"
            aria-hidden
          />
          <div className="relative text-right">
            <p className="text-xs leading-relaxed font-semibold tracking-[0.18em] text-white uppercase">
              Soluciones reales
              <br />
              para un mejor mañana
            </p>
            <span className="mt-2 ml-auto block h-1 w-10 rounded-full bg-portal-acento" />
          </div>
        </div>
      </div>
    </div>
  );
}
