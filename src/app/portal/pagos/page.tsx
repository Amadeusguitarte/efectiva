import { CircleAlert } from "lucide-react";
import type { Metadata } from "next";

import { EstadoDeCuenta } from "@/components/pagos/portal/estado-de-cuenta";
import { FranjaPortal } from "@/components/portal/franja-portal";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { obtenerMiEstadoDeCuenta } from "@/lib/datos/pagos";

export const metadata: Metadata = { title: "Mis pagos" };

export default async function MisPagosPage() {
  const cuenta = await obtenerMiEstadoDeCuenta();

  return (
    <div className="grid grid-cols-1 gap-6">
      <FranjaPortal
        titulo="Mis pagos"
        descripcion="Tu estado de cuenta: cuotas, fechas y pagos registrados."
        className="mb-0"
      />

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
