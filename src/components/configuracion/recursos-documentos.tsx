"use client";

import { Download, FileText, Loader2, RotateCcw, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  confirmarSubidaRecurso,
  guardarGuiaRecurso,
  prepararSubidaRecurso,
  restablecerRecurso,
} from "@/app/admin/configuracion/documentos/acciones";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL } from "@/lib/acciones";
import {
  ACEPTAR_RECURSOS,
  BUCKET_FORMATOS,
  MAXIMO_PASOS_GUIA,
  RECURSO_MAX_BYTES,
  tipoMimeRecurso,
  type ClaseRecurso,
} from "@/lib/documentos/recursos";
import { createClient } from "@/lib/supabase/client";

export type ArchivoRecursoVista = {
  clase: ClaseRecurso;
  /** Nombre del archivo propio del equipo; null = borrador de la aplicación (Word). */
  nombrePersonalizado: string | null;
  /** Descarga del archivo vigente (`/documentos/formatos/{tipo}/{clase}`). */
  url: string;
};

export type TarjetaRecursoDocumentoProps = {
  tipo: string;
  nombre: string;
  descripcion: string;
  /** Enlace vigente (el del equipo o el del catálogo). */
  enlace: string;
  enlacePredeterminado: string;
  /** Guía vigente, un paso por línea. */
  guia: string;
  guiaPredeterminada: string;
  personalizado: boolean;
  actualizado: string | null;
  archivos: ArchivoRecursoVista[];
};

const TITULO_CLASE: Record<ClaseRecurso, string> = {
  formato: "Formato para diligenciar",
  ejemplo: "Ejemplo diligenciado",
};

