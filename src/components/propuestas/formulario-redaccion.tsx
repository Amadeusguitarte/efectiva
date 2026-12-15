"use client";

import { RotateCcw, Sparkles } from "lucide-react";
import { useActionState, useState } from "react";

import { BotonEnviar } from "@/components/formularios/boton-enviar";
import { Campo } from "@/components/formularios/campo";
import { MensajeFormulario } from "@/components/formularios/mensaje-formulario";
import { SelectNativo } from "@/components/formularios/select-nativo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ESTADO_INICIAL, type EstadoAccion } from "@/lib/acciones";
import {
  CAMPOS_REDACCION,
  INFO_TRATAMIENTO,
  TRATAMIENTOS,
  esTextoSugerido,
  type CampoRedaccion,
  type RedaccionPropuesta,
  type Tratamiento,
} from "@/lib/propuestas/contenido";
import type { SugerenciasPropuesta } from "@/lib/propuestas/ia";

const NOMBRE_CAMPO: Record<CampoRedaccion, string> = {
  situacionEconomica: "situacion_economica",
  analisisAcreencias: "analisis_acreencias",
  situacionLegal: "situacion_legal",
  recomendacion: "recomendacion",
  honorarios: "honorarios",
};

const ETIQUETA: Record<CampoRedaccion, string> = {
  situacionEconomica: "1. Análisis de su situación económica actual",
  analisisAcreencias: "1. Después de la tabla: mora y elegibilidad",
  situacionLegal: "2. Análisis de su situación legal actual",
  recomendacion: "3. Recomendación jurídica",
  honorarios: "4. Honorarios",
};

const AYUDA: Record<CampoRedaccion, string> = {
  situacionEconomica:
    "Va antes de la tabla de acreencias. La frase del pasivo total y la tabla se agregan solas.",
  analisisAcreencias:
    "Va justo después de la tabla: cuántas obligaciones están en mora y si el cliente es elegible para la insolvencia.",
  situacionLegal:
    "Obligaciones por tipo de garantía, observaciones jurídicas, situación actual y objetivo del cliente. Redáctalo pensando en el cliente.",
  recomendacion:
    "Depende del tipo de servicio. Después de este texto va siempre el párrafo fijo sobre la designación de la abogada como liquidadora.",
  honorarios:
    "Las cifras vienen de la matriz, incluidos los pagos del centro y el primer pago. Escribe **así** lo que deba ir en negrita en el PDF.",
};

const FILAS: Record<CampoRedaccion, number> = {
  situacionEconomica: 5,
  analisisAcreencias: 3,
  situacionLegal: 9,
  recomendacion: 9,
  honorarios: 7,
};

type FormularioRedaccionProps = {
  accion: (estado: EstadoAccion, formData: FormData) => Promise<EstadoAccion>;
  redaccion: RedaccionPropuesta;
  /** Textos sugeridos (de la IA o automáticos) para cada tratamiento. */
  porTratamiento: Record<Tratamiento, SugerenciasPropuesta>;
  /** Mientras la IA redacta no se edita, para no perder cambios cuando lleguen sus textos. */
  deshabilitado?: boolean;
};

function esTratamiento(valor: string): valor is Tratamiento {
  return (TRATAMIENTOS as readonly string[]).includes(valor);
}

/**
 * Textos variables de la propuesta. Cada campo parte del texto sugerido (el de la IA con el prompt
 * oficial o, si no está disponible, el automático); el equipo lo ajusta y puede volver al
 * sugerido en cualquier momento. Lo editado prevalece sobre la IA.
 */
