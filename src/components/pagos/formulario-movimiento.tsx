"use client";

import { useActionState, useRef, useState } from "react";

import { registrarMovimiento } from "@/app/admin/pagos/acciones";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { InputPesos } from "@/components/formularios/input-pesos";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { SelectNativo } from "@/components/formularios/select-nativo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL, type EstadoAccion } from "@/lib/acciones";
import { CATEGORIAS_CAJA } from "@/lib/pagos/catalogos";
import { cn } from "cn";

import { CampoArchivo } from "./campo-archivo";
import { subirSoporte } from "./subir-soporte";

/** Registrar un ingreso o un gasto de la firma, con su comprobante opcional. */
export function FormularioMovimiento({ hoy }: { hoy: string }) {
  const refArchivo = useRef<HTMLInputElement>(null);
  const [valor, setValor] = useState<number | null>(null);
  const [estado, accion] = useActionState(
    async (anterior: EstadoAccion, formData: FormData): Promise<EstadoAccion> => {
      const archivo = refArchivo.current?.files?.[0];
      if (archivo) {
        try {
          const soporte = await subirSoporte("caja", archivo);
          formData.set("comprobante_ruta", soporte.ruta);
          formData.set("comprobante_nombre", soporte.nombre);
        } catch (error) {
          return {
            ok: false,
            mensaje: error instanceof Error ? error.message : "No pudimos subir el comprobante.",
            valores: Object.fromEntries(
              [...formData.entries()].filter(([, v]) => typeof v === "string"),
            ) as Record<string, string>,
          };
        }
      }
      const resultado = await registrarMovimiento(anterior, formData);
      // React vacía el formulario al terminar; el importe es estado propio y se limpia aquí.
      if (resultado.ok) setValor(null);
      return resultado;
    },
    ESTADO_INICIAL,
  );
  const valores = estado.ok ? {} : (estado.valores ?? {});
  const [tipo, setTipo] = useState<"ingreso" | "gasto">("gasto");
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  const errores = estado.errores ?? {};

  return (
    <form action={accion} className="grid gap-4 p-4" noValidate>
      <MensajeFormulario estado={estado} />

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Tipo de movimiento</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["gasto", "ingreso"] as const).map((opcion) => (
            <label
              key={opcion}
              className={cn(
                "flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md border text-sm font-medium transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
                tipo === opcion
                  ? "border-hoja-encabezado bg-hoja-etiqueta text-hoja-titulo"
                  : "border-input hover:bg-muted",
              )}
            >
              <input
                type="radio"
                name="tipo"
                value={opcion}
                checked={tipo === opcion}
                onChange={() => setTipo(opcion)}
                className="sr-only"
              />
              {opcion === "ingreso" ? "Ingreso" : "Gasto"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Fecha" errores={errores.fecha}>
          {(control) => (
            <Input
              {...control}
              type="date"
              name="fecha"
              defaultValue={valores.fecha ?? hoy}
              required
            />
          )}
        </Campo>
        <Campo etiqueta="Valor" errores={errores.valor}>
          {(control) => (
            <>
              <InputPesos {...control} valor={valor} onCambio={setValor} required />
              <input type="hidden" name="valor" value={valor ?? ""} />
            </>
          )}
        </Campo>
      </div>

      <Campo etiqueta="Concepto" errores={errores.concepto}>
        {(control) => (
          <Input
            {...control}
            name="concepto"
            maxLength={200}
            defaultValue={valores.concepto ?? ""}
            placeholder={tipo === "ingreso" ? "Ej.: Intereses de la cuenta" : "Ej.: Pauta en redes"}
            required
          />
        )}
      </Campo>

      <Campo etiqueta="Detalle" errores={errores.categoria}>
        {(control) => (
          <SelectNativo {...control} name="categoria" defaultValue={valores.categoria ?? "Otro"}>
            {CATEGORIAS_CAJA.map((categoria) => (
              <option key={categoria} value={categoria}>
                {categoria}
              </option>
            ))}
          </SelectNativo>
        )}
      </Campo>

      <Campo etiqueta="Nota" opcional errores={errores.nota}>
        {(control) => (
          <Textarea
            {...control}
            name="nota"
            rows={2}
            maxLength={500}
            defaultValue={valores.nota ?? ""}
          />
        )}
      </Campo>

      <Campo
        etiqueta="Comprobante"
        opcional
        ayuda="PDF o imagen de máximo 10 MB."
        errores={errorArchivo ? [errorArchivo] : undefined}
      >
        {(control) => (
          <CampoArchivo
            id={control.id}
            refArchivo={refArchivo}
            alCambiarError={setErrorArchivo}
            describedBy={control["aria-describedby"]}
          />
        )}
      </Campo>

      <BotonEnviar textoPendiente="Guardando…" disabled={Boolean(errorArchivo)}>
        Registrar {tipo === "ingreso" ? "ingreso" : "gasto"}
      </BotonEnviar>
    </form>
  );
}
