"use client";

import { Camera, CircleAlert, CircleCheck, FolderUp, Loader2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  ACEPTAR_ARCHIVOS,
  validarArchivo,
  type ResultadoOperacion,
  type ResultadoPreparacion,
} from "@/lib/documentos/archivos";
import { FORMATOS_ACEPTADOS } from "@/lib/documentos/catalogo";
import { env } from "@/lib/env";
import { cn } from "cn";

type DatosArchivo = { nombre: string; tipo: string; tamano: number };

type CargadorArchivosProps = {
  documentoId: string;
  /** Server Action que valida y devuelve la URL firmada; el servidor decide la ruta. */
  preparar: (documentoId: string, archivo: DatosArchivo) => Promise<ResultadoPreparacion>;
  /** Server Action que comprueba el archivo subido y lo registra. */
  confirmar: (
    documentoId: string,
    cargaId: string,
    archivo: DatosArchivo,
  ) => Promise<ResultadoOperacion>;
  /** Versión reducida para el panel del equipo. */
  compacto?: boolean;
  /** Ya hay archivos: el texto invita a agregar más. */
  conArchivos?: boolean;
  /** Texto del botón principal (por ejemplo «Subir Datacrédito»). */
  textoBoton?: string;
  /** Ofrece «Tomar foto» en el celular. */
  camara?: boolean;
};

type Carga = {
  clave: string;
  nombre: string;
  progreso: number;
  estado: "esperando" | "subiendo" | "listo" | "error";
  mensaje?: string;
};

function mensajeDeError(estado: number, cuerpo: string): string {
  if (estado === 413 || /too large|size/i.test(cuerpo)) {
    return "El archivo pesa más de 10 MB. Sube uno más liviano o una foto.";
  }
  if (estado === 415 || /mime|type/i.test(cuerpo)) {
    return "Ese tipo de archivo no se puede subir. Sube un PDF, un Word, un Excel o una foto (JPG o PNG).";
  }
  if (estado === 400 && /exist|duplicate/i.test(cuerpo)) {
    return "Este archivo ya se estaba cargando. Recarga la página.";
  }
  return "No pudimos subir el archivo. Revisa tu conexión e inténtalo de nuevo.";
}

