import { Paperclip } from "lucide-react";

import { eliminarPago } from "@/app/admin/pagos/acciones";
import {
  CABECERA_TABLA,
  CELDA_TABLA,
  ENCABEZADO_TABLA,
  FILA_TABLA,
  FILA_TOTAL,
} from "@/components/diagnostico/matriz/controles";
import { TablaDesplazable } from "@/components/diagnostico/matriz/tabla-desplazable";
import type { PagoRegistrado } from "@/lib/datos/pagos";
import { formatearFechaHora, formatearPesos } from "@/lib/formato";
import { INFO_MEDIO_PAGO } from "@/lib/pagos/catalogos";
import { formatearDia } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { BotonEliminar } from "./boton-eliminar";

const NUMERO = "text-right tabular-nums";

/** Historial de pagos del cliente, del más reciente al más antiguo. */
export function ListaPagos({ pagos }: { pagos: readonly PagoRegistrado[] }) {
  if (pagos.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
        Aún no hay pagos registrados.
      </p>
    );
  }
  return (
    <TablaDesplazable etiqueta="Tabla de pagos recibidos">
      <table className="w-full min-w-[44rem] border-collapse text-[13px]">
        <caption className="sr-only">Pagos recibidos del cliente.</caption>
        <thead className={CABECERA_TABLA}>
          <tr>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Fecha
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, NUMERO)}>
              Valor
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Medio
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Referencia / nota
            </th>
            <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
              Soporte
            </th>
            <th scope="col" className={ENCABEZADO_TABLA}>
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {pagos.map((pago) => (
            <tr key={pago.id} className={FILA_TABLA}>
              <th
                scope="row"
                className={cn(CELDA_TABLA, "text-left font-medium whitespace-nowrap")}
              >
                {formatearDia(pago.fecha)}
                {pago.registradoPor ? (
                  <span
                    className="block text-[11px] font-normal text-muted-foreground"
                    title={`Registrado el ${formatearFechaHora(pago.registradoAt)}`}
                  >
                    por {pago.registradoPor}
                  </span>
                ) : null}
              </th>
              <td className={cn(CELDA_TABLA, NUMERO, "font-semibold")}>
                {formatearPesos(pago.valor)}
              </td>
              <td className={CELDA_TABLA}>{INFO_MEDIO_PAGO[pago.medio]}</td>
              <td className={cn(CELDA_TABLA, "max-w-64")}>
                {pago.referencia ?? ""}
                {pago.nota ? (
                  <span className="block text-[11px] text-muted-foreground">{pago.nota}</span>
                ) : null}
                {!pago.referencia && !pago.nota ? (
                  <span className="text-muted-foreground">—</span>
                ) : null}
              </td>
              <td className={CELDA_TABLA}>
                {pago.soporteNombre ? (
                  <a
                    href={`/documentos/pagos/${pago.id}`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex max-w-48 items-center gap-1 text-hoja-titulo underline-offset-2 hover:underline"
                    title={pago.soporteNombre}
                  >
                    <Paperclip className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{pago.soporteNombre}</span>
                  </a>
                ) : (
                  <span className="text-muted-foreground">Sin soporte</span>
                )}
              </td>
              <td className={cn(CELDA_TABLA, "w-10 py-0.5 text-right")}>
                <BotonEliminar
                  accion={eliminarPago.bind(null, pago.id)}
                  titulo="¿Eliminar este pago?"
                  descripcion={`Pago de ${formatearPesos(pago.valor)} del ${formatearDia(pago.fecha)}. También se eliminan su ingreso en el flujo de caja y su soporte, y las cuotas vuelven a quedar pendientes.`}
                  etiqueta={`Eliminar el pago del ${formatearDia(pago.fecha)}`}
                />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className={FILA_TOTAL}>
            <th scope="row" className={cn(CELDA_TABLA, "text-left")}>
              TOTAL PAGADO
            </th>
            <td className={cn(CELDA_TABLA, NUMERO)}>
              {formatearPesos(pagos.reduce((suma, pago) => suma + pago.valor, 0))}
            </td>
            <td className={CELDA_TABLA} colSpan={4} />
          </tr>
        </tfoot>
      </table>
    </TablaDesplazable>
  );
}
