import { Info } from "lucide-react";
import type { Metadata } from "next";

import { TarjetaRecursoDocumento } from "@/components/configuracion/recursos-documentos";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { requerirAdmin } from "@/lib/auth/sesion";
import { listarRecursosDocumentos } from "@/lib/datos/recursos-documentos";
import { INFO_DOCUMENTO, TIPOS_CON_RECURSOS } from "@/lib/documentos/catalogo";
import { clasesDisponibles, recursosVisibles } from "@/lib/documentos/recursos";
import { formatearFechaHora } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Formatos y guías",
};

export default async function ConfiguracionDocumentosPage() {
  await requerirAdmin();
  const recursos = await listarRecursosDocumentos();

  return (
    <div className="grid max-w-3xl gap-6">
      <Alert>
        <Info />
        <AlertTitle>Lo que ve el cliente en cada documento del portal</AlertTitle>
        <AlertDescription>
          <p>
            La aplicación trae un borrador de cada formato, ejemplo y guía. Puedes reemplazar el
            formato o el ejemplo por un archivo propio (PDF, Word, Excel, JPG o PNG de máximo 10 MB)
            y cambiar el enlace y los pasos de la guía. Los cambios se ven de inmediato en el portal
            de todos los clientes.
          </p>
        </AlertDescription>
      </Alert>

      {TIPOS_CON_RECURSOS.map((tipo) => {
        const info = INFO_DOCUMENTO[tipo];
        const recurso = recursos[tipo];
        const vigente = recursosVisibles(tipo, recurso);
        const urls = { formato: vigente.formatoUrl, ejemplo: vigente.ejemploUrl };

        return (
          <TarjetaRecursoDocumento
            key={tipo}
            tipo={tipo}
            nombre={info.nombre}
            descripcion={info.descripcion}
            enlace={vigente.sitio?.url ?? ""}
            enlacePredeterminado={info.sitio?.url ?? ""}
            guia={vigente.guia.join("\n")}
            guiaPredeterminada={(info.guia ?? []).join("\n")}
            personalizado={Boolean(
              recurso &&
              (recurso.enlace || recurso.guia || recurso.formatoNombre || recurso.ejemploNombre),
            )}
            actualizado={recurso?.actualizadoAt ? formatearFechaHora(recurso.actualizadoAt) : null}
            archivos={clasesDisponibles(tipo).map((clase) => ({
              clase,
              nombrePersonalizado:
                clase === "formato"
                  ? (recurso?.formatoNombre ?? null)
                  : (recurso?.ejemploNombre ?? null),
              url: urls[clase] ?? "",
            }))}
          />
        );
      })}
    </div>
  );
}
