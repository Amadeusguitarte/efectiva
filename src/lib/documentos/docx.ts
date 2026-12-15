import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ISectionOptions,
} from "docx";

import { siteConfig } from "@/config/site";
import { formatearPesos } from "@/lib/formato";

import {
  DECLARACION_INFORME,
  TITULO_INFORME,
  bloquesInforme,
  introduccionInforme,
  lugarYFechaInforme,
  type DatosInforme,
} from "./informe-texto";
import {
  PERSONA_EJEMPLO,
  PLANTILLAS,
  sumarColumna,
  type DefinicionPlantilla,
  type TablaPlantilla,
  type TipoConPlantilla,
} from "./plantillas";

/**
 * Documentos Word (.docx) del módulo de documentos: los formatos para diligenciar (en blanco o
 * con el ejemplo) y el informe de causas ya redactado. Letra Arial de 12 puntos, títulos en azul
 * oscuro y sin imágenes, para que se puedan abrir, editar e imprimir en cualquier equipo.
 */

const FUENTE = "Arial";
/** Tamaños en medios puntos (24 = 12 pt). */
const TAMANO = 24;
const TAMANO_TABLA_ANCHA = 21;
const TAMANO_PIE = 16;

const AZUL_OSCURO = "1F3864";
const AZUL_SUAVE = "DEEAF6";
const GRIS_BORDE = "8C8C8C";
const GRIS_TEXTO = "595959";

// Carta (21,59 × 27,94 cm) con márgenes de 2 cm, en twips (1 cm = 567).
const CARTA_ANCHO = 12240;
const CARTA_ALTO = 15840;
const MARGEN = 1134;
const ANCHO_VERTICAL = CARTA_ANCHO - 2 * MARGEN;
const ANCHO_HORIZONTAL = CARTA_ALTO - 2 * MARGEN;

/** Proporción del ancho de cada columna; las tablas de seis columnas van en hoja horizontal. */
const PROPORCIONES: Partial<Record<TipoConPlantilla, number[]>> = {
  relacion_bienes: [13, 25, 15, 14, 17, 16],
  procesos_judiciales: [15, 19, 22, 14, 14, 16],
  gastos_familiares: [70, 30],
};

const borde = { style: BorderStyle.SINGLE, size: 6, color: GRIS_BORDE };
const BORDES_TABLA = {
  top: borde,
  bottom: borde,
  left: borde,
  right: borde,
  insideHorizontal: borde,
  insideVertical: borde,
};

type OpcionesTexto = {
  negrita?: boolean;
  cursiva?: boolean;
  color?: string;
  tamano?: number;
};

function texto(contenido: string, opciones: OpcionesTexto = {}): TextRun {
  return new TextRun({
    text: contenido,
    bold: opciones.negrita,
    italics: opciones.cursiva,
    color: opciones.color,
    size: opciones.tamano,
    font: FUENTE,
  });
}

function parrafo(
  contenido: string | TextRun[],
  opciones: OpcionesTexto & {
    alineacion?: (typeof AlignmentType)[keyof typeof AlignmentType];
    antes?: number;
    despues?: number;
    sangria?: { left: number; hanging: number };
    fondo?: string;
    seguir?: boolean;
  } = {},
): Paragraph {
  return new Paragraph({
    children: typeof contenido === "string" ? [texto(contenido, opciones)] : contenido,
    alignment: opciones.alineacion,
    spacing: { before: opciones.antes ?? 0, after: opciones.despues ?? 120, line: 276 },
    indent: opciones.sangria,
    keepNext: opciones.seguir,
    shading: opciones.fondo
      ? { type: ShadingType.CLEAR, color: "auto", fill: opciones.fondo }
      : undefined,
  });
}

function titulo(contenido: string): Paragraph {
  return parrafo(contenido.toUpperCase(), {
    negrita: true,
    color: AZUL_OSCURO,
    tamano: 30,
    alineacion: AlignmentType.CENTER,
    despues: 240,
  });
}

function subtitulo(contenido: string): Paragraph {
  return parrafo(contenido, {
    negrita: true,
    color: AZUL_OSCURO,
    tamano: 26,
    antes: 240,
    despues: 100,
    seguir: true,
  });
}

function celda(
  contenido: string,
  ancho: number,
  opciones: OpcionesTexto & { fondo?: string; alto?: boolean } = {},
): TableCell {
  return new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    shading: opciones.fondo
      ? { type: ShadingType.CLEAR, color: "auto", fill: opciones.fondo }
      : undefined,
    children: [
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: contenido ? [texto(contenido, opciones)] : [],
      }),
    ],
  });
}

function fila(celdas: TableCell[], alto: number, encabezado = false): TableRow {
  return new TableRow({
    children: celdas,
    height: { value: alto, rule: HeightRule.ATLEAST },
    tableHeader: encabezado,
    cantSplit: true,
  });
}

