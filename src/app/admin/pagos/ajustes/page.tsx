import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { TarjetaMatriz } from "@/components/diagnostico/matriz/controles";
import { AvisoMigracionPagos } from "@/components/pagos/estados";
import { FormularioAjustesPagos } from "@/components/pagos/formulario-ajustes";
import { EncabezadoPagina } from "@/components/plataforma/encabezado-pagina";
import { AVISO_MIGRACION_PAGOS, obtenerAjustesPagos } from "@/lib/datos/pagos";

export const metadata: Metadata = { title: "Ajustes de pagos" };

export default async function AjustesPagosPage() {
  const datos = await obtenerAjustesPagos();

  return (
    <div className="grid max-w-3xl min-w-0 gap-6">
      <div>
        <Link
          href="/admin/pagos"
          className="mb-4 inline-flex items-center gap-1 text-sm text-foreground/80 hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Pagos
        </Link>
        <EncabezadoPagina
          titulo="Medios de pago y avisos"
          descripcion="Lo que ve el cliente en «Mis pagos» y cuándo una cuota pasa a «Próximo a vencer»."
          className="mb-0 md:mb-0"
        />
      </div>
      {datos.migracionPendiente ? (
        <AvisoMigracionPagos mensaje={AVISO_MIGRACION_PAGOS} />
      ) : (
        <TarjetaMatriz id="ajustes-pagos" titulo="Ajustes de pagos">
          <FormularioAjustesPagos
            mediosPago={datos.ajustes.mediosPago}
            diasAviso={datos.ajustes.diasAviso}
          />
        </TarjetaMatriz>
      )}
    </div>
  );
}
