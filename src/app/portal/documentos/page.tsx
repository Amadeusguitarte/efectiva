import { CircleAlert, MessageCircle, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ColumnaAyuda } from "@/components/documentos/portal/columna-ayuda";
import { SaludoDocumentos } from "@/components/documentos/portal/saludo-documentos";
import { TarjetaPasoDocumento } from "@/components/documentos/portal/tarjeta-paso-documento";
import { PreguntasDocumentos } from "@/components/documentos/preguntas-documentos";
import { FranjaPortal } from "@/components/portal/franja-portal";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/config/site";
import { requerirCliente } from "@/lib/auth/sesion";
import { obtenerMisDocumentos } from "@/lib/datos/documentos";
import { requiereAccionDelCliente } from "@/lib/documentos/estados";

export const metadata: Metadata = { title: "Mis documentos" };

function Encabezado({ progreso }: { progreso?: { completados: number; total: number } }) {
  return (
    <FranjaPortal
      titulo="Mis documentos"
      descripcion="Aquí puedes subir tus documentos paso a paso."
      progreso={progreso}
    />
  );
}

function BotonWhatsApp() {
  return (
    <Button asChild variant="outline" className="h-12 text-base">
      <a
        href={whatsappUrl("Hola, tengo una duda sobre los documentos de mi proceso.")}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MessageCircle className="size-5" />
        Escribir por WhatsApp
      </a>
    </Button>
  );
}

export default async function Page() {
  const [datos, usuario] = await Promise.all([obtenerMisDocumentos(), requerirCliente()]);

  if (datos.estado === "sin_migracion") {
    return (
      <>
        <Encabezado />
        <Alert>
          <CircleAlert />
          <AlertTitle className="text-base">Esta sección aún no está habilitada</AlertTitle>
          <AlertDescription className="text-base">
            Estamos terminando de configurarla. Mientras tanto, escríbenos si necesitas enviarnos
            algo.
          </AlertDescription>
        </Alert>
        <div className="mt-4">
          <BotonWhatsApp />
        </div>
      </>
    );
  }

  if (datos.estado === "sin_expediente") {
    return (
      <>
        <Encabezado />
        <Alert>
          <CircleAlert />
          <AlertTitle className="text-base">Estamos preparando tu expediente</AlertTitle>
          <AlertDescription className="text-base">
            Cuando tu cuenta quede vinculada a tu proceso verás aquí tus documentos.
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
          <AlertTitle className="text-base text-warning">
            Primero autoriza el tratamiento de tus datos
          </AlertTitle>
          <AlertDescription className="text-base">
            Para recibir tus documentos necesitamos tu autorización, como lo exige la Ley 1581 de
            2012. Acéptala en «Mi proceso» y vuelve aquí.
          </AlertDescription>
        </Alert>
        <Button asChild className="mt-4 h-12 text-base">
          <Link href="/portal">Ir a «Mi proceso»</Link>
        </Button>
      </>
    );
  }

  const { documentos } = datos;
  // Se abre primero lo que requiere corrección y, si no hay, el primer documento pendiente.
  const primeroPorHacer = (
    documentos.find((d) => d.estado === "rechazado") ??
    documentos.find((d) => requiereAccionDelCliente(d.estado))
  )?.id;

  return (
    <>
      <Encabezado
        progreso={
          documentos.length
            ? { completados: datos.resumen.aprobados, total: datos.resumen.total }
            : undefined
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <SaludoDocumentos
            nombre={datos.nombre}
            avatarUrl={usuario.avatarUrl}
            resumen={datos.resumen}
          />
          <section aria-labelledby="titulo-documentos-requeridos" className="space-y-4">
            <div>
              <h2
                id="titulo-documentos-requeridos"
                className="text-2xl font-bold text-portal-titulo"
              >
                Documentos requeridos
              </h2>
              <p className="text-base text-muted-foreground">
                Sube cada documento cuando lo tengas. No es necesario hacerlo todos hoy.
              </p>
            </div>
            {documentos.length ? (
              <ol className="space-y-3" aria-label="Tus documentos, paso a paso">
                {documentos.map((documento, indice) => (
                  <TarjetaPasoDocumento
                    key={documento.id}
                    documento={documento}
                    paso={indice + 1}
                    total={documentos.length}
                    iaDisponible={datos.iaDisponible}
                    abiertoInicial={documento.id === primeroPorHacer}
                  />
                ))}
              </ol>
            ) : (
              <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
                <p className="text-lg font-semibold">Tu lista aún no está lista</p>
                <p className="mt-1 text-base text-muted-foreground">
                  Nuestro equipo la está preparando. Escríbenos si tienes dudas.
                </p>
                <div className="mt-4">
                  <BotonWhatsApp />
                </div>
              </div>
            )}
          </section>
          <PreguntasDocumentos />
        </div>
        <ColumnaAyuda />
      </div>
    </>
  );
}
