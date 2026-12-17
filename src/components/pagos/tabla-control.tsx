import { CalendarPlus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import {
  CABECERA_TABLA,
  CELDA_TABLA,
  ENCABEZADO_TABLA,
  FILA_TABLA,
  FILA_TOTAL,
} from "@/components/diagnostico/matriz/controles";
import { TablaDesplazable } from "@/components/diagnostico/matriz/tabla-desplazable";
import { Button } from "@/components/ui/button";
import type { FilaControlPagos } from "@/lib/datos/pagos";
import { formatearPesos } from "@/lib/formato";
import { formatearDia } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { EstadoCuentaBadge, SinPlanBadge, textoDiasParaVencer } from "./estados";

const NUMERO = "text-right tabular-nums";

export type ClienteSinPlan = { id: string; nombre: string };

/**
 * Hoja «Control de clientes»: una fila por plan con las columnas del Excel (valor del contrato,
 * cuotas, total a pagar, cuota actual, total pagado, saldo, próximo pago y días). El estado va
 * junto al cliente para que se lea sin desplazar la tabla. Al final van los clientes que aún no
 * tienen plan, con el botón para crearlo.
 */
export function TablaControl({
  filas,
  sinPlan = [],
}: {
  filas: readonly FilaControlPagos[];
  sinPlan?: readonly ClienteSinPlan[];
}) {
  const total = (campo: (fila: FilaControlPagos) => number) =>
    filas
      .filter((fila) => fila.resumen.estado !== "cancelado")
      .reduce((suma, fila) => suma + campo(fila), 0);

  return (
    <TablaDesplazable etiqueta="Tabla de control de clientes">
      <table className="w-full min-w-[72rem] border-collapse text-[13px]">
        <caption className="sr-only">
          Control de pagos de honorarios por cliente. Los totales no incluyen planes cancelados.
        </caption>
        <thead className={CABECERA_TABLA}>
          <tr>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "w-10 text-right")}>
              N.º
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Cliente
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Estado
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Ingreso
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Valor contrato
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Cuota inicial
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Cuotas × valor
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Total a pagar
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Cuota actual
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Total pagado
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Saldo pendiente
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Próximo pago
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, indice) => {
            const { resumen } = fila;
            const proxima = resumen.proxima;
            return (
              <tr
                key={fila.clienteId}
                className={cn(FILA_TABLA, "transition-colors hover:bg-hoja-etiqueta/60")}
              >
                <td className={cn(CELDA_TABLA, NUMERO, "text-muted-foreground")}>{indice + 1}</td>
                <th scope="row" className={cn(CELDA_TABLA, "min-w-36 text-left font-semibold")}>
                  <Link
                    href={`/admin/pagos/clientes/${fila.clienteId}` as Route}
                    className="text-hoja-titulo underline-offset-2 hover:underline focus-visible:underline"
                  >
                    {fila.cliente}
                  </Link>
                </th>
                <td className={cn(CELDA_TABLA, "whitespace-nowrap")}>
                  <EstadoCuentaBadge estado={resumen.estado} />
                  {resumen.cuotasVencidas > 0 ? (
                    <span className="mt-0.5 block text-[11px] text-destructive tabular-nums">
                      {resumen.cuotasVencidas} vencida{resumen.cuotasVencidas === 1 ? "" : "s"} ·{" "}
                      {formatearPesos(resumen.valorVencido)}
                    </span>
                  ) : null}
                </td>
                <td className={cn(CELDA_TABLA, "whitespace-nowrap tabular-nums")}>
                  {formatearDia(fila.fechaIngreso)}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(fila.valorContrato)}</td>
                <td className={cn(CELDA_TABLA, NUMERO)}>
                  {fila.cuotaInicial > 0 ? formatearPesos(fila.cuotaInicial) : "—"}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO, "whitespace-nowrap")}>
                  {fila.numeroCuotas} × {formatearPesos(fila.valorCuota)}
                  {fila.valorUltimaCuota !== null ? (
                    <span className="block text-[11px] text-muted-foreground">
                      última {formatearPesos(fila.valorUltimaCuota)}
                    </span>
                  ) : null}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO, "font-semibold")}>
                  {formatearPesos(resumen.totalAPagar)}
                  {resumen.diferenciaContrato !== 0 ? (
                    <span className="block text-[11px] font-normal text-warning">
                      {resumen.diferenciaContrato > 0 ? "+" : ""}
                      {formatearPesos(resumen.diferenciaContrato)} vs. contrato
                    </span>
                  ) : null}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO, "whitespace-nowrap")}>
                  {resumen.cuotasPagadas} de {resumen.totalCuotas}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(resumen.totalPagado)}</td>
                <td className={cn(CELDA_TABLA, NUMERO, resumen.saldo > 0 && "font-semibold")}>
                  {formatearPesos(resumen.saldo)}
                </td>
                <td className={cn(CELDA_TABLA, "whitespace-nowrap")}>
                  {proxima && resumen.diasParaVencer !== null ? (
                    <>
                      <span className="tabular-nums">{formatearDia(proxima.vencimiento)}</span>
                      <span
                        className={cn(
                          "block text-[11px]",
                          resumen.diasParaVencer < 0 ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {proxima.etiqueta} · {textoDiasParaVencer(resumen.diasParaVencer)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            );
          })}
          {sinPlan.map((cliente, indice) => (
            <tr
              key={cliente.id}
              className={cn(FILA_TABLA, "transition-colors hover:bg-hoja-etiqueta/60")}
            >
              <td className={cn(CELDA_TABLA, NUMERO, "text-muted-foreground")}>
                {filas.length + indice + 1}
              </td>
              <th scope="row" className={cn(CELDA_TABLA, "min-w-36 text-left font-semibold")}>
                <Link
                  href={`/admin/pagos/clientes/${cliente.id}` as Route}
                  className="text-hoja-titulo underline-offset-2 hover:underline focus-visible:underline"
                >
                  {cliente.nombre}
                </Link>
              </th>
              <td className={cn(CELDA_TABLA, "whitespace-nowrap")}>
                <SinPlanBadge />
              </td>
              <td colSpan={9} className={CELDA_TABLA}>
                <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                  <Link href={`/admin/pagos/clientes/${cliente.id}` as Route}>
                    <CalendarPlus aria-hidden />
                    Crear plan de pagos
                  </Link>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
        {filas.length ? (
          <tfoot>
            <tr className={FILA_TOTAL}>
              <th scope="row" colSpan={7} className={cn(CELDA_TABLA, "text-left")}>
                TOTAL
              </th>
              <td className={cn(CELDA_TABLA, NUMERO)}>
                {formatearPesos(total((f) => f.resumen.totalAPagar))}
              </td>
              <td className={CELDA_TABLA} />
              <td className={cn(CELDA_TABLA, NUMERO)}>
                {formatearPesos(total((f) => f.resumen.totalPagado))}
              </td>
              <td className={cn(CELDA_TABLA, NUMERO)}>
                {formatearPesos(total((f) => f.resumen.saldo))}
              </td>
              <td className={CELDA_TABLA} />
            </tr>
          </tfoot>
        ) : null}
      </table>
    </TablaDesplazable>
  );
}
