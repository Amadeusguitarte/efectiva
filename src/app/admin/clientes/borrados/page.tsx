import { ChevronLeft, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EncabezadoPagina } from "@/components/plataforma/encabezado-pagina";
import { EstadoBadge } from "@/components/propuestas/estado-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listarClientesBorrados, type ResumenBorrado } from "@/lib/datos/admin";
import { formatearFechaHora, formatearPesos } from "@/lib/formato";

export const metadata: Metadata = {
  title: "Historial de borrados",
};

function plural(cantidad: number, singular: string, varios: string) {
  return `${cantidad} ${cantidad === 1 ? singular : varios}`;
}

/** Lo que tenía el cliente al borrarse, en una línea por concepto. */
function detalleResumen(resumen: ResumenBorrado): string[] {
  const lineas: string[] = [];
  if (resumen.teniaMatriz) lineas.push("Matriz de diagnóstico");
  if (resumen.documentos) {
    lineas.push(
      `${plural(resumen.documentos, "documento pedido", "documentos pedidos")}${
        resumen.archivos ? ` · ${plural(resumen.archivos, "archivo", "archivos")}` : ""
      }`,
    );
  }
  if (resumen.pagos) {
    lineas.push(
      `${plural(resumen.pagos, "pago", "pagos")} por ${formatearPesos(resumen.totalPagado)} (siguen en la caja)`,
    );
  }
  if (resumen.teniaCuenta) {
    lineas.push(
      resumen.cuentaEliminada ? "Cuenta del portal eliminada" : "Cuenta del portal sin eliminar",
    );
  }
  return lineas;
}

export default async function ClientesBorradosPage({
  searchParams,
}: PageProps<"/admin/clientes/borrados">) {
  const [{ eliminado }, borrados] = await Promise.all([searchParams, listarClientesBorrados()]);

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
        titulo="Historial de borrados"
        descripcion="Clientes eliminados por el equipo: quién los borró, cuándo, por qué y qué tenían."
      />

      {eliminado === "1" ? (
        <Alert role="status" className="mb-6 border-success/30 bg-success-soft text-success">
          <CircleCheck />
          <AlertDescription className="text-success">
            Cliente eliminado. Quedó registrado en este historial.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="gap-0 overflow-hidden py-0">
        {borrados === null ? (
          <div className="px-6 py-16 text-center">
            <p className="font-medium text-foreground">Falta preparar la base de datos</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Aplica la migración 20261215130000_borrado_clientes.sql en Supabase para usar el
              borrado de clientes y su historial.
            </p>
          </div>
        ) : borrados.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-medium text-foreground">Todavía no se ha eliminado ningún cliente</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Los clientes se eliminan desde su ficha, en la tarjeta «Eliminar cliente».
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-surface-soft">
              <TableRow>
                <TableHead className="pl-6">Fecha</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Lo que tenía</TableHead>
                <TableHead className="pr-6">Eliminado por</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {borrados.map((borrado) => {
                const detalle = detalleResumen(borrado.resumen);
                return (
                  <TableRow key={borrado.id} className="align-top">
                    <TableCell className="pl-6 whitespace-nowrap text-muted-foreground">
                      {formatearFechaHora(borrado.fecha)}
                    </TableCell>
                    <TableCell className="min-w-48">
                      <p className="font-medium text-foreground">{borrado.nombre}</p>
                      {borrado.documento ? (
                        <p className="text-xs text-muted-foreground">{borrado.documento}</p>
                      ) : null}
                      {borrado.email ? (
                        <p className="text-xs text-muted-foreground">{borrado.email}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-80 whitespace-normal">{borrado.motivo}</TableCell>
                    <TableCell className="min-w-56 whitespace-normal">
                      <div className="grid gap-1 text-sm">
                        {borrado.resumen.estadoPropuesta ? (
                          <EstadoBadge estado={borrado.resumen.estadoPropuesta} />
                        ) : null}
                        {detalle.length ? (
                          detalle.map((linea) => (
                            <span key={linea} className="text-muted-foreground">
                              {linea}
                            </span>
                          ))
                        ) : (
                          <span className="text-muted-foreground">Sin datos cargados</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="pr-6 whitespace-nowrap">
                      {borrado.borradoPor ?? "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
