import { CircleAlert } from "lucide-react";
import type { Metadata } from "next";

import { EstadoDeCuenta } from "@/components/pagos/portal/estado-de-cuenta";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { obtenerMiEstadoDeCuenta } from "@/lib/datos/pagos";

export const metadata: Metadata = { title: "Mis pagos" };

export default async function MisPagosPage() {
  const cuenta = await obtenerMiEstadoDeCuenta();

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Mis pagos</h1>
        <p className="text-muted-foreground">
          Tu estado de cuenta de honorarios: cuotas, fechas y pagos registrados.
        </p>
      </div>

      {cuenta.migracionPendiente ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>Pronto verás aquí tus pagos</AlertTitle>
          <AlertDescription>
            Estamos activando esta sección. Mientras tanto, escríbenos si tienes dudas sobre tus
            pagos.
          </AlertDescription>
        </Alert>
      ) : !cuenta.cliente ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>Estamos preparando tu expediente</AlertTitle>
          <AlertDescription>
            Aún no encontramos un proceso asociado a tu cuenta. Si ya hablaste con nuestro equipo,
            escríbenos para vincularla.
          </AlertDescription>
        </Alert>
      ) : (
        <EstadoDeCuenta
          plan={"plan" in cuenta ? cuenta.plan : null}
          pagos={"pagos" in cuenta ? cuenta.pagos : []}
          mediosPago={"mediosPago" in cuenta ? cuenta.mediosPago : null}
        />
      )}
    </div>
  );
}
