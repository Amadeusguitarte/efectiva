import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ROTULO } from "@/components/diagnostico/matriz/resumen-indicadores";
import { formatearMes, sumarMeses } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { PestanasPagos, type HojaPagos } from "./pestanas-pagos";

/**
 * Encabezado de las hojas de pagos, con la estructura del dashboard de la matriz: título y
 * acciones, una fila de pestañas y la franja azul oscura de la hoja unida a su pestaña activa.
 */
export function EncabezadoPagos({
  hoja,
  descripcion,
  acciones,
  aviso,
  franja,
}: {
  hoja: HojaPagos;
  descripcion: ReactNode;
  acciones?: ReactNode;
  aviso?: ReactNode;
  /** Un solo elemento con `rounded-xl` (la primera pestaña le quita la esquina superior izquierda). */
  franja: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-6 @4xl:grid-cols-[minmax(0,1fr)_auto]">
      <header className="grid min-w-0 gap-1 @4xl:col-start-1 @4xl:row-start-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Pagos de honorarios
        </h1>
        <p className="text-sm text-foreground/80">{descripcion}</p>
      </header>

      <div
        className={cn(
          "grid min-w-0 @4xl:col-span-2",
          hoja === "control" && "[&>:last-child]:rounded-tl-none",
        )}
      >
        {aviso ? <div className="mb-6">{aviso}</div> : null}
        <PestanasPagos hoja={hoja} />
        {franja}
      </div>

      {acciones ? (
        <div className="flex flex-wrap items-center gap-2 @4xl:col-start-2 @4xl:row-start-1 @4xl:self-end print:hidden">
          {acciones}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Selector de MES/AÑO de la franja (como las celdas de la hoja «Flujo de caja»): mes anterior y
 * siguiente, y un campo de mes para saltar a cualquiera. Funciona sin JavaScript (formulario GET).
 */
export function NavegadorMes({ ruta, mes, rotulo }: { ruta: string; mes: string; rotulo: string }) {
  const enlace = (destino: string) => `${ruta}?mes=${destino}` as Route;
  const boton =
    "inline-flex size-8 items-center justify-center rounded-md text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-hoja-franja focus-visible:outline-none";
  return (
    <div className="grid gap-1.5">
      <p className={ROTULO}>{rotulo}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1">
          <Link href={enlace(sumarMeses(mes, -1))} className={boton} aria-label="Mes anterior">
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <p className="min-w-44 text-center text-lg font-bold tracking-tight" aria-live="polite">
            {formatearMes(mes)}
          </p>
          <Link href={enlace(sumarMeses(mes, 1))} className={boton} aria-label="Mes siguiente">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        </div>
        <form action={ruta} method="get" className="flex items-center gap-2 print:hidden">
          <label htmlFor="mes-franja" className="sr-only">
            Ir a un mes
          </label>
          <input
            id="mes-franja"
            type="month"
            name="mes"
            defaultValue={mes}
            required
            className="h-8 rounded-md border border-white/25 bg-white/10 px-2 text-sm text-white [color-scheme:dark] outline-none focus-visible:ring-2 focus-visible:ring-hoja-franja"
          />
          <button
            type="submit"
            className="h-8 rounded-md bg-white/15 px-3 text-sm font-semibold text-white transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-hoja-franja focus-visible:outline-none"
          >
            Ir
          </button>
        </form>
      </div>
    </div>
  );
}
