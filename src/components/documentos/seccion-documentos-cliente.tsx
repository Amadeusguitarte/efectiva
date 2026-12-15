import { CircleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MENSAJE_MIGRACION_DOCUMENTOS, obtenerDocumentosCliente } from "@/lib/datos/documentos";

import { FilaDocumentoEquipo } from "./fila-documento-equipo";
import { GestionListaDocumentos } from "./gestion-lista-documentos";
import { HistorialDocumentos } from "./historial-documentos";
import { ProgresoDocumentos } from "./progreso-documentos";

/** Sección «Documentos» de la ficha del cliente en el panel (administradores y abogados). */
export async function SeccionDocumentosCliente({
  clienteId,
  esAdmin,
}: {
  clienteId: string;
  esAdmin: boolean;
}) {
  const datos = await obtenerDocumentosCliente(clienteId);

  return (
    <Card id="documentos" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Documentos</CardTitle>
        <CardDescription>
          Lo que el cliente sube desde su portal. Revisa, aprueba, solicita corrección o agrega una
          observación: el cliente recibe un aviso en cada caso.
        </CardDescription>
      </CardHeader>
      {datos.disponible ? (
        <CardContent className="grid gap-4">
          {datos.documentos.length ? <ProgresoDocumentos resumen={datos.resumen} /> : null}
          <GestionListaDocumentos clienteId={clienteId} faltaListaBase={datos.faltaListaBase} />
          {datos.documentos.length ? (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {datos.documentos.map((documento) => (
                <FilaDocumentoEquipo
                  key={documento.id}
                  documento={documento}
                  redaccion={documento.redaccion}
                  esAdmin={esAdmin}
                />
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Este cliente no tiene documentos. Usa «Restablecer lista base» para crear los 10
              documentos del proceso.
            </p>
          )}
          <HistorialDocumentos entradas={datos.historial} />
        </CardContent>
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
