"use client";

import { Paperclip, X } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";

import { cn } from "cn";

import { ACEPTA_SOPORTE, revisarSoporte } from "./subir-soporte";

/**
 * Selector del soporte con el nombre del archivo elegido a la vista (el control nativo lo recorta
 * en columnas angostas). El `<input>` sigue siendo el control real: enfocable y con su etiqueta.
 */
export function CampoArchivo({
  id,
  refArchivo,
  alCambiarError,
  describedBy,
}: {
  id: string;
  refArchivo: RefObject<HTMLInputElement | null>;
  alCambiarError: (error: string | null) => void;
  describedBy?: string;
}) {
  const [nombre, setNombre] = useState<string | null>(null);

  // React vacía el formulario al terminar la acción: el nombre mostrado también se limpia.
  useEffect(() => {
    const formulario = refArchivo.current?.form;
    if (!formulario) return;
    const alReiniciar = () => setNombre(null);
    formulario.addEventListener("reset", alReiniciar);
    return () => formulario.removeEventListener("reset", alReiniciar);
  }, [refArchivo]);

  function limpiar() {
    const entrada = document.getElementById(id);
    if (entrada instanceof HTMLInputElement) entrada.value = "";
    setNombre(null);
    alCambiarError(null);
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <label
        htmlFor={id}
        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 text-sm font-medium shadow-xs transition-colors hover:bg-hoja-etiqueta has-[:focus-visible]:border-ring has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
      >
        <Paperclip className="size-4 text-muted-foreground" aria-hidden />
        {nombre ? "Cambiar" : "Elegir archivo"}
        <input
          id={id}
          ref={refArchivo}
          type="file"
          accept={ACEPTA_SOPORTE}
          aria-describedby={describedBy}
          className="sr-only"
          onChange={(evento) => {
            const archivo = evento.target.files?.[0];
            setNombre(archivo?.name ?? null);
            alCambiarError(archivo ? revisarSoporte(archivo) : null);
          }}
        />
      </label>
      <span
        className={cn("min-w-0 truncate text-[13px]", !nombre && "text-muted-foreground")}
        title={nombre ?? undefined}
      >
        {nombre ?? "Ningún archivo"}
      </span>
      {nombre ? (
        <button
          type="button"
          onClick={limpiar}
          aria-label="Quitar el archivo elegido"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
