import { CalendarClock, CircleAlert, MessageCircle, Wallet } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { whatsappUrl } from "@/config/site";
import type { ResumenCuentaMinimo } from "@/lib/datos/pagos";
import { formatearPesos, plural } from "@/lib/formato";
import type { EstadoCuota } from "@/lib/pagos/calculo";
import {
  INFO_CONCEPTO_CUOTA,
  INFO_MEDIO_PAGO,
  type ConceptoCuota,
  type MedioPago,
} from "@/lib/pagos/catalogos";
import { formatearDia, formatearDiaLargo } from "@/lib/pagos/fechas";
import { cn } from "cn";

import {
  EstadoCuentaBadge,
  EstadoCuotaBadge,
  INFO_ESTADO_CUENTA,
  textoDiasParaVencer,
} from "../estados";

export type CuotaPortal = {
  orden: number;
  etiqueta: string;
  vencimiento: string;
  valor: number;
  abonado: number;
  saldo: number;
  estado: EstadoCuota;
  concepto: ConceptoCuota;
};

export type PagoPortal = {
  id: string;
  fecha: string;
  valor: number;
  medio: MedioPago;
  referencia: string | null;
};

type Props = {
  plan: { resumen: ResumenCuentaMinimo; cuotas: readonly CuotaPortal[] } | null;
  pagos: readonly PagoPortal[];
  mediosPago: string | null;
};

