import { Clock, HeartHandshake, Lightbulb, MessageCircle, Phone } from "lucide-react";

import { Button } from "@/components/ui/button";
import { siteConfig, whatsappUrl } from "@/config/site";

const CONSEJOS = [
  "No tienes que subir todo el mismo día. Lo que subas queda guardado y puedes seguir después.",
  "Las fotos se leen mejor con buena luz, sin flash y con el documento sobre una mesa.",
  "Si un documento te genera dudas, escríbenos antes de pagar trámites o dar vueltas.",
];

/** Columna de acompañamiento del mockup: consejo, ayuda y «No estás solo». */
export function ColumnaAyuda() {
  const { contact } = siteConfig;
  return (
    <aside className="space-y-4" aria-label="Ayuda">
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Lightbulb className="size-6 text-warning" aria-hidden />
          Un consejo para ti
        </h2>
        <ul className="mt-3 space-y-3 text-base text-muted-foreground">
          {CONSEJOS.map((consejo) => (
            <li key={consejo}>{consejo}</li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-lg font-semibold">¿Necesitas ayuda?</h2>
        <p className="mt-1 text-base text-muted-foreground">Estamos aquí para acompañarte.</p>
        <div className="mt-4 grid gap-2">
          <Button
            asChild
            className="h-auto min-h-12 justify-start py-2 text-base whitespace-normal"
          >
            <a
              href={whatsappUrl("Hola, necesito ayuda con mis documentos.")}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle className="size-5" />
              Escríbenos por WhatsApp
            </a>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-auto min-h-12 justify-start py-2 text-base whitespace-normal"
          >
            <a href={`tel:${contact.phoneE164}`}>
              <Phone className="size-5" />
              <span className="text-left">
                Llámanos
                <span className="block text-sm text-muted-foreground">{contact.phoneDisplay}</span>
              </span>
            </a>
          </Button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
          {contact.horario}
        </p>
      </section>

      <section className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <HeartHandshake className="size-6" aria-hidden />
          No estás solo
        </h2>
        <p className="mt-2 text-base text-primary-foreground/90">
          Muchas personas han pasado por esto y han salido adelante. Nosotros te acompañamos en cada
          paso.
        </p>
      </section>
    </aside>
  );
}
