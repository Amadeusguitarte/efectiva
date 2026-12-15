import type { Metadata } from "next";

import { Contador, TarjetaMatriz } from "@/components/diagnostico/matriz/controles";
import { FRANJA } from "@/components/diagnostico/matriz/resumen-indicadores";
import { EncabezadoPagos } from "@/components/pagos/encabezado-pagos";
import { AvisoMigracionPagos } from "@/components/pagos/estados";
import { FranjaProgramacion } from "@/components/pagos/franjas";
import { TablaProgramacion } from "@/components/pagos/tabla-programacion";
import { AVISO_MIGRACION_PAGOS, obtenerProgramacionMes } from "@/lib/datos/pagos";
import { plural } from "@/lib/formato";
import { esMesIso, formatearMes, hoyEnBogota, mesDe } from "@/lib/pagos/fechas";
import { cn } from "cn";

export const metadata: Metadata = { title: "Programación de pagos" };

export default async function ProgramacionPage({
  searchParams,
}: PageProps<"/admin/pagos/programacion">) {
  const { mes: parametro } = await searchParams;
  const mes = esMesIso(parametro) ? parametro : mesDe(hoyEnBogota());
  const datos = await obtenerProgramacionMes(mes);

  if (datos.migracionPendiente) {
    return (
      <div className="@container grid min-w-0 gap-6">
        <EncabezadoPagos
          hoja="programacion"
          descripcion="Cuotas que vencen cada mes y lo recaudado."
          aviso={<AvisoMigracionPagos mensaje={AVISO_MIGRACION_PAGOS} />}
          franja={<div className={cn(FRANJA, "px-4 py-6 text-sm text-white/80")}>Sin datos.</div>}
        />
      </div>
    );
  }

  return (
    <div className="@container grid min-w-0 gap-6">
      <EncabezadoPagos
        hoja="programacion"
        descripcion="Cuotas que vencen en el mes, de todos los clientes, con lo recaudado de cada una."
        franja={
          <FranjaProgramacion
            mes={mes}
            cuotas={datos.filas.length}
            programado={datos.programado}
            recaudado={datos.recaudado}
            porCobrar={datos.porCobrar}
            vencido={datos.vencido}
          />
        }
      />

      <TarjetaMatriz
        id="programacion-mes"
        titulo={`Programación de ${formatearMes(mes).toLowerCase()}`}
        extra={<Contador>{plural(datos.filas.length, "cuota", "cuotas")}</Contador>}
      >
        {datos.filas.length ? (
          <TablaProgramacion filas={datos.filas} hoy={datos.hoy} />
        ) : (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No hay cuotas programadas en {formatearMes(mes).toLowerCase()}.
          </p>
        )}
      </TarjetaMatriz>
    </div>
  );
}
