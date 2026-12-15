import { z } from "zod";

import type { MensajeChat } from "@/lib/crm/ia";
import { datosPropuestaComoTexto, type DatosPropuesta } from "@/lib/diagnostico/propuesta";
import { formatearPesos } from "@/lib/formato";
import type { Json } from "@/types/database";

import {
  CAMPOS_REDACCION,
  INFO_TRATAMIENTO,
  type BorradorPropuesta,
  type CampoRedaccion,
  type Tratamiento,
} from "./contenido";
import { FRASE_DEUDAS, PARRAFO_FIJO_RECOMENDACION, TITULOS_SECCIONES } from "./textos-fijos";

/**
 * Redacción de la propuesta con IA. Módulo puro (sin base de datos ni red): arma los mensajes con
 * el prompt oficial, interpreta la respuesta y la revisa antes de ofrecerla al equipo.
 *
 * El prompt oficial vive en la base (`crm_ajustes`, clave «propuesta»), no en el repositorio. Fue
 * escrito para un chat que recibe el PDF de datos y la plantilla Word; aquí la plataforma pone la
 * plantilla (encabezado, tabla, textos fijos, firma) y la IA solo redacta los textos variables, de
 * modo que se agrega un bloque de integración que le explica qué devolver.
 */

// ---------------------------------------------------------------------------
// Ajustes (fila «propuesta» de crm_ajustes)
// ---------------------------------------------------------------------------

export type AjustesPropuesta = {
  /** Redactar automáticamente con IA cuando cambia la matriz. */
  activo: boolean;
  prompt: string;
  /** Ruta de la firma escaneada en el bucket privado «configuracion». */
  firmaPath: string | null;
  actualizadoAt: string | null;
};

export const PROMPT_MAXIMO = 60_000;

export function leerAjustesPropuesta(
  fila: { valor: Json; updated_at: string } | null | undefined,
): AjustesPropuesta {
  const v =
    fila?.valor && typeof fila.valor === "object" && !Array.isArray(fila.valor) ? fila.valor : {};
  return {
    activo: v.activo === true,
    prompt: typeof v.prompt === "string" ? v.prompt : "",
    firmaPath: typeof v.firma_path === "string" && v.firma_path ? v.firma_path : null,
    actualizadoAt: fila?.updated_at ?? null,
  };
}

// ---------------------------------------------------------------------------
// Mensajes
// ---------------------------------------------------------------------------

/** Cambia cuando cambia el bloque de integración: obliga a redactar de nuevo. */
export const VERSION_INTEGRACION = "2026-12-15";

const NOMBRE_CAMPO_JSON = {
  situacionEconomica: "situacion_economica",
  analisisAcreencias: "analisis_acreencias",
  situacionLegal: "situacion_legal",
  recomendacion: "recomendacion",
  honorarios: "honorarios",
} as const satisfies Record<CampoRedaccion, string>;

/** Nombre del texto para los mensajes al equipo. */
export const ETIQUETA_CAMPO: Record<CampoRedaccion, string> = {
  situacionEconomica: `1. ${TITULOS_SECCIONES.situacionEconomica}`,
  analisisAcreencias: "1. Párrafo después de la tabla",
  situacionLegal: `2. ${TITULOS_SECCIONES.situacionLegal}`,
  recomendacion: `3. ${TITULOS_SECCIONES.recomendacion}`,
  honorarios: `4. ${TITULOS_SECCIONES.honorarios}`,
};