function tabla(anchos: number[], filas: TableRow[]): Table {
  return new Table({
    width: { size: anchos.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: anchos,
    layout: TableLayoutType.FIXED,
    borders: BORDES_TABLA,
    rows: filas,
  });
}

/** Reparte el ancho disponible según las proporciones (la suma es exacta). */
function repartir(anchoTotal: number, proporciones: number[]): number[] {
  const suma = proporciones.reduce((a, b) => a + b, 0);
  const anchos = proporciones.map((p) => Math.floor((anchoTotal * p) / suma));
  anchos[anchos.length - 1]! += anchoTotal - anchos.reduce((a, b) => a + b, 0);
  return anchos;
}

function tablaDatosPersona(definicion: DefinicionPlantilla, ejemplo: boolean, ancho: number) {
  const anchos = repartir(ancho, [32, 68]);
  return tabla(
    anchos,
    definicion.campos.map((campo) =>
      fila(
        [
          celda(campo.etiqueta, anchos[0]!, { negrita: true, fondo: AZUL_SUAVE }),
          celda(ejemplo ? campo.ejemplo : "", anchos[1]!),
        ],
        520,
      ),
    ),
  );
}

function tablaPlantilla(
  tipo: TipoConPlantilla,
  datos: TablaPlantilla,
  ejemplo: boolean,
  ancho: number,
): Table {
  const anchos = repartir(ancho, PROPORCIONES[tipo] ?? datos.columnas.map(() => 1));
  const tamano = datos.columnas.length > 3 ? TAMANO_TABLA_ANCHA : TAMANO;
  const vacia = () => datos.columnas.map(() => "");

  const encabezado = fila(
    datos.columnas.map((columna, i) =>
      celda(columna, anchos[i]!, {
        negrita: true,
        color: "FFFFFF",
        fondo: AZUL_OSCURO,
        tamano,
      }),
    ),
    480,
    true,
  );

  let cuerpo: string[][];
  if (ejemplo) {
    cuerpo = datos.ejemplo;
  } else {
    const fijas = (datos.filasFijas ?? []).map((concepto) => [concepto, ...vacia().slice(1)]);
    cuerpo = [...fijas, ...Array.from({ length: datos.filasVacias }, vacia)];
  }
  const filas = cuerpo.map((valores) =>
    fila(
      valores.map((valor, i) => celda(valor, anchos[i]!, { tamano })),
      ejemplo ? 480 : 620,
    ),
  );

  if (datos.total) {
    const { etiqueta, columna } = datos.total;
    const valores = vacia();
    valores[0] = etiqueta;
    if (ejemplo) valores[columna] = formatearPesos(sumarColumna(datos.ejemplo, columna));
    filas.push(
      fila(
        valores.map((valor, i) =>
          celda(valor, anchos[i]!, { negrita: true, fondo: AZUL_SUAVE, tamano }),
        ),
        560,
      ),
    );
  }

  return tabla(anchos, [encabezado, ...filas]);
}

/** Recuadro para escribir a mano o en el computador (o con el texto del ejemplo). */
function recuadro(contenido: string, ancho: number): Table {
  return tabla(
    [ancho],
    [
      new TableRow({
        height: { value: 2600, rule: HeightRule.ATLEAST },
        children: [
          new TableCell({
            width: { size: ancho, type: WidthType.DXA },
            margins: { top: 120, bottom: 120, left: 140, right: 140 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0, line: 276 },
                alignment: AlignmentType.JUSTIFIED,
                children: contenido ? [texto(contenido)] : [],
              }),
            ],
          }),
        ],
      }),
    ],
  );
}

/** Espacio y línea de la firma; `seguir` mantiene todo en la misma hoja que la declaración. */
function bloqueFirma(nombre: string, documento: string): Paragraph[] {
  return [
    parrafo("", { antes: 480, despues: 0, seguir: true }),
    parrafo("______________________________", { despues: 0, seguir: true }),
    parrafo("Firma", { negrita: true, despues: 120, seguir: true }),
    parrafo(`Nombre: ${nombre || "______________________________"}`, { despues: 60, seguir: true }),
    parrafo(`Cédula: ${documento || "______________________________"}`, { despues: 60 }),
  ];
}

function encabezadoPagina(): Header {
  return new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: AZUL_OSCURO, space: 4 } },
        children: [texto(siteConfig.name, { negrita: true, color: AZUL_OSCURO, tamano: 20 })],
      }),
    ],
  });
}

function piePagina(): Footer {
  const { phones, email, address } = siteConfig.letterhead;
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          texto(`Tel: ${phones.join(" · ")} · ${email} · ${address}`, {
            color: GRIS_TEXTO,
            tamano: TAMANO_PIE,
          }),
        ],
      }),
    ],
  });
}