/** Sube el archivo a la URL firmada mostrando el avance (fetch no informa el progreso de subida). */
function subirConProgreso(url: string, archivo: Blob, alAvanzar: (porcentaje: number) => void) {
  return new Promise<void>((resolver, rechazar) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("apikey", env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    xhr.upload.onprogress = (evento) => {
      if (evento.lengthComputable) alAvanzar(Math.round((evento.loaded / evento.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolver();
      else rechazar(new Error(mensajeDeError(xhr.status, xhr.responseText)));
    };
    xhr.onerror = () =>
      rechazar(
        new Error("Se perdió la conexión mientras subíamos el archivo. Inténtalo de nuevo."),
      );
    const cuerpo = new FormData();
    cuerpo.append("cacheControl", "3600");
    cuerpo.append("", archivo);
    xhr.send(cuerpo);
  });
}

/**
 * Carga de archivos de un documento: botón grande para elegir archivos (varios a la vez), botón de
 * cámara en el celular y arrastrar y soltar en el computador. Sube uno a uno con barra de avance.
 */
export function CargadorArchivos({
  documentoId,
  preparar,
  confirmar,
  compacto = false,
  conArchivos = false,
  textoBoton = "Subir documento",
  camara = true,
}: CargadorArchivosProps) {
  const router = useRouter();
  const id = useId();
  const entradaArchivos = useRef<HTMLInputElement>(null);
  const entradaCamara = useRef<HTMLInputElement>(null);
  const [cargas, setCargas] = useState<Carga[]>([]);
  const [arrastrando, setArrastrando] = useState(false);
  const ocupado = cargas.some((c) => c.estado === "esperando" || c.estado === "subiendo");

  function actualizar(clave: string, cambios: Partial<Carga>) {
    setCargas((actuales) => actuales.map((c) => (c.clave === clave ? { ...c, ...cambios } : c)));
  }

  async function cargarUno(archivo: File, clave: string) {
    const validacion = validarArchivo({
      nombre: archivo.name,
      tipo: archivo.type,
      tamano: archivo.size,
    });
    if (!validacion.ok) throw new Error(validacion.mensaje);

    const datos = { nombre: archivo.name, tipo: validacion.tipo, tamano: archivo.size };
    const preparacion = await preparar(documentoId, datos);
    if (!preparacion.ok) throw new Error(preparacion.mensaje);

    // Las fotos HEIC pueden llegar sin tipo: se envían con el tipo que validó el servidor.
    const cuerpo =
      archivo.type === preparacion.tipo ? archivo : new Blob([archivo], { type: preparacion.tipo });
    actualizar(clave, { estado: "subiendo" });
    await subirConProgreso(preparacion.url, cuerpo, (progreso) => actualizar(clave, { progreso }));

    const confirmacion = await confirmar(documentoId, preparacion.cargaId, datos);
    if (!confirmacion.ok) throw new Error(confirmacion.mensaje);
  }

  async function cargar(lista: FileList | File[] | null) {
    const archivos = Array.from(lista ?? []);
    if (!archivos.length || ocupado) return;

    const nuevas: Carga[] = archivos.map((archivo, indice) => ({
      clave: `${Date.now()}-${indice}`,
      nombre: archivo.name || "Foto",
      progreso: 0,
      estado: "esperando",
    }));
    setCargas(nuevas);

    let correctas = 0;
    for (const [indice, archivo] of archivos.entries()) {
      const clave = nuevas[indice]?.clave ?? String(indice);
      try {
        await cargarUno(archivo, clave);
        actualizar(clave, { estado: "listo", progreso: 100 });
        correctas += 1;
      } catch (error) {
        actualizar(clave, {
          estado: "error",
          mensaje: error instanceof Error ? error.message : "No pudimos cargar el archivo.",
        });
      }
    }

    if (entradaArchivos.current) entradaArchivos.current.value = "";
    if (entradaCamara.current) entradaCamara.current.value = "";

    if (correctas) {
      toast.success(
        correctas === 1 ? "Archivo cargado." : `${correctas} archivos cargados.`,
        compacto
          ? undefined
          : { description: "Hemos recibido tu documento. Lo revisaremos pronto." },
      );
      router.refresh();
      // Las correctas ya aparecen en la lista de archivos; aquí quedan solo los errores.
      setCargas((actuales) => actuales.filter((c) => c.estado === "error"));
    }
    if (correctas < archivos.length) {
      toast.error("Algunos archivos no se cargaron. Revisa el motivo debajo del botón.");
    }
  }

  const textoPrincipal = ocupado
    ? "Cargando…"
    : conArchivos
      ? "Agregar otro archivo"
      : compacto
        ? "Cargar archivo"
        : textoBoton;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(evento) => {
          evento.preventDefault();
          if (!ocupado) setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(evento) => {
          evento.preventDefault();
          setArrastrando(false);
          void cargar(evento.dataTransfer.files);
        }}
        className={cn(
          !compacto && "rounded-xl border-2 border-dashed border-primary/30 bg-surface-soft p-3",
          arrastrando && "border-primary bg-info-soft",
        )}
      >
        {compacto ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={ocupado}
            onClick={() => entradaArchivos.current?.click()}
          >
            {ocupado ? <Loader2 className="animate-spin" /> : <Upload />}
            {textoPrincipal}
          </Button>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            {/* En el celular: cámara primero (si aplica); en el computador: elegir archivos. */}
            {camara ? (
              <Button
                type="button"
                size="lg"
                className="h-14 w-full text-lg sm:flex-1 md:hidden"
                disabled={ocupado}
                onClick={() => entradaCamara.current?.click()}
              >
                <Camera className="size-6" />
                Tomar foto
              </Button>
            ) : null}
            <Button
              type="button"
              size="lg"
              variant={camara ? "outline" : "default"}
              className={cn(
                "h-14 w-full text-lg sm:flex-1 md:hidden",
                camara && "border-primary/40",
              )}
              disabled={ocupado}
              onClick={() => entradaArchivos.current?.click()}
            >
              {ocupado ? (
                <Loader2 className="size-6 animate-spin" />
              ) : (
                <FolderUp className="size-6" />
              )}
              {ocupado ? textoPrincipal : camara ? "Elegir archivo" : textoPrincipal}
            </Button>
            <Button
              type="button"
              size="lg"
              className="hidden h-14 w-full text-lg md:inline-flex"
              disabled={ocupado}
              onClick={() => entradaArchivos.current?.click()}
            >
              {ocupado ? (
                <Loader2 className="size-6 animate-spin" />
              ) : (
                <FolderUp className="size-6" />
              )}
              {textoPrincipal}
            </Button>
          </div>
        )}
        {compacto ? null : (
          <p className="mt-2 text-center text-sm text-muted-foreground">
            {FORMATOS_ACEPTADOS}. Puedes elegir varios a la vez
            <span className="hidden md:inline"> o arrastrarlos aquí</span>.
          </p>
        )}
        <input
          ref={entradaArchivos}
          id={`${id}-archivos`}
          type="file"
          accept={ACEPTAR_ARCHIVOS}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(evento) => void cargar(evento.target.files)}
        />
        <input
          ref={entradaCamara}
          id={`${id}-camara`}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(evento) => void cargar(evento.target.files)}
        />
      </div>

      {cargas.length ? (
        <ul className="space-y-2" aria-live="polite">
          {cargas.map((carga) => (
            <li
              key={carga.clave}
              className={cn(
                "rounded-lg border bg-card p-2.5",
                compacto ? "text-sm" : "text-base",
                carga.estado === "error" && "border-destructive/30 bg-danger-soft",
              )}
            >
              <div className="flex items-center gap-2">
                {carga.estado === "error" ? (
                  <CircleAlert className="size-4 shrink-0 text-destructive" />
                ) : carga.estado === "listo" ? (
                  <CircleCheck className="size-4 shrink-0 text-success" />
                ) : (
                  <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
                )}
                <span className="min-w-0 flex-1 truncate font-medium">{carga.nombre}</span>
                {carga.estado === "error" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Cerrar aviso"
                    onClick={() => setCargas((a) => a.filter((c) => c.clave !== carga.clave))}
                  >
                    <X />
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {carga.estado === "esperando" ? "En espera" : `${carga.progreso} %`}
                  </span>
                )}
              </div>
              {carga.estado === "error" ? (
                <p className="mt-1 text-destructive">{carga.mensaje}</p>
              ) : (
                <div
                  role="progressbar"
                  aria-label={`Avance de ${carga.nombre}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={carga.progreso}
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-200"
                    style={{ width: `${carga.progreso}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
