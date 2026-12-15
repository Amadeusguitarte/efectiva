import { CalendarClock, ChevronRight } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { obtenerMiProximoPago } from "@/lib/datos/pagos";
import { formatearPesos } from "@/lib/formato";
import { formatearDiaLargo } from "@/lib/pagos/fechas";
import { cn } from "cn";

import { EstadoCuentaBadge, textoDiasParaVencer } from "../estados";

type ProximoPago = NonNullable<Awaited<ReturnType<typeof obtenerMiProximoPago>>>;

/** Tarjeta «Próximo pago» de «Mi proceso». No aparece si el cliente no tiene plan de pagos. */
export async function TarjetaProximoPago() {
  let datos: ProximoPago | null;
  try {
    datos = await obtenerMiProximoPago();
  } catch (error) {
    unstable_rethrow(error);
    console.error("No se pudo leer el próximo pago:", error);
    return null;
  }
  return datos ? <VistaProximoPago datos={datos} /> : null;
}

export function VistaProximoPago({ datos }: { datos: ProximoPago }) {
  const { resumen } = datos;
  const { proxima, diasParaVencer } = resumen;
  const vencida = diasParaVencer !== null && diasParaVencer < 0;
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <CalendarClock
            className={cn("size-5", vencida ? "text-destructive" : "text-primary")}
            aria-hidden
          />
          Próximo pago
        </CardTitle>
        <EstadoCuentaBadge estado={resumen.estado} />
      </CardHeader>
      <CardContent className="grid gap-3">
        {proxima && diasParaVencer !== null ? (
          <div>
            <p className="text-2xl font-bold tracking-tight tabular-nums">
              {formatearPesos(proxima.saldo)}
            </p>
            <p className="text-sm text-muted-foreground">
              Cuota {proxima.etiqueta} · {formatearDiaLargo(proxima.vencimiento)}
            </p>
            <p
              className={cn(
                "text-sm font-medium",
                vencida ? "text-destructive" : "text-foreground",
              )}
            >
              {textoDiasParaVencer(diasParaVencer)}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No tienes cuotas pendientes.</p>
        )}
        <Link
          href="/portal/pagos"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver mi estado de cuenta
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
