import { History } from "lucide-react";

import type { EntradaHistorial } from "@/lib/datos/documentos";
import { formatearFechaHora } from "@/lib/formato";

const ACCIONES: Record<string, string> = {
  solicitado: "Documento pedido",
  archivo_cargado: "Archivo cargado",
  archivo_eliminado: "Archivo eliminado",
  estado: "Cambio de estado",
  respuestas: "Respuestas guardadas",
  observacion: "Observación",
  redaccion_solicitada: "Pidió redactar con IA",
  redaccion_aprobada: "Aprobó el informe redactado",
  quitado: "Documento quitado",
};

/** Historial de acciones de los documentos: quién hizo qué y cuándo (Word, sección 20). */
export function HistorialDocumentos({ entradas }: { entradas: EntradaHistorial[] }) {
  if (!entradas.length) return null;
  return (
    <details className="group rounded-lg border">
      <summary className="flex cursor-pointer items-center gap-2 p-3 text-sm font-medium">
        <History className="size-4 text-muted-foreground" aria-hidden />
        Historial de documentos
        <span className="text-muted-foreground">({entradas.length})</span>
      </summary>
      <ol className="max-h-96 divide-y overflow-y-auto border-t text-sm">
        {entradas.map((entrada) => (
          <li key={entrada.id} className="grid gap-0.5 px-3 py-2">
            <p>
              <span className="font-medium">{ACCIONES[entrada.accion] ?? entrada.accion}</span>
              {" · "}
              {entrada.documento}
            </p>
            {entrada.detalle ? (
              <p className="line-clamp-2 text-muted-foreground">{entrada.detalle}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {formatearFechaHora(entrada.fecha)} · {entrada.autor ?? "Sistema"}
            </p>
          </li>
        ))}
      </ol>
    </details>
  );
}
