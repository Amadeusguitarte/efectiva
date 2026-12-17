"use client";

import { Download, ExternalLink, Eye, ListOrdered } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { esTipoConPlantilla, PLANTILLAS } from "@/lib/documentos/plantillas";
import type { RecursosVisibles } from "@/lib/documentos/recursos";

import { VistaEjemplo } from "./vista-ejemplo";

const CLASE_BOTON = "h-12 justify-start text-base [&_svg:not([class*='size-'])]:size-5";

/** «Ir al sitio»: abre la página oficial en otra pestaña. */
export function BotonIrAlSitio({ url, grande = false }: { url: string; grande?: boolean }) {
  return (
    <Button asChild variant={grande ? "default" : "outline"} className={CLASE_BOTON}>
      <a href={url} target="_blank" rel="noopener noreferrer">
        <ExternalLink />
        Ir al sitio
        <span className="sr-only"> (se abre en otra pestaña)</span>
      </a>
    </Button>
  );
}

/** «Ver paso a paso»: la guía numerada en una ventana, con el botón para ir al sitio. */
export function GuiaPasoAPaso({
  nombre,
  pasos,
  sitio,
}: {
  nombre: string;
  pasos: readonly string[];
  sitio: string | null;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className={CLASE_BOTON}>
          <ListOrdered />
          Ver paso a paso
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Paso a paso: {nombre}</DialogTitle>
          <DialogDescription className="text-base">
            Sigue estos pasos con calma. Puedes volver aquí cuando quieras.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-4">
          {pasos.map((paso, indice) => (
            <li key={indice} className="flex gap-3">
              <span
                aria-hidden
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground"
              >
                {indice + 1}
              </span>
              <p className="pt-1 text-base leading-relaxed text-foreground">
                <span className="sr-only">Paso {indice + 1}: </span>
                {paso}
              </p>
            </li>
          ))}
        </ol>
        {sitio ? (
          <DialogFooter>
            <BotonIrAlSitio url={sitio} grande />
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** «Ver ejemplo»: en pantalla (borrador) o el archivo que subió el equipo. */
export function BotonVerEjemplo({ tipo, recursos }: { tipo: string; recursos: RecursosVisibles }) {
  if (!recursos.ejemploUrl) return null;

  if (recursos.ejemploPersonalizado || !esTipoConPlantilla(tipo)) {
    return (
      <Button asChild variant="outline" className={CLASE_BOTON}>
        <a href={recursos.ejemploUrl} target="_blank" rel="noopener noreferrer">
          <Eye />
          Ver ejemplo
        </a>
      </Button>
    );
  }

  const plantilla = PLANTILLAS[tipo];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className={CLASE_BOTON}>
          <Eye />
          Ver ejemplo
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Ejemplo: {plantilla.titulo}</DialogTitle>
          <DialogDescription className="text-base">
            Así se ve un formato bien diligenciado.
          </DialogDescription>
        </DialogHeader>
        <VistaEjemplo plantilla={plantilla} />
        <DialogFooter>
          <Button asChild variant="outline" className={CLASE_BOTON}>
            <a href={recursos.ejemploUrl}>
              <Download />
              Descargar ejemplo en Word
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** «Descargar formato»: el formato en blanco para llenar. */
export function BotonDescargarFormato({
  url,
  texto = "Descargar formato",
  principal = false,
}: {
  url: string;
  texto?: string;
  principal?: boolean;
}) {
  return (
    <Button asChild variant={principal ? "default" : "outline"} className={CLASE_BOTON}>
      <a href={url}>
        <Download />
        {texto}
      </a>
    </Button>
  );
}

/** Los botones de ayuda de un documento, en el orden del Word: formato, ejemplo, sitio y guía. */
export function BotonesAyuda({
  tipo,
  nombre,
  recursos,
  incluirFormato = true,
  enLinea = false,
}: {
  tipo: string;
  nombre: string;
  recursos: RecursosVisibles;
  incluirFormato?: boolean;
  /** En fila (sub-fila del documento): el primer botón, formato o sitio, va resaltado. */
  enLinea?: boolean;
}) {
  const formato = incluirFormato ? recursos.formatoUrl : null;
  const hayAlgo = formato || recursos.ejemploUrl || recursos.sitio || recursos.guia.length;
  if (!hayAlgo) return null;
  return (
    <div
      className={cn(
        enLinea
          ? "grid gap-2 sm:flex sm:flex-wrap [&>*]:sm:min-w-44 [&>*]:sm:justify-center"
          : "grid gap-2 sm:grid-cols-2",
      )}
    >
      {formato ? <BotonDescargarFormato url={formato} principal={enLinea} /> : null}
      <BotonVerEjemplo tipo={tipo} recursos={recursos} />
      {recursos.sitio ? (
        <BotonIrAlSitio url={recursos.sitio.url} grande={enLinea && !formato} />
      ) : null}
      {recursos.guia.length ? (
        <GuiaPasoAPaso nombre={nombre} pasos={recursos.guia} sitio={recursos.sitio?.url ?? null} />
      ) : null}
    </div>
  );
}
