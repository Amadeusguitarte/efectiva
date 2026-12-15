"use client";

import { Check } from "lucide-react";
import { RadioGroup } from "radix-ui";
import { useId } from "react";

import { cn } from "cn";

export type SiNo = "si" | "no";

/** Pregunta de sí o no con dos botones grandes (se maneja también con las flechas). */
export function SelectorSiNo({
  pregunta,
  valor,
  alCambiar,
  deshabilitado = false,
  error,
}: {
  pregunta: string;
  valor: SiNo | null;
  alCambiar: (valor: SiNo) => void;
  deshabilitado?: boolean;
  error?: string;
}) {
  const id = useId();
  return (
    <fieldset className="space-y-2">
      <legend id={`${id}-pregunta`} className="text-lg font-semibold text-foreground">
        {pregunta}
      </legend>
      <RadioGroup.Root
        aria-labelledby={`${id}-pregunta`}
        aria-describedby={error ? `${id}-error` : undefined}
        value={valor ?? ""}
        onValueChange={(nuevo) => alCambiar(nuevo as SiNo)}
        disabled={deshabilitado}
        className="grid grid-cols-2 gap-3 sm:max-w-sm"
      >
        {(
          [
            ["si", "Sí"],
            ["no", "No"],
          ] as const
        ).map(([opcion, etiqueta]) => (
          <RadioGroup.Item
            key={opcion}
            value={opcion}
            className={cn(
              "flex h-14 items-center justify-center gap-2 rounded-xl border-2 bg-card text-lg font-semibold transition-colors outline-none",
              "hover:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/50",
              "disabled:cursor-not-allowed disabled:opacity-60",
              "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
            )}
          >
            <RadioGroup.Indicator>
              <Check className="size-5" aria-hidden />
            </RadioGroup.Indicator>
            {etiqueta}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      {error ? (
        <p id={`${id}-error`} className="text-base text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
