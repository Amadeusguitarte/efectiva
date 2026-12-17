import { Heart, Info } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ResumenDocumentos } from "@/lib/documentos/estados";
import { iniciales, primerNombre } from "@/lib/formato";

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

/** Saludo del asistente (Word, secciones 2 y 18) con la tarjeta «Tu tranquilidad…». */
export function SaludoDocumentos({
  nombre,
  avatarUrl,
  resumen,
}: {
  nombre: string;
  avatarUrl: string | null;
  resumen: ResumenDocumentos;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_17rem]">
        <section className="flex items-center gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
          <Avatar className="size-20 ring-4 ring-info-soft sm:size-24">
            {avatarUrl ? <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" /> : null}
            <AvatarFallback className="bg-info-soft text-2xl font-bold text-primary">
              {iniciales(nombre)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-2xl font-bold text-portal-titulo sm:text-3xl">
              Hola, {primerNombre(nombre)}.
            </p>
            <p className="text-lg font-semibold text-primary sm:text-xl">Vamos paso a paso.</p>
            <p className="text-base text-muted-foreground sm:text-lg">
              Si necesitas ayuda, estamos contigo.
            </p>
          </div>
        </section>
        <section className="flex items-center gap-4 rounded-2xl border border-primary/15 bg-surface-blue p-5 shadow-xs">
          <Heart className="size-12 shrink-0 fill-primary text-primary" aria-hidden />
          <p className="text-lg leading-snug text-portal-titulo">
            Tu tranquilidad también es parte del proceso.
          </p>
        </section>
      </div>
      <p className="flex items-start gap-3 rounded-xl border border-primary/15 bg-info-soft px-4 py-3 text-base text-foreground">
        <Info className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
        {siguientePaso(resumen)}
      </p>
    </div>
  );
}
