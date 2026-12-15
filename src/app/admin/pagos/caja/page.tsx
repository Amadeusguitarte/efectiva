import type { Metadata } from "next";

import { Contador, TarjetaMatriz } from "@/components/diagnostico/matriz/controles";
import { FRANJA } from "@/components/diagnostico/matriz/resumen-indicadores";
import { EncabezadoPagos } from "@/components/pagos/encabezado-pagos";
import { AvisoMigracionPagos } from "@/components/pagos/estados";
import { FormularioMovimiento } from "@/components/pagos/formulario-movimiento";
import { FranjaCaja } from "@/components/pagos/franjas";
import { ResumenAnualCaja, TablaCaja } from "@/components/pagos/tabla-caja";
import { AVISO_MIGRACION_PAGOS, obtenerFlujoCaja } from "@/lib/datos/pagos";
import { plural } from "@/lib/formato";
import { esMesIso, formatearMes, hoyEnBogota, mesDe } from "@/lib/pagos/fechas";
import { cn } from "cn";

export const metadata: Metadata = { title: "Flujo de caja" };

export default async function CajaPage({ searchParams }: PageProps<"/admin/pagos/caja">) {
  const { mes: parametro } = await searchParams;
  const hoy = hoyEnBogota();
  const mes = esMesIso(parametro) ? parametro : mesDe(hoy);
  const datos = await obtenerFlujoCaja(mes);

  if (datos.migracionPendiente) {
    return (
      <div className="@container grid min-w-0 gap-6">
        <EncabezadoPagos
          hoja="caja"
          descripcion="Ingresos y gastos de la firma."
          aviso={<AvisoMigracionPagos mensaje={AVISO_MIGRACION_PAGOS} />}
          franja={<div className={cn(FRANJA, "px-4 py-6 text-sm text-white/80")}>Sin datos.</div>}
        />
      </div>
    );
  }

  return (
    <div className="@container grid min-w-0 gap-6">
      <EncabezadoPagos
        hoja="caja"
        descripcion="Ingresos y gastos de la firma. Cada pago de un cliente entra solo como ingreso."
        franja={
          <FranjaCaja
            mes={mes}
            ingresos={datos.ingresos}
            gastos={datos.gastos}
            utilidad={datos.utilidad}
            saldoFinal={datos.saldoFinal}
          />
        }
      />

      <div className="grid min-w-0 gap-6 @6xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 content-start gap-6">
          <TarjetaMatriz
            id="movimientos-mes"
            titulo={`Movimientos de ${formatearMes(mes).toLowerCase()}`}
            extra={<Contador>{plural(datos.filas.length, "movimiento", "movimientos")}</Contador>}
          >
            <TablaCaja
              mes={mes}
              filas={datos.filas}
              saldoInicial={datos.saldoInicial}
              ingresos={datos.ingresos}
              gastos={datos.gastos}
              saldoFinal={datos.saldoFinal}
            />
          </TarjetaMatriz>
          <TarjetaMatriz id="resumen-anual" titulo={`Resumen de ${mes.slice(0, 4)}`}>
            <ResumenAnualCaja anual={datos.anual} mesActivo={mes} />
          </TarjetaMatriz>
        </div>

        <TarjetaMatriz
          id="registrar-movimiento"
          titulo="Registrar ingreso o gasto"
          className="self-start"
        >
          <FormularioMovimiento hoy={mes === mesDe(hoy) ? hoy : `${mes}-01`} />
        </TarjetaMatriz>
      </div>
    </div>
  );
}
