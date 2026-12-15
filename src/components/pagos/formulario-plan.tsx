"use client";

import { CircleAlert, CircleCheck, Sparkles } from "lucide-react";
import { useActionState, useState } from "react";

import { guardarPlan } from "@/app/admin/pagos/acciones";
import {
  CONTROL_FORMULARIO,
  FilaCalculada,
  FilaCampo,
  SelectNativo,
} from "@/components/diagnostico/matriz/controles";
import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { InputPesos } from "@/components/formularios/input-pesos";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { ESTADO_INICIAL } from "@/lib/acciones";
import { formatearPesos, formatearPorcentajeHonorarios, plural } from "@/lib/formato";
import { totalProgramadoPlan, type DatosPlan } from "@/lib/pagos/calculo";
import { ESTADOS_PLAN, INFO_ESTADO_PLAN, type EstadoPlan } from "@/lib/pagos/catalogos";
import { diaDe, esFechaIso } from "@/lib/pagos/fechas";
import { cn } from "cn";

type Sugerencia = {
  plan: DatosPlan;
  porcentaje: number;
  valor: number;
  cuotas: number;
  valorCuota: number;
};

const PESOS_CELDA = "h-9";

/**
 * Datos del plan (columnas del «Control de clientes»): fecha de ingreso, valor del contrato,
 * cuota inicial, número y valor de las cuotas y la última cuota diferente. Al crearlo se genera la
 * programación; después, solo si se marca «Volver a generar las cuotas».
 */
