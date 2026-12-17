import { Settings2 } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { Contador, TarjetaMatriz } from "@/components/diagnostico/matriz/controles";
import { FRANJA } from "@/components/diagnostico/matriz/resumen-indicadores";
import { EncabezadoPagos } from "@/components/pagos/encabezado-pagos";
import { ControlClientes } from "@/components/pagos/control-clientes";
import { AvisoMigracionPagos } from "@/components/pagos/estados";
import { FranjaControl } from "@/components/pagos/franjas";
import { Button } from "@/components/ui/button";
import {
  AVISO_MIGRACION_PAGOS,
  listarClientesSinPlan,
  obtenerControlPagos,
} from "@/lib/datos/pagos";
import { plural } from "@/lib/formato";
import { cn } from "cn";

export const metadata: Metadata = { title: "Pagos" };

export default async function PagosPage({ searchParams }: PageProps<"/admin/pagos">) {
  const parametros = await searchParams;
  const filtro = typeof parametros.estado === "string" ? parametros.estado : "todos";
  const busqueda = typeof parametros.q === "string" ? parametros.q.slice(0, 80) : "";

  const [datos, clientesSinPlan] = await Promise.all([
    obtenerControlPagos(),
    listarClientesSinPlan(),
  ]);

  const acciones = (
    <>
      <Button asChild variant="outline" size="sm">
        <Link href={"/admin/pagos/ajustes" as Route}>
          <Settings2 aria-hidden />
          Medios de pago y avisos
        </Link>
      </Button>
    </>
  );

  if (datos.migracionPendiente) {
    return (
      <div className="@container grid min-w-0 gap-6">
        <EncabezadoPagos
          hoja="control"
          descripcion="Control de clientes, programación de cuotas y flujo de caja."
          aviso={<AvisoMigracionPagos mensaje={AVISO_MIGRACION_PAGOS} />}
          franja={<div className={cn(FRANJA, "px-4 py-6 text-sm text-white/80")}>Sin datos.</div>}
        />
      </div>
    );
  }

  return (
    <div className="@container grid min-w-0 gap-6">
      <EncabezadoPagos
        hoja="control"
        descripcion="Plan de pagos de cada cliente: lo programado, lo pagado, el saldo y su estado."
        acciones={acciones}
        franja={<FranjaControl totales={datos.totales} hoy={datos.hoy} />}
      />

      <TarjetaMatriz
        id="control-clientes"
        titulo="Control de clientes"
        extra={
          <Contador>
            {plural(datos.filas.length + clientesSinPlan.length, "cliente", "clientes")}
          </Contador>
        }
      >
        <ControlClientes
          key={`${filtro}|${busqueda}`}
          filas={datos.filas}
          sinPlan={clientesSinPlan}
          filtroInicial={filtro}
          busquedaInicial={busqueda}
        />
      </TarjetaMatriz>
    </div>
  );
}
