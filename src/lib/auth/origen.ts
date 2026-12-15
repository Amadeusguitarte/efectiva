import "server-only";

import { headers } from "next/headers";

import { env } from "@/lib/env";

/**
 * Origen público a partir de las cabeceras de la petición. Detrás del proxy de Railway, la URL
 * que ve Next.js es la interna del contenedor (`http://0.0.0.0:8080`), así que nunca se usa
 * `request.nextUrl.origin` para redirigir: el dominio real llega en `x-forwarded-host` o `host`.
 */
export function origenDesdeCabeceras(
  cabeceras: Pick<Headers, "get">,
  respaldo: string = env.NEXT_PUBLIC_SITE_URL,
): string {
  const host = (cabeceras.get("x-forwarded-host") ?? cabeceras.get("host"))?.split(",")[0]?.trim();
  if (!host || host.startsWith("0.0.0.0")) return respaldo;
  const protocolo =
    cabeceras.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${protocolo}://${host}`;
}

/**
 * Origen público de la petición actual (p. ej. https://insolvenciaefectiva.com o una URL de
 * vista previa). Se usa para los enlaces de retorno de Supabase Auth y las redirecciones de los
 * Route Handlers.
 */
export async function obtenerOrigen(): Promise<string> {
  return origenDesdeCabeceras(await headers());
}
