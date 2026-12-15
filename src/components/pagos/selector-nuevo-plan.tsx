"use client";

import { CalendarPlus, Loader2 } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { SelectNativo } from "@/components/formularios/select-nativo";
import { Button } from "@/components/ui/button";

/** «Nuevo plan»: elige un cliente sin plan de pagos y abre su detalle para crearlo. */
export function SelectorNuevoPlan({
  clientes,
}: {
  clientes: readonly { id: string; nombre: string }[];
}) {
  const id = useId();
  const router = useRouter();
  const [clienteId, setClienteId] = useState("");
  const [abriendo, iniciar] = useTransition();

  if (clientes.length === 0) return null;

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!clienteId) return;
        iniciar(() => router.push(`/admin/pagos/clientes/${clienteId}` as Route));
      }}
    >
      <label htmlFor={id} className="sr-only">
        Cliente para el nuevo plan
      </label>
      <SelectNativo
        id={id}
        value={clienteId}
        onChange={(evento) => setClienteId(evento.target.value)}
        className="w-60 bg-background"
      >
        <option value="">Cliente sin plan…</option>
        {clientes.map((cliente) => (
          <option key={cliente.id} value={cliente.id}>
            {cliente.nombre}
          </option>
        ))}
      </SelectNativo>
      <Button type="submit" size="sm" disabled={!clienteId || abriendo}>
        {abriendo ? <Loader2 className="animate-spin" aria-hidden /> : <CalendarPlus aria-hidden />}
        Nuevo plan
      </Button>
    </form>
  );
}
