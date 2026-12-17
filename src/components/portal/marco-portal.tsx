import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { Logo } from "@/components/marca/logo";
import { CampanaNotificaciones } from "@/components/plataforma/campana-notificaciones";
import { MenuUsuario } from "@/components/plataforma/menu-usuario";
import { enlacesLegales } from "@/config/navegacion";
import { siteConfig } from "@/config/site";

import { BarraInferiorPortal, BarraLateralPortal } from "./navegacion-portal";

/**
 * Panel del portal del cliente: barra lateral azul marino (escritorio), barra superior con avisos
 * y usuario, y barra inferior fija en celulares. Cada página pone su franja de encabezado
 * (`FranjaPortal`), que queda fija bajo la barra superior.
 */
export function MarcoPortal({
  usuario,
  campana,
  children,
}: {
  usuario: { nombre: string; email: string; avatarUrl: string | null };
  campana: ComponentProps<typeof CampanaNotificaciones>;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-surface-soft lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside aria-label="Menú lateral" className="sticky top-0 hidden h-dvh lg:block print:hidden">
        <BarraLateralPortal />
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-40 h-16 border-b bg-background/95 backdrop-blur print:static">
          <div className="flex h-full items-center justify-between gap-4 px-4 lg:px-8">
            <div className="lg:hidden">
              <Logo href="/portal" />
            </div>
            <p className="hidden text-base text-muted-foreground lg:block">Portal del cliente</p>
            <div className="flex items-center gap-1">
              <CampanaNotificaciones {...campana} />
              <MenuUsuario
                nombre={usuario.nombre}
                email={usuario.email}
                avatarUrl={usuario.avatarUrl}
                subtitulo="Cliente"
              />
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 pb-10 lg:px-8">{children}</main>

        <footer className="border-t px-4 pt-5 pb-24 text-sm text-muted-foreground lg:px-8 lg:pb-5">
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p>
              © {new Date().getFullYear()} {siteConfig.name}
            </p>
            <nav aria-label="Enlaces legales">
              <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                {enlacesLegales.map((enlace) => (
                  <li key={enlace.href}>
                    <Link href={enlace.href} className="hover:text-foreground">
                      {enlace.nombre}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </footer>
      </div>

      <BarraInferiorPortal />
    </div>
  );
}
