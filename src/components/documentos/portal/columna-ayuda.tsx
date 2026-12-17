import { Headset, Heart, Lightbulb, MessageCircle, Phone } from "lucide-react";

import { siteConfig, whatsappUrl } from "@/config/site";
import { cn } from "cn";

const TARJETA = "rounded-2xl border bg-card p-4 shadow-xs";
const ICONO = "flex size-11 shrink-0 items-center justify-center rounded-xl";

/**
 * Columna derecha del mockup: un consejo, ayuda (WhatsApp y teléfono) y «No estás solo». En
 * pantallas anchas y altas queda fija bajo la franja del encabezado.
 */
export function ColumnaAyuda({ className }: { className?: string }) {
  const { contact } = siteConfig;
  return (
    <aside
      aria-label="Ayuda"
      className={cn(
        "grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1 xl:self-start [@media(min-height:880px)]:xl:sticky [@media(min-height:880px)]:xl:top-49",
        className,
      )}
    >
      <section className={cn(TARJETA, "flex gap-4")}>
        <span className={cn(ICONO, "bg-info-soft text-primary")} aria-hidden>
          <Lightbulb className="size-7" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-portal-titulo">Un consejo para ti</h2>
          <p className="mt-1 text-base text-muted-foreground">
            Sube tus documentos poco a poco. Puedes hacerlo en el orden que prefieras.
          </p>
        </div>
      </section>

      <section className={cn(TARJETA, "space-y-4")}>
        <div className="flex gap-4">
          <span className={cn(ICONO, "bg-info-soft text-primary")} aria-hidden>
            <Headset className="size-7" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-portal-titulo">¿Necesitas ayuda?</h2>
            <p className="mt-1 text-base text-muted-foreground">Estamos para ayudarte.</p>
          </div>
        </div>
        <a
          href={whatsappUrl("Hola, necesito ayuda con mis documentos.")}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-13 items-center justify-center gap-2 rounded-xl bg-portal-whatsapp px-3 py-2 text-center text-base font-semibold text-white transition-colors outline-none hover:bg-portal-whatsapp/90 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <MessageCircle className="size-6 shrink-0" aria-hidden />
          Escríbenos por WhatsApp
        </a>
        <a
          href={`tel:${contact.phoneE164}`}
          className="flex items-center gap-3 rounded-xl border border-primary/20 bg-surface-blue px-4 py-3 transition-colors outline-none hover:bg-info-soft focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Phone className="size-6 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">
            <span className="block text-base font-semibold text-portal-titulo">Llámanos</span>
            <span className="block text-base text-foreground">{contact.phoneDisplay}</span>
          </span>
        </a>
        <p className="text-center text-sm text-balance text-muted-foreground">{contact.horario}</p>
      </section>

      <section className={cn(TARJETA, "flex gap-4 sm:col-span-2 xl:col-span-1")}>
        <span className={cn(ICONO, "bg-info-soft text-primary")} aria-hidden>
          <Heart className="size-7 fill-current" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-portal-titulo">No estás solo.</h2>
          <p className="mt-1 text-base text-muted-foreground">
            En Insolvencia Efectiva te acompañamos en cada paso del camino.
          </p>
          <span className="mt-3 block h-1 w-10 rounded-full bg-portal-acento" aria-hidden />
          <p className="mt-2 text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Tu tranquilidad
            <br />
            nuestro compromiso
          </p>
        </div>
      </section>
    </aside>
  );
}
