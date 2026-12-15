import { NextResponse } from "next/server";

import { obtenerAvisosPortal } from "@/lib/datos/documentos";

export const dynamic = "force-dynamic";

/** Avisos del cliente en sesión (la campana del portal los consulta cada medio minuto). */
export async function GET() {
  // obtenerAvisosPortal exige sesión de cliente (redirige si no la hay).
  const datos = await obtenerAvisosPortal(15);
  return NextResponse.json(datos, { headers: { "Cache-Control": "no-store" } });
}
