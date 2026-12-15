import { requerirAdmin } from "@/lib/auth/sesion";

/** Solo administradores: el abogado no entra a la propuesta (lo envía a sus documentos). */
export default async function Layout({ children }: LayoutProps<"/admin/clientes/[id]/propuesta">) {
  await requerirAdmin();
  return children;
}
