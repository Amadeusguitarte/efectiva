import { CircleAlert, CircleCheck, Clock, MessageSquareText } from "lucide-react";

import {
  confirmarCargaCliente,
  eliminarArchivoCliente,
  prepararCargaCliente,
} from "@/app/portal/documentos/acciones";
import type { DocumentoCliente } from "@/lib/datos/documentos";
import { esTipoDocumento, INFO_DOCUMENTO } from "@/lib/documentos/catalogo";
import { cn } from "cn";

import { CargadorArchivos } from "./cargador-archivos";
import { ComoObtenerlo } from "./como-obtenerlo";
import { EstadoDocumentoBadge } from "./estado-documento-badge";
import { ListaArchivos } from "./lista-archivos";

const BORDE_ESTADO: Record<DocumentoCliente["estado"], string> = {
  pendiente: "border-border",
  cargado: "border-primary/25",
  aprobado: "border-success/30",
  rechazado: "border-destructive/40 ring-1 ring-destructive/15",
};

/** Tarjeta de un documento en el portal: qué es, cómo obtenerlo, archivos y carga. */
export function TarjetaDocumentoCliente({
  documento,
  numero,
}: {
  documento: DocumentoCliente;
  numero: number;
}) {
  const info = INFO_DOCUMENTO[esTipoDocumento(documento.tipo) ? documento.tipo : "otro"];
  const aprobado = documento.estado === "aprobado";

  return (
    <article
      id={`documento-${documento.id}`}
      className={cn(
        "scroll-mt-20 rounded-xl border bg-card p-4 shadow-xs sm:p-5",
        BORDE_ESTADO[documento.estado],
      )}
    >
      <header className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
            aprobado ? "bg-success-soft text-success" : "bg-primary/10 text-primary",
          )}
        >
          {aprobado ? <CircleCheck className="size-4" /> : numero}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="leading-snug font-semibold text-foreground">{documento.nombre}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <EstadoDocumentoBadge estado={documento.estado} />
            {documento.obligatorio ? null : (
              <span className="text-xs text-muted-foreground">Opcional</span>
            )}
          </div>
        </div>
      </header>

      <div className="mt-3 space-y-3">
        {documento.estado === "rechazado" && documento.motivoRechazo ? (
          <div
            role="alert"
            className="flex gap-2 rounded-lg border border-destructive/25 bg-danger-soft p-3 text-sm"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <div>
              <p className="font-semibold text-destructive">Por qué hay que cargarlo de nuevo</p>
              <p className="text-foreground">{documento.motivoRechazo}</p>
              <p className="mt-1 text-muted-foreground">
                Corrige lo indicado y carga el archivo otra vez. Puedes borrar el anterior.
              </p>
            </div>
          </div>
        ) : null}

        {aprobado ? null : <p className="text-sm text-muted-foreground">{info.paraQue}</p>}

        {documento.instrucciones && !aprobado ? (
          <div className="flex gap-2 rounded-lg bg-info-soft p-3 text-sm">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
            <div>
              <p className="font-semibold text-info">Indicaciones de nuestro equipo</p>
              <p className="whitespace-pre-line text-foreground">{documento.instrucciones}</p>
            </div>
          </div>
        ) : null}

        {aprobado ? null : <ComoObtenerlo tipo={documento.tipo} />}

        {documento.archivos.length ? (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Archivos cargados ({documento.archivos.length})
            </p>
            <ListaArchivos
              archivos={documento.archivos}
              eliminar={aprobado ? undefined : eliminarArchivoCliente}
            />
          </div>
        ) : null}

        {aprobado ? (
          <p className="flex items-center gap-2 text-sm text-success">
            <CircleCheck className="size-4" aria-hidden />
            Aprobado. No tienes que hacer nada más con este documento.
          </p>
        ) : (
          <>
            {documento.estado === "cargado" ? (
              <p className="flex items-start gap-2 text-sm text-info">
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                Lo recibimos y lo estamos revisando. Si te falta alguna página, puedes agregarla.
              </p>
            ) : null}
            <CargadorArchivos
              documentoId={documento.id}
              preparar={prepararCargaCliente}
              confirmar={confirmarCargaCliente}
              conArchivos={documento.archivos.length > 0}
            />
          </>
        )}
      </div>
    </article>
  );
}
