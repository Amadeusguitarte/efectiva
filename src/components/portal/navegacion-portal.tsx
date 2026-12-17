"use client";

import {
  CircleHelp,
  Clock,
  FileText,
  Gavel,
  House,
  MessageCircle,
  Phone,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/marca/logo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { siteConfig, whatsappUrl } from "@/config/site";
import { cn } from "cn";

const SECCIONES: { nombre: string; corto: string; href: Route; icono: LucideIcon }[] = [
  { nombre: "Mi proceso", corto: "Proceso", href: "/portal", icono: House },
  { nombre: "Mis documentos", corto: "Documentos", href: "/portal/documentos", icono: FileText },
  { nombre: "Mis pagos", corto: "Pagos", href: "/portal/pagos", icono: Wallet },
];

function useSeccionActiva() {
  const pathname = usePathname();
  return (href: string) => (href === "/portal" ? pathname === href : pathname.startsWith(href));
}

/** «Ayuda»: ventana con WhatsApp, teléfono y horario, en botones grandes. */
function VentanaAyuda({ children }: { children: React.ReactNode }) {
  const { contact } = siteConfig;
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-2xl">¿Necesitas ayuda?</DialogTitle>
          <DialogDescription className="text-base">
            Escríbenos o llámanos. Estamos para ayudarte.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Button
            asChild
            className="h-14 bg-portal-whatsapp text-lg text-white hover:bg-portal-whatsapp/90"
          >
            <a
              href={whatsappUrl("Hola, necesito ayuda con mi portal.")}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle className="size-6" aria-hidden />
              Escríbenos por WhatsApp
            </a>
          </Button>
          <Button asChild variant="outline" className="h-14 text-lg">
            <a href={`tel:${contact.phoneE164}`}>
              <Phone className="size-6" aria-hidden />
              Llámanos: {contact.phoneDisplay}
            </a>
          </Button>
        </div>
        <p className="flex items-center justify-center gap-2 text-base text-muted-foreground">
          <Clock className="size-5 shrink-0" aria-hidden />
          {contact.horario}
        </p>
      </DialogContent>
    </Dialog>
  );
}

const ITEM_LATERAL =
  "relative flex h-14 w-full items-center gap-4 px-6 text-left text-lg font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-white/60 focus-visible:ring-inset";

/** Barra lateral del panel (escritorio): logo, secciones, «Ayuda» y el mensaje de ánimo. */
export function BarraLateralPortal() {
  const activa = useSeccionActiva();

  return (
    <div className="flex h-full [scrollbar-width:none] flex-col overflow-y-auto bg-linear-to-b from-portal-panel to-portal-panel-hondo text-white">
      <div className="flex justify-center px-6 pt-8 pb-10">
        <Logo variante="claro" href="/portal" />
      </div>

      <nav aria-label="Secciones del portal">
        <ul className="space-y-1">
          {SECCIONES.map(({ nombre, href, icono: Icono }) => {
            const actual = activa(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={actual ? "page" : undefined}
                  className={cn(
                    ITEM_LATERAL,
                    actual
                      ? "bg-white/15 font-semibold text-white before:absolute before:inset-y-0 before:left-0 before:w-1.5 before:bg-portal-acento"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <Icono className="size-6 shrink-0" aria-hidden />
                  {nombre}
                </Link>
              </li>
            );
          })}
          <li>
            <VentanaAyuda>
              <button
                type="button"
                className={cn(ITEM_LATERAL, "text-white/80 hover:bg-white/10 hover:text-white")}
              >
                <CircleHelp className="size-6 shrink-0" aria-hidden />
                Ayuda
              </button>
            </VentanaAyuda>
          </li>
        </ul>
      </nav>

      <div className="relative mt-auto overflow-hidden px-6 pt-16 pb-8">
        <Gavel
          className="pointer-events-none absolute top-0 right-3 size-28 -rotate-12 text-white/10"
          aria-hidden
        />
        <span className="block h-1 w-10 rounded-full bg-portal-acento" aria-hidden />
        <p className="relative mt-3 text-lg leading-snug font-bold">
          Un nuevo comienzo también es posible
        </p>
        <p className="relative mt-1 text-base text-white/75">Te acompañamos en cada paso.</p>
      </div>
    </div>
  );
}

const ITEM_INFERIOR =
  "flex h-full w-full flex-col items-center justify-center gap-1 text-[15px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-white/60 focus-visible:ring-inset";

/** Barra inferior fija para celulares: las mismas secciones con iconos y texto grandes. */
export function BarraInferiorPortal() {
  const activa = useSeccionActiva();

  return (
    <nav
      aria-label="Secciones del portal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-portal-panel pb-[env(safe-area-inset-bottom)] text-white lg:hidden print:hidden"
    >
      <ul className="grid h-18 grid-cols-4">
        {SECCIONES.map(({ corto, href, icono: Icono }) => {
          const actual = activa(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={actual ? "page" : undefined}
                className={cn(
                  ITEM_INFERIOR,
                  actual
                    ? "bg-white/15 font-semibold text-white shadow-[inset_0_3px_0_var(--portal-acento)]"
                    : "text-white/80",
                )}
              >
                <Icono className="size-6" aria-hidden />
                {corto}
              </Link>
            </li>
          );
        })}
        <li>
          <VentanaAyuda>
            <button type="button" className={cn(ITEM_INFERIOR, "text-white/80")}>
              <CircleHelp className="size-6" aria-hidden />
              Ayuda
            </button>
          </VentanaAyuda>
        </li>
      </ul>
    </nav>
  );
}
