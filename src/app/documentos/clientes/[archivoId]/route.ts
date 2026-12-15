import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { obtenerOrigen } from "@/lib/auth/origen";
import { obtenerUsuario } from "@/lib/auth/sesion";
import { BUCKET_DOCUMENTOS_CLIENTES } from "@/lib/documentos/archivos";
import { createClient } from "@/lib/supabase/server";

const SEGUNDOS_VALIDEZ = 60;

function noEncontrado() {
  return new NextResponse("Archivo no disponible.", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * Ver o descargar un archivo de los documentos del cliente (`?descargar=1` lo descarga). Solo el
 * equipo o el cliente dueño: RLS de `documentos_archivos` y de Storage lo garantizan, así que si la
 * fila no es visible para la sesión, el archivo no existe. Redirige a una URL firmada de 60 s.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/documentos/clientes/[archivoId]">,
) {
  const { archivoId } = await params;
  if (!z.uuid().safeParse(archivoId).success) return noEncontrado();

  const usuario = await obtenerUsuario();
  if (!usuario) {
    const login = new URL("/ingresar", await obtenerOrigen());
    login.searchParams.set("siguiente", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  if (usuario.rol !== "admin" && usuario.rol !== "cliente") return noEncontrado();

  const supabase = await createClient();
  const { data: archivo } = await supabase
    .from("documentos_archivos")
    .select("ruta, nombre_original")
    .eq("id", archivoId)
    .maybeSingle();
  if (!archivo) return noEncontrado();

  const descargar = request.nextUrl.searchParams.get("descargar") === "1";
  const { data, error } = await supabase.storage
    .from(BUCKET_DOCUMENTOS_CLIENTES)
    .createSignedUrl(
      archivo.ruta,
      SEGUNDOS_VALIDEZ,
      descargar ? { download: archivo.nombre_original } : undefined,
    );
  if (error || !data) return noEncontrado();

  const respuesta = NextResponse.redirect(data.signedUrl);
  respuesta.headers.set("Cache-Control", "no-store");
  return respuesta;
}
