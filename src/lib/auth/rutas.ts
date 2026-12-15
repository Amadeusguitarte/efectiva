import type { Enums } from "@/types/database";

export type Rol = Enums<"rol_usuario">;

export const RUTA_INGRESO = "/ingresar";

/** Administradores y abogados trabajan en el panel (/admin). */
export function esRolEquipo(rol: Rol): boolean {
  return rol === "admin" || rol === "abogado";
}

/**
 * Secciones del panel abiertas al abogado: expedientes (sin diagnóstico, propuesta ni alta o
 * borrado), la bandeja de documentos y sus notificaciones. El resto es solo de administradores.
 */
export function rutaPermitidaAbogado(ruta: string): boolean {
  const camino = ruta.split(/[?#]/)[0] ?? "";
  if (camino === "/admin/documentos" || camino === "/admin/clientes") return true;
  if (camino.startsWith("/admin/notificaciones")) return true;
  const ficha = /^\/admin\/clientes\/([0-9a-f-]{36})\/?$/i;
  return ficha.test(camino);
}

export function rutaInicioPorRol(rol: Rol): "/admin" | "/admin/documentos" | "/portal" {
  if (rol === "admin") return "/admin";
  if (rol === "abogado") return "/admin/documentos";
  return "/portal";
}

/**
 * Devuelve la ruta solo si es interna (evita redirecciones abiertas a otros dominios).
 */
export function rutaSegura(valor: FormDataEntryValue | string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const ruta = valor.trim();
  if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.includes("\\")) return null;
  try {
    const url = new URL(ruta, "http://localhost");
    if (url.host !== "localhost") return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** Decide a dónde enviar al usuario tras iniciar sesión, respetando su rol. */
export function destinoTrasIngreso(rol: Rol, siguiente: string | null): string {
  const inicio = rutaInicioPorRol(rol);
  if (!siguiente) return inicio;
  const permitido =
    rol === "admin"
      ? !siguiente.startsWith("/portal")
      : rol === "abogado"
        ? rutaPermitidaAbogado(siguiente)
        : !siguiente.startsWith("/admin");
  return permitido ? siguiente : inicio;
}
