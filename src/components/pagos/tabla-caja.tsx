import { ArrowDownLeft, ArrowUpRight, Link2, Paperclip } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { eliminarMovimiento } from "@/app/admin/pagos/acciones";
import {
  CABECERA_TABLA,
  CELDA_TABLA,
  ENCABEZADO_TABLA,
  FILA_TABLA,
  FILA_TOTAL,
} from "@/components/diagnostico/matriz/controles";
import { TablaDesplazable } from "@/components/diagnostico/matriz/tabla-desplazable";
import type { MovimientoCaja } from "@/lib/datos/pagos";
import { formatearPesos } from "@/lib/formato";
import type { ResumenMensual } from "@/lib/pagos/calculo";
import { formatearDia, formatearMes, NOMBRES_MES } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { BotonEliminar } from "./boton-eliminar";

const NUMERO = "text-right tabular-nums";

/**
 * Hoja «Flujo de caja» del mes: fecha, concepto, detalle, tipo, ingreso, gasto, saldo acumulado y
 * comprobante, como en el Excel. El saldo arranca con lo acumulado de los meses anteriores.
 */
export function TablaCaja({
  mes,
  filas,
  saldoInicial,
  ingresos,
  gastos,
  saldoFinal,
}: {
  mes: string;
  filas: readonly MovimientoCaja[];
  saldoInicial: number;
  ingresos: number;
  gastos: number;
  saldoFinal: number;
}) {
  return (
    <TablaDesplazable etiqueta="Tabla de movimientos del mes">
      <table className="w-full min-w-[60rem] border-collapse text-[13px]">
        <caption className="sr-only">
          Movimientos de caja de {formatearMes(mes)} con el saldo acumulado.
        </caption>
        <thead className={CABECERA_TABLA}>
          <tr>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Fecha
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Concepto
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Detalle
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Tipo
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Ingreso
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Gasto
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Saldo acumulado
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Comprobante
            </th>
            <th scope="col" className={ENCABEZADO_TABLA}>
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className={cn(FILA_TABLA, "bg-surface-soft text-muted-foreground")}>
            <td className={CELDA_TABLA} />
            <th scope="row" colSpan={5} className={cn(CELDA_TABLA, "text-left font-medium")}>
              Saldo que viene de meses anteriores
            </th>
            <td className={cn(CELDA_TABLA, NUMERO, "font-semibold text-foreground")}>
              {formatearPesos(saldoInicial)}
            </td>
            <td className={CELDA_TABLA} colSpan={2} />
          </tr>
          {filas.map((fila) => {
            const ingreso = fila.tipo === "ingreso";
            return (
              <tr
                key={fila.id}
                className={cn(FILA_TABLA, "transition-colors hover:bg-hoja-etiqueta/60")}
              >
                <td className={cn(CELDA_TABLA, "whitespace-nowrap tabular-nums")}>
                  {formatearDia(fila.fecha)}
                </td>
                <th scope="row" className={cn(CELDA_TABLA, "text-left font-medium")}>
                  {fila.concepto}
                  {fila.nota ? (
                    <span className="block text-[11px] font-normal text-muted-foreground">
                      {fila.nota}
                    </span>
                  ) : null}
                </th>
                <td className={CELDA_TABLA}>{fila.categoria}</td>
                <td className={CELDA_TABLA}>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-xs font-medium",
                      ingreso ? "text-success" : "text-foreground/80",
                    )}
                  >
                    {ingreso ? (
                      <ArrowDownLeft className="size-3.5" aria-hidden />
                    ) : (
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    )}
                    {ingreso ? "Ingreso" : "Gasto"}
                  </span>
                </td>
                <td className={cn(CELDA_TABLA, NUMERO)}>
                  {ingreso ? formatearPesos(fila.valor) : ""}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO)}>
                  {ingreso ? "" : formatearPesos(fila.valor)}
                </td>
                <td
                  className={cn(
                    CELDA_TABLA,
                    NUMERO,
                    "font-semibold",
                    fila.saldo < 0 && "text-destructive",
                  )}
                >
                  {formatearPesos(fila.saldo)}
                </td>
                <td className={CELDA_TABLA}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {fila.tieneComprobante ? (
                      <a
                        href={`/documentos/caja/${fila.id}`}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-1 text-hoja-titulo underline-offset-2 hover:underline"
                      >
                        <Paperclip className="size-3.5" aria-hidden />
                        Ver
                      </a>
                    ) : null}
                    {fila.desdePago && fila.clienteId ? (
                      <Link
                        href={`/admin/pagos/clientes/${fila.clienteId}` as Route}
                        className="inline-flex items-center gap-1 text-hoja-titulo underline-offset-2 hover:underline"
                      >
                        <Link2 className="size-3.5" aria-hidden />
                        Pago del cliente
                      </Link>
                    ) : null}
                    {!fila.tieneComprobante && !fila.desdePago ? (
                      <span className="text-muted-foreground">—</span>
                    ) : null}
                  </div>
                </td>
                <td className={cn(CELDA_TABLA, "w-10 py-0.5 text-right")}>
                  {fila.desdePago ? null : (
                    <BotonEliminar
                      accion={eliminarMovimiento.bind(null, fila.id)}
                      titulo="¿Eliminar este movimiento?"
                      descripcion={`${fila.concepto} · ${formatearPesos(fila.valor)} (${formatearDia(fila.fecha)}). También se elimina su comprobante.`}
                      etiqueta={`Eliminar ${fila.concepto}`}
                    />
                  )}
                </td>
              </tr>
            );
          })}
          {filas.length === 0 ? (
            <tr className={FILA_TABLA}>
              <td colSpan={9} className={cn(CELDA_TABLA, "py-6 text-center text-muted-foreground")}>
                No hay movimientos registrados en {formatearMes(mes).toLowerCase()}.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr className={FILA_TOTAL}>
            <th scope="row" colSpan={4} className={cn(CELDA_TABLA, "text-left")}>
              TOTAL DEL MES
            </th>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(ingresos)}</td>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(gastos)}</td>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(saldoFinal)}</td>
            <td className={CELDA_TABLA} colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </TablaDesplazable>
  );
}

