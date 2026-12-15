import { NextResponse, type NextRequest } from "next/server";

import { obtenerOrigen } from "@/lib/auth/origen";
import { obtenerUsuario } from "@/lib/auth/sesion";
import { rutaRecursoPersonalizado } from "@/lib/datos/recursos-documentos";
import { generarPlantillaDocx } from "@/lib/documentos/docx";
import { esTipoConPlantilla, nombreArchivoPlantilla } from "@/lib/documentos/plantillas";
import { BUCKET_FORMATOS, clasesDisponibles, esClaseRecurso } from "@/lib/documentos/recursos";
import { createClient } from "@/lib/supabase/server";

const SEGUNDOS_VALIDEZ = 60;
const TIPO_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function noEncontrado() {
  return new NextResponse("Formato no disponible.", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

/** `Content-Disposition` con el nombre en español y una alternativa ASCII para navegadores viejos. */
function adjunto(nombre: string): string {
  const ascii = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

/**
 * Descarga el formato o el ejemplo de un documento (`/documentos/formatos/relacion_bienes/formato`).
 * Cualquier sesión puede descargarlo. Si el equipo subió su propio archivo en Configuración →
 * Formatos y guías, redirige a una URL firmada de 60 s; si no, genera el borrador en Word.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/documentos/formatos/[tipo]/[clase]">,
) {
  const { tipo, clase } = await params;
  if (!esClaseRecurso(clase) || !clasesDisponibles(tipo).includes(clase)) return noEncontrado();
  if (!esTipoConPlantilla(tipo)) return noEncontrado();

  const usuario = await obtenerUsuario();
  if (!usuario) {
    const login = new URL("/ingresar", await obtenerOrigen());
    login.searchParams.set("siguiente", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }

  const ejemplo = clase === "ejemplo";
  const personalizado = await rutaRecursoPersonalizado(tipo, clase);
  if (personalizado) {
    const extension = personalizado.ruta.split(".").pop() ?? "pdf";
    const supabase = await createClient();
    const { data, error } = await supabase.storage
      .from(BUCKET_FORMATOS)
      .createSignedUrl(personalizado.ruta, SEGUNDOS_VALIDEZ, {
        download: nombreArchivoPlantilla(tipo, ejemplo, extension),
      });
    if (data && !error) {
      const respuesta = NextResponse.redirect(data.signedUrl);
      respuesta.headers.set("Cache-Control", "no-store");
      return respuesta;
    }
    // Si el archivo del equipo ya no está, se entrega el borrador para no dejar al cliente sin nada.
    console.error("Error al firmar el formato del equipo:", error?.message);
  }

  const archivo = await generarPlantillaDocx(tipo, { ejemplo });
  return new NextResponse(new Uint8Array(archivo), {
    headers: {
      "Content-Type": TIPO_DOCX,
      "Content-Disposition": adjunto(nombreArchivoPlantilla(tipo, ejemplo)),
      "Cache-Control": "private, max-age=300",
    },
  });
}
