import { ChevronDown, ExternalLink, Lightbulb } from "lucide-react";

import { esTipoDocumento, INFO_DOCUMENTO } from "@/lib/documentos/catalogo";
import { cn } from "cn";

/** Desplegable «¿Cómo lo obtengo?» con los pasos, enlaces oficiales y consejos del catálogo. */
export function ComoObtenerlo({ tipo, className }: { tipo: string; className?: string }) {
  const info = INFO_DOCUMENTO[esTipoDocumento(tipo) ? tipo : "otro"];
  if (!info.pasos.length) return null;

  return (
    <details className={cn("group rounded-lg border bg-surface-soft", className)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
        ¿Cómo lo obtengo?
        <ChevronDown
          className="size-4 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="space-y-3 border-t px-3 py-3 text-sm">
        <ol className="list-decimal space-y-1.5 pl-5 text-foreground marker:font-semibold marker:text-primary">
          {info.pasos.map((paso) => (
            <li key={paso}>{paso}</li>
          ))}
        </ol>
        {info.enlaces.length ? (
          <div className="flex flex-col gap-1.5">
            {info.enlaces.map((enlace) => (
              <a
                key={enlace.url}
                href={enlace.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
              >
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                {enlace.texto}
                <span className="sr-only"> (sitio oficial, se abre en otra pestaña)</span>
              </a>
            ))}
          </div>
        ) : null}
        {info.consejos.length ? (
          <ul className="space-y-1 text-muted-foreground">
            {info.consejos.map((consejo) => (
              <li key={consejo} className="flex gap-2">
                <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                {consejo}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}