function ArchivoRecurso({ tipo, archivo }: { tipo: string; archivo: ArchivoRecursoVista }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [restableciendo, iniciarRestablecer] = useTransition();
  const ocupado = subiendo || restableciendo;

  async function alSeleccionar(seleccionado: File | undefined) {
    if (!seleccionado) return;
    const tipoMime = tipoMimeRecurso(seleccionado.name, seleccionado.type);
    if (!tipoMime) {
      toast.error("Sube un PDF, un Word, un Excel o una imagen JPG o PNG.");
      return;
    }
    if (seleccionado.size > RECURSO_MAX_BYTES) {
      toast.error("El archivo supera el máximo de 10 MB.");
      return;
    }

    setSubiendo(true);
    try {
      const preparacion = await prepararSubidaRecurso({
        tipo,
        clase: archivo.clase,
        nombre: seleccionado.name,
        tipoMime,
        tamano: seleccionado.size,
      });
      if (!preparacion.ok) throw new Error(preparacion.mensaje);

      const { error } = await createClient()
        .storage.from(BUCKET_FORMATOS)
        .uploadToSignedUrl(preparacion.ruta, preparacion.token, seleccionado, {
          contentType: preparacion.tipoMime,
        });
      if (error) throw new Error("No pudimos subir el archivo. Inténtalo de nuevo.");

      const confirmacion = await confirmarSubidaRecurso({
        tipo,
        clase: archivo.clase,
        ruta: preparacion.ruta,
        nombre: seleccionado.name,
      });
      if (!confirmacion.ok) throw new Error(confirmacion.mensaje);

      toast.success(confirmacion.mensaje);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos subir el archivo.");
    } finally {
      setSubiendo(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  function volverAlBorrador() {
    if (!window.confirm("¿Borrar el archivo del equipo y volver al borrador de la aplicación?")) {
      return;
    }
    iniciarRestablecer(async () => {
      const resultado = await restablecerRecurso({ tipo, clase: archivo.clase });
      if (resultado.ok) {
        toast.success(resultado.mensaje);
        router.refresh();
      } else {
        toast.error(resultado.mensaje);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed bg-surface-soft p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <FileText className="size-5" />
        </div>
        <div className="min-w-0 text-sm">
          <p className="font-medium text-foreground">{TITULO_CLASE[archivo.clase]}</p>
          <p className="truncate text-muted-foreground">
            {archivo.nombrePersonalizado
              ? `Archivo del equipo: ${archivo.nombrePersonalizado}`
              : "Borrador de la aplicación (Word)"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={archivo.url}>
            <Download />
            Descargar
          </a>
        </Button>
        <input
          ref={entrada}
          type="file"
          accept={ACEPTAR_RECURSOS}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(evento) => alSeleccionar(evento.target.files?.[0])}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={ocupado}
          onClick={() => entrada.current?.click()}
        >
          {subiendo ? <Loader2 className="animate-spin" /> : <Upload />}
          {subiendo ? "Subiendo…" : archivo.nombrePersonalizado ? "Reemplazar" : "Subir el nuestro"}
        </Button>
        {archivo.nombrePersonalizado ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={ocupado}
            onClick={volverAlBorrador}
          >
            {restableciendo ? <Loader2 className="animate-spin" /> : <RotateCcw />}
            Volver al borrador
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function FormularioGuia(props: TarjetaRecursoDocumentoProps) {
  const [estado, accion] = useActionState(guardarGuiaRecurso, ESTADO_INICIAL);
  const [enlace, setEnlace] = useState(estado.valores?.enlace ?? props.enlace);
  const [guia, setGuia] = useState(estado.valores?.guia ?? props.guia);
  const pasos = guia.split("\n").filter((linea) => linea.trim()).length;
  const cambiado = enlace !== props.enlacePredeterminado || guia !== props.guiaPredeterminada;

  return (
    <form action={accion} className="grid gap-4" noValidate>
      <MensajeFormulario estado={estado} />
      <input type="hidden" name="tipo" value={props.tipo} />

      <Campo
        etiqueta="Enlace del botón «Ir al sitio»"
        opcional
        errores={estado.errores?.enlace}
        ayuda="Página oficial donde el cliente obtiene el documento. Escribe la dirección completa, empezando por https://"
      >
        {(control) => (
          <Input
            {...control}
            name="enlace"
            type="url"
            inputMode="url"
            placeholder="https://"
            maxLength={300}
            value={enlace}
            onChange={(evento) => setEnlace(evento.target.value)}
          />
        )}
      </Campo>

      <Campo
        etiqueta="Guía paso a paso"
        opcional
        errores={estado.errores?.guia}
        ayuda={`Un paso por línea (${pasos} de ${MAXIMO_PASOS_GUIA}). Frases cortas y sencillas: la leen personas mayores. ${
          props.guiaPredeterminada
            ? "Si la dejas vacía, se usa la guía de la aplicación."
            : "Si la dejas vacía, no se muestra guía."
        }`}
      >
        {(control) => (
          <Textarea
            {...control}
            name="guia"
            rows={7}
            value={guia}
            onChange={(evento) => setGuia(evento.target.value)}
            className="leading-relaxed"
          />
        )}
      </Campo>

      <div className="flex flex-wrap justify-end gap-2">
        {cambiado ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setEnlace(props.enlacePredeterminado);
              setGuia(props.guiaPredeterminada);
            }}
          >
            <RotateCcw />
            Usar el texto de la aplicación
          </Button>
        ) : null}
        <BotonEnviar textoPendiente="Guardando…">Guardar enlace y guía</BotonEnviar>
      </div>
    </form>
  );
}

/** Tarjeta de un documento en Configuración → Formatos y guías. */
export function TarjetaRecursoDocumento(props: TarjetaRecursoDocumentoProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{props.nombre}</CardTitle>
          {props.personalizado ? <Badge variant="secondary">Personalizado</Badge> : null}
        </div>
        <CardDescription>
          {props.descripcion}
          {props.actualizado ? ` Última actualización: ${props.actualizado}.` : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {props.archivos.length ? (
          <div className="grid gap-3">
            {props.archivos.map((archivo) => (
              <ArchivoRecurso key={archivo.clase} tipo={props.tipo} archivo={archivo} />
            ))}
          </div>
        ) : null}
        <FormularioGuia {...props} />
      </CardContent>
    </Card>
  );
}
