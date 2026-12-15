"use client";

import { Bell } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatearFechaHora } from "@/lib/formato";
import { cn } from "cn";

export type Notificacion = {
  id: number;
  titulo: string;
  cuerpo: string | null;
  enlace: string | null;
  leida: boolean;
  createdAt: string;
};

export type DatosNotificaciones = { notificaciones: Notificacion[]; noLeidas: number };

type Datos = DatosNotificaciones;

const CADA_MS = 30_000;

/**
 * Campana de avisos. En el panel: mensajes nuevos, tareas y documentos por revisar; en el portal:
 * documentos recibidos, aprobados o por corregir. Consulta `rutaConsulta` cada medio minuto y
 * marca como leídos los avisos al abrirla.
 */
export function CampanaNotificaciones({
  inicial,
  rutaConsulta,
  marcarLeidas,
  enlacePorDefecto,
  grande = false,
}: {
  inicial: Datos;
  rutaConsulta: string;
  marcarLeidas: (ids?: number[]) => Promise<unknown>;
  enlacePorDefecto: string;
  /** Botón y textos más grandes (portal del cliente). */
  grande?: boolean;
}) {
  const [datos, setDatos] = useState<Datos>(inicial);
  const [, startTransition] = useTransition();

  useEffect(() => {
    let activo = true;
    async function consultar() {
      if (document.visibilityState !== "visible") return;
      try {
        const respuesta = await fetch(rutaConsulta, { cache: "no-store" });
        if (!respuesta.ok) return;
        const nuevos = (await respuesta.json()) as Datos;
        if (activo) setDatos(nuevos);
      } catch {
        // Se reintenta en el siguiente ciclo.
      }
    }
    const intervalo = window.setInterval(() => void consultar(), CADA_MS);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, [rutaConsulta]);

  function alAbrir(abierto: boolean) {
    if (!abierto || datos.noLeidas === 0) return;
    const ids = datos.notificaciones.filter((n) => !n.leida).map((n) => n.id);
    setDatos((actual) => ({ ...actual, noLeidas: 0 }));
    startTransition(async () => {
      await marcarLeidas(ids.length > 0 ? ids : undefined);
    });
  }

  return (
    <DropdownMenu onOpenChange={alAbrir}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("relative", grande && "size-11 [&_svg:not([class*='size-'])]:size-6")}
          aria-label={`Notificaciones${datos.noLeidas ? ` (${datos.noLeidas} sin leer)` : ""}`}
        >
          <Bell />
          {datos.noLeidas > 0 ? (
            <span className="text-destructive-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold">
              {datos.noLeidas > 99 ? "99+" : datos.noLeidas}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("w-80", grande && "w-[22rem] max-w-[90vw]")}>
        <DropdownMenuLabel className={cn(grande && "text-base")}>Notificaciones</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {datos.notificaciones.length === 0 ? (
          <p
            className={cn(
              "px-2 py-6 text-center text-muted-foreground",
              grande ? "text-base" : "text-sm",
            )}
          >
            Sin notificaciones.
          </p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {datos.notificaciones.map((n) => (
              <li key={n.id}>
                <DropdownMenuItem asChild className={cn("items-start", !n.leida && "bg-primary/5")}>
                  <Link href={(n.enlace ?? enlacePorDefecto) as Route} className="grid gap-0.5">
                    <span
                      className={cn(grande ? "text-base" : "text-sm", !n.leida && "font-semibold")}
                    >
                      {n.titulo}
                    </span>
                    {n.cuerpo ? (
                      <span
                        className={cn(
                          "line-clamp-3 text-muted-foreground",
                          grande ? "text-sm" : "line-clamp-2 text-xs",
                        )}
                      >
                        {n.cuerpo}
                      </span>
                    ) : null}
                    <span
                      className={cn("text-muted-foreground", grande ? "text-xs" : "text-[11px]")}
                    >
                      {formatearFechaHora(n.createdAt)}
                    </span>
                  </Link>
                </DropdownMenuItem>
              </li>
            ))}
          </ul>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