const INTEGRACION = `
==================================================
INSTRUCCIONES DE INTEGRACIÓN CON LA PLATAFORMA (prevalecen sobre «ARCHIVOS DE ENTRADA» y «RESULTADO FINAL ESPERADO»)
==================================================

Esta solicitud llega desde la plataforma de Insolvencia Efectiva, no desde un chat.

- En lugar del PDF «DATOS PROPUESTA» recibes los mismos datos en texto, en el mensaje del usuario. Son la fuente oficial del caso.
- La plantilla Word la reemplaza la plataforma, que genera por su cuenta: el encabezado, el título, la fecha, «${INFO_TRATAMIENTO.senor.titulo}/${INFO_TRATAMIENTO.senora.titulo}» y el nombre, el saludo, la introducción, la frase «De acuerdo con la información suministrada, su pasivo total asciende a $X. ${FRASE_DEUDAS}», la tabla de acreencias, el párrafo fijo del punto 3, los puntos 5 y 6, el cierre y la firma.
- Tú redactas ÚNICAMENTE los textos variables y respondes SOLO con un objeto JSON válido, sin texto antes ni después y sin bloques de código:

{
  "estado": "ok" | "requiere_revision",
  "inconsistencias": ["frases breves; lista vacía si no hay"],
  "situacion_economica": "punto 1 antes de la tabla: 1 o 2 párrafos",
  "analisis_acreencias": "punto 1 después de la tabla: un párrafo",
  "situacion_legal": "punto 2: de 2 a 4 párrafos",
  "recomendacion": "punto 3: la recomendación jurídica personalizada",
  "honorarios": "punto 4"
}

Reglas de formato de cada texto:
- Separa los párrafos con una línea en blanco (\\n\\n). Sin títulos, sin numeración, sin viñetas y sin markdown.
- Usa el tratamiento indicado en los datos («el señor …» / «la señora …»).
- Copia las cifras exactamente como aparecen en los datos, con el formato $1.234.567. No calcules cifras nuevas.
- situacion_economica: no escribas el pasivo total ni la frase «${FRASE_DEUDAS}»: la plataforma los agrega justo después.
- analisis_acreencias: va inmediatamente después de la tabla; indica cuántas obligaciones tienen más de 90 días de mora (dato «Obligaciones con más de 90 días de mora») y la elegibilidad registrada. El pasivo total ya se menciona antes de la tabla.
- recomendacion: NO incluyas el párrafo fijo del punto 3 («Con el fin de reducir los costos del proceso…»): la plataforma lo agrega después.
- honorarios: si los datos incluyen los pagos mensuales del centro de conciliación y el primer pago para iniciar el proceso, menciónalos con sus cifras exactas. Encierra entre dos asteriscos (**$7.232.000**) únicamente el costo total del proceso y los valores del primer pago; no uses asteriscos en ningún otro lugar.
- Nunca escribas la denominación interna del tipo de servicio cuando el prompt lo prohíbe.

Si encuentras una inconsistencia importante (sección «INCONSISTENCIAS» del prompt), responde "estado": "requiere_revision", explica cada una en "inconsistencias" y aun así redacta lo que puedas sin inventar información. Si no hay inconsistencias, "estado": "ok" e "inconsistencias": [].
`.trim();

/** Los datos del caso tal como los recibe la IA (equivalen al PDF «DATOS PROPUESTA»). */
export function entradaPropuestaIA(datos: DatosPropuesta, tratamiento: Tratamiento): string {
  return [
    datosPropuestaComoTexto(datos),
    "",
    "7. TRATAMIENTO",
    `${INFO_TRATAMIENTO[tratamiento].titulo} (escribe «${INFO_TRATAMIENTO[tratamiento].articulo.toLowerCase()} …»)`,
  ].join("\n");
}

export function construirMensajesPropuesta(
  prompt: string,
  datos: DatosPropuesta,
  tratamiento: Tratamiento,
): MensajeChat[] {
  return [
    { role: "system", content: `${prompt.trim()}\n\n${INTEGRACION}` },
    { role: "user", content: entradaPropuestaIA(datos, tratamiento) },
  ];
}

// ---------------------------------------------------------------------------
// Huella: identifica los datos con que se redactó un texto
// ---------------------------------------------------------------------------

