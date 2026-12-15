"use client";

import { CircleAlert, CircleCheck, Loader2, Settings, Sparkles, TriangleAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { formatearFechaHora } from "@/lib/formato";
import { cn } from "cn";

/** Estado de la redacción con IA, reducido a lo que necesita la tarjeta. */
export type ResumenRedaccionIA =
  | { tipo: "no_disponible"; motivo: string }
  | { tipo: "bloqueada"; motivo: string }
  | { tipo: "pendiente" }
  | { tipo: "manual" }
  | { tipo: "redactando"; desde: string }
  | {
      tipo: "lista";
      requiereRevision: boolean;
      observaciones: string[];
      modelo: string | null;
      redactadaAt: string | null;
    }
  | { tipo: "error"; mensaje: string };

type ResultadoRedaccion = { ok: boolean; mensaje: string };

type RedaccionIAProps = {
  estado: ResumenRedaccionIA;
  /** Server Action ya ligada al cliente. */
  redactar: (forzar: boolean) => Promise<ResultadoRedaccion>;
};

const INTERVALO_CONSULTA_MS = 5000;
const RUTA_CONFIGURACION = "/admin/configuracion/ia" as Route;

/**
 * Tarjeta de la redacción con IA: la lanza sola cuando los datos cambiaron (redacción
 * automática), consulta mientras la IA trabaja y permite pedir una redacción nueva.
 */
export function RedaccionIA({ estado, redactar }: RedaccionIAProps) {
  const router = useRouter();
  const [enCurso, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const lanzada = useRef(false);

  function lanzar(forzar: boolean) {
    setError(null);
    iniciar(async () => {
      try {
        const resultado = await redactar(forzar);
        if (!resultado.ok) setError(resultado.mensaje);
      } catch {
        setError("No se pudo contactar al servidor. Inténtalo de nuevo.");
      }
      router.refresh();
    });
  }

  // Redacción automática: una sola vez por visita, cuando la página dice que está pendiente.
  useEffect(() => {
    if (estado.tipo !== "pendiente" || lanzada.current) return;
    lanzada.current = true;
    lanzar(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar al estado pendiente
  }, [estado.tipo]);

  // Otra pestaña o el guardado de la matriz está redactando: se consulta hasta que termine.
  useEffect(() => {
    if (estado.tipo !== "redactando") return;
    const intervalo = setInterval(() => router.refresh(), INTERVALO_CONSULTA_MS);
    return () => clearInterval(intervalo);
  }, [estado.tipo, router]);

  // Si la redacción automática falló, la página sigue «pendiente» hasta otra visita.
  const trabajando =
    enCurso || estado.tipo === "redactando" || (estado.tipo === "pendiente" && !error);

  return (
    <div
      className={cn(
        "grid gap-3 rounded-lg border p-4 text-sm",
        trabajando && "border-info/30 bg-info-soft",
        !trabajando && estado.tipo === "lista" && !estado.requiereRevision && "bg-success-soft",
        !trabajando &&
          ((estado.tipo === "lista" && estado.requiereRevision) || estado.tipo === "bloqueada") &&
          "border-warning/30 bg-warning-soft",
        !trabajando && estado.tipo === "error" && "border-destructive/30",
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <Titulo estado={estado} trabajando={trabajando} />
          <Detalle estado={estado} trabajando={trabajando} />
        </div>
        {estado.tipo === "no_disponible" ? (
          <Button asChild variant="outline" size="sm">
            <Link href={RUTA_CONFIGURACION}>
              <Settings />
              Configurar IA
            </Link>
          </Button>
        ) : estado.tipo !== "bloqueada" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={trabajando}
            onClick={() => lanzar(true)}
          >
            {trabajando ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles />}
            {estado.tipo === "manual" ? "Redactar con IA" : "Redactar de nuevo con IA"}
          </Button>
        ) : null}
      </div>

      {!trabajando && estado.tipo === "lista" && estado.observaciones.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-warning">
          {estado.observaciones.map((observacion, indice) => (
            <li key={indice}>{observacion}</li>
          ))}
        </ul>
      ) : null}

      {error ? <p className="text-destructive">{error}</p> : null}
    </div>
  );
}

function Titulo({ estado, trabajando }: { estado: ResumenRedaccionIA; trabajando: boolean }) {
  const clase = "flex items-center gap-2 font-medium";
  if (trabajando) {
    return (
      <p className={cn(clase, "text-info")}>
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Redactando la propuesta con IA…
      </p>
    );
  }
  switch (estado.tipo) {
    case "lista":
      return estado.requiereRevision ? (
        <p className={cn(clase, "text-warning")}>
          <TriangleAlert className="size-4" aria-hidden />
          Redactada con IA · revisa las observaciones
        </p>
      ) : (
        <p className={cn(clase, "text-success")}>
          <CircleCheck className="size-4" aria-hidden />
          Redactada con IA con el prompt oficial
        </p>
      );
    case "error":
    case "pendiente":
      return (
        <p className={cn(clase, "text-destructive")}>
          <CircleAlert className="size-4" aria-hidden />
          La IA no pudo redactar la propuesta
        </p>
      );
    case "bloqueada":
      return (
        <p className={cn(clase, "text-warning")}>
          <TriangleAlert className="size-4" aria-hidden />
          Redacción con IA en espera
        </p>
      );
    case "manual":
      return (
        <p className={clase}>
          <Sparkles className="size-4" aria-hidden />
          Los datos cambiaron desde la última redacción con IA
        </p>
      );
    default:
      return (
        <p className={cn(clase, "text-muted-foreground")}>
          <Sparkles className="size-4" aria-hidden />
          Redacción con IA no disponible
        </p>
      );
  }
}

function Detalle({ estado, trabajando }: { estado: ResumenRedaccionIA; trabajando: boolean }) {
  const clase = "text-muted-foreground";
  if (trabajando) {
    return (
      <p className={clase}>
        Suele tardar entre 30 segundos y 2 minutos. Puedes salir de la página: el texto quedará
        guardado como sugerencia.
      </p>
    );
  }
  switch (estado.tipo) {
    case "lista":
      return (
        <p className={clase}>
          {[
            estado.modelo,
            estado.redactadaAt ? formatearFechaHora(estado.redactadaAt) : null,
            estado.requiereRevision
              ? "Los textos de la IA no se aplicaron solos; puedes usarlos campo por campo."
              : "Los textos sugeridos de abajo son los de la IA.",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      );
    case "error":
      return <p className={clase}>{estado.mensaje}</p>;
    case "manual":
      return (
        <p className={clase}>
          La redacción automática está desactivada; mientras tanto se sugiere el texto automático.
        </p>
      );
    case "no_disponible":
    case "bloqueada":
      return <p className={clase}>{estado.motivo}</p>;
    default:
      return null;
  }
}
