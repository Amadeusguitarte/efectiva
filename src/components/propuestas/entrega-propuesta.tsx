"use client";

import { Send } from "lucide-react";
import { useActionState, useState } from "react";

import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL, type EstadoAccion } from "@/lib/acciones";

type EntregaPropuestaProps = {
  accion: (estado: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;
  /** Motivo por el que aún no se puede entregar; null si se puede. */
  bloqueo: string | null;
  yaEntregada: boolean;
};

/**
 * «Entregar al cliente» en un clic: genera el PDF final con la firma, lo deja en el portal del
 * cliente y marca la propuesta como finalizada. Pide confirmación antes de enviar.
 */
export function EntregaPropuesta({ accion, bloqueo, yaEntregada }: EntregaPropuestaProps) {
  const [estado, enviar] = useActionState(accion, ESTADO_INICIAL);
  const [confirmando, setConfirmando] = useState(false);
  const [ultimoEstado, setUltimoEstado] = useState(estado);
  // Al recibir la respuesta de la entrega se cierra la confirmación.
  if (estado !== ultimoEstado) {
    setUltimoEstado(estado);
    setConfirmando(false);
  }

  return (
    <form action={enviar} className="grid gap-4" noValidate>
      <MensajeFormulario estado={estado} />

      <Campo
        etiqueta="Mensaje para el cliente"
        opcional
        errores={estado.errores?.mensaje_cliente}
        ayuda="Aparece en su portal junto a la propuesta. Si lo dejas vacío se usa un mensaje estándar."
      >
        {(control) => (
          <Textarea
            {...control}
            name="mensaje_cliente"
            rows={2}
            maxLength={1000}
            defaultValue={estado.valores?.mensaje_cliente ?? ""}
          />
        )}
      </Campo>

      {bloqueo ? <p className="text-sm text-muted-foreground">{bloqueo}</p> : null}

      {confirmando ? (
        <div className="grid gap-3 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm">
          <p>
            {yaEntregada
              ? "El cliente verá el PDF nuevo en lugar del que ya tiene. ¿Confirmas la entrega?"
              : "Se generará el PDF final con la firma y el cliente podrá descargarlo en su portal. ¿Confirmas la entrega?"}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <BotonEnviar textoPendiente="Entregando…">
              <Send />
              Confirmar entrega
            </BotonEnviar>
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <Button type="button" disabled={Boolean(bloqueo)} onClick={() => setConfirmando(true)}>
            <Send />
            {yaEntregada ? "Entregar de nuevo" : "Entregar al cliente"}
          </Button>
        </div>
      )}
    </form>
  );
}
