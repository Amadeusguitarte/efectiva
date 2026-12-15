import { CircleAlert } from "lucide-react";
import type { Metadata } from "next";

import { BandejaDocumentos } from "@/components/documentos/bandeja-documentos";
import { EncabezadoPagina } from "@/components/plataforma/encabezado-pagina";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requerirEquipo } from "@/lib/auth/sesion";
import {
  MENSAJE_MIGRACION_DOCUMENTOS,
  obtenerBandejaDocumentos,
  VISTAS_BANDEJA,
  type VistaBandeja,
} from "@/lib/datos/documentos";

export const metadata: Metadata = { title: "Documentos" };

function esVista(valor: unknown): valor is VistaBandeja {
  return typeof valor === "string" && (VISTAS_BANDEJA as readonly string[]).includes(valor);
}

export default async function DocumentosPage({ searchParams }: PageProps<"/admin/documentos">) {
  const usuario = await requerirEquipo();
  const { vista: parametro } = await searchParams;
  const vista = esVista(parametro) ? parametro : "por_revisar";
  const bandeja = await obtenerBandejaDocumentos(vista);

  return (
    <>
      <EncabezadoPagina
        titulo="Documentos"
        descripcion="Lo que los clientes suben desde su portal. Primero lo que lleva más tiempo esperando."
      />
      {bandeja.disponible ? (
        <BandejaDocumentos
          vista={vista}
          conteos={bandeja.conteos}
          grupos={bandeja.grupos}
          esAdmin={usuario.rol === "admin"}
        />
      ) : (
        <Alert className="border-warning/30 bg-warning-soft">
          <CircleAlert className="text-warning" />
          <AlertDescription>{MENSAJE_MIGRACION_DOCUMENTOS}</AlertDescription>
        </Alert>
      )}
    </>
  );
}