export function FormularioPlan({
  clienteId,
  plan,
  estadoPlan,
  notas,
  sugerencia,
  hoy,
}: {
  clienteId: string;
  /** Plan guardado; null si el cliente aún no tiene. */
  plan: DatosPlan | null;
  estadoPlan: EstadoPlan | null;
  notas: string | null;
  sugerencia: Sugerencia | null;
  hoy: string;
}) {
  const inicial: DatosPlan = plan ??
    sugerencia?.plan ?? {
      fechaIngreso: hoy,
      valorContrato: 0,
      cuotaInicial: 0,
      numeroCuotas: 12,
      valorCuota: 0,
      valorUltimaCuota: null,
      primerVencimiento: hoy,
      diaPago: diaDe(hoy),
    };
  const existe = plan !== null;

  const [estado, accion] = useActionState(guardarPlan.bind(null, clienteId), ESTADO_INICIAL);
  const valores = estado.ok ? {} : (estado.valores ?? {});
  const errores = estado.errores ?? {};
  const error = (campo: string) => errores[campo]?.[0];

  const [valorContrato, setValorContrato] = useState<number | null>(inicial.valorContrato || null);
  const [cuotaInicial, setCuotaInicial] = useState<number | null>(inicial.cuotaInicial || null);
  const [valorCuota, setValorCuota] = useState<number | null>(inicial.valorCuota || null);
  const [valorUltima, setValorUltima] = useState<number | null>(inicial.valorUltimaCuota);
  const [numeroCuotas, setNumeroCuotas] = useState(String(inicial.numeroCuotas));
  const [primerVencimiento, setPrimerVencimiento] = useState(inicial.primerVencimiento);
  const [diaPago, setDiaPago] = useState(String(inicial.diaPago));
  const [regenerar, setRegenerar] = useState(false);

  const cuotas = Number(numeroCuotas);
  const programado =
    valorCuota && cuotas >= 1 && cuotas <= 120 && Number.isInteger(cuotas)
      ? totalProgramadoPlan({
          ...inicial,
          valorContrato: valorContrato ?? 0,
          cuotaInicial: cuotaInicial ?? 0,
          numeroCuotas: cuotas,
          valorCuota,
          valorUltimaCuota: valorUltima,
          primerVencimiento: esFechaIso(primerVencimiento) ? primerVencimiento : hoy,
          diaPago: Number(diaPago) || 1,
        })
      : null;
  const diferencia = programado !== null ? programado - (valorContrato ?? 0) : null;

  return (
    <form action={accion} noValidate>
      {!existe && sugerencia ? (
        <p className="flex gap-2 border-b border-hoja-cuadricula/70 bg-info-soft px-4 py-3 text-[13px] text-info">
          <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Valores sugeridos desde la matriz de diagnóstico: honorarios del{" "}
            {formatearPorcentajeHonorarios(sugerencia.porcentaje)} ={" "}
            <strong className="tabular-nums">{formatearPesos(sugerencia.valor)}</strong> en{" "}
            {plural(sugerencia.cuotas, "cuota", "cuotas")} de{" "}
            <strong className="tabular-nums">{formatearPesos(sugerencia.valorCuota)}</strong>.
            Revísalos antes de crear el plan.
          </span>
        </p>
      ) : null}

      <div>
        <FilaCampo
          etiqueta="Fecha de ingreso"
          htmlFor="plan-fecha-ingreso"
          vineta
          error={error("fecha_ingreso")}
        >
          {(control) => (
            <input
              {...control}
              id="plan-fecha-ingreso"
              type="date"
              name="fecha_ingreso"
              defaultValue={valores.fecha_ingreso ?? inicial.fechaIngreso}
              aria-invalid={Boolean(error("fecha_ingreso"))}
              className={CONTROL_FORMULARIO}
            />
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Valor del contrato"
          htmlFor="plan-valor-contrato"
          vineta
          error={error("valor_contrato")}
        >
          {(control) => (
            <>
              <InputPesos
                {...control}
                id="plan-valor-contrato"
                valor={valorContrato}
                onCambio={setValorContrato}
                aria-invalid={Boolean(error("valor_contrato"))}
                className={PESOS_CELDA}
              />
              <input type="hidden" name="valor_contrato" value={valorContrato ?? ""} />
            </>
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Cuota inicial"
          htmlFor="plan-cuota-inicial"
          vineta
          ayuda="Opcional. Vence el día de ingreso."
          error={error("cuota_inicial")}
        >
          {(control) => (
            <>
              <InputPesos
                {...control}
                id="plan-cuota-inicial"
                valor={cuotaInicial}
                onCambio={setCuotaInicial}
                className={PESOS_CELDA}
              />
              <input type="hidden" name="cuota_inicial" value={cuotaInicial ?? ""} />
            </>
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Número de cuotas"
          htmlFor="plan-numero-cuotas"
          vineta
          error={error("numero_cuotas")}
        >
          {(control) => (
            <input
              {...control}
              id="plan-numero-cuotas"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              name="numero_cuotas"
              value={numeroCuotas}
              onChange={(evento) => setNumeroCuotas(evento.target.value)}
              aria-invalid={Boolean(error("numero_cuotas"))}
              className={cn(CONTROL_FORMULARIO, "text-right tabular-nums")}
            />
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Valor de la cuota"
          htmlFor="plan-valor-cuota"
          vineta
          error={error("valor_cuota")}
        >
          {(control) => (
            <>
              <InputPesos
                {...control}
                id="plan-valor-cuota"
                valor={valorCuota}
                onCambio={setValorCuota}
                aria-invalid={Boolean(error("valor_cuota"))}
                className={PESOS_CELDA}
              />
              <input type="hidden" name="valor_cuota" value={valorCuota ?? ""} />
            </>
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Última cuota diferente"
          htmlFor="plan-ultima-cuota"
          vineta
          ayuda="Opcional: si la última cuota tiene otro valor."
          error={error("valor_ultima_cuota")}
        >
          {(control) => (
            <>
              <InputPesos
                {...control}
                id="plan-ultima-cuota"
                valor={valorUltima}
                onCambio={setValorUltima}
                className={PESOS_CELDA}
              />
              <input type="hidden" name="valor_ultima_cuota" value={valorUltima ?? ""} />
            </>
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Primera cuota vence"
          htmlFor="plan-primer-vencimiento"
          vineta
          error={error("primer_vencimiento")}
        >
          {(control) => (
            <input
              {...control}
              id="plan-primer-vencimiento"
              type="date"
              name="primer_vencimiento"
              value={primerVencimiento}
              onChange={(evento) => {
                setPrimerVencimiento(evento.target.value);
                if (esFechaIso(evento.target.value)) setDiaPago(String(diaDe(evento.target.value)));
              }}
              aria-invalid={Boolean(error("primer_vencimiento"))}
              className={CONTROL_FORMULARIO}
            />
          )}
        </FilaCampo>
        <FilaCampo
          etiqueta="Día de pago"
          htmlFor="plan-dia-pago"
          vineta
          ayuda="Día del mes en que vencen las cuotas (en meses más cortos, el último día)."
          error={error("dia_pago")}
        >
          {(control) => (
            <input
              {...control}
              id="plan-dia-pago"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              name="dia_pago"
              value={diaPago}
              onChange={(evento) => setDiaPago(evento.target.value)}
              aria-invalid={Boolean(error("dia_pago"))}
              className={cn(CONTROL_FORMULARIO, "text-right tabular-nums")}
            />
          )}
        </FilaCampo>
        {existe ? (
          <FilaCampo
            etiqueta="Estado del plan"
            htmlFor="plan-estado"
            vineta
            error={error("estado")}
          >
            {(control) => (
              <SelectNativo
                {...control}
                id="plan-estado"
                name="estado"
                defaultValue={valores.estado ?? estadoPlan ?? "activo"}
              >
                {ESTADOS_PLAN.map((opcion) => (
                  <option key={opcion} value={opcion}>
                    {INFO_ESTADO_PLAN[opcion]}
                  </option>
                ))}
              </SelectNativo>
            )}
          </FilaCampo>
        ) : (
          <input type="hidden" name="estado" value="activo" />
        )}
        <FilaCampo etiqueta="Notas" htmlFor="plan-notas" error={error("notas")}>
          {(control) => (
            <textarea
              {...control}
              id="plan-notas"
              name="notas"
              rows={2}
              maxLength={2000}
              defaultValue={valores.notas ?? notas ?? ""}
              className={cn(CONTROL_FORMULARIO, "h-auto min-h-16 py-2")}
            />
          )}
        </FilaCampo>
        <FilaCalculada etiqueta="Total programado">
          {programado !== null ? formatearPesos(programado) : "—"}
        </FilaCalculada>
      </div>

      <div className="grid gap-3 p-4">
        {diferencia !== null && valorContrato ? (
          <p
            className={cn(
              "flex items-start gap-2 text-[13px]",
              diferencia === 0 ? "text-success" : "text-warning",
            )}
          >
            {diferencia === 0 ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            )}
            {diferencia === 0
              ? "La programación suma exactamente el valor del contrato."
              : `La programación ${diferencia > 0 ? "supera" : "queda por debajo de"} el contrato en ${formatearPesos(Math.abs(diferencia))}. Ajusta la última cuota si debe cuadrar.`}
          </p>
        ) : null}

        {existe ? (
          <label className="flex items-start gap-2 text-[13px]">
            <input
              type="checkbox"
              name="regenerar"
              checked={regenerar}
              onChange={(evento) => setRegenerar(evento.target.checked)}
              className="mt-0.5 size-4 accent-hoja-encabezado"
            />
            <span>
              <span className="font-medium">Volver a generar las cuotas</span> con estos datos.
              <span className="block text-muted-foreground">
                Reemplaza la programación actual (también las cuotas editadas a mano). Los pagos
                registrados se conservan y se aplican a las nuevas cuotas.
              </span>
            </span>
          </label>
        ) : null}

        <MensajeFormulario estado={estado} />

        <div className="flex flex-wrap justify-end gap-2">
          <BotonEnviar textoPendiente="Guardando…">
            {existe ? "Guardar plan" : "Crear plan y programar cuotas"}
          </BotonEnviar>
        </div>
      </div>
    </form>
  );
}
