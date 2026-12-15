import { CircleAlert, ClipboardList, MessageCircle, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PreguntasDocumentos } from "@/components/documentos/preguntas-documentos";
import { VistaDocumentosCliente } from "@/components/documentos/vista-documentos-cliente";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/config/site";
import { obtenerMisDocumentos } from "@/lib/datos/documentos";

export const metadata: Metadata = { title: "Mis documentos" };

function Encabezado() {
  return (
    <div className="mb-6 space-y-1">
      <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Mis documentos</h1>
      <p className="text-muted-foreground">
        Carga aquí los documentos que necesitamos para tu proceso. Puedes hacerlo desde el celular.
      </p>
    </div>
  );
}

function BotonWhatsApp() {
  return (
    <Button asChild variant="outline">
      <a
        href={whatsappUrl("Hola, tengo una duda sobre los documentos de mi proceso.")}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MessageCircle />
        Escribir por WhatsApp
      </a>
    </Button>
  );
}

export default async function Page() {
  const datos = await obtenerMisDocumentos();

  if (datos.estado === "sin_migracion") {
    return (
      <>
        <Encabezado />
        <Alert>
          <CircleAlert />
          <AlertTitle>La carga de documentos aún no está habilitada</AlertTitle>
          <AlertDescription>
            Estamos terminando de configurarla. Mientras tanto, escríbenos si necesitas enviarnos
            algo.
          </AlertDescription>
        </Alert>
      </>
    );
  }

  if (datos.estado === "sin_expediente") {
    return (
      <>
        <Encabezado />
        <Alert>
          <CircleAlert />
          <AlertTitle>Estamos preparando tu expediente</AlertTitle>
          <AlertDescription>
            Cuando tu cuenta quede vinculada a tu proceso verás aquí la lista de documentos.
          </AlertDescription>
        </Alert>
        <div className="mt-4">
          <BotonWhatsApp />
        </div>
      </>
    );
  }

  if (!datos.consentimientoVigente) {
    return (
      <>
        <Encabezado />
        <Alert className="border-warning/30 bg-warning-soft">
          <ShieldCheck className="text-warning" />
          <AlertTitle className="text-warning">
            Primero autoriza el tratamiento de tus datos
          </AlertTitle>
          <AlertDescription>
            Para recibir tus documentos necesitamos tu autorización, como lo exige la Ley 1581 de
            2012. Acéptala en «Mi proceso» y vuelve aquí.
          </AlertDescription>
        </Alert>
        <Button asChild className="mt-4">
          <Link href="/portal">Ir a «Mi proceso»</Link>
        </Button>
      </>
    );
  }

  if (datos.documentos.length === 0) {
    return (
      <>
        <Encabezado />
        <div className="space-y-6">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card p-8 text-center">
            <ClipboardList className="size-10 text-primary" aria-hidden />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Tu lista aún no está lista</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Nuestro equipo la prepara después de estudiar tu caso. Cuando esté, verás aquí cada
                documento con las instrucciones para obtenerlo.
              </p>
            </div>
            <BotonWhatsApp />
          </div>
          <PreguntasDocumentos />
        </div>
      </>
    );
  }

  return (
    <>
      <Encabezado />
      <VistaDocumentosCliente documentos={datos.documentos} resumen={datos.resumen} />
    </>
  );
}
