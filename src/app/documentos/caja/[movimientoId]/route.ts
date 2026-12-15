import { z } from "zod";

import { descargarSoporte, noEncontrado } from "@/lib/pagos/descarga-soporte";
import { createClient } from "@/lib/supabase/server";

/** Comprobante de un movimiento del flujo de caja (solo el equipo). */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/documentos/caja/[movimientoId]">,
) {
  const { movimientoId } = await params;
  if (!z.uuid().safeParse(movimientoId).success) return noEncontrado();

  return descargarSoporte(async () => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("caja_movimientos")
      .select("comprobante_path, comprobante_nombre")
      .eq("id", movimientoId)
      .maybeSingle();
    return data?.comprobante_path
      ? { ruta: data.comprobante_path, nombre: data.comprobante_nombre }
      : null;
  });
}
