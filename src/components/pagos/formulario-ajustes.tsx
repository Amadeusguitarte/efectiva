"use client";

import { useActionState } from "react";

import { guardarAjustesPagos } from "@/app/admin/pagos/acciones";
import { CONTROL_FORMULARIO, FilaCampo } from "@/components/diagnostico/matriz/controles";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { ESTADO_INICIAL } from "@/lib/acciones";
import { cn } from "cn";

/** Medios de pago que ve el cliente en su portal y días de aviso de «Próximo a vencer». */
export function FormularioAjustesPagos({
  mediosPago,
  diasAviso,
}: {
  mediosPago: string | null;
  diasAviso: number;
}) {
  const [estado, accion] = useActionState(guardarAjustesPagos, ESTADO_INICIAL);
  const valores = estado.ok ? {} : (estado.valores ?? {});
  const error = (campo: string) => estado.errores?.[campo]?.[0];

  return (
    <form action={accion} noValidate>
      <FilaCampo
        etiqueta="Medios de pago"
        htmlFor="ajustes-medios"
        vineta
        ayuda="Texto que ve el cliente en «Mis pagos»: cuentas, Nequi, a nombre de quién y a dónde enviar el soporte. Escríbelo tal como debe leerse."
        error={error("medios_pago")}
      >
        {(control) => (
          <textarea
            {...control}
            id="ajustes-medios"
            name="medios_pago"
            rows={8}
            maxLength={4000}
            defaultValue={valores.medios_pago ?? mediosPago ?? ""}
            placeholder={
              "Ej.:\nNequi: …\nBancolombia, cuenta de ahorros: …\nEnvía el soporte por WhatsApp."
            }
            className={cn(CONTROL_FORMULARIO, "h-auto min-h-40 py-2 leading-relaxed")}
          />
        )}
      </FilaCampo>
      <FilaCampo
        etiqueta="Días de aviso"
        htmlFor="ajustes-dias"
        vineta
        ayuda="Una cuota pasa a «Próximo a vencer» cuando faltan estos días o menos."
        error={error("dias_aviso")}
      >
        {(control) => (
          <input
            {...control}
            id="ajustes-dias"
            name="dias_aviso"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            defaultValue={valores.dias_aviso ?? String(diasAviso)}
            className={cn(CONTROL_FORMULARIO, "max-w-32 text-right tabular-nums")}
          />
        )}
      </FilaCampo>
      <div className="grid gap-3 p-4">
        <MensajeFormulario estado={estado} />
        <div className="flex justify-end">
          <BotonEnviar textoPendiente="Guardando…">Guardar ajustes</BotonEnviar>
        </div>
      </div>
    </form>
  );
}
