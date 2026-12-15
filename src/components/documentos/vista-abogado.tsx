import { ChevronLeft, Mail, Phone, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EncabezadoPagina } from "@/components/plataforma/encabezado-pagina";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { obtenerClienteBasico, listarClientesEquipo } from "@/lib/datos/documentos";
import { formatearFecha } from "@/lib/formato";

import { SeccionDocumentosCliente } from "./seccion-documentos-cliente";

/**
 * Vistas reducidas del panel para el rol abogado: la lista de expedientes y la ficha con los datos
 * básicos y los documentos (sin propuesta, matriz, pagos ni notas internas).
 */

export async function ListaClientesAbogado({ busqueda }: { busqueda?: string }) {
  const clientes = await listarClientesEquipo(busqueda);
  return (
    <>
      <EncabezadoPagina titulo="Clientes" descripcion="Expedientes para revisar sus documentos." />
      <form action="/admin/clientes" className="mb-4 flex max-w-md gap-2" role="search">
        <Input
          name="q"
          defaultValue={busqueda ?? ""}
          placeholder="Buscar por nombre o correo"
          aria-label="Buscar clientes"
        />
        <Button type="submit" variant="outline">
          <Search />
          Buscar
        </Button>
      </form>
      <Card className="gap-0 overflow-hidden py-0">
        {clientes.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-muted-foreground">
            No encontramos clientes.
          </p>
        ) : (
          <ul className="divide-y">
            {clientes.map((cliente) => (
              <li key={cliente.id} className="relative px-6 py-3 hover:bg-surface-soft">
                <Link
                  href={`/admin/clientes/${cliente.id}#documentos` as Route}
                  className="block font-medium text-foreground after:absolute after:inset-0 hover:text-primary"
                >
                  {cliente.nombre}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {cliente.email} · desde {formatearFecha(cliente.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

export async function FichaAbogado({ clienteId }: { clienteId: string }) {
  const cliente = await obtenerClienteBasico(clienteId);
  if (!cliente) notFound();

  const datos = [
    ["Correo", cliente.email],
    ["Teléfono", cliente.telefono],
    [
      "Documento",
      cliente.numeroDocumento
        ? `${cliente.tipoDocumento ?? ""} ${cliente.numeroDocumento}`.trim()
        : null,
    ],
    ["Ciudad", cliente.ciudad],
  ] as const;

  return (
    <>
      <Link
        href="/admin/clientes"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        Clientes
      </Link>
      <EncabezadoPagina
        titulo={cliente.nombreCompleto}
        descripcion={
          <span className="flex flex-wrap items-center gap-2">
            {cliente.tieneCuenta ? (
              <Badge variant="secondary">Cuenta activa</Badge>
            ) : (
              <Badge variant="outline">Aún no ha ingresado</Badge>
            )}
            <span>Cliente desde {formatearFecha(cliente.createdAt)}</span>
          </span>
        }
        acciones={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={`mailto:${cliente.email}`}>
                <Mail />
                Correo
              </a>
            </Button>
            {cliente.telefono ? (
              <Button asChild variant="outline" size="sm">
                <a href={`tel:${cliente.telefono.replace(/\s/g, "")}`}>
                  <Phone />
                  Llamar
                </a>
              </Button>
            ) : null}
          </>
        }
      />
      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Datos del cliente</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {datos.map(([etiqueta, valor]) => (
                <div key={etiqueta}>
                  <dt className="text-muted-foreground">{etiqueta}</dt>
                  <dd className="font-medium text-foreground">{valor ?? "—"}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <SeccionDocumentosCliente clienteId={cliente.id} esAdmin={false} />
      </div>
    </>
  );
}
