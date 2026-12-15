import { CircleAlert, PartyPopper } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { DocumentoCliente } from "@/lib/datos/documentos";
import type { ResumenDocumentos } from "@/lib/documentos/estados";

import { InstructivoDocumentos } from "./instructivo-documentos";
import { PreguntasDocumentos } from "./preguntas-documentos";
import { ProgresoDocumentos } from "./progreso-documentos";
import { TarjetaDocumentoCliente } from "./tarjeta-documento-cliente";

function mensajeAvance(resumen: ResumenDocumentos): string {
  if (resumen.total > 0 && resumen.aprobados === resumen.total) {
    return "¡Listo! Tenemos todos tus documentos aprobados.";
  }
  if (resumen.porCargar === 1) return "Te falta 1 documento por cargar.";
  if (resumen.porCargar > 1) return `Te faltan ${resumen.porCargar} documentos por cargar.`;
  return "Ya cargaste todo. Estamos revisando tus documentos.";
}

/** Página «Mis documentos» del portal, pensada primero para el celular. */
export function VistaDocumentosCliente({
  documentos,
  resumen,
}: {
  documentos: DocumentoCliente[];
  resumen: ResumenDocumentos;
}) {
  const completo = resumen.total > 0 && resumen.aprobados === resumen.total;
  const primeraVez = documentos.every((d) => d.archivos.length === 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
      <aside className="space-y-4 lg:sticky lg:top-32 lg:col-start-2 lg:row-start-1">
        <section aria-label="Tu avance" className="rounded-xl border bg-card p-4 shadow-xs sm:p-5">
          <h2 className="mb-3 font-semibold text-foreground">Tu avance</h2>
          <ProgresoDocumentos resumen={resumen} />
          <p className="mt-3 text-sm font-medium text-foreground">{mensajeAvance(resumen)}</p>
        </section>
      </aside>

      <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
        {resumen.rechazados ? (
          <Alert variant="destructive" className="border-destructive/30 bg-danger-soft">
            <CircleAlert />
            <AlertTitle>
              {resumen.rechazados === 1
                ? "Tienes 1 documento para corregir"
                : `Tienes ${resumen.rechazados} documentos para corregir`}
            </AlertTitle>
            <AlertDescription>
              Está de primero en la lista, con el motivo. Corrígelo y cárgalo de nuevo.
            </AlertDescription>
          </Alert>
        ) : null}

        {completo ? (
          <Alert className="border-success/30 bg-success-soft">
            <PartyPopper className="text-success" />
            <AlertTitle className="text-success">Todos tus documentos están aprobados</AlertTitle>
            <AlertDescription>
              No tienes que cargar nada más por ahora. Te avisaremos si necesitamos algo adicional.
            </AlertDescription>
          </Alert>
        ) : (
          <InstructivoDocumentos abierto={primeraVez} />
        )}

        <section aria-labelledby="lista-documentos" className="space-y-3">
          <h2 id="lista-documentos" className="text-lg font-semibold text-foreground">
            Tus documentos ({documentos.length})
          </h2>
          <div className="space-y-4">
            {documentos.map((documento, indice) => (
              <TarjetaDocumentoCliente
                key={documento.id}
                documento={documento}
                numero={indice + 1}
              />
            ))}
          </div>
        </section>

        <PreguntasDocumentos />
      </div>
    </div>
  );
}
