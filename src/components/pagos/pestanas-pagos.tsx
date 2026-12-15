"use client";

import { CalendarRange, Loader2, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link, { useLinkStatus } from "next/link";

import { cn } from "cn";

export type HojaPagos = "control" | "programacion" | "caja";

export const HOJAS_PAGOS: readonly {
  valor: HojaPagos;
  etiqueta: string;
  etiquetaCorta: string;
  ruta: Route;
  Icono: LucideIcon;
}[] = [
  {
    valor: "control",
    etiqueta: "Control de clientes",
    etiquetaCorta: "Clientes",
    ruta: "/admin/pagos",
    Icono: Users,
  },
  {
    valor: "programacion",
    etiqueta: "Programación de pagos",
    etiquetaCorta: "Programación",
    ruta: "/admin/pagos/programacion" as Route,
    Icono: CalendarRange,
  },
  {
    valor: "caja",
    etiqueta: "Flujo de caja",
    etiquetaCorta: "Caja",
    ruta: "/admin/pagos/caja" as Route,
    Icono: Wallet,
  },
];

/** Curva entre la pestaña activa y la franja, como una pestaña de carpeta (igual que la matriz). */
const CURVA =
  "pointer-events-none absolute bottom-0 size-3 bg-hoja-titulo [mask-image:radial-gradient(circle_at_var(--centro),transparent_0.75rem,black_calc(0.75rem_+_0.5px))]";

function IconoPestana({ Icono, activa }: { Icono: LucideIcon; activa: boolean }) {
  const { pending } = useLinkStatus();
  const Mostrado = pending ? Loader2 : Icono;
  return (
    <Mostrado
      aria-hidden
      className={cn(
        "size-4 shrink-0 transition-colors",
        pending ? "animate-spin" : "max-sm:hidden",
        activa ? "text-hoja-franja" : "text-muted-foreground group-hover:text-hoja-encabezado",
      )}
    />
  );
}

/**
 * Hojas del libro de pagos como pestañas de carpeta: la activa, en el azul oscuro de la franja que
 * va justo debajo (el mismo patrón de las hojas de la matriz de diagnóstico).
 */
export function PestanasPagos({ hoja }: { hoja: HojaPagos }) {
  return (
    <nav aria-label="Hojas de pagos" className="min-w-0 print:hidden">
      <ul className="flex [scrollbar-width:none] items-end gap-1 overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden">
        {HOJAS_PAGOS.map(({ valor, etiqueta, etiquetaCorta, ruta, Icono }, indice) => {
          const activa = valor === hoja;
          return (
            <li key={valor} className="shrink-0">
              <Link
                href={ruta}
                aria-current={activa ? "page" : undefined}
                className={cn(
                  "group relative flex h-11 items-center gap-2 rounded-t-xl px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset sm:px-4",
                  activa
                    ? "z-10 bg-hoja-titulo font-semibold text-white focus-visible:ring-hoja-franja"
                    : "font-medium text-foreground/80 hover:bg-hoja-etiqueta hover:text-hoja-titulo focus-visible:ring-ring",
                )}
              >
                <IconoPestana Icono={Icono} activa={activa} />
                <span className="sm:hidden">{etiquetaCorta}</span>
                <span className="max-sm:hidden">{etiqueta}</span>
                {activa ? (
                  <>
                    {indice > 0 ? (
                      <span aria-hidden className={cn(CURVA, "right-full [--centro:0_0]")} />
                    ) : null}
                    <span aria-hidden className={cn(CURVA, "left-full [--centro:100%_0]")} />
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
