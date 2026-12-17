"use client";

import { CalendarPlus, ChevronRight, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { FilaControlPagos } from "@/lib/datos/pagos";
import type { EstadoCuenta } from "@/lib/pagos/calculo";
import { cn } from "cn";

import { INFO_ESTADO_CUENTA } from "./estados";
import { TablaControl, type ClienteSinPlan } from "./tabla-control";

type Filtro = EstadoCuenta | "todos" | "sin_plan";

const FILTROS: readonly Filtro[] = [
  "todos",
  "en_mora",
  "proximo_a_vencer",
  "al_dia",
  "pagado",
  "cancelado",
  "sin_plan",
];

const esFiltro = (valor: unknown): valor is Filtro =>
  typeof valor === "string" && (FILTROS as readonly string[]).includes(valor);

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

const rutaCliente = (clienteId: string) => `/admin/pagos/clientes/${clienteId}` as Route;

/**
 * «Control de clientes»: la lista completa de clientes (con y sin plan) a la vista, un buscador
 * grande que filtra mientras se escribe y, a su derecha, «Nuevo plan».
 */
export function ControlClientes({
  filas,
  sinPlan,
  filtroInicial,
  busquedaInicial = "",
}: {
  filas: readonly FilaControlPagos[];
  sinPlan: readonly ClienteSinPlan[];
  filtroInicial?: string;
  busquedaInicial?: string;
}) {
  const router = useRouter();
  const idBuscador = useId();
  const [busqueda, setBusqueda] = useState(busquedaInicial);
  const [filtro, setFiltro] = useState<Filtro>(esFiltro(filtroInicial) ? filtroInicial : "todos");

  const termino = normalizar(busqueda);
  const coincide = (nombre: string) => !termino || normalizar(nombre).includes(termino);

  const filasVisibles =
    filtro === "sin_plan"
      ? []
      : filas.filter(
          (fila) =>
            (filtro === "todos" || fila.resumen.estado === filtro) && coincide(fila.cliente),
        );
  const sinPlanVisibles =
    filtro === "todos" || filtro === "sin_plan"
      ? sinPlan.filter((cliente) => coincide(cliente.nombre))
      : [];
  const visibles = filasVisibles.length + sinPlanVisibles.length;

  const conteo = (estado: Filtro) =>
    estado === "todos"
      ? filas.length + sinPlan.length
      : estado === "sin_plan"
        ? sinPlan.length
        : filas.filter((fila) => fila.resumen.estado === estado).length;

  return (
    <>
      <div className="grid gap-3 border-b border-hoja-cuadricula/70 px-4 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <form
            role="search"
            className="relative min-w-60 flex-1"
            onSubmit={(evento) => {
              evento.preventDefault();
              // Con un solo resultado, Enter abre directamente al cliente.
              const unico =
                visibles === 1
                  ? (filasVisibles[0]?.clienteId ?? sinPlanVisibles[0]?.id ?? null)
                  : null;
              if (unico) router.push(rutaCliente(unico));
            }}
          >
            <label htmlFor={idBuscador} className="sr-only">
              Buscar cliente
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id={idBuscador}
              type="search"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar cliente por nombre…"
              autoComplete="off"
              className="h-12 bg-background pl-11 text-base md:text-base"
            />
          </form>
          <NuevoPlan clientes={sinPlan} />
        </div>

        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
          {FILTROS.map((estado) => {
            const activo = estado === filtro;
            const etiqueta =
              estado === "todos"
                ? "Todos"
                : estado === "sin_plan"
                  ? "Sin plan"
                  : INFO_ESTADO_CUENTA[estado].etiqueta;
            return (
              <button
                key={estado}
                type="button"
                aria-pressed={activo}
                onClick={() => setFiltro(estado)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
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
              </button>
            );
          })}
        </div>
      </div>

      {visibles ? (
        <TablaControl filas={filasVisibles} sinPlan={sinPlanVisibles} />
      ) : (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground" aria-live="polite">
          {filas.length + sinPlan.length === 0
            ? "Todavía no hay clientes registrados."
            : "Ningún cliente coincide con la búsqueda."}
        </p>
      )}
    </>
  );
}

/** «Nuevo plan»: ventana con los clientes que aún no tienen plan, con su propio buscador. */
function NuevoPlan({ clientes }: { clientes: readonly ClienteSinPlan[] }) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const termino = normalizar(busqueda);
  const visibles = clientes.filter(
    (cliente) => !termino || normalizar(cliente.nombre).includes(termino),
  );
  const sinClientes = clientes.length === 0;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(valor) => {
        setAbierto(valor);
        if (!valor) setBusqueda("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          className="h-12 px-5 text-base"
          disabled={sinClientes}
          title={sinClientes ? "Todos los clientes ya tienen plan de pagos" : undefined}
        >
          <CalendarPlus className="size-5" aria-hidden />
          Nuevo plan
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo plan de pagos</DialogTitle>
          <DialogDescription>
            Elige el cliente. Aquí solo aparecen los que todavía no tienen plan.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Buscar cliente…"
            aria-label="Buscar cliente sin plan"
            autoComplete="off"
            className="h-11 pl-9"
          />
        </div>
        {visibles.length ? (
          <ul className="-mx-2 max-h-80 overflow-y-auto">
            {visibles.map((cliente) => (
              <li key={cliente.id}>
                <Link
                  href={rutaCliente(cliente.id)}
                  onClick={() => setAbierto(false)}
                  className="flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
                >
                  {cliente.nombre}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Ningún cliente coincide con la búsqueda.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
