"use client";

import {
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Trash2,
  type LucideIcon,
} from "lucide-react";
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
  /** Textos y botones más grandes (portal del cliente). */
  grande?: boolean;
  className?: string;
};

function iconoDeArchivo(tipo: string): LucideIcon {
  if (tipo.startsWith("image/")) return FileImage;
  if (tipo.includes("excel") || tipo.includes("spreadsheet")) return FileSpreadsheet;
  return FileText;
}

function BotonEliminar({
  archivo,
  eliminar,
  grande,
}: {
  archivo: ArchivoEnLista;
  eliminar: (archivoId: string) => Promise<ResultadoOperacion>;
  grande?: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {grande ? (
          <Button
            type="button"
            variant="outline"
            className="h-10 text-base text-muted-foreground hover:text-destructive"
            disabled={pendiente}
            aria-label={`Quitar ${archivo.nombre}`}
          >
            {pendiente ? <Loader2 className="animate-spin" /> : <Trash2 />}
            Quitar
          </Button>
        ) : (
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
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar este archivo?</AlertDialogTitle>
          <AlertDialogDescription>
            «{archivo.nombre}» se borrará. Si lo necesitas, puedes subir otro en su lugar.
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
export function ListaArchivos({
  archivos,
  eliminar,
  mostrarAutor,
  grande = false,
  className,
}: ListaArchivosProps) {
  if (!archivos.length) return null;
  return (
    <ul className={cn("divide-y rounded-lg border bg-card", className)}>
      {archivos.map((archivo) => {
        const Icono = iconoDeArchivo(archivo.tipo);
        const ruta = `/documentos/clientes/${archivo.id}` as Route;
        return (
          <li
            key={archivo.id}
            className={cn(
              "flex items-center gap-2 pl-3",
              grande ? "flex-wrap p-3 text-base" : "p-2 text-sm",
            )}
          >
            <Icono
              className={cn("shrink-0 text-primary", grande ? "size-6" : "size-4")}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <a
                href={ruta}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate font-medium text-foreground hover:text-primary hover:underline"
              >
                {archivo.nombre}
              </a>
              <p className={cn("text-muted-foreground", grande ? "text-sm" : "text-xs")}>
                {formatearTamano(archivo.tamano)} · {formatearFechaHora(archivo.subidoAt)}
                {mostrarAutor
                  ? archivo.delCliente
                    ? " · cargó el cliente"
                    : " · cargó el equipo"
                  : null}
              </p>
            </div>
            {grande ? (
              <Button asChild variant="outline" className="h-10 text-base">
                <a href={ruta} target="_blank" rel="noopener noreferrer">
                  Ver
                </a>
              </Button>
            ) : (
              <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground">
                <a href={`${ruta}?descargar=1`} aria-label={`Descargar ${archivo.nombre}`}>
                  <Download />
                </a>
              </Button>
            )}
            {eliminar ? (
              <BotonEliminar archivo={archivo} eliminar={eliminar} grande={grande} />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