function seccion(horizontal: boolean, hijos: (Paragraph | Table)[]): ISectionOptions {
  return {
    properties: {
      page: {
        // docx intercambia ancho y alto cuando la hoja es horizontal.
        size: {
          width: CARTA_ANCHO,
          height: CARTA_ALTO,
          orientation: horizontal ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
        },
        margin: { top: MARGEN, bottom: MARGEN, left: MARGEN, right: MARGEN },
      },
    },
    headers: { default: encabezadoPagina() },
    footers: { default: piePagina() },
    children: hijos,
  };
}

async function empaquetar(tituloDocumento: string, secciones: ISectionOptions[]) {
  const documento = new Document({
    creator: siteConfig.name,
    title: tituloDocumento,
    styles: { default: { document: { run: { font: FUENTE, size: TAMANO } } } },
    sections: secciones,
  });
  return Packer.toBuffer(documento);
}

/** Formato para diligenciar (`ejemplo: false`) o el mismo formato con el ejemplo ficticio. */
export async function generarPlantillaDocx(
  tipo: TipoConPlantilla,
  { ejemplo }: { ejemplo: boolean },
): Promise<Buffer> {
  const definicion = PLANTILLAS[tipo];
  const horizontal = (definicion.tabla?.columnas.length ?? 0) > 3;
  const ancho = horizontal ? ANCHO_HORIZONTAL : ANCHO_VERTICAL;
  const hijos: (Paragraph | Table)[] = [titulo(definicion.titulo)];

  if (ejemplo) {
    hijos.push(
      parrafo(
        "EJEMPLO. Los datos de este documento son inventados. Úsalo como guía para llenar tu propio formato.",
        { negrita: true, color: AZUL_OSCURO, fondo: AZUL_SUAVE, despues: 240 },
      ),
    );
  } else {
    hijos.push(subtitulo("Cómo llenarlo"));
    definicion.instrucciones.forEach((paso, i) =>
      hijos.push(
        parrafo([texto(`${i + 1}. `, { negrita: true }), texto(paso)], {
          sangria: { left: 360, hanging: 360 },
          despues: 80,
        }),
      ),
    );
  }

  hijos.push(subtitulo("Mis datos"), tablaDatosPersona(definicion, ejemplo, ancho));

  if (definicion.tabla) {
    hijos.push(
      subtitulo(definicion.titulo),
      tablaPlantilla(tipo, definicion.tabla, ejemplo, ancho),
    );
  }

  for (const parte of definicion.secciones ?? []) {
    hijos.push(
      subtitulo(parte.titulo),
      parrafo(parte.ayuda, { cursiva: true, color: GRIS_TEXTO, despues: 100, seguir: true }),
      recuadro(ejemplo ? parte.ejemplo : "", ancho),
    );
  }

  hijos.push(parrafo("", { despues: 0 }));
  for (const linea of definicion.cierre) hijos.push(parrafo(linea, { antes: 240, seguir: true }));
  hijos.push(
    ...bloqueFirma(ejemplo ? PERSONA_EJEMPLO.nombre : "", ejemplo ? PERSONA_EJEMPLO.documento : ""),
  );

  return empaquetar(definicion.titulo, [seccion(horizontal, hijos)]);
}

/** Informe de causas ya redactado y aprobado, listo para firmar. */
export async function generarInformeDocx(datos: DatosInforme): Promise<Buffer> {
  const hijos: (Paragraph | Table)[] = [
    parrafo(lugarYFechaInforme(datos), { despues: 360 }),
    titulo(TITULO_INFORME),
    parrafo(introduccionInforme(datos), { alineacion: AlignmentType.JUSTIFIED, despues: 200 }),
  ];

  for (const bloque of bloquesInforme(datos.texto)) {
    if (bloque.titulo) {
      hijos.push(
        subtitulo(
          bloque.lineas
            .flat()
            .map((s) => s.texto)
            .join(""),
        ),
      );
      continue;
    }
    const corridas = bloque.lineas.flatMap((linea, i) =>
      linea.map(
        (segmento, j) =>
          new TextRun({
            text: segmento.texto,
            bold: segmento.negrita,
            font: FUENTE,
            break: i > 0 && j === 0 ? 1 : undefined,
          }),
      ),
    );
    hijos.push(parrafo(corridas, { alineacion: AlignmentType.JUSTIFIED, despues: 200 }));
  }

  hijos.push(
    parrafo(DECLARACION_INFORME, {
      antes: 240,
      alineacion: AlignmentType.JUSTIFIED,
      seguir: true,
    }),
    parrafo("Atentamente,", { antes: 240, seguir: true }),
    parrafo("", { antes: 480, despues: 0, seguir: true }),
    parrafo("______________________________", { despues: 0, seguir: true }),
    parrafo(datos.nombre.trim(), { negrita: true, despues: 0, seguir: true }),
    parrafo(`C.C. ${datos.documento.trim()}`),
  );

  return empaquetar(TITULO_INFORME, [seccion(false, hijos)]);
}
