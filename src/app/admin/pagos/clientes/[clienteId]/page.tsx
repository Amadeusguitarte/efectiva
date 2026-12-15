import { ChevronLeft, UserRound } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { eliminarPlan } from "@/app/admin/pagos/acciones";
import { Contador, TarjetaMatriz } from "@/components/diagnostico/matriz/controles";
import { BotonEliminar } from "@/components/pagos/boton-eliminar";
import { AvisoMigracionPagos } from "@/components/pagos/estados";
import { FormularioPago } from "@/components/pagos/formulario-pago";
import { FormularioPlan } from "@/components/pagos/formulario-plan";
import { FranjaCliente } from "@/components/pagos/franjas";
import { ListaPagos } from "@/components/pagos/lista-pagos";
import { ProgramacionCliente } from "@/components/pagos/programacion-cliente";
import { Button } from "@/components/ui/button";
import { AVISO_MIGRACION_PAGOS, obtenerPagosCliente } from "@/lib/datos/pagos";
import { formatearFechaHora, plural } from "@/lib/formato";
import { INFO_ESTADO_PLAN } from "@/lib/pagos/catalogos";

export const metadata: Metadata = { title: "Pagos del cliente" };

export default async function PagosClientePage({
  params,
}: PageProps<"/admin/pagos/clientes/[clienteId]">) {
  const { clienteId } = await params;
  if (!z.uuid().safeParse(clienteId).success) notFound();

  const datos = await obtenerPagosCliente(clienteId);
  if (!datos) notFound();

  const encabezado = (
    <header className="grid min-w-0 gap-1">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href="/admin/pagos"
          className="inline-flex items-center gap-1 text-sm text-foreground/80 hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Pagos
        </Link>
        <Button asChild variant="ghost" size="sm" className="text-foreground/80">
          <Link href={`/admin/clientes/${clienteId}` as Route}>
            <UserRound aria-hidden />
            Ficha del cliente
          </Link>
        </Button>
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        {datos.cliente.nombre}
      </h1>
      <p className="text-sm text-foreground/80">
        {datos.migracionPendiente || !datos.plan
          ? "Plan de pagos de honorarios"
          : `Plan ${INFO_ESTADO_PLAN[datos.plan.estado].toLowerCase()}${
              datos.plan.actualizadoPor
                ? ` · actualizado el ${formatearFechaHora(datos.plan.actualizadoAt)} por ${datos.plan.actualizadoPor}`
                : ` · actualizado el ${formatearFechaHora(datos.plan.actualizadoAt)}`
            }`}
      </p>
    </header>
  );

  if (datos.migracionPendiente) {
    return (
      <div className="@container grid min-w-0 gap-6">
        {encabezado}
        <AvisoMigracionPagos mensaje={AVISO_MIGRACION_PAGOS} />
      </div>
    );
  }

  const { plan, pagos, sugerencia, hoy } = datos;

  if (!plan) {
    return (
      <div className="@container grid min-w-0 gap-6">
        {encabezado}
        <div className="grid min-w-0 gap-6 @5xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]">
          <TarjetaMatriz id="crear-plan" titulo="Crear plan de pagos" tono="titulo">
            <FormularioPlan
              clienteId={clienteId}
              plan={null}
              estadoPlan={null}
              notas={null}
              sugerencia={sugerencia}
              hoy={hoy}
            />
          </TarjetaMatriz>
          <div className="grid content-start gap-3 rounded-xl border border-dashed border-hoja-encabezado/30 bg-card p-5 text-sm text-foreground/80">
            <p className="font-semibold text-foreground">¿Cómo funciona?</p>
            <ul className="grid list-disc gap-1.5 pl-5">
              <li>
                Al crear el plan se programan las cuotas: la inicial (si la hay) el día de ingreso y
                las demás cada mes, desde la primera fecha de vencimiento.
              </li>
              <li>
                Después puedes editar cualquier cuota, agregar abonos o reprogramar fechas para un
                acuerdo de pago.
              </li>
              <li>
                Cada pago registrado se abona a la cuota más antigua pendiente y entra solo al flujo
                de caja.
              </li>
              <li>El cliente ve su estado de cuenta y los medios de pago en su portal.</li>
            </ul>
            {!sugerencia ? (
              <p className="text-xs text-muted-foreground">
                Este cliente no tiene matriz de diagnóstico con honorarios; escribe los valores del
                contrato.
              </p>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="@container grid min-w-0 gap-6">
      {encabezado}
      <FranjaCliente resumen={plan.resumen} />

      <div className="grid min-w-0 gap-6 @6xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="grid min-w-0 content-start gap-6">
          <TarjetaMatriz
            id="programacion-cliente"
            titulo="Programación de cuotas"
            extra={<Contador>{plural(plan.cuotas.length, "cuota", "cuotas")}</Contador>}
          >
            <ProgramacionCliente clienteId={clienteId} cuotas={plan.cuotas} />
          </TarjetaMatriz>

          <TarjetaMatriz
            id="pagos-recibidos"
            titulo="Pagos recibidos"
            extra={<Contador>{plural(pagos.length, "pago", "pagos")}</Contador>}
          >
            <ListaPagos pagos={pagos} />
          </TarjetaMatriz>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <TarjetaMatriz id="registrar-pago" titulo="Registrar pago" tono="titulo">
            <FormularioPago
              clienteId={clienteId}
              hoy={hoy}
              valorSugerido={plan.resumen.proxima?.saldo ?? null}
            />
          </TarjetaMatriz>

          <TarjetaMatriz id="plan-pagos" titulo="Plan de pagos">
            <FormularioPlan
              clienteId={clienteId}
              plan={plan.datos}
              estadoPlan={plan.estado}
              notas={plan.notas}
              sugerencia={null}
              hoy={hoy}
            />
            {pagos.length === 0 ? (
              <div className="flex justify-end border-t border-hoja-cuadricula/70 px-4 py-3">
                <BotonEliminar
                  accion={eliminarPlan.bind(null, clienteId)}
                  titulo="¿Eliminar el plan de pagos?"
                  descripcion="Se eliminan el plan y todas sus cuotas. Como aún no tiene pagos, no afecta el flujo de caja."
                  etiqueta="Eliminar plan de pagos"
                  textoBoton="Eliminar plan"
                />
              </div>
            ) : null}
          </TarjetaMatriz>
        </div>
      </div>
    </div>
  );
}