/** cyrb53: hash de 53 bits, suficiente para detectar cambios (no es criptográfico). */
function cyrb53(texto: string, semilla = 0): string {
  let h1 = 0xdeadbeef ^ semilla;
  let h2 = 0x41c6ce57 ^ semilla;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Cambia cuando cambia algo que la IA lee: los datos de la matriz, el tratamiento, el prompt o
 * el bloque de integración. No incluye la fecha.
 */
export function huellaRedaccion(
  datos: DatosPropuesta,
  tratamiento: Tratamiento,
  prompt: string,
): string {
  const base = [VERSION_INTEGRACION, prompt.trim(), entradaPropuestaIA(datos, tratamiento)].join(
    "\u0000",
  );
  return `${cyrb53(base, 1)}-${cyrb53(base, 2)}`;
}

// ---------------------------------------------------------------------------
// Respuesta
// ---------------------------------------------------------------------------

export type RedaccionIA = {
  estado: "ok" | "requiere_revision";
  /** Inconsistencias que señaló la IA. */
  inconsistencias: string[];
  /** Problemas que encontró la plataforma al revisar el texto. */
  advertencias: string[];
  /** Textos de la IA; vacío si no lo redactó o si se descartó. */
  textos: Record<CampoRedaccion, string>;
  /** Huella de los datos con que se redactó. */
  huella: string;
};

const texto = z.string().catch("");

const respuestaSchema = z.object({
  estado: z.enum(["ok", "requiere_revision"]).catch("requiere_revision"),
  inconsistencias: z.array(z.string().trim().min(1).max(600)).max(20).catch([]),
  situacion_economica: texto,
  analisis_acreencias: texto,
  situacion_legal: texto,
  recomendacion: texto,
  honorarios: texto,
});

function extraerJson(respuesta: string): string {
  const sinCercas = respuesta.replace(/```(?:json)?/gi, "").trim();
  const inicio = sinCercas.indexOf("{");
  const fin = sinCercas.lastIndexOf("}");
  return inicio >= 0 && fin > inicio ? sinCercas.slice(inicio, fin + 1) : sinCercas;
}

const sinTildes = (valor: string) => valor.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Denominaciones internas que nunca deben llegar al cliente (prompt, sección 3.C). */
const PALABRAS_PROHIBIDAS = ["bilateral", "truco juridico"];

const MONTO = /\$\s?\d{1,3}(?:\.\d{3})+(?:,\d+)?|\$\s?\d+/g;

function normalizarMonto(monto: string): string {
  return monto.replace(/\s/g, "").replace(/,\d+$/, "");
}

/** Cifras que la IA puede citar: las de los datos y las que aparecen escritas en las notas. */
export function montosPermitidos(datos: DatosPropuesta): Set<string> {
  const { cliente, contrato } = datos;
  const valores = [
    cliente.ingresosMensuales,
    cliente.gastosMensuales,
    datos.pasivoTotal,
    contrato.valorHonorarios,
    contrato.costoProceso,
    contrato.valorCuota,
    contrato.valorCentroConciliacion,
    contrato.valorCuotaCentro,
    contrato.pagoInicial,
    ...datos.acreencias.map((a) => a.valorAdeudado),
  ].filter((v): v is number => v !== null && v > 0);
  const permitidos = new Set(valores.map(formatearPesos));
  const notas = [
    cliente.ocupacion,
    cliente.bienes,
    datos.observacionesJuridicas,
    datos.situacionUrgencia,
    datos.objetivoCliente,
  ];
  for (const nota of notas) {
    for (const monto of nota?.match(MONTO) ?? []) permitidos.add(normalizarMonto(monto));
  }
  return permitidos;
}

function limpiarTexto(valor: string, conNegrita: boolean): string {
  let limpio = valor
    .replace(/\r\n?/g, "\n")
    // Títulos o numeración que la IA haya repetido al inicio.
    .replace(
      /^\s*(?:#+\s*)?(?:\d\.\s*)?(?:\*\*)?(?:an[aá]lisis de su situaci[oó]n (?:econ[oó]mica|legal) actual|recomendaci[oó]n jur[ií]dica|honorarios)(?:\*\*)?\s*:?\s*\n/i,
      "",
    )
    .replace(/^[ \t]*[-•*][ \t]+/gm, "")
    .trim();
  if (!conNegrita) limpio = limpio.replace(/\*\*/g, "");
  return limpio
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

const VARIANTES: Record<string, string> = {
  a: "aáà",
  e: "eéè",
  i: "iíì",
  o: "oóò",
  u: "uúüù",
  n: "nñ",
};

/** Expresión que encuentra un texto fijo aunque cambien tildes, mayúsculas o espacios. */
function patronFlexible(fijo: string): RegExp {
  const patron = [...sinTildes(fijo).replace(/[:.]\s*$/, "")]
    .map((ch) => {
      if (/\s/.test(ch)) return "\\s+";
      const variantes = VARIANTES[ch];
      return variantes ? `[${variantes}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("")
    .replace(/(?:\\s\+)+/g, "\\s+");
  return new RegExp(`${patron}[:.]?`, "gi");
}

/** Quita una frase o párrafo fijo que la plataforma ya agrega, si la IA lo repitió. */
function quitarTextoFijo(valor: string, fijo: string): string {
  return valor
    .replace(patronFlexible(fijo), "")
    .split(/\n\s*\n/)
    .map((parrafo) => parrafo.replace(/[ \t]{2,}/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

/** Quita la frase del pasivo total que la plataforma pone antes de la tabla. */
function quitarFrasePasivo(valor: string): string {
  return valor
    .replace(
      /\s*De acuerdo con la informaci[oó]n suministrada, su pasivo total asciende a \$[\d.]+\.?\s*/gi,
      " ",
    )
    .trim();
}

/**
 * Convierte la respuesta de la IA en textos para la propuesta y los revisa: descarta los que
 * revelan la denominación interna, señala cifras que no están en los datos y textos vacíos.
 * Lanza un error si la respuesta no es un JSON utilizable.
 */
export function interpretarRedaccionIA(
  respuesta: string,
  datos: DatosPropuesta,
  huella: string,
): RedaccionIA {
  let json: unknown;
  try {
    json = JSON.parse(extraerJson(respuesta));
  } catch {
    throw new Error("La IA no devolvió un JSON válido.");
  }
  const leido = respuestaSchema.safeParse(json);
  if (!leido.success) throw new Error("La respuesta de la IA no tiene el formato esperado.");

  const advertencias: string[] = [];
  const permitidos = montosPermitidos(datos);
  const textos = {} as Record<CampoRedaccion, string>;

  for (const campo of CAMPOS_REDACCION) {
    let valor = limpiarTexto(leido.data[NOMBRE_CAMPO_JSON[campo]], campo === "honorarios");
    if (campo === "situacionEconomica") {
      valor = quitarFrasePasivo(quitarTextoFijo(valor, FRASE_DEUDAS));
    }
    if (campo === "recomendacion") valor = quitarTextoFijo(valor, PARRAFO_FIJO_RECOMENDACION);

    const etiqueta = ETIQUETA_CAMPO[campo];
    if (!valor) {
      advertencias.push(`La IA no redactó «${etiqueta}»; se usa el texto sugerido.`);
      textos[campo] = "";
      continue;
    }
    const comparable = sinTildes(valor);
    if (PALABRAS_PROHIBIDAS.some((palabra) => comparable.includes(palabra))) {
      advertencias.push(
        `La IA usó la denominación interna del servicio en «${etiqueta}»; se descartó ese texto.`,
      );
      textos[campo] = "";
      continue;
    }
    if (/revisar inconsistencia|requiere revisi[oó]n antes de generar/i.test(valor)) {
      advertencias.push(`«${etiqueta}» contiene un aviso de revisión de la IA.`);
    }
    const ajenos = [...new Set((valor.match(MONTO) ?? []).map(normalizarMonto))].filter(
      (monto) => !permitidos.has(monto),
    );
    if (ajenos.length > 0) {
      advertencias.push(
        `«${etiqueta}» menciona cifras que no están en la matriz: ${ajenos.join(", ")}.`,
      );
    }
    textos[campo] = valor;
  }

  const inconsistencias = leido.data.inconsistencias;
  const estado =
    leido.data.estado === "ok" && inconsistencias.length === 0 && advertencias.length === 0
      ? "ok"
      : "requiere_revision";
  return { estado, inconsistencias, advertencias, textos, huella };
}

/** Lee el borrador guardado en `ia_textos` con tolerancia a datos incompletos. */
export function leerRedaccionIA(valor: Json | null | undefined): RedaccionIA | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const v = valor as Record<string, Json | undefined>;
  if (typeof v.huella !== "string") return null;
  const lista = (x: Json | undefined) =>
    Array.isArray(x) ? x.filter((i): i is string => typeof i === "string") : [];
  const crudos =
    v.textos && typeof v.textos === "object" && !Array.isArray(v.textos) ? v.textos : {};
  const textos = {} as Record<CampoRedaccion, string>;
  for (const campo of CAMPOS_REDACCION) {
    const t = crudos[campo];
    textos[campo] = typeof t === "string" ? t : "";
  }
  return {
    estado: v.estado === "ok" ? "ok" : "requiere_revision",
    inconsistencias: lista(v.inconsistencias),
    advertencias: lista(v.advertencias),
    textos,
    huella: v.huella,
  };
}

/** Lo que el formulario de redacción ofrece para un tratamiento. */
export type SugerenciasPropuesta = {
  /** Texto sugerido de cada campo (el de la IA o el automático). */
  sugeridos: BorradorPropuesta;
  /** Campos cuyo texto sugerido es el de la IA. */
  deIA: Record<CampoRedaccion, boolean>;
  /** Textos de la IA que no se sugieren porque pidió revisión; el equipo puede usarlos. */
  alternativas: Partial<Record<CampoRedaccion, string>>;
};

/**
 * Textos sugeridos para cada campo: los de la IA cuando el borrador está vigente (mismos datos)
 * y sin observaciones; si no, el borrador automático.
 */
export function textosSugeridos(
  borrador: BorradorPropuesta,
  ia: RedaccionIA | null,
  huellaActual: string,
): { textos: BorradorPropuesta; deIA: Record<CampoRedaccion, boolean> } {
  const usable = ia !== null && ia.huella === huellaActual && ia.estado === "ok";
  const textos = { ...borrador };
  const deIA = {} as Record<CampoRedaccion, boolean>;
  for (const campo of CAMPOS_REDACCION) {
    const propio = usable ? ia.textos[campo] : "";
    deIA[campo] = Boolean(propio);
    if (propio) textos[campo] = propio;
  }
  return { textos, deIA };
}
