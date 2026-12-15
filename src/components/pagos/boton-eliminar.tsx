"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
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
import type { EstadoAccion } from "@/lib/acciones";

/** Botón con confirmación para eliminar un registro con una Server Action. */
export function BotonEliminar({
  accion,
  titulo,
  descripcion,
  etiqueta,
  textoBoton,
}: {
  accion: () => Promise<EstadoAccion>;
  titulo: string;
  descripcion: ReactNode;
  /** Nombre accesible del botón de icono («Eliminar el pago del 5 de abr de 2026»). */
  etiqueta: string;
  /** Si se indica, el botón muestra texto en lugar de solo el icono. */
  textoBoton?: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();

  function confirmar() {
    iniciar(async () => {
      const resultado = await accion();
      if (resultado.ok) {
        toast.success(resultado.mensaje ?? "Eliminado.");
        router.refresh();
      } else {
        toast.error(resultado.mensaje ?? "No pudimos eliminarlo.");
      }
    });
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {textoBoton ? (
          <Button type="button" variant="outline" size="sm" disabled={pendiente}>
            {pendiente ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
            {textoBoton}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={pendiente}
            aria-label={etiqueta}
            title={etiqueta}
            className="text-muted-foreground hover:text-destructive"
          >
            {pendiente ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
          </Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descripcion}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={confirmar}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            Eliminar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
