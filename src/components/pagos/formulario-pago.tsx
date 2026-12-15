"use client";

import { useActionState, useRef, useState } from "react";

import { registrarPago } from "@/app/admin/pagos/acciones";
import {
  CONTROL_FORMULARIO,
  FilaCampo,
  SelectNativo,
} from "@/components/diagnostico/matriz/controles";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { InputPesos } from "@/components/formularios/input-pesos";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { ESTADO_INICIAL, type EstadoAccion } from "@/lib/acciones";
import { INFO_MEDIO_PAGO, MEDIOS_PAGO } from "@/lib/pagos/catalogos";

import { CampoArchivo } from "./campo-archivo";
import { subirSoporte } from "./subir-soporte";

const textos = (formData: FormData) =>
  Object.fromEntries(
    [...formData.entries()].filter(
      (entrada): entrada is [string, string] => typeof entrada[1] === "string",
    ),
  );

/**
 * Registrar un pago del cliente con su soporte (PDF o imagen). Al guardarlo, la base crea el
 * ingreso en el flujo de caja; el pago se aplica a las cuotas más antiguas.
 */
export function FormularioPago({
  clienteId,
  hoy,
  valorSugerido,
}: {
  clienteId: string;
  hoy: string;
  /** Saldo de la próxima cuota, para no tener que escribirlo. */
  valorSugerido: number | null;
}) {
  const refArchivo = useRef<HTMLInputElement>(null);
  const [valor, setValor] = useState<number | null>(valorSugerido);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  const [estado, accion] = useActionState(
    async (anterior: EstadoAccion, formData: FormData): Promise<EstadoAccion> => {
      const archivo = refArchivo.current?.files?.[0];
      if (archivo) {
        try {
          const soporte = await subirSoporte({ clienteId }, archivo);
          formData.set("soporte_ruta", soporte.ruta);
          formData.set("soporte_nombre", soporte.nombre);
        } catch (error) {
          return {
            ok: false,
            mensaje: error instanceof Error ? error.message : "No pudimos subir el soporte.",
            valores: textos(formData),
          };
        }
      }
      const resultado = await registrarPago(clienteId, anterior, formData);
      if (resultado.ok) setValor(null);
      return resultado;
    },
    ESTADO_INICIAL,
  );
  const valores = estado.ok ? {} : (estado.valores ?? {});
  const errores = estado.errores ?? {};
  const error = (campo: string) => errores[campo]?.[0];

  return (
    <form action={accion} noValidate>
      <FilaCampo etiqueta="Fecha del pago" htmlFor="pago-fecha" vineta error={error("fecha")}>
        {(control) => (
          <input
            {...control}
            id="pago-fecha"
            type="date"
            name="fecha"
            max={hoy}
            defaultValue={valores.fecha ?? hoy}
            aria-invalid={Boolean(error("fecha"))}
            className={CONTROL_FORMULARIO}
          />
        )}
      </FilaCampo>
      <FilaCampo etiqueta="Valor pagado" htmlFor="pago-valor" vineta error={error("valor")}>
        {(control) => (
          <>
            <InputPesos
              {...control}
              id="pago-valor"
              valor={valor}
              onCambio={setValor}
              aria-invalid={Boolean(error("valor"))}
            />
            <input type="hidden" name="valor" value={valor ?? ""} />
          </>
        )}
      </FilaCampo>
      <FilaCampo etiqueta="Medio de pago" htmlFor="pago-medio" vineta error={error("medio")}>
        {(control) => (
          <SelectNativo
            {...control}
            id="pago-medio"
            name="medio"
            defaultValue={valores.medio ?? "transferencia"}
          >
            {MEDIOS_PAGO.map((medio) => (
              <option key={medio} value={medio}>
                {INFO_MEDIO_PAGO[medio]}
              </option>
            ))}
          </SelectNativo>
        )}
      </FilaCampo>
      <FilaCampo
        etiqueta="Referencia"
        htmlFor="pago-referencia"
        ayuda="Opcional: número de comprobante o de la transacción."
        error={error("referencia")}
      >
        {(control) => (
          <input
            {...control}
            id="pago-referencia"
            name="referencia"
            maxLength={120}
            defaultValue={valores.referencia ?? ""}
            className={CONTROL_FORMULARIO}
          />
        )}
      </FilaCampo>
      <FilaCampo
        etiqueta="Soporte"
        htmlFor="pago-soporte"
        ayuda="Opcional: PDF o imagen de máximo 10 MB. Solo lo ve el equipo."
        error={errorArchivo ?? undefined}
      >
        {(control) => (
          <CampoArchivo
            id="pago-soporte"
            refArchivo={refArchivo}
            alCambiarError={setErrorArchivo}
            describedBy={control["aria-describedby"]}
          />
        )}
      </FilaCampo>
      <FilaCampo etiqueta="Nota" htmlFor="pago-nota" error={error("nota")}>
        {(control) => (
          <input
            {...control}
            id="pago-nota"
            name="nota"
            maxLength={500}
            defaultValue={valores.nota ?? ""}
            placeholder="Solo para el equipo"
            className={CONTROL_FORMULARIO}
          />
        )}
      </FilaCampo>
      <div className="grid gap-3 p-4">
        <MensajeFormulario estado={estado} />
        <div className="flex justify-end">
          <BotonEnviar textoPendiente="Registrando…" disabled={Boolean(errorArchivo)}>
            Registrar pago
          </BotonEnviar>
        </div>
      </div>
    </form>
  );
}
