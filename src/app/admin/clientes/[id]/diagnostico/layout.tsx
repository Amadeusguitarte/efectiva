import { requerirAdmin } from "@/lib/auth/sesion";

/** Solo administradores: el abogado no entra al diagnóstico (lo envía a sus documentos). */
export default async function Layout({
  children,
}: LayoutProps<"/admin/clientes/[id]/diagnostico">) {
  await requerirAdmin();
  return children;
}
