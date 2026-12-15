import { CalendarPlus, Wallet } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AVISO_MIGRACION_PAGOS, obtenerResumenPagosFicha } from "@/lib/datos/pagos";
import { formatearPesos } from "@/lib/formato";
import { formatearDia } from "@/lib/pagos/fechas";

import { EstadoCuentaBadge, textoDiasParaVencer } from "./estados";

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 rounded-lg border bg-surface-soft/60 p-3">
      <p className="text-xs text-muted-foreground">{etiqueta}</p>
      <div className="text-base font-semibold tabular-nums">{children}</div>
    </div>
  );
}

type ResumenFicha = Awaited<ReturnType<typeof obtenerResumenPagosFicha>>;

/** Resumen de pagos de honorarios en la ficha del cliente, con enlace al detalle. */
export async function TarjetaPagosFicha({ clienteId }: { clienteId: string }) {
  let datos: ResumenFicha | null;
  try {
    datos = await obtenerResumenPagosFicha(clienteId);
  } catch (error) {
    // Un fallo de pagos no debe tumbar la ficha completa (las redirecciones sí se respetan).
    unstable_rethrow(error);
    console.error("No se pudo leer el resumen de pagos:", error);
    datos = null;
  }
  return <VistaPagosFicha clienteId={clienteId} datos={datos} />;
}

export function VistaPagosFicha({
  clienteId,
  datos,
}: {
  clienteId: string;
  datos: ResumenFicha | null;
}) {
  const ruta = `/admin/pagos/clientes/${clienteId}` as Route;
  if (!datos || datos.migracionPendiente) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pagos de honorarios</CardTitle>
          <CardDescription>
            {datos ? AVISO_MIGRACION_PAGOS : "No pudimos cargar los pagos en este momento."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!datos.plan) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pagos de honorarios</CardTitle>
          <CardDescription>
            Aún no tiene plan de pagos. Al crearlo se programan sus cuotas y el cliente ve su estado
            de cuenta en el portal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href={ruta}>
              <CalendarPlus />
              Crear plan de pagos
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { resumen } = datos.plan;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <CardTitle>Pagos de honorarios</CardTitle>
          <CardDescription>
            {resumen.cuotasPagadas} de {resumen.totalCuotas} cuotas completas
            {resumen.proxima && resumen.diasParaVencer !== null
              ? ` · Próxima: ${resumen.proxima.etiqueta}, ${formatearDia(resumen.proxima.vencimiento)} (${textoDiasParaVencer(resumen.diasParaVencer).toLowerCase()})`
              : ""}
          </CardDescription>
        </div>
        <EstadoCuentaBadge estado={resumen.estado} />
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Dato etiqueta="Total a pagar">{formatearPesos(resumen.totalAPagar)}</Dato>
          <Dato etiqueta="Pagado">{formatearPesos(resumen.totalPagado)}</Dato>
          <Dato etiqueta="Saldo">{formatearPesos(resumen.saldo)}</Dato>
          <Dato etiqueta="Vencido">
            <span className={resumen.valorVencido > 0 ? "text-destructive" : undefined}>
              {formatearPesos(resumen.valorVencido)}
            </span>
          </Dato>
        </div>
        <div>
          <Button asChild variant="outline">
            <Link href={ruta}>
              <Wallet />
              Ver pagos y cuotas
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