function MediosDePago({
  mediosPago,
  className,
}: {
  mediosPago: string | null;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="size-5 text-primary" aria-hidden />
          Medios de pago
        </CardTitle>
        <CardDescription>Cuando pagues, envíanos el soporte para registrarlo.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {mediosPago ? (
          <p className="rounded-lg border bg-surface-soft p-4 text-sm leading-relaxed whitespace-pre-line text-foreground">
            {mediosPago}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Escríbenos y te indicamos los medios de pago disponibles.
          </p>
        )}
        <Button asChild variant="outline" className="justify-start">
          <a
            href={whatsappUrl("Hola, quiero enviar el soporte de mi pago de honorarios.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle />
            Enviar soporte por WhatsApp
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}

function Cifra({
  etiqueta,
  valor,
  destacada = false,
}: {
  etiqueta: string;
  valor: string;
  destacada?: boolean;
}) {
  return (
    <div className="grid gap-0.5 rounded-lg border bg-surface-soft/60 p-3">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd
        className={cn(
          "text-lg font-semibold tracking-tight tabular-nums",
          destacada && "text-primary",
        )}
      >
        {valor}
      </dd>
    </div>
  );
}

/** Estado de cuenta de honorarios del cliente: resumen, próximo pago, cuotas y pagos. */
export function EstadoDeCuenta({ plan, pagos, mediosPago }: Props) {
  if (!plan) {
    return (
      <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
        <Card className="md:col-span-3">
          <CardHeader>
            <CardTitle>Aún no tienes un plan de pagos</CardTitle>
            <CardDescription>
              Cuando acordemos tus honorarios, aquí verás tus cuotas, las fechas de pago y lo que ya
              has pagado.
            </CardDescription>
          </CardHeader>
        </Card>
        <div className="md:col-span-2">
          <MediosDePago mediosPago={mediosPago} />
        </div>
      </div>
    );
  }

  const { resumen, cuotas } = plan;
  const info = INFO_ESTADO_CUENTA[resumen.estado];
  const avance =
    resumen.totalAPagar > 0 ? Math.min(1, resumen.totalPagado / resumen.totalAPagar) : 0;
  const porcentaje = Math.round(avance * 100);

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
      <div className="grid min-w-0 grid-cols-1 content-start gap-6 max-md:contents md:col-span-3">
        <Card className="max-md:order-1">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <CardTitle className="text-lg">Estado de cuenta</CardTitle>
              <CardDescription>{info.descripcionCliente}</CardDescription>
            </div>
            <EstadoCuentaBadge estado={resumen.estado} className="self-start text-sm" />
          </CardHeader>
          <CardContent className="grid gap-5">
            {resumen.cuotasVencidas > 0 ? (
              <Alert variant="destructive" className="border-destructive/30 bg-danger-soft">
                <CircleAlert />
                <AlertTitle>
                  {plural(resumen.cuotasVencidas, "cuota vencida", "cuotas vencidas")}
                </AlertTitle>
                <AlertDescription>
                  Tienes {formatearPesos(resumen.valorVencido)} pendientes de fechas anteriores. Si
                  ya pagaste, envíanos el soporte para registrarlo.
                </AlertDescription>
              </Alert>
            ) : null}

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Cifra etiqueta="Total de honorarios" valor={formatearPesos(resumen.totalAPagar)} />
              <Cifra etiqueta="Has pagado" valor={formatearPesos(resumen.totalPagado)} />
              <Cifra etiqueta="Saldo pendiente" valor={formatearPesos(resumen.saldo)} destacada />
            </dl>

            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">
                  {resumen.cuotasPagadas} de{" "}
                  {plural(resumen.totalCuotas, "cuota pagada", "cuotas pagadas")}
                </span>
                <span className="text-muted-foreground tabular-nums">{porcentaje} %</span>
              </div>
              <div
                role="progressbar"
                aria-label="Avance del pago de honorarios"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={porcentaje}
                className="h-2.5 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-success transition-[width]"
                  style={{ width: `${porcentaje}%` }}
                />
              </div>
            </div>

            {resumen.proxima && resumen.diasParaVencer !== null ? (
              <div
                className={cn(
                  "flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between",
                  resumen.diasParaVencer < 0
                    ? "border-destructive/30 bg-danger-soft"
                    : "border-primary/30 bg-primary/5",
                )}
              >
                <div className="flex items-center gap-3">
                  <CalendarClock
                    className={cn(
                      "size-8 shrink-0",
                      resumen.diasParaVencer < 0 ? "text-destructive" : "text-primary",
                    )}
                    aria-hidden
                  />
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Próximo pago · cuota {resumen.proxima.etiqueta}
                    </p>
                    <p className="font-medium text-foreground">
                      {formatearDiaLargo(resumen.proxima.vencimiento)}
                      <span
                        className={cn(
                          "ml-2 text-sm font-normal",
                          resumen.diasParaVencer < 0 ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        {textoDiasParaVencer(resumen.diasParaVencer)}
                      </span>
                    </p>
                  </div>
                </div>
                <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {formatearPesos(resumen.proxima.saldo)}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="max-md:order-3">
          <CardHeader>
            <CardTitle>Tus cuotas</CardTitle>
            <CardDescription>Cada pago se abona a la cuota más antigua pendiente.</CardDescription>
          </CardHeader>
          <CardContent>
            {/* Celular: una tarjeta por cuota (y los medios de pago antes de la lista). */}
            <ul className="grid gap-2 md:hidden">
              {cuotas.map((cuota) => (
                <li
                  key={cuota.orden}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 rounded-lg border p-3"
                >
                  <p className="font-medium">
                    Cuota {cuota.etiqueta}
                    {cuota.concepto !== "honorarios" ? (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {INFO_CONCEPTO_CUOTA[cuota.concepto]}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-right font-semibold tabular-nums">
                    {formatearPesos(cuota.valor)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Vence {formatearDia(cuota.vencimiento)}
                  </p>
                  <EstadoCuotaBadge estado={cuota.estado} className="justify-self-end" />
                  {cuota.estado === "parcial" ||
                  (cuota.estado === "vencida" && cuota.abonado > 0) ? (
                    <p className="col-span-2 text-xs text-muted-foreground">
                      Abonado {formatearPesos(cuota.abonado)} · falta {formatearPesos(cuota.saldo)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            {/* Escritorio: tabla. */}
            <table className="hidden w-full text-sm md:table">
              <caption className="sr-only">Cuotas de tu plan de pagos y su estado.</caption>
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Cuota
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Vence
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Valor
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">
                    Pendiente
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody>
                {cuotas.map((cuota) => (
                  <tr key={cuota.orden} className="border-b last:border-b-0">
                    <th scope="row" className="py-2.5 pr-3 text-left font-medium">
                      {cuota.etiqueta}
                      {cuota.concepto !== "honorarios" ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {INFO_CONCEPTO_CUOTA[cuota.concepto]}
                        </span>
                      ) : null}
                    </th>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {formatearDia(cuota.vencimiento)}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">
                      {formatearPesos(cuota.valor)}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">
                      {cuota.saldo > 0 ? formatearPesos(cuota.saldo) : "—"}
                    </td>
                    <td className="py-2.5">
                      <EstadoCuotaBadge estado={cuota.estado} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <div className="grid min-w-0 grid-cols-1 content-start gap-6 max-md:contents md:col-span-2">
        <MediosDePago mediosPago={mediosPago} className="max-md:order-2" />
        <Card className="max-md:order-4">
          <CardHeader>
            <CardTitle>Pagos recibidos</CardTitle>
            <CardDescription>
              {pagos.length
                ? `${plural(pagos.length, "pago registrado", "pagos registrados")}.`
                : "Aún no registramos pagos."}
            </CardDescription>
          </CardHeader>
          {pagos.length ? (
            <CardContent>
              <ul className="grid gap-2">
                {pagos.map((pago) => (
                  <li
                    key={pago.id}
                    className="flex items-center justify-between gap-3 border-b pb-2 text-sm last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{formatearDia(pago.fecha)}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {INFO_MEDIO_PAGO[pago.medio]}
                        {pago.referencia ? ` · ${pago.referencia}` : ""}
                      </p>
                    </div>
                    <p className="font-semibold tabular-nums">{formatearPesos(pago.valor)}</p>
                  </li>
                ))}
              </ul>
            </CardContent>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
