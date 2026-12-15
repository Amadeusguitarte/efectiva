import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";

import {
  FRANJA,
  FRANJA_INDICADORES,
  FRANJA_LATERAL,
  FRANJA_SUPERIOR,
  Indicador,
  ROTULO,
} from "@/components/diagnostico/matriz/resumen-indicadores";
import type { ResumenCuentaMinimo } from "@/lib/datos/pagos";
import { formatearPesos, plural } from "@/lib/formato";
import type { TotalesControl } from "@/lib/pagos/calculo";
import { formatearDia, formatearDiaLargo } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { INFO_ESTADO_CUENTA, textoDiasParaVencer } from "./estados";
import { NavegadorMes } from "./encabezado-pagos";

/** Aviso en la franja oscura con icono y texto (el color nunca va solo). */
function AvisoFranja({ alerta, children }: { alerta: boolean; children: ReactNode }) {
  const Icono = alerta ? CircleAlert : CircleCheck;
  return (
    <p className="flex items-center gap-1.5 text-[13px]">
      <Icono
        className={cn("size-4 shrink-0", alerta ? "text-white" : "text-hoja-elegible")}
        aria-hidden
      />
      {children}
    </p>
  );
}

/** Totales de la parte superior de «Control de clientes». */
export function FranjaControl({ totales, hoy }: { totales: TotalesControl; hoy: string }) {
  const enMora = totales.clientesEnMora > 0;
  return (
    <section aria-label="Totales del control de clientes" className={FRANJA}>
      <div className={FRANJA_SUPERIOR}>
        <div className="grid gap-1.5">
          <p className={ROTULO}>Control de clientes</p>
          <AvisoFranja alerta={enMora}>
            {enMora ? (
              <span>
                <strong>{plural(totales.clientesEnMora, "cliente", "clientes")} en mora</strong> ·{" "}
                {plural(totales.cuotasVencidas, "cuota vencida", "cuotas vencidas")} por{" "}
                <strong className="tabular-nums">{formatearPesos(totales.valorVencido)}</strong>
              </span>
            ) : (
              "Ningún cliente en mora"
            )}
          </AvisoFranja>
        </div>
        <p className={FRANJA_LATERAL}>
          <span className={ROTULO}>Corte</span>
          <span className="text-base font-semibold">{formatearDiaLargo(hoy)}</span>
        </p>
      </div>
      <dl className={FRANJA_INDICADORES}>
        <Indicador etiqueta="Clientes activos" valor={String(totales.clientesActivos)}>
          Planes vigentes (sin cancelados)
        </Indicador>
        <Indicador etiqueta="Valor contratos" valor={formatearPesos(totales.valorContratos)}>
          Total a pagar programado
        </Indicador>
        <Indicador etiqueta="Total pagado" valor={formatearPesos(totales.totalPagado)}>
          Recaudado de los planes vigentes
        </Indicador>
        <Indicador etiqueta="Saldo pendiente" valor={formatearPesos(totales.saldoPendiente)}>
          Por recaudar
        </Indicador>
      </dl>
    </section>
  );
}

/** Totales del mes de la programación de pagos. */
export function FranjaProgramacion({
  mes,
  cuotas,
  programado,
  recaudado,
  porCobrar,
  vencido,
}: {
  mes: string;
  cuotas: number;
  programado: number;
  recaudado: number;
  porCobrar: number;
  vencido: number;
}) {
  return (
    <section aria-label="Totales de la programación del mes" className={FRANJA}>
      <div className={FRANJA_SUPERIOR}>
        <NavegadorMes ruta="/admin/pagos/programacion" mes={mes} rotulo="Mes programado" />
        <p className={FRANJA_LATERAL}>
          <span className={ROTULO}>Cuotas del mes</span>
          <span className="text-base font-semibold tabular-nums">{cuotas}</span>
        </p>
      </div>
      <dl className={FRANJA_INDICADORES}>
        <Indicador etiqueta="Programado" valor={formatearPesos(programado)}>
          Lo que vence en el mes
        </Indicador>
        <Indicador etiqueta="Recaudado" valor={formatearPesos(recaudado)}>
          {programado > 0
            ? `${Math.round((recaudado / programado) * 100)} % de lo programado`
            : "Sin cuotas programadas"}
        </Indicador>
        <Indicador etiqueta="Por cobrar" valor={formatearPesos(porCobrar)}>
          Saldo de las cuotas del mes
        </Indicador>
        <Indicador etiqueta="Vencido" valor={formatearPesos(vencido)}>
          {vencido > 0 ? "Cuotas del mes ya vencidas" : "Nada vencido en el mes"}
        </Indicador>
      </dl>
    </section>
  );
}

