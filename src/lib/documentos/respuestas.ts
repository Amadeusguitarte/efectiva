import { formatearPesos } from "@/lib/formato";
import type { Json } from "@/types/database";

/**
 * Respuestas que el cliente guarda en los documentos con preguntas (columna `respuestas`). La
 * base las valida al guardarlas (documento_guardar_respuestas); aquí se leen con tolerancia para
 * mostrarlas en el portal y en el panel.
 */

export type ObligacionAlimentaria = {
  beneficiario: string;
  relacion: string;
  valor_mensual: number;
  observaciones: string;
};

export type RespuestasDocumento =
  | { tipo: "procesos_judiciales"; tiene: boolean }
  | { tipo: "sociedad_conyugal"; actual: boolean; anterior: boolean }
  | { tipo: "obligaciones_alimentarias"; tiene: boolean; obligaciones: ObligacionAlimentaria[] };

function objeto(valor: Json | null | undefined): Record<string, Json | undefined> | null {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? valor : null;
}

export function leerRespuestas(tipo: string, valor: Json | null): RespuestasDocumento | null {
  const datos = objeto(valor);
  if (!datos) return null;
  if (tipo === "procesos_judiciales" && typeof datos.tiene === "boolean") {
    return { tipo, tiene: datos.tiene };
  }
  if (
    tipo === "sociedad_conyugal" &&
    typeof datos.actual === "boolean" &&
    typeof datos.anterior === "boolean"
  ) {
    return { tipo, actual: datos.actual, anterior: datos.anterior };
  }
  if (tipo === "obligaciones_alimentarias" && typeof datos.tiene === "boolean") {
    const lista = Array.isArray(datos.obligaciones) ? datos.obligaciones : [];
    const obligaciones = lista.flatMap((item) => {
      const o = objeto(item);
      if (!o || typeof o.beneficiario !== "string" || typeof o.valor_mensual !== "number")
        return [];
      return [
        {
          beneficiario: o.beneficiario,
          relacion: typeof o.relacion === "string" ? o.relacion : "",
          valor_mensual: o.valor_mensual,
          observaciones: typeof o.observaciones === "string" ? o.observaciones : "",
        },
      ];
    });
    return { tipo, tiene: datos.tiene, obligaciones: datos.tiene ? obligaciones : [] };
  }
  return null;
}

/** Las respuestas en frases cortas, para el panel y para la tarjeta del cliente. */
export function describirRespuestas(respuestas: RespuestasDocumento): string[] {
  switch (respuestas.tipo) {
    case "procesos_judiciales":
      return [
        respuestas.tiene
          ? "Tiene procesos judiciales (debe subir el formato)."
          : "No tiene procesos judiciales.",
      ];
    case "sociedad_conyugal":
      return [
        `Sociedad conyugal actual: ${respuestas.actual ? "Sí" : "No"}.`,
        `Sociedad conyugal anterior: ${respuestas.anterior ? "Sí" : "No"}.`,
      ];
    case "obligaciones_alimentarias":
      if (!respuestas.tiene) return ["No tiene obligaciones alimentarias."];
      return respuestas.obligaciones.map(
        (o) =>
          `${o.beneficiario} (${o.relacion}): ${formatearPesos(o.valor_mensual)} al mes${
            o.observaciones ? `. ${o.observaciones}` : ""
          }`,
      );
  }
}
