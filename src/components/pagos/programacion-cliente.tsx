"use client";

import { CalendarPlus, Loader2, Pencil, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { guardarCuotas } from "@/app/admin/pagos/acciones";
import {
  CABECERA_TABLA,
  CELDA_TABLA,
  CONTROL_TABLA,
  ENCABEZADO_TABLA,
  FILA_TABLA,
  FILA_TOTAL,
  SelectNativo,
} from "@/components/diagnostico/matriz/controles";
import { TablaDesplazable } from "@/components/diagnostico/matriz/tabla-desplazable";
import { InputPesos } from "@/components/formularios/input-pesos";
import { Button } from "@/components/ui/button";
import { formatearPesos } from "@/lib/formato";
import type { CuotaAplicada } from "@/lib/pagos/calculo";
import { CONCEPTOS_CUOTA, INFO_CONCEPTO_CUOTA, type ConceptoCuota } from "@/lib/pagos/catalogos";
import { diaDe, esFechaIso, fechaMensual, formatearDia } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { EstadoCuotaBadge } from "./estados";

const NUMERO = "text-right tabular-nums";

type FilaEdicion = {
  clave: string;
  etiqueta: string;
  vencimiento: string;
  valor: number | null;
  concepto: ConceptoCuota;
  nota: string;
};

let siguienteClave = 0;
const nuevaClave = () => `cuota-${(siguienteClave += 1)}`;

const aEdicion = (cuota: CuotaAplicada): FilaEdicion => ({
  clave: nuevaClave(),
  etiqueta: cuota.etiqueta,
  vencimiento: cuota.vencimiento,
  valor: cuota.valor,
  concepto: cuota.concepto,
  nota: cuota.nota ?? "",
});

/**
 * Programación de cuotas del cliente. Se lee con el estado de cada cuota (pagos aplicados en
 * orden de vencimiento) y se edita como una hoja: cambiar fechas o valores, agregar abonos o
 * cuotas del centro de conciliación, y eliminar cuotas para reprogramar o pactar acuerdos.
 */
export function ProgramacionCliente({
  clienteId,
  cuotas,
}: {
  clienteId: string;
  cuotas: readonly CuotaAplicada[];
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [filas, setFilas] = useState<FilaEdicion[]>([]);
  const [errores, setErrores] = useState<Record<string, string[] | undefined>>({});
  const [guardando, iniciar] = useTransition();

  function empezar() {
    setFilas(cuotas.map(aEdicion));
    setErrores({});
    setEditando(true);
  }

  function cambiar(clave: string, cambios: Partial<FilaEdicion>) {
    setFilas((actuales) =>
      actuales.map((fila) => (fila.clave === clave ? { ...fila, ...cambios } : fila)),
    );
  }

  function agregar() {
    setFilas((actuales) => {
      const ultima = actuales.at(-1);
      const base = ultima && esFechaIso(ultima.vencimiento) ? ultima.vencimiento : null;
      return [
        ...actuales,
        {
          clave: nuevaClave(),
          etiqueta: `Abono ${actuales.length + 1}`,
          vencimiento: base ? fechaMensual(base, 1, diaDe(base)) : "",
          valor: ultima?.valor ?? null,
          concepto: "honorarios",
          nota: "",
        },
      ];
    });
  }

  function guardar() {
    // Ordenadas por vencimiento: así se aplican los pagos y así se numeran.
    const ordenadas = [...filas].sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
    setFilas(ordenadas);
    iniciar(async () => {
      const resultado = await guardarCuotas(
        clienteId,
        ordenadas.map((fila, indice) => ({
          orden: indice,
          etiqueta: fila.etiqueta,
          vencimiento: fila.vencimiento,
          valor: fila.valor,
          concepto: fila.concepto,
          nota: fila.nota,
        })),
      );
      if (resultado.ok) {
        toast.success(resultado.mensaje ?? "Programación guardada.");
        setEditando(false);
        setErrores({});
        router.refresh();
      } else {
        setErrores(resultado.errores ?? {});
        toast.error(resultado.mensaje ?? "Revisa las cuotas marcadas.");
      }
    });
  }

  const error = (indice: number, campo: string) => errores[`${indice}.${campo}`]?.[0];
  const errorGeneral = errores.formulario?.[0];

  if (!editando) {
    const total = (campo: (c: CuotaAplicada) => number) =>
      cuotas.reduce((suma, cuota) => suma + campo(cuota), 0);
    return (
      <>
        <TablaDesplazable etiqueta="Tabla de cuotas del cliente">
          <table className="w-full min-w-[52rem] border-collapse text-[13px]">
            <caption className="sr-only">
              Cuotas programadas, lo pagado de cada una y su estado.
            </caption>
            <thead className={CABECERA_TABLA}>
              <tr>
                <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
                  Cuota
                </th>
                <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
                  Vence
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
              {cuotas.map((cuota) => (
                <tr key={cuota.orden} className={FILA_TABLA}>
                  <th scope="row" className={cn(CELDA_TABLA, "text-left font-semibold")}>
                    {cuota.etiqueta}
                    {cuota.concepto !== "honorarios" ? (
                      <span className="block text-[11px] font-normal text-muted-foreground">
                        {INFO_CONCEPTO_CUOTA[cuota.concepto]}
                      </span>
                    ) : null}
                  </th>
                  <td className={cn(CELDA_TABLA, "whitespace-nowrap tabular-nums")}>
                    {formatearDia(cuota.vencimiento)}
                  </td>
                  <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(cuota.valor)}</td>
                  <td className={cn(CELDA_TABLA, NUMERO)}>
                    {cuota.abonado > 0 ? formatearPesos(cuota.abonado) : "—"}
                  </td>
                  <td className={cn(CELDA_TABLA, NUMERO, cuota.saldo > 0 && "font-semibold")}>
                    {formatearPesos(cuota.saldo)}
                  </td>
                  <td className={CELDA_TABLA}>
                    <EstadoCuotaBadge estado={cuota.estado} />
                  </td>
                  <td className={cn(CELDA_TABLA, "max-w-56 text-muted-foreground")}>
                    {cuota.nota ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={FILA_TOTAL}>
                <th scope="row" colSpan={2} className={cn(CELDA_TABLA, "text-left")}>
                  TOTAL
                </th>
                <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(total((c) => c.valor))}</td>
                <td className={cn(CELDA_TABLA, NUMERO)}>
                  {formatearPesos(total((c) => c.abonado))}
                </td>
                <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(total((c) => c.saldo))}</td>
                <td className={CELDA_TABLA} colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </TablaDesplazable>
        <div className="flex flex-wrap items-center justify-between gap-2 p-4">
          <p className="text-xs text-muted-foreground">
            Los pagos se aplican a las cuotas en orden de vencimiento, como en el Excel.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={empezar}>
            <Pencil aria-hidden />
            Editar o reprogramar cuotas
          </Button>
        </div>
      </>
    );
  }

  const totalEdicion = filas.reduce((suma, fila) => suma + (fila.valor ?? 0), 0);

  return (
    <div>
      <TablaDesplazable etiqueta="Edición de cuotas">
        <table className="w-full min-w-[52rem] border-collapse text-[13px]">
          <caption className="sr-only">Edición de la programación de cuotas.</caption>
          <thead className={CABECERA_TABLA}>
            <tr>
              <th scope="col" className={cn(ENCABEZADO_TABLA, "w-36 text-left")}>
                Cuota
              </th>
              <th scope="col" className={cn(ENCABEZADO_TABLA, "w-40 text-left")}>
                Vence
              </th>
              <th scope="col" className={cn(ENCABEZADO_TABLA, "w-40", NUMERO)}>
                Valor
              </th>
              <th scope="col" className={cn(ENCABEZADO_TABLA, "w-44 text-left")}>
                Concepto
              </th>
              <th scope="col" className={cn(ENCABEZADO_TABLA, "text-left")}>
                Nota
              </th>
              <th scope="col" className={ENCABEZADO_TABLA}>
                <span className="sr-only">Eliminar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filas.map((fila, indice) => {
              const mensajes = ["etiqueta", "vencimiento", "valor", "concepto", "nota"]
                .map((campo) => error(indice, campo))
                .filter(Boolean);
              return (
                <tr key={fila.clave} className={cn(FILA_TABLA, "group/fila align-top")}>
                  <td className="px-1.5 py-1">
                    <input
                      aria-label={`Nombre de la cuota ${indice + 1}`}
                      value={fila.etiqueta}
                      maxLength={40}
                      onChange={(evento) => cambiar(fila.clave, { etiqueta: evento.target.value })}
                      aria-invalid={Boolean(error(indice, "etiqueta"))}
                      className={CONTROL_TABLA}
                    />
                  </td>
                  <td className="px-1.5 py-1">
                    <input
                      type="date"
                      aria-label={`Vencimiento de la cuota ${fila.etiqueta || indice + 1}`}
                      value={fila.vencimiento}
                      onChange={(evento) =>
                        cambiar(fila.clave, { vencimiento: evento.target.value })
                      }
                      aria-invalid={Boolean(error(indice, "vencimiento"))}
                      className={CONTROL_TABLA}
                    />
                  </td>
                  <td className="px-1.5 py-1">
                    <InputPesos
                      aria-label={`Valor de la cuota ${fila.etiqueta || indice + 1}`}
                      valor={fila.valor}
                      onCambio={(valor) => cambiar(fila.clave, { valor })}
                      aria-invalid={Boolean(error(indice, "valor"))}
                      ocultarSimboloVacio
                      className={cn(CONTROL_TABLA, "pl-6")}
                      classNameSimbolo="left-2.5 text-[13px]"
                    />
                  </td>
                  <td className="px-1.5 py-1">
                    <SelectNativo
                      compacto
                      aria-label={`Concepto de la cuota ${fila.etiqueta || indice + 1}`}
                      value={fila.concepto}
                      onChange={(evento) =>
                        cambiar(fila.clave, { concepto: evento.target.value as ConceptoCuota })
                      }
                    >
                      {CONCEPTOS_CUOTA.map((concepto) => (
                        <option key={concepto} value={concepto}>
                          {INFO_CONCEPTO_CUOTA[concepto]}
                        </option>
                      ))}
                    </SelectNativo>
                  </td>
                  <td className="px-1.5 py-1">
                    <input
                      aria-label={`Nota de la cuota ${fila.etiqueta || indice + 1}`}
                      value={fila.nota}
                      maxLength={500}
                      onChange={(evento) => cambiar(fila.clave, { nota: evento.target.value })}
                      className={CONTROL_TABLA}
                    />
                    {mensajes.length ? (
                      <p className="px-2 pt-1 text-xs text-destructive">{mensajes.join(" ")}</p>
                    ) : null}
                  </td>
                  <td className="w-10 px-1 py-1 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Eliminar la cuota ${fila.etiqueta || indice + 1}`}
                      title="Eliminar cuota"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setFilas((actuales) => actuales.filter((f) => f.clave !== fila.clave))
                      }
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className={FILA_TOTAL}>
              <th scope="row" colSpan={2} className={cn(CELDA_TABLA, "text-left")}>
                TOTAL ({filas.length} {filas.length === 1 ? "cuota" : "cuotas"})
              </th>
              <td className={cn(CELDA_TABLA, NUMERO)}>{formatearPesos(totalEdicion)}</td>
              <td className={CELDA_TABLA} colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </TablaDesplazable>
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <Button type="button" variant="outline" size="sm" onClick={agregar} disabled={guardando}>
          <CalendarPlus aria-hidden />
          Agregar cuota
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {errorGeneral ? <p className="text-xs text-destructive">{errorGeneral}</p> : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setEditando(false)}
            disabled={guardando}
          >
            <X aria-hidden />
            Cancelar
          </Button>
          <Button type="button" size="sm" onClick={guardar} disabled={guardando}>
            {guardando ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
            Guardar programación
          </Button>
        </div>
      </div>
    </div>
  );
}
