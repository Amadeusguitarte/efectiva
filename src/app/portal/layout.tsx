import type { Metadata } from "next";

import { MarcoPortal } from "@/components/portal/marco-portal";
import { requerirCliente } from "@/lib/auth/sesion";
import { obtenerAvisosPortal } from "@/lib/datos/documentos";

import { marcarAvisosLeidos } from "./acciones";

export const metadata: Metadata = {
  title: { default: "Mi proceso", template: "%s | Insolvencia Efectiva" },
  robots: { index: false, follow: false },
};

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const [usuario, avisos] = await Promise.all([requerirCliente(), obtenerAvisosPortal()]);

  return (
    <MarcoPortal
      usuario={usuario}
      campana={{
        inicial: avisos,
        rutaConsulta: "/portal/notificaciones",
        marcarLeidas: marcarAvisosLeidos,
        enlacePorDefecto: "/portal/documentos",
        grande: true,
      }}
    >
      {children}
    </MarcoPortal>
  );
}
