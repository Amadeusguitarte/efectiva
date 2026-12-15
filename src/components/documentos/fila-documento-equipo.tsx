import { CircleAlert, MessageSquareText, Sparkles } from "lucide-react";

import {
  confirmarCargaEquipo,
  eliminarArchivoEquipo,
  prepararCargaEquipo,
} from "@/app/admin/documentos/acciones";
import type { DocumentoCliente, RedaccionInforme } from "@/lib/datos/documentos";
import { describirRespuestas } from "@/lib/documentos/respuestas";
import { formatearFechaHora } from "@/lib/formato";
import { cn } from "cn";

import { AccionesRevision } from "./acciones-revision";
import { CargadorArchivos } from "./cargador-archivos";
import { EstadoDocumentoBadge } from "./estado-documento-badge";
import { ListaArchivos } from "./lista-archivos";

const ESTADOS_REDACCION: Record<RedaccionInforme["estado"], string> = {
  pendiente: "en espera",
  procesando: "redactando",
  lista: "borrador listo, sin aprobar",
  fallida: "falló",
  aprobada: "aprobada por el cliente",
};

/** Lo que escribió el cliente y lo que aprobó, para que el equipo compare (Word, sección 6). */
function RedaccionEquipo({ redaccion }: { redaccion: RedaccionInforme }) {
  return (
    <details className="group rounded-lg border bg-surface-soft p-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
        <Sparkles className="size-4 text-primary" aria-hidden />
        Redacción con ayuda de IA · {ESTADOS_REDACCION[redaccion.estado]}
        {redaccion.veracidadConfirmadaAt
          ? ` · veracidad confirmada el ${formatearFechaHora(redaccion.veracidadConfirmadaAt)}`
          : null}
      </summary>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            Relato del cliente
          </p>
          <p className="max-h-72 overflow-y-auto whitespace-pre-line">{redaccion.relato}</p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            {redaccion.estado === "aprobada" ? "Texto aprobado" : "Borrador"}
          </p>
          <p className="max-h-72 overflow-y-auto whitespace-pre-line">
            {redaccion.texto ?? redaccion.error ?? "Sin texto todavía."}
          </p>
        </div>
      </div>
    </details>
  );
}

/** Un documento requerido en el panel: estado, archivos, respuestas, revisión y carga. */
export function FilaDocumentoEquipo({
  documento,
  redaccion,
  esAdmin,
  className,
}: {
  documento: DocumentoCliente;
  redaccion?: RedaccionInforme | null;
  /** Solo el administrador quita documentos o borra archivos. */
  esAdmin: boolean;
  className?: string;
}) {
  const detalle = [
    documento.origen === "automatico" ? "Lista base" : "Pedido por el equipo",
    documento.obligatorio ? null : "Opcional",
    documento.cargadoAt ? `Cargado el ${formatearFechaHora(documento.cargadoAt)}` : null,
    documento.revisadoAt && (documento.estado === "aprobado" || documento.estado === "rechazado")
      ? `Revisado el ${formatearFechaHora(documento.revisadoAt)}`
      : null,
  ].filter(Boolean);
  const respuestas = documento.respuestas ? describirRespuestas(documento.respuestas) : [];

  return (
    <li
      className={cn(
        "grid gap-3 p-4",
        (documento.estado === "cargado" || documento.estado === "en_revision") && "bg-info-soft/40",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium text-foreground">
            {documento.nombre}
            {documento.referencia ? (
              <span className="font-normal text-muted-foreground"> · {documento.referencia}</span>
            ) : null}
          </p>
          <p className="text-xs text-muted-foreground">{detalle.join(" · ")}</p>
        </div>
        <EstadoDocumentoBadge estado={documento.estado} />
      </div>

      {documento.estado === "rechazado" && documento.motivoRechazo ? (
        <p className="flex gap-2 rounded-md bg-danger-soft p-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Corrección pedida: {documento.motivoRechazo}
        </p>
      ) : null}
      {documento.observacion ? (
        <p className="flex gap-2 rounded-md bg-info-soft p-2 text-sm text-foreground">
          <MessageSquareText className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          <span>
            <span className="font-medium">Observación para el cliente: </span>
            {documento.observacion}
          </span>
        </p>
      ) : null}
      {documento.instrucciones ? (
        <p className="text-sm whitespace-pre-line text-muted-foreground">
          <span className="font-medium text-foreground">Indicaciones: </span>
          {documento.instrucciones}
        </p>
      ) : null}
      {respuestas.length ? (
        <div className="rounded-md border bg-card p-2 text-sm">
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            Respuestas del cliente
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {respuestas.map((linea) => (
              <li key={linea}>{linea}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {redaccion ? <RedaccionEquipo redaccion={redaccion} /> : null}

      <ListaArchivos
        archivos={documento.archivos}
        eliminar={esAdmin ? eliminarArchivoEquipo : undefined}
        mostrarAutor
      />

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
            tieneContenido={documento.archivos.length > 0 || documento.respondido}
            observacion={documento.observacion}
            esAdmin={esAdmin}
          />
        </div>
      </div>
    </li>
  );
}