/** INGRESOS, GASTOS y UTILIDAD DEL MES, con el selector de mes y año del Excel. */
export function FranjaCaja({
  mes,
  ingresos,
  gastos,
  utilidad,
  saldoFinal,
}: {
  mes: string;
  ingresos: number;
  gastos: number;
  utilidad: number;
  saldoFinal: number;
}) {
  return (
    <section aria-label="Totales del flujo de caja del mes" className={FRANJA}>
      <div className={FRANJA_SUPERIOR}>
        <NavegadorMes ruta="/admin/pagos/caja" mes={mes} rotulo="Mes / año" />
        <p className={FRANJA_LATERAL}>
          <span className={ROTULO}>Resultado del mes</span>
          <span className="flex items-center gap-1.5 text-base font-semibold">
            {utilidad < 0 ? (
              <CircleAlert className="size-4" aria-hidden />
            ) : (
              <CircleCheck className="size-4 text-hoja-elegible" aria-hidden />
            )}
            {utilidad < 0 ? "Pérdida" : utilidad > 0 ? "Utilidad" : "Sin movimiento neto"}
          </span>
        </p>
      </div>
      <dl className={FRANJA_INDICADORES}>
        <Indicador etiqueta="Ingresos del mes" valor={formatearPesos(ingresos)} />
        <Indicador etiqueta="Gastos del mes" valor={formatearPesos(gastos)} />
        <Indicador etiqueta="Utilidad del mes" valor={formatearPesos(utilidad)}>
          Ingresos − gastos
        </Indicador>
        <Indicador etiqueta="Saldo en caja" valor={formatearPesos(saldoFinal)}>
          Acumulado al cierre del mes
        </Indicador>
      </dl>
    </section>
  );
}

/** Estado de cuenta del cliente en el detalle del panel. */
export function FranjaCliente({ resumen }: { resumen: ResumenCuentaMinimo }) {
  const info = INFO_ESTADO_CUENTA[resumen.estado];
  const { proxima } = resumen;
  return (
    <section aria-label="Estado de cuenta del cliente" className={FRANJA}>
      <div className={FRANJA_SUPERIOR}>
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className={ROTULO}>Estado</p>
            <p
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tracking-wide",
                resumen.estado === "en_mora"
                  ? "bg-destructive text-white"
                  : resumen.estado === "al_dia" || resumen.estado === "pagado"
                    ? "bg-hoja-elegible text-hoja-texto"
                    : "bg-white/15 text-white",
              )}
            >
              <info.Icono className="size-4" aria-hidden />
              {info.etiqueta.toUpperCase()}
            </p>
          </div>
          {resumen.cuotasVencidas > 0 ? (
            <AvisoFranja alerta>
              {plural(resumen.cuotasVencidas, "cuota vencida", "cuotas vencidas")} por{" "}
              <strong className="tabular-nums">{formatearPesos(resumen.valorVencido)}</strong>
            </AvisoFranja>
          ) : null}
          {resumen.saldoAFavor > 0 ? (
            <p className="text-[13px] text-white/80">
              Saldo a favor del cliente: {formatearPesos(resumen.saldoAFavor)}
            </p>
          ) : null}
        </div>
        <p className={FRANJA_LATERAL}>
          <span className={ROTULO}>Próximo pago</span>
          {proxima && resumen.diasParaVencer !== null ? (
            <>
              <span className="text-base font-semibold tabular-nums">
                {formatearPesos(proxima.saldo)} · {formatearDia(proxima.vencimiento)}
              </span>
              <span className="text-xs text-white/75">
                Cuota {proxima.etiqueta} · {textoDiasParaVencer(resumen.diasParaVencer)}
              </span>
            </>
          ) : (
            <span className="text-base font-semibold text-white/70">Sin cuotas pendientes</span>
          )}
        </p>
      </div>
      <dl className={FRANJA_INDICADORES}>
        <Indicador etiqueta="Total a pagar" valor={formatearPesos(resumen.totalAPagar)}>
          {plural(resumen.totalCuotas, "cuota programada", "cuotas programadas")}
        </Indicador>
        <Indicador etiqueta="Total pagado" valor={formatearPesos(resumen.totalPagado)}>
          {resumen.cuotasPagadas} de {resumen.totalCuotas} cuotas completas
        </Indicador>
        <Indicador etiqueta="Saldo pendiente" valor={formatearPesos(resumen.saldo)}>
          Por pagar
        </Indicador>
        <Indicador etiqueta="Vencido" valor={formatearPesos(resumen.valorVencido)}>
          {resumen.cuotasVencidas > 0
            ? plural(resumen.cuotasVencidas, "cuota", "cuotas")
            : "Nada vencido"}
        </Indicador>
      </dl>
    </section>
  );
}
