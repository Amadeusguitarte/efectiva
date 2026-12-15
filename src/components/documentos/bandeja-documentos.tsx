import { ArrowRight, Inbox } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { GrupoBandeja, VistaBandeja } from "@/lib/datos/documentos";
import { cn } from "cn";

import { FilaDocumentoEquipo } from "./fila-documento-equipo";

const PESTANAS: { vista: VistaBandeja; etiqueta: string; vacio: string }[] = [
  {
    vista: "por_revisar",
    etiqueta: "Por revisar",
    vacio: "No hay documentos por revisar. Todo al día.",
  },
  {
    vista: "rechazados",
    etiqueta: "Por corregir",
    vacio: "No hay documentos esperando que el cliente los corrija.",
  },
  {
    vista: "pendientes",
    etiqueta: "Pendientes",
    vacio: "Ningún cliente tiene documentos pendientes por cargar.",
  },
];

/** Bandeja de documentos de todos los clientes, por estado y agrupada por cliente. */
export function BandejaDocumentos({
  vista,
  conteos,
  grupos,
  esAdmin,
}: {
  vista: VistaBandeja;
  conteos: Record<VistaBandeja, number>;
  grupos: GrupoBandeja[];
  esAdmin: boolean;
}) {
  const vacio = PESTANAS.find((p) => p.vista === vista)?.vacio ?? "";

  return (
    <div className="grid gap-5">
      <nav aria-label="Estados" className="flex gap-1 overflow-x-auto border-b">
        {PESTANAS.map((pestana) => {
          const activa = pestana.vista === vista;
          return (
            <Link
              key={pestana.vista}
              href={`/admin/documentos?vista=${pestana.vista}` as Route}
              aria-current={activa ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
                activa
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {pestana.etiqueta}
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  activa ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {conteos[pestana.vista]}
              </span>
            </Link>
          );
        })}
      </nav>

      {grupos.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <Inbox className="size-8 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">{vacio}</p>
        </div>
      ) : (
        grupos.map((grupo) => (
          <Card key={grupo.cliente.id} className="gap-0 overflow-hidden py-0">
            <CardHeader className="flex flex-row items-center justify-between gap-3 border-b bg-surface-soft py-3">
              <CardTitle className="min-w-0 truncate text-base">{grupo.cliente.nombre}</CardTitle>
              <Link
                href={`/admin/clientes/${grupo.cliente.id}#documentos` as Route}
                className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Ver ficha
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </CardHeader>
            <ul className="divide-y">
              {grupo.documentos.map((documento) => (
                <FilaDocumentoEquipo key={documento.id} documento={documento} esAdmin={esAdmin} />
              ))}
            </ul>
          </Card>
        ))
      )}
    </div>
  );
}
