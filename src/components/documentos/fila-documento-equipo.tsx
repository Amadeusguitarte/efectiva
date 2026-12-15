import { CircleAlert } from "lucide-react";

import {
  confirmarCargaEquipo,
  eliminarArchivoEquipo,
  prepararCargaEquipo,
} from "@/app/admin/documentos/acciones";
import type { DocumentoCliente } from "@/lib/datos/documentos";
import { formatearFechaHora } from "@/lib/formato";
import { cn } from "cn";

import { AccionesRevision } from "./acciones-revision";
import { CargadorArchivos } from "./cargador-archivos";
import { EstadoDocumentoBadge } from "./estado-documento-badge";
import { ListaArchivos } from "./lista-archivos";

/** Un documento requerido en el panel: estado, archivos, revisión y carga en nombre del cliente. */
export function FilaDocumentoEquipo({
  documento,
  className,
}: {
  documento: DocumentoCliente;
  className?: string;
}) {
  const detalle = [
    documento.origen === "automatico" ? "Desde la matriz" : "Pedido por el equipo",
    documento.obligatorio ? null : "Opcional",
    documento.cargadoAt ? `Cargado el ${formatearFechaHora(documento.cargadoAt)}` : null,
    documento.revisadoAt && (documento.estado === "aprobado" || documento.estado === "rechazado")
      ? `Revisado el ${formatearFechaHora(documento.revisadoAt)}`
      : null,
  ].filter(Boolean);

  return (
    <li
      className={cn(
        "grid gap-3 p-4",
        documento.estado === "cargado" && "bg-info-soft/40",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium text-foreground">{documento.nombre}</p>
          <p className="text-xs text-muted-foreground">{detalle.join(" · ")}</p>
        </div>
        <EstadoDocumentoBadge estado={documento.estado} vista="equipo" />
      </div>

      {documento.estado === "rechazado" && documento.motivoRechazo ? (
        <p className="flex gap-2 rounded-md bg-danger-soft p-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {documento.motivoRechazo}
        </p>
      ) : null}
      {documento.instrucciones ? (
        <p className="text-sm whitespace-pre-line text-muted-foreground">
          <span className="font-medium text-foreground">Indicaciones: </span>
          {documento.instrucciones}
        </p>
      ) : null}

      <ListaArchivos archivos={documento.archivos} eliminar={eliminarArchivoEquipo} mostrarAutor />

      <div className="flex flex-wrap items-start gap-2">
        <CargadorArchivos
          documentoId={documento.id}
          preparar={prepararCargaEquipo}
          confirmar={confirmarCargaEquipo}
          compacto
        />
        <div className="min-w-0 flex-1 basis-72">
          <AccionesRevision
            documentoId={documento.id}
            nombre={documento.nombre}
            estado={documento.estado}
            tieneArchivos={documento.archivos.length > 0}
          />
        </div>
      </div>
    </li>
  );
}
