import { z } from "zod";

import { descargarSoporte, noEncontrado } from "@/lib/pagos/descarga-soporte";
import { createClient } from "@/lib/supabase/server";

/** Soporte de un pago recibido (solo el equipo). */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/documentos/pagos/[pagoId]">,
) {
  const { pagoId } = await params;
  if (!z.uuid().safeParse(pagoId).success) return noEncontrado();

  return descargarSoporte(async () => {
    const supabase = await createClient();
    const { data } = await supabase
      .from("pagos_recibidos")
      .select("soporte_path, soporte_nombre")
      .eq("id", pagoId)
      .maybeSingle();
    return data?.soporte_path ? { ruta: data.soporte_path, nombre: data.soporte_nombre } : null;
  });
}
