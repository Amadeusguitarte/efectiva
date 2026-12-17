"use client";

import { CircleCheck, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { guardarRespuestas } from "@/app/portal/documentos/acciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { RespuestasDocumento } from "@/lib/documentos/respuestas";
import { formatearPesos } from "@/lib/formato";

import { SelectorSiNo, type SiNo } from "./selector-si-no";

const aSiNo = (valor: boolean | undefined): SiNo | null =>
  valor === undefined ? null : valor ? "si" : "no";

/** Guarda las respuestas y refresca la página; devuelve los errores por campo, si los hay. */
function useGuardar(documentoId: string) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [errores, setErrores] = useState<Record<string, string>>({});

  function guardar(respuestas: unknown, alTerminar?: () => void) {
    iniciar(async () => {
      const resultado = await guardarRespuestas(documentoId, respuestas);
      if (resultado.ok) {
        setErrores({});
        toast.success(resultado.mensaje);
        alTerminar?.();
        router.refresh();
      } else {
        setErrores(resultado.errores ?? {});
        toast.error(resultado.mensaje);
      }
    });
  }
  return { guardar, pendiente, errores };
}

function BotonGuardar({
  pendiente,
  texto = "Guardar respuestas",
}: {
  pendiente: boolean;
  texto?: string;
}) {
  return (
    <Button type="submit" size="lg" className="h-14 w-full text-lg sm:w-auto" disabled={pendiente}>
      {pendiente ? <Loader2 className="size-5 animate-spin" /> : <CircleCheck className="size-5" />}
      {pendiente ? "Guardando…" : texto}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Procesos judiciales: «¿Tienes procesos?»; con «Sí» se muestran formato y carga.
// ---------------------------------------------------------------------------

export function PreguntaProcesos({
  documentoId,
  pregunta,
  respuestas,
  editable,
}: {
  documentoId: string;
  pregunta: string;
  respuestas: RespuestasDocumento | null;
  editable: boolean;
}) {
  const guardado = respuestas?.tipo === "procesos_judiciales" ? respuestas.tiene : undefined;
  const { guardar, pendiente } = useGuardar(documentoId);

  return (
    <div className="space-y-2">
      <SelectorSiNo
        pregunta={pregunta}
        valor={aSiNo(guardado)}
        deshabilitado={!editable || pendiente}
        alCambiar={(valor) => guardar({ tiene: valor })}
      />
      {pendiente ? (
        <p className="flex items-center gap-2 text-base text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Guardando tu respuesta…
        </p>
      ) : guardado === false ? (
        <p className="text-base text-muted-foreground">
          Listo: guardamos que no tienes procesos judiciales y este paso quedó completo.
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sociedad conyugal: dos preguntas de sí o no.
// ---------------------------------------------------------------------------

export function FormularioSociedad({
  documentoId,
  respuestas,
  editable,
}: {
  documentoId: string;
  respuestas: RespuestasDocumento | null;
  editable: boolean;
}) {
  const previas = respuestas?.tipo === "sociedad_conyugal" ? respuestas : null;
  const [actual, setActual] = useState<SiNo | null>(aSiNo(previas?.actual));
  const [anterior, setAnterior] = useState<SiNo | null>(aSiNo(previas?.anterior));
  const { guardar, pendiente, errores } = useGuardar(documentoId);

  return (
    <form
      className="space-y-5"
      onSubmit={(evento) => {
        evento.preventDefault();
        guardar({ actual, anterior });
      }}
    >
      <p className="rounded-lg bg-surface-soft p-3 text-base text-muted-foreground">
        La sociedad conyugal se forma al casarte o al convivir en unión marital de hecho. Si no
        estás seguro, responde lo que sepas y nuestro equipo te ayudará.
      </p>
      <SelectorSiNo
        pregunta="¿Actualmente tienes sociedad conyugal?"
        valor={actual}
        alCambiar={setActual}
        deshabilitado={!editable || pendiente}
        error={errores.actual}
      />
      <SelectorSiNo
        pregunta="¿Has tenido sociedad conyugal anteriormente?"
        valor={anterior}
        alCambiar={setAnterior}
        deshabilitado={!editable || pendiente}
        error={errores.anterior}
      />
      {editable ? <BotonGuardar pendiente={pendiente} /> : null}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Obligaciones alimentarias: «¿Tienes?»; con «Sí», una lista que se puede ampliar.
// ---------------------------------------------------------------------------

type ObligacionEditable = {
  clave: number;
  beneficiario: string;
  relacion: string;
  valor_mensual: string;
  observaciones: string;
};

const MAXIMO_OBLIGACIONES = 10;

function obligacionVacia(clave: number): ObligacionEditable {
  return { clave, beneficiario: "", relacion: "", valor_mensual: "", observaciones: "" };
}

/** «450000» → «$450.000» mientras se escribe. */
function formatearMientrasEscribe(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 10);
  return digitos ? formatearPesos(Number(digitos)) : "";
}

export function FormularioAlimentos({
  documentoId,
  pregunta,
  respuestas,
  editable,
}: {
  documentoId: string;
  pregunta: string;
  respuestas: RespuestasDocumento | null;
  editable: boolean;
}) {
  const previas = respuestas?.tipo === "obligaciones_alimentarias" ? respuestas : null;
  const [tiene, setTiene] = useState<SiNo | null>(aSiNo(previas?.tiene));
  const [lista, setLista] = useState<ObligacionEditable[]>(() =>
    previas?.obligaciones.length
      ? previas.obligaciones.map((o, indice) => ({
          clave: indice,
          beneficiario: o.beneficiario,
          relacion: o.relacion,
          valor_mensual: formatearPesos(o.valor_mensual),
          observaciones: o.observaciones,
        }))
      : [obligacionVacia(0)],
  );
  const { guardar, pendiente, errores } = useGuardar(documentoId);
  const bloqueado = !editable || pendiente;

  function cambiar(clave: number, campo: keyof Omit<ObligacionEditable, "clave">, valor: string) {
    setLista((actual) => actual.map((o) => (o.clave === clave ? { ...o, [campo]: valor } : o)));
  }

  function agregar() {
    setLista((actual) => [...actual, obligacionVacia(Math.max(...actual.map((o) => o.clave)) + 1)]);
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(evento) => {
        evento.preventDefault();
        guardar(
          tiene === "si"
            ? {
                tiene: true,
                obligaciones: lista.map(({ clave: _clave, ...o }) => o),
              }
            : { tiene: tiene === "no" ? false : undefined },
        );
      }}
    >
      <SelectorSiNo
        pregunta={pregunta}
        valor={tiene}
        alCambiar={setTiene}
        deshabilitado={bloqueado}
        error={errores.tiene}
      />

      {tiene === "si" ? (
        <div className="space-y-4">
          <p className="text-base text-muted-foreground">
            Escribe los datos de cada persona a la que le pagas una cuota de alimentos.
          </p>
          {lista.map((obligacion, indice) => {
            const error = (campo: string) => errores[`obligaciones.${indice}.${campo}`];
            const id = `alimentos-${documentoId}-${obligacion.clave}`;
            return (
              <fieldset key={obligacion.clave} className="space-y-4 rounded-xl border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-lg font-semibold">Obligación {indice + 1}</legend>
                  {lista.length > 1 && editable ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 text-base"
                      disabled={bloqueado}
                      onClick={() =>
                        setLista((actual) => actual.filter((o) => o.clave !== obligacion.clave))
                      }
                    >
                      <Trash2 />
                      Quitar
                    </Button>
                  ) : null}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`${id}-beneficiario`} className="text-base">
                      Nombre del beneficiario
                    </Label>
                    <Input
                      id={`${id}-beneficiario`}
                      className="h-12 text-base"
                      value={obligacion.beneficiario}
                      maxLength={120}
                      disabled={bloqueado}
                      aria-invalid={Boolean(error("beneficiario"))}
                      onChange={(e) => cambiar(obligacion.clave, "beneficiario", e.target.value)}
                    />
                    {error("beneficiario") ? (
                      <p className="text-sm text-destructive">{error("beneficiario")}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${id}-relacion`} className="text-base">
                      Relación
                    </Label>
                    <Input
                      id={`${id}-relacion`}
                      className="h-12 text-base"
                      placeholder="Por ejemplo: hija, madre"
                      value={obligacion.relacion}
                      maxLength={60}
                      disabled={bloqueado}
                      aria-invalid={Boolean(error("relacion"))}
                      onChange={(e) => cambiar(obligacion.clave, "relacion", e.target.value)}
                    />
                    {error("relacion") ? (
                      <p className="text-sm text-destructive">{error("relacion")}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${id}-valor`} className="text-base">
                      Valor mensual
                    </Label>
                    <Input
                      id={`${id}-valor`}
                      className="h-12 text-base"
                      inputMode="numeric"
                      placeholder="$0"
                      value={obligacion.valor_mensual}
                      disabled={bloqueado}
                      aria-invalid={Boolean(error("valor_mensual"))}
                      onChange={(e) =>
                        cambiar(
                          obligacion.clave,
                          "valor_mensual",
                          formatearMientrasEscribe(e.target.value),
                        )
                      }
                    />
                    {error("valor_mensual") ? (
                      <p className="text-sm text-destructive">{error("valor_mensual")}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor={`${id}-observaciones`} className="text-base">
                      Observaciones <span className="text-muted-foreground">(opcional)</span>
                    </Label>
                    <Textarea
                      id={`${id}-observaciones`}
                      className="min-h-20 text-base"
                      value={obligacion.observaciones}
                      maxLength={500}
                      disabled={bloqueado}
                      onChange={(e) => cambiar(obligacion.clave, "observaciones", e.target.value)}
                    />
                  </div>
                </div>
              </fieldset>
            );
          })}
          {errores.obligaciones ? (
            <p className="text-base text-destructive">{errores.obligaciones}</p>
          ) : null}
          {editable && lista.length < MAXIMO_OBLIGACIONES ? (
            <Button
              type="button"
              variant="outline"
              className="h-12 text-base"
              disabled={bloqueado}
              onClick={agregar}
            >
              <Plus className="size-5" />
              Agregar otra obligación
            </Button>
          ) : null}
        </div>
      ) : null}

      {editable && tiene ? <BotonGuardar pendiente={pendiente} /> : null}
    </form>
  );
}
