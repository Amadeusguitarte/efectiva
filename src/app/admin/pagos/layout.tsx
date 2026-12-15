import { requerirAdmin } from "@/lib/auth/sesion";

/** Solo administradores: el abogado no entra a pagos (lo envía a sus documentos). */
export default async function Layout({ children }: LayoutProps<"/admin/pagos">) {
  await requerirAdmin();
  return children;
}