/**
 * Resumen del año: ingresos, gastos y utilidad de cada mes. Tabla (no gráfico): son pocas cifras
 * y se leen exactas; cada mes abre su detalle.
 */
export function ResumenAnualCaja({
  anual,
  mesActivo,
}: {
  anual: readonly ResumenMensual[];
  mesActivo: string;
}) {
  const total = anual.reduce(
    (suma, fila) => ({
      ingresos: suma.ingresos + fila.ingresos,
      gastos: suma.gastos + fila.gastos,
    }),
    { ingresos: 0, gastos: 0 },
  );
  return (
    <TablaDesplazable etiqueta="Resumen del año">
      <table className="w-full min-w-[34rem] border-collapse text-[13px]">
        <caption className="sr-only">Ingresos, gastos y utilidad de cada mes del año.</caption>
        <thead className={CABECERA_TABLA}>
          <tr>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Mes
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Ingresos
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Gastos
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Utilidad
            </th>
          </tr>
        </thead>
        <tbody>
          {anual.map((fila, indice) => {
            const activo = fila.mes === mesActivo;
            const vacio = fila.ingresos === 0 && fila.gastos === 0;
            return (
              <tr
                key={fila.mes}
                className={cn(FILA_TABLA, activo && "bg-hoja-franja-suave font-semibold")}
              >
                <th scope="row" className={cn(CELDA_TABLA, "text-left font-medium")}>
                  <Link
                    href={`/admin/pagos/caja?mes=${fila.mes}` as Route}
                    aria-current={activo ? "true" : undefined}
                    className="text-hoja-titulo underline-offset-2 hover:underline"
                  >
                    {NOMBRES_MES[indice]}
                  </Link>
                </th>
                <td className={cn(CELDA_TABLA, NUMERO, vacio && "text-muted-foreground")}>
                  {formatearPesos(fila.ingresos)}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO, vacio && "text-muted-foreground")}>
                  {formatearPesos(fila.gastos)}
                </td>
                <td
                  className={cn(
                    CELDA_TABLA,
                    NUMERO,
                    vacio && "text-muted-foreground",
                    fila.utilidad < 0 && "text-destructive",
                  )}
                >
                  {formatearPesos(fila.utilidad)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className={FILA_TOTAL}>
            <th scope="row" className={cn(CELDA_TABLA, "text-left")}>
              TOTAL DEL AÑO
            </th>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(total.ingresos)}</td>
            <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(total.gastos)}</td>
            <td
              className={cn(
                CELDA_TABLA,
                NUMERO,
                total.ingresos - total.gastos < 0 && "text-destructive",
              )}
            >
              {formatearPesos(total.ingresos - total.gastos)}
            </td>
          </tr>
        </tfoot>
      </table>
    </TablaDesplazable>
  );
}
