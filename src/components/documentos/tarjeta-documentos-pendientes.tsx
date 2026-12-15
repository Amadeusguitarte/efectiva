import { ArrowRight, FolderUp } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obtenerResumenMisDocumentos } from "@/lib/datos/documentos";
import type { ResumenDocumentos } from "@/lib/documentos/estados";

import { ProgresoDocumentos } from "./progreso-documentos";

function descripcion(resumen: ResumenDocumentos): string {
  if (resumen.rechazados) {
    return resumen.rechazados === 1
      ? "Hay 1 documento que debes cargar de nuevo."
      : `Hay ${resumen.rechazados} documentos que debes cargar de nuevo.`;
  }
  if (resumen.pendientes) {
    return resumen.pendientes === 1
      ? "Te falta 1 documento por cargar."
      : `Te faltan ${resumen.pendientes} documentos por cargar.`;
  }
  if (resumen.enRevision) return "Estamos revisando los documentos que cargaste.";
  return "Todos tus documentos están aprobados.";
}

/** Tarjeta compacta de «Mi proceso» con el avance de los documentos; nada si no hay lista. */
export async function TarjetaDocumentosPendientes() {
  const resumen = await obtenerResumenMisDocumentos();
  return resumen ? <ResumenDocumentosPortal resumen={resumen} /> : null;
}

export function ResumenDocumentosPortal({ resumen }: { resumen: ResumenDocumentos }) {
  const porHacer = resumen.porCargar > 0;

  return (
    <Card className={porHacer ? "border-primary/30" : undefined}>
      <CardHeader className="flex flex-row items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <FolderUp className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1.5">
          <CardTitle className="text-lg">
            {porHacer ? "Documentos pendientes" : "Tus documentos"}
          </CardTitle>
          <CardDescription>{descripcion(resumen)}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <ProgresoDocumentos resumen={resumen} />
        <Button asChild size="lg" variant={porHacer ? "default" : "outline"}>
          <Link href="/portal/documentos">
            {porHacer ? "Cargar documentos" : "Ver documentos"}
            <ArrowRight />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
