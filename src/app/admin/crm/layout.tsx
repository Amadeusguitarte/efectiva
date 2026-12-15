import { requerirAdmin } from "@/lib/auth/sesion";

/** Solo administradores: el abogado no entra al CRM (lo envía a sus documentos). */
export default async function Layout({ children }: LayoutProps<"/admin/crm">) {
  await requerirAdmin();
  return children;
}
