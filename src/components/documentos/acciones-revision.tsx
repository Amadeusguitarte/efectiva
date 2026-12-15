"use client";

import { Check, Eye, Loader2, MessageSquarePlus, RotateCcw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  aprobarDocumento,
  guardarObservacion,
  marcarEnRevision,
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
    toast.success(estado.mensaje ?? "Corrección solicitada.");
    alCerrar();
    router.refresh();
  }, [estado, alCerrar, router]);

  return (
    <form action={accion} className="grid gap-2 rounded-lg border bg-surface-soft p-3" noValidate>
      {estado.ok ? null : <MensajeFormulario estado={estado} />}
      <Label htmlFor={idMotivo}>Qué debe corregir el cliente (lo verá en su portal)</Label>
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
        <BotonEnviar size="sm" variant="destructive" textoPendiente="Enviando…">
          Solicitar corrección
        </BotonEnviar>
      </div>
    </form>
  );
}

function FormularioObservacion({
  documentoId,
  inicial,
  alCerrar,
}: {
  documentoId: string;
  inicial: string | null;
  alCerrar: () => void;
}) {
  const router = useRouter();
  const [estado, accion] = useActionState(
    guardarObservacion.bind(null, documentoId),
    ESTADO_INICIAL,
  );
  const idObservacion = `observacion-${documentoId}`;

  useEffect(() => {
    if (!estado.ok) return;
    toast.success(estado.mensaje ?? "Observación guardada.");
    alCerrar();
    router.refresh();
  }, [estado, alCerrar, router]);

  return (
    <form action={accion} className="grid gap-2 rounded-lg border bg-surface-soft p-3" noValidate>
      {estado.ok ? null : <MensajeFormulario estado={estado} />}
      <Label htmlFor={idObservacion}>Observación para el cliente</Label>
      <Textarea
        id={idObservacion}
        name="observacion"
        rows={2}
        maxLength={1000}
        defaultValue={estado.valores?.observacion ?? inicial ?? ""}
        placeholder="Por ejemplo: «Recibido. Si tienes el certificado más reciente, súbelo también.»"
        aria-invalid={Boolean(estado.errores?.observacion)}
      />
      {estado.errores?.observacion ? (
        <p className="text-sm text-destructive">{estado.errores.observacion[0]}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        El cliente la verá en la tarjeta del documento y recibirá un aviso. Déjala vacía para
        quitarla.
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={alCerrar}>
          Cancelar
        </Button>
        <BotonEnviar size="sm" textoPendiente="Guardando…">
          Guardar observación
        </BotonEnviar>
      </div>
    </form>
  );
}

/**
 * Acciones de revisión del Word (sección 15): aprobar, solicitar corrección con motivo y agregar
 * observación; además, marcar en revisión, deshacer y (solo el administrador) quitar.
 */
export function AccionesRevision({
  documentoId,
  nombre,
  estado,
  tieneContenido,
  observacion,
  esAdmin,
}: {
  documentoId: string;
  nombre: string;
  estado: EstadoDocumento;
  /** Tiene archivos o respuestas que revisar. */
  tieneContenido: boolean;
  observacion: string | null;
  esAdmin: boolean;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [formulario, setFormulario] = useState<"correccion" | "observacion" | null>(null);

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

  const esperaRevision = estado === "cargado" || estado === "en_revision";
  const puedeAprobar = tieneContenido && (esperaRevision || estado === "rechazado");

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {puedeAprobar ? (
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
        {esperaRevision && formulario !== "correccion" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-destructive/30 text-destructive hover:bg-danger-soft hover:text-destructive"
            disabled={pendiente}
            onClick={() => setFormulario("correccion")}
          >
            <X />
            Solicitar corrección
          </Button>
        ) : null}
        {estado === "cargado" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pendiente}
            onClick={() => ejecutar(() => marcarEnRevision(documentoId))}
          >
            <Eye />
            Marcar en revisión
          </Button>
        ) : null}
        {formulario !== "observacion" ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pendiente}
            onClick={() => setFormulario("observacion")}
          >
            <MessageSquarePlus />
            {observacion ? "Editar observación" : "Agregar observación"}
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
            {estado === "aprobado" ? "Deshacer aprobación" : "Deshacer corrección"}
          </Button>
        ) : null}
        {esAdmin ? (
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
                  {tieneContenido ? " cargados" : ""}. Esta acción no se puede deshacer.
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
        ) : null}
      </div>
      {formulario === "correccion" ? (
        <FormularioRechazo documentoId={documentoId} alCerrar={() => setFormulario(null)} />
      ) : null}
      {formulario === "observacion" ? (
        <FormularioObservacion
          documentoId={documentoId}
          inicial={observacion}
          alCerrar={() => setFormulario(null)}
        />
      ) : null}
    </div>
  );
}
