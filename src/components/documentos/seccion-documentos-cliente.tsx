import { CircleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  MENSAJE_MIGRACION_DOCUMENTOS,
  obtenerDocumentosCliente,
  type DocumentoCliente,
} from "@/lib/datos/documentos";
import type { ResumenDocumentos } from "@/lib/documentos/estados";

import { FilaDocumentoEquipo } from "./fila-documento-equipo";
import { GestionListaDocumentos } from "./gestion-lista-documentos";
import { ProgresoDocumentos } from "./progreso-documentos";

/** Contenido de la sección (sin cargar datos), reutilizable con datos de ejemplo. */
export function ContenidoDocumentosCliente({
  clienteId,
  documentos,
  resumen,
  tieneMatriz,
}: {
  clienteId: string;
  documentos: DocumentoCliente[];
  resumen: ResumenDocumentos;
  tieneMatriz: boolean;
}) {
  return (
    <CardContent className="grid gap-4">
      {documentos.length ? <ProgresoDocumentos resumen={resumen} /> : null}
      <GestionListaDocumentos
        clienteId={clienteId}
        tieneMatriz={tieneMatriz}
        hayDocumentos={documentos.length > 0}
      />
      {documentos.length ? (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {documentos.map((documento) => (
            <FilaDocumentoEquipo key={documento.id} documento={documento} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Aún no hay documentos pedidos. Genera la lista desde la matriz: el sistema lee la ficha y
          pide la cédula, el REDAM, los soportes de ingresos, un certificado por cada acreedor y los
          documentos de bienes y procesos que apliquen.
        </p>
      )}
    </CardContent>
  );
}

/** Sección «Documentos» de la ficha del cliente en el panel. */
export async function SeccionDocumentosCliente({ clienteId }: { clienteId: string }) {
  const datos = await obtenerDocumentosCliente(clienteId);

  return (
    <Card id="documentos" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Documentos</CardTitle>
        <CardDescription>
          Lo que el cliente debe cargar desde su portal. Revisa, aprueba o rechaza con un motivo.
        </CardDescription>
      </CardHeader>
      {datos.disponible ? (
        <ContenidoDocumentosCliente
          clienteId={clienteId}
          documentos={datos.documentos}
          resumen={datos.resumen}
          tieneMatriz={datos.tieneMatriz}
        />
      ) : (
        <CardContent>
          <Alert className="border-warning/30 bg-warning-soft">
            <CircleAlert className="text-warning" />
            <AlertDescription>{MENSAJE_MIGRACION_DOCUMENTOS}</AlertDescription>
          </Alert>
        </CardContent>
      )}
    </Card>
  );
}
