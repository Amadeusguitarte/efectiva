import { HeartHandshake } from "lucide-react";

import type { ResumenDocumentos } from "@/lib/documentos/estados";
import { primerNombre } from "@/lib/formato";

import { ProgresoDocumentos } from "../progreso-documentos";

function siguientePaso(resumen: ResumenDocumentos): string {
  if (resumen.total > 0 && resumen.aprobados === resumen.total) {
    return "Tu documentación está completa. Podemos continuar con la siguiente etapa de tu proceso.";
  }
  if (resumen.rechazados) {
    return resumen.rechazados === 1
      ? "Hay 1 documento que requiere corrección. Ábrelo para ver qué debes cambiar."
      : `Hay ${resumen.rechazados} documentos que requieren corrección. Ábrelos para ver qué debes cambiar.`;
  }
  if (resumen.pendientes) {
    return resumen.pendientes === 1
      ? "Te falta 1 documento. Ábrelo y sigue las instrucciones."
      : `Te faltan ${resumen.pendientes} documentos. Empieza por el primero que está abierto.`;
  }
  return "Ya recibimos todo. Nuestro equipo está revisando tus documentos.";
}

/** Saludo del asistente con el avance (Word, secciones 2 y 18). */
export function SaludoDocumentos({
  nombre,
  resumen,
}: {
  nombre: string;
  resumen: ResumenDocumentos;
}) {
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-info-soft text-primary"
        >
          <HeartHandshake className="size-7" />
        </span>
        <div className="space-y-1">
          <p className="text-xl font-semibold text-foreground sm:text-2xl">
            Hola, {primerNombre(nombre)}.
          </p>
          <p className="text-base text-foreground sm:text-lg">
            Vamos paso a paso. Si necesitas ayuda, estamos contigo.
          </p>
          <p className="text-base text-muted-foreground">
            Tu tranquilidad también es parte del proceso.
          </p>
        </div>
      </div>
      <ProgresoDocumentos resumen={resumen} grande />
      <p className="rounded-xl bg-surface-soft p-3 text-base text-foreground">
        {siguientePaso(resumen)}
      </p>
    </section>
  );
}
