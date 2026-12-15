import { Search, Settings2 } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { Contador, TarjetaMatriz } from "@/components/diagnostico/matriz/controles";
import { FRANJA } from "@/components/diagnostico/matriz/resumen-indicadores";
import { EncabezadoPagos } from "@/components/pagos/encabezado-pagos";
import { AvisoMigracionPagos, INFO_ESTADO_CUENTA } from "@/components/pagos/estados";
import { FranjaControl } from "@/components/pagos/franjas";
import { SelectorNuevoPlan } from "@/components/pagos/selector-nuevo-plan";
import { TablaControl } from "@/components/pagos/tabla-control";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AVISO_MIGRACION_PAGOS,
  listarClientesSinPlan,
  obtenerControlPagos,
} from "@/lib/datos/pagos";
import { plural } from "@/lib/formato";
import type { EstadoCuenta } from "@/lib/pagos/calculo";
import { cn } from "cn";

export const metadata: Metadata = { title: "Pagos" };

const FILTROS: readonly (EstadoCuenta | "todos")[] = [
  "todos",
  "en_mora",
  "proximo_a_vencer",
  "al_dia",
  "pagado",
  "cancelado",
];

const esFiltro = (valor: unknown): valor is EstadoCuenta | "todos" =>
  typeof valor === "string" && (FILTROS as readonly string[]).includes(valor);

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

export default async function PagosPage({ searchParams }: PageProps<"/admin/pagos">) {
  const parametros = await searchParams;
  const filtro = esFiltro(parametros.estado) ? parametros.estado : "todos";
  const busqueda = typeof parametros.q === "string" ? parametros.q.slice(0, 80) : "";

  const [datos, clientesSinPlan] = await Promise.all([
    obtenerControlPagos(),
    listarClientesSinPlan(),
  ]);

  const acciones = (
    <>
      <SelectorNuevoPlan clientes={clientesSinPlan} />
      <Button asChild variant="outline" size="sm">
        <Link href={"/admin/pagos/ajustes" as Route}>
          <Settings2 aria-hidden />
          Medios de pago y avisos
        </Link>
      </Button>
    </>
  );

  if (datos.migracionPendiente) {
    return (
      <div className="@container grid min-w-0 gap-6">
        <EncabezadoPagos
          hoja="control"
          descripcion="Control de clientes, programación de cuotas y flujo de caja."
          aviso={<AvisoMigracionPagos mensaje={AVISO_MIGRACION_PAGOS} />}
          franja={<div className={cn(FRANJA, "px-4 py-6 text-sm text-white/80")}>Sin datos.</div>}
        />
      </div>
    );
  }

  const conteo = (estado: EstadoCuenta | "todos") =>
    estado === "todos"
      ? datos.filas.length
      : datos.filas.filter((fila) => fila.resumen.estado === estado).length;
  const termino = normalizar(busqueda);
  const filas = datos.filas.filter(
    (fila) =>
      (filtro === "todos" || fila.resumen.estado === filtro) &&
      (!termino || normalizar(fila.cliente).includes(termino)),
  );
  const enlaceFiltro = (estado: EstadoCuenta | "todos") => {
    const consulta = new URLSearchParams();
    if (estado !== "todos") consulta.set("estado", estado);
    if (busqueda) consulta.set("q", busqueda);
    const texto = consulta.toString();
    return `/admin/pagos${texto ? `?${texto}` : ""}` as Route;
  };

  return (
    <div className="@container grid min-w-0 gap-6">
      <EncabezadoPagos
        hoja="control"
        descripcion="Plan de pagos de cada cliente: lo programado, lo pagado, el saldo y su estado."
        acciones={acciones}
        franja={<FranjaControl totales={datos.totales} hoy={datos.hoy} />}
      />

      <TarjetaMatriz
        id="control-clientes"
        titulo="Control de clientes"
        extra={<Contador>{plural(filas.length, "plan", "planes")}</Contador>}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hoja-cuadricula/70 px-4 py-3">
          <nav aria-label="Filtrar por estado">
            <ul className="flex flex-wrap gap-1.5">
              {FILTROS.map((estado) => {
                const activo = estado === filtro;
                const etiqueta = estado === "todos" ? "Todos" : INFO_ESTADO_CUENTA[estado].etiqueta;
                return (
                  <li key={estado}>
                    <Link
                      href={enlaceFiltro(estado)}
                      aria-current={activo ? "page" : undefined}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
                        activo
                          ? "border-hoja-encabezado bg-hoja-encabezado text-white"
                          : "border-hoja-cuadricula bg-background text-foreground/80 hover:bg-hoja-etiqueta",
                      )}
                    >
                      {etiqueta}
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[11px] tabular-nums",
                          activo ? "bg-white/20" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {conteo(estado)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <form
            action="/admin/pagos"
            method="get"
            role="search"
            className="flex items-center gap-2"
          >
            {filtro !== "todos" ? <input type="hidden" name="estado" value={filtro} /> : null}
            <label htmlFor="buscar-cliente-pagos" className="sr-only">
              Buscar cliente
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                id="buscar-cliente-pagos"
                name="q"
                type="search"
                defaultValue={busqueda}
                placeholder="Buscar cliente"
                className="h-8 w-56 pl-8 text-[13px]"
              />
            </div>
            <Button type="submit" size="sm" variant="outline">
              Buscar
            </Button>
          </form>
        </div>

        {filas.length ? (
          <TablaControl filas={filas} />
        ) : (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {datos.filas.length === 0
              ? "Todavía no hay planes de pagos. Crea el primero con «Nuevo plan» o desde la ficha del cliente."
              : "Ningún cliente coincide con el filtro."}
          </p>
        )}
      </TarjetaMatriz>
    </div>
  );
}
