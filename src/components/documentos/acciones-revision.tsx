"use client";

import { Check, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  aprobarDocumento,
  quitarDocumento,
  reabrirDocumento,
  rechazarDocumento,
} from "@/app/admin/documentos/acciones";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL } from "@/lib/acciones";
import type { ResultadoOperacion } from "@/lib/documentos/archivos";
import type { EstadoDocumento } from "@/lib/documentos/estados";

/** Motivos frecuentes: un clic y el equipo solo ajusta el texto. */
const MOTIVOS_RAPIDOS = [
  "No se lee bien: la foto está borrosa o con reflejos.",
  "Está incompleto: falta una página o una de las caras.",
  "Está vencido: necesitamos uno expedido hace menos de 30 días.",
  "No corresponde: no es el documento que pedimos.",
];

function FormularioRechazo({
  documentoId,
  alCerrar,
}: {
  documentoId: string;
  alCerrar: () => void;
}) {
  const router = useRouter();
  const [estado, accion] = useActionState(
    rechazarDocumento.bind(null, documentoId),
    ESTADO_INICIAL,
  );
  const [motivo, setMotivo] = useState("");
  const idMotivo = `motivo-${documentoId}`;

  useEffect(() => {
    if (!estado.ok) return;
    toast.success(estado.mensaje ?? "Documento rechazado.");
    alCerrar();
    router.refresh();
  }, [estado, alCerrar, router]);

  return (
    <form action={accion} className="grid gap-2 rounded-lg border bg-surface-soft p-3" noValidate>
      {estado.ok ? null : <MensajeFormulario estado={estado} />}
      <Label htmlFor={idMotivo}>Motivo del rechazo (lo verá el cliente)</Label>
      <div className="flex flex-wrap gap-1.5">
        {MOTIVOS_RAPIDOS.map((texto) => (
          <button
            key={texto}
            type="button"
            onClick={() => setMotivo(texto)}
            className="rounded-full border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
          >
            {texto.split(":")[0]}
          </button>
        ))}
      </div>
      <Textarea
        id={idMotivo}
        name="motivo"
        rows={2}
        maxLength={500}
        value={motivo}
        onChange={(evento) => setMotivo(evento.target.value)}
        placeholder="Explica qué debe corregir el cliente."
        aria-invalid={Boolean(estado.errores?.motivo)}
      />
      {estado.errores?.motivo ? (
        <p className="text-sm text-destructive">{estado.errores.motivo[0]}</p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={alCerrar}>
          Cancelar
        </Button>
        <BotonEnviar size="sm" variant="destructive" textoPendiente="Rechazando…">
          Rechazar
        </BotonEnviar>
      </div>
    </form>
  );
}

/** Aprobar, rechazar con motivo, deshacer la revisión o quitar un documento requerido. */
export function AccionesRevision({
  documentoId,
  nombre,
  estado,
  tieneArchivos,
}: {
  documentoId: string;
  nombre: string;
  estado: EstadoDocumento;
  tieneArchivos: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [rechazando, setRechazando] = useState(false);

  function ejecutar(accion: () => Promise<ResultadoOperacion>) {
    iniciar(async () => {
      const resultado = await accion();
      if (resultado.ok) {
        toast.success(resultado.mensaje ?? "Listo.");
        router.refresh();
      } else {
        toast.error(resultado.mensaje);
      }
    });
  }

  const puedeRevisar = tieneArchivos && (estado === "cargado" || estado === "rechazado");

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {puedeRevisar ? (
          <Button
            type="button"
            size="sm"
            className="bg-success text-white hover:bg-success/90"
            disabled={pendiente}
            onClick={() => ejecutar(() => aprobarDocumento(documentoId))}
          >
            {pendiente ? <Loader2 className="animate-spin" /> : <Check />}
            Aprobar
          </Button>
        ) : null}
        {estado === "cargado" && !rechazando ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-destructive/30 text-destructive hover:bg-danger-soft hover:text-destructive"
            disabled={pendiente}
            onClick={() => setRechazando(true)}
          >
            <X />
            Rechazar
          </Button>
        ) : null}
        {estado === "aprobado" || estado === "rechazado" ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pendiente}
            onClick={() => ejecutar(() => reabrirDocumento(documentoId))}
          >
            <RotateCcw />
            {estado === "aprobado" ? "Deshacer aprobación" : "Deshacer rechazo"}
          </Button>
        ) : null}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="ml-auto text-muted-foreground hover:text-destructive"
              disabled={pendiente}
              aria-label={`Quitar ${nombre} de la lista`}
            >
              <Trash2 />
              Quitar
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Quitar «{nombre}» de la lista?</AlertDialogTitle>
              <AlertDialogDescription>
                El cliente ya no lo verá y se borrarán sus archivos
                {tieneArchivos ? " cargados" : ""}. Esta acción no se puede deshacer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() => ejecutar(() => quitarDocumento(documentoId))}
              >
                Quitar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {rechazando ? (
        <FormularioRechazo documentoId={documentoId} alCerrar={() => setRechazando(false)} />
      ) : null}
    </div>
  );
}
