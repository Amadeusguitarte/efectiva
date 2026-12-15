"use client";

import { Download, FileImage, FileText, Loader2, Trash2 } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatearTamano, type ResultadoOperacion } from "@/lib/documentos/archivos";
import { formatearFechaHora } from "@/lib/formato";
import { cn } from "cn";

export type ArchivoEnLista = {
  id: string;
  nombre: string;
  tipo: string;
  tamano: number;
  subidoAt: string;
  delCliente: boolean;
};

type ListaArchivosProps = {
  archivos: ArchivoEnLista[];
  /** Server Action para borrar; sin ella no se muestra el botón. */
  eliminar?: (archivoId: string) => Promise<ResultadoOperacion>;
  /** En el panel se indica quién cargó cada archivo. */
  mostrarAutor?: boolean;
  className?: string;
};

function BotonEliminar({
  archivo,
  eliminar,
}: {
  archivo: ArchivoEnLista;
  eliminar: (archivoId: string) => Promise<ResultadoOperacion>;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-destructive"
          disabled={pendiente}
          aria-label={`Eliminar ${archivo.nombre}`}
        >
          {pendiente ? <Loader2 className="animate-spin" /> : <Trash2 />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar este archivo?</AlertDialogTitle>
          <AlertDialogDescription>
            «{archivo.nombre}» se borrará y tendrás que cargarlo de nuevo si lo necesitas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={() =>
              iniciar(async () => {
                const resultado = await eliminar(archivo.id);
                if (resultado.ok) {
                  toast.success(resultado.mensaje ?? "Archivo eliminado.");
                  router.refresh();
                } else {
                  toast.error(resultado.mensaje);
                }
              })
            }
          >
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Archivos cargados de un documento. Ver y descargar pasan por la ruta segura del servidor. */
export function ListaArchivos({ archivos, eliminar, mostrarAutor, className }: ListaArchivosProps) {
  if (!archivos.length) return null;
  return (
    <ul className={cn("divide-y rounded-lg border bg-card", className)}>
      {archivos.map((archivo) => {
        const Icono = archivo.tipo === "application/pdf" ? FileText : FileImage;
        const ruta = `/documentos/clientes/${archivo.id}` as Route;
        return (
          <li key={archivo.id} className="flex items-center gap-2 p-2 pl-3 text-sm">
            <Icono className="size-4 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <a
                href={ruta}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate font-medium text-foreground hover:text-primary hover:underline"
              >
                {archivo.nombre}
              </a>
              <p className="text-xs text-muted-foreground">
                {formatearTamano(archivo.tamano)} · {formatearFechaHora(archivo.subidoAt)}
                {mostrarAutor
                  ? archivo.delCliente
                    ? " · cargó el cliente"
                    : " · cargó el equipo"
                  : null}
              </p>
            </div>
            <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground">
              <a href={`${ruta}?descargar=1`} aria-label={`Descargar ${archivo.nombre}`}>
                <Download />
              </a>
            </Button>
            {eliminar ? <BotonEliminar archivo={archivo} eliminar={eliminar} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
