"use client";

import { FileText, LayoutDashboard, Wallet, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "cn";

const SECCIONES: { nombre: string; href: Route; icono: LucideIcon }[] = [
  { nombre: "Mi proceso", href: "/portal", icono: LayoutDashboard },
  { nombre: "Mis documentos", href: "/portal/documentos", icono: FileText },
  { nombre: "Mis pagos", href: "/portal/pagos", icono: Wallet },
];

/** Pestañas del portal del cliente, bajo la barra superior. */
export function NavegacionPortal() {
  const pathname = usePathname();

  return (
    <nav aria-label="Secciones del portal" className="border-b bg-background">
      <ul className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4">
        {SECCIONES.map(({ nombre, href, icono: Icono }) => {
          const activa = href === "/portal" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={activa ? "page" : undefined}
                className={cn(
                  "-mb-px flex items-center gap-2 border-b-2 px-3 py-3.5 text-base font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  activa
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icono className="size-5" aria-hidden />
                {nombre}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
