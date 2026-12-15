import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { requerirAdmin } from "@/lib/auth/sesion";
import { generarPdfPropuesta } from "@/lib/datos/propuesta-ia";

export const dynamic = "force-dynamic";

function respuestaTexto(mensaje: string, status: number) {
  return new NextResponse(mensaje, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * Propuesta legal en PDF, generada al momento con la matriz de diagnóstico, la redacción del
 * equipo (o la sugerida por la IA) y la firma. Solo para administradores; se muestra en el
 * navegador (`inline`) para revisarla antes de entregarla.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/admin/clientes/[id]/propuesta/pdf">,
) {
  await requerirAdmin();

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return respuestaTexto("Cliente no encontrado.", 404);

  const generado = await generarPdfPropuesta(id);
  if (!generado.ok) return respuestaTexto(generado.mensaje, generado.status);

  return new NextResponse(generado.pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${generado.nombreArchivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
