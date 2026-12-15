import { formatearFechaLarga } from "@/lib/formato";

/**
 * Partes comunes del informe de causas en Word y en PDF: textos fijos, fecha y la conversión del
 * texto redactado (párrafos separados por una línea en blanco) en bloques con negritas.
 */

export type DatosInforme = {
  nombre: string;
  /** Número de cédula tal como se mostrará («12.345.678»). */
  documento: string;
  ciudad: string;
  /** Cuerpo del informe. Párrafos separados por una línea en blanco; admite `**negrita**`. */
  texto: string;
  /** Fecha del informe: `Date`, ISO completo o solo la fecha (`2026-12-15`). */
  fecha: Date | string;
};

export const TITULO_INFORME = "Informe de causas de la cesación de pagos";

export const DECLARACION_INFORME =
  "Declaro que la información de este informe es verdadera y corresponde a mi situación.";

export function introduccionInforme(datos: Pick<DatosInforme, "nombre" | "documento">): string {
  return `Yo, ${datos.nombre.trim()}, con cédula de ciudadanía No. ${datos.documento.trim()}, presento el siguiente informe sobre las causas que me llevaron a no poder cumplir con el pago de mis obligaciones.`;
}

/** «Bogotá, 15 de diciembre de 2026». Una fecha sin hora se toma como día de Colombia. */
export function lugarYFechaInforme(datos: Pick<DatosInforme, "ciudad" | "fecha">): string {
  const fecha =
    typeof datos.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(datos.fecha)
      ? `${datos.fecha}T12:00:00-05:00`
      : datos.fecha;
  const ciudad = datos.ciudad.trim();
  const texto = formatearFechaLarga(fecha);
  return ciudad ? `${ciudad}, ${texto}` : texto;
}

export type SegmentoInforme = { texto: string; negrita: boolean };

export type BloqueInforme = {
  /** Subtítulo (línea con `#` o párrafo completo en negrita). */
  titulo: boolean;
  /** Líneas del párrafo; cada una con sus partes en negrita o normales. */
  lineas: SegmentoInforme[][];
};

function segmentos(linea: string): SegmentoInforme[] {
  return linea
    .split(/(\*\*[^*]+?\*\*)/)
    .filter((parte) => parte !== "")
    .map((parte) =>
      /^\*\*[^*]+\*\*$/.test(parte)
        ? { texto: parte.slice(2, -2), negrita: true }
        : { texto: parte.replace(/\*\*/g, ""), negrita: false },
    )
    .filter((segmento) => segmento.texto !== "");
}

/** Convierte el texto redactado en bloques listos para Word o PDF. */
export function bloquesInforme(texto: string): BloqueInforme[] {
  return texto
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((parrafo) =>
      parrafo
        .split("\n")
        .map((linea) => linea.trim())
        .filter(Boolean),
    )
    .filter((lineas) => lineas.length > 0)
    .map((lineas) => {
      const primera = lineas[0]!;
      if (/^#{1,6}\s/.test(primera) && lineas.length === 1) {
        return { titulo: true, lineas: [segmentos(primera.replace(/^#{1,6}\s+/, ""))] };
      }
      const partes = lineas.map((linea) => segmentos(linea.replace(/^[-*•]\s+/, "• ")));
      const todoNegrita = lineas.length === 1 && partes[0]!.length === 1 && partes[0]![0]!.negrita;
      return { titulo: todoNegrita, lineas: partes };
    });
}
