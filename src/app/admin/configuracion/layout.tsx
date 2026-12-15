import type { Metadata } from "next";

import { NavConfiguracion } from "@/components/configuracion/nav-configuracion";
import { EncabezadoPagina } from "@/components/plataforma/encabezado-pagina";
import { requerirAdmin } from "@/lib/auth/sesion";

export const metadata: Metadata = {
  title: {
    default: "Configuración",
    template: "%s · Configuración | Panel · Insolvencia Efectiva",
  },
};

export default async function ConfiguracionLayout({
  children,
}: LayoutProps<"/admin/configuracion">) {
  await requerirAdmin();
  return (
    <>
      <EncabezadoPagina
        titulo="Configuración"
        descripcion="Etapas del pipeline, inteligencia artificial, WhatsApp y correo, y los formatos y guías de los documentos."
        className="mb-4"
      />
      <NavConfiguracion />
      {children}
    </>
  );
}
