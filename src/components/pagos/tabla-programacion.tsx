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
import type { FilaProgramacionMes } from "@/lib/datos/pagos";
import { formatearPesos } from "@/lib/formato";
import { INFO_CONCEPTO_CUOTA } from "@/lib/pagos/catalogos";
import { formatearDia } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { EstadoCuotaBadge } from "./estados";

const NUMERO = "text-right tabular-nums";

/** Cuotas que vencen en el mes, por fecha y cliente, con lo recaudado de cada una. */
export function TablaProgramacion({
  filas,
  hoy,
}: {
  filas: readonly FilaProgramacionMes[];
  hoy: string;
}) {
  const sumar = (campo: (fila: FilaProgramacionMes) => number) =>
    filas.reduce((suma, fila) => suma + campo(fila), 0);

  return (
    <TablaDesplazable etiqueta="Tabla de cuotas del mes">
      <table className="w-full min-w-[62rem] border-collapse text-[13px]">
        <caption className="sr-only">Cuotas programadas del mes y su estado de pago.</caption>
        <thead className={CABECERA_TABLA}>
          <tr>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Vence
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Cliente
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Cuota
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Valor
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Pagado
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Saldo
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Estado
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Nota
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr
              key={`${fila.clienteId}-${fila.orden}`}
              className={cn(
                FILA_TABLA,
                "transition-colors hover:bg-hoja-etiqueta/60",
                fila.vencimiento === hoy && "bg-hoja-franja-suave",
              )}
            >
              <td className={cn(CELDA_TABLA, "whitespace-nowrap tabular-nums")}>
                {formatearDia(fila.vencimiento)}
                {fila.vencimiento === hoy ? (
                  <span className="ml-1.5 text-[11px] font-semibold text-hoja-titulo">HOY</span>
                ) : null}
              </td>
              <th scope="row" className={cn(CELDA_TABLA, "text-left font-semibold")}>
                <Link
                  href={`/admin/pagos/clientes/${fila.clienteId}` as Route}
                  className="text-hoja-titulo underline-offset-2 hover:underline focus-visible:underline"
                >
                  {fila.cliente}
                </Link>
              </th>
              <td className={cn(CELDA_TABLA, "whitespace-nowrap")}>
                {fila.etiqueta}
                {fila.concepto !== "honorarios" ? (
                  <span className="block text-[11px] text-muted-foreground">
                    {INFO_CONCEPTO_CUOTA[fila.concepto]}
                  </span>
                ) : null}
              </td>
              <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(fila.valor)}</td>
              <td className={cn(CELDA_TABLA, NUMERO)}>
                {fila.abonado > 0 ? formatearPesos(fila.abonado) : "—"}
                {fila.fechaPago ? (
                  <span className="block text-[11px] text-muted-foreground">
                    {formatearDia(fila.fechaPago)}
                  </span>
                ) : null}
              </td>
              <td className={cn(CELDA_TABLA, NUMERO, fila.saldo > 0 && "font-semibold")}>
                {formatearPesos(fila.saldo)}
              </td>
              <td className={CELDA_TABLA}>
                <EstadoCuotaBadge estado={fila.estado} />
              </td>
              <td className={cn(CELDA_TABLA, "max-w-64 text-muted-foreground")}>
                {fila.nota ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className={FILA_TOTAL}>
            <th scope="row" colSpan={3} className={cn(CELDA_TABLA, "text-left")}>
              TOTAL DEL MES
            </th>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(sumar((f) => f.valor))}</td>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(sumar((f) => f.abonado))}</td>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(sumar((f) => f.saldo))}</td>
            <td className={CELDA_TABLA} colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </TablaDesplazable>
  );
}