export function FormularioRedaccion({
  accion,
  redaccion,
  porTratamiento,
  deshabilitado = false,
}: FormularioRedaccionProps) {
  const [estado, enviar] = useActionState(accion, ESTADO_INICIAL);
  const [tratamiento, setTratamiento] = useState<Tratamiento>(redaccion.tratamiento);
  const [textos, setTextos] = useState<Record<CampoRedaccion, string>>(
    () =>
      Object.fromEntries(
        CAMPOS_REDACCION.map((campo) => [
          campo,
          redaccion[campo] ?? porTratamiento[redaccion.tratamiento].sugeridos[campo],
        ]),
      ) as Record<CampoRedaccion, string>,
  );

  const { sugeridos, deIA, alternativas } = porTratamiento[tratamiento];

  function cambiarTratamiento(nuevo: Tratamiento) {
    // Los textos que siguen siendo el sugerido se actualizan al nuevo tratamiento.
    setTextos((actuales) => {
      const siguientes = { ...actuales };
      for (const campo of CAMPOS_REDACCION) {
        if (esTextoSugerido(actuales[campo], porTratamiento[tratamiento].sugeridos[campo])) {
          siguientes[campo] = porTratamiento[nuevo].sugeridos[campo];
        }
      }
      return siguientes;
    });
    setTratamiento(nuevo);
  }

  return (
    <form action={enviar} className="grid gap-6" noValidate>
      <MensajeFormulario estado={estado} />

      <fieldset disabled={deshabilitado} className="grid gap-6 disabled:opacity-60">
        <Campo
          etiqueta="Tratamiento"
          errores={estado.errores?.tratamiento}
          ayuda="Encabeza la carta y se usa en la redacción (El señor / La señora)."
          className="max-w-xs"
        >
          {(control) => (
            <SelectNativo
              {...control}
              name="tratamiento"
              value={tratamiento}
              onChange={(evento) => {
                if (esTratamiento(evento.target.value)) cambiarTratamiento(evento.target.value);
              }}
            >
              {TRATAMIENTOS.map((valor) => (
                <option key={valor} value={valor}>
                  {INFO_TRATAMIENTO[valor].titulo}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>

        {CAMPOS_REDACCION.map((campo) => {
          const sugerido = esTextoSugerido(textos[campo], sugeridos[campo]);
          const alternativa = alternativas[campo];
          const usaAlternativa =
            alternativa !== undefined && esTextoSugerido(textos[campo], alternativa);
          return (
            <div key={campo} className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {sugerido ? (
                  <Badge variant="secondary">
                    {deIA[campo] ? (
                      <>
                        <Sparkles />
                        Sugerido por la IA
                      </>
                    ) : (
                      "Texto sugerido"
                    )}
                  </Badge>
                ) : (
                  <Badge>{usaAlternativa ? "Texto de la IA por revisar" : "Texto editado"}</Badge>
                )}
                <div className="flex flex-wrap gap-1">
                  {alternativa !== undefined && !usaAlternativa ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setTextos((t) => ({ ...t, [campo]: alternativa }))}
                    >
                      <Sparkles />
                      Usar el texto de la IA
                    </Button>
                  ) : null}
                  {!sugerido ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setTextos((t) => ({ ...t, [campo]: sugeridos[campo] }))}
                    >
                      <RotateCcw />
                      Volver al texto sugerido
                    </Button>
                  ) : null}
                </div>
              </div>
              <Campo
                etiqueta={ETIQUETA[campo]}
                errores={estado.errores?.[NOMBRE_CAMPO[campo]]}
                ayuda={AYUDA[campo]}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    name={NOMBRE_CAMPO[campo]}
                    rows={FILAS[campo]}
                    maxLength={8000}
                    value={textos[campo]}
                    onChange={(evento) =>
                      setTextos((t) => ({ ...t, [campo]: evento.target.value }))
                    }
                    className="leading-relaxed"
                  />
                )}
              </Campo>
            </div>
          );
        })}
      </fieldset>

      <div className="flex justify-end">
        <BotonEnviar textoPendiente="Guardando…" disabled={deshabilitado}>
          Guardar redacción
        </BotonEnviar>
      </div>
    </form>
  );
}
