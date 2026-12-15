import { inflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { INFO_DOCUMENTO, TIPOS_BASE } from "./catalogo";
import { generarInformeDocx, generarPlantillaDocx } from "./docx";
import { generarInformePdf } from "./informe-pdf";
import { bloquesInforme, lugarYFechaInforme } from "./informe-texto";
import {
  PERSONA_EJEMPLO,
  PLANTILLAS,
  TIPOS_CON_PLANTILLA,
  esTipoConPlantilla,
  nombreArchivoPlantilla,
  sumarColumna,
} from "./plantillas";

/** Lee un archivo de un .zip (los .docx son zip) sin dependencias externas. */
function leerDelZip(zip: Buffer, nombre: string): string {
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const entradas = zip.readUInt16LE(fin + 10);
  let posicion = zip.readUInt32LE(fin + 16);
  for (let i = 0; i < entradas; i++) {
    const metodo = zip.readUInt16LE(posicion + 10);
    const comprimido = zip.readUInt32LE(posicion + 20);
    const largoNombre = zip.readUInt16LE(posicion + 28);
    const largoExtra = zip.readUInt16LE(posicion + 30);
    const largoComentario = zip.readUInt16LE(posicion + 32);
    const local = zip.readUInt32LE(posicion + 42);
    if (zip.toString("utf8", posicion + 46, posicion + 46 + largoNombre) === nombre) {
      const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const datos = zip.subarray(inicio, inicio + comprimido);
      return (metodo === 0 ? datos : inflateRawSync(datos)).toString("utf8");
    }
    posicion += 46 + largoNombre + largoExtra + largoComentario;
  }
  throw new Error(`El zip no tiene ${nombre}`);
}

const documentoXml = (docx: Buffer) => leerDelZip(docx, "word/document.xml");

/** Todos los textos de una plantilla, para revisar el lenguaje. */
function textos(tipo: (typeof TIPOS_CON_PLANTILLA)[number]): string[] {
  const p = PLANTILLAS[tipo];
  return [
    p.titulo,
    ...p.instrucciones,
    ...p.cierre,
    ...p.campos.flatMap((c) => [c.etiqueta, c.ejemplo]),
    ...(p.tabla ? [...p.tabla.columnas, ...p.tabla.ejemplo.flat()] : []),
    ...(p.secciones ?? []).flatMap((s) => [s.titulo, s.ayuda, s.ejemplo]),
  ];
}

describe("plantillas de los formatos", () => {
  it("hay plantilla para cada documento del catálogo que tiene formato", () => {
    const conFormato = TIPOS_BASE.filter((tipo) => INFO_DOCUMENTO[tipo].formato);
    expect([...TIPOS_CON_PLANTILLA].sort()).toEqual([...conFormato].sort());
    for (const tipo of TIPOS_CON_PLANTILLA) expect(PLANTILLAS[tipo].tipo).toBe(tipo);
  });

  it("reconoce los tipos con plantilla", () => {
    expect(esTipoConPlantilla("relacion_bienes")).toBe(true);
    expect(esTipoConPlantilla("cedula")).toBe(false);
    expect(esTipoConPlantilla(undefined)).toBe(false);
  });

  it("los ejemplos tienen una celda por columna y el total apunta a una columna real", () => {
    for (const tipo of TIPOS_CON_PLANTILLA) {
      const tabla = PLANTILLAS[tipo].tabla;
      if (!tabla) continue;
      expect(tabla.ejemplo.length).toBeGreaterThan(0);
      for (const fila of tabla.ejemplo) expect(fila).toHaveLength(tabla.columnas.length);
      if (tabla.total) expect(tabla.total.columna).toBeLessThan(tabla.columnas.length);
    }
  });

  it("los formatos piden las columnas acordadas", () => {
    expect(PLANTILLAS.relacion_bienes.tabla?.columnas).toEqual([
      "Tipo de bien",
      "Descripción e identificación",
      "Ubicación",
      "Valor aproximado",
      "¿Tiene hipoteca, prenda o embargo?",
      "Observaciones",
    ]);
    expect(PLANTILLAS.procesos_judiciales.tabla?.columnas).toEqual([
      "Tipo de proceso",
      "Juzgado",
      "Número de radicado",
      "Demandante",
      "Demandado",
      "Estado actual",
    ]);
    expect(PLANTILLAS.gastos_familiares.tabla?.columnas).toEqual(["Concepto", "Valor mensual"]);
  });

  it("el ejemplo de gastos sigue los conceptos del formato y suma bien", () => {
    const tabla = PLANTILLAS.gastos_familiares.tabla!;
    expect(tabla.filasFijas).toHaveLength(tabla.ejemplo.length);
    tabla.ejemplo.forEach((fila, i) => {
      expect(fila[0]!.startsWith(tabla.filasFijas![i]!)).toBe(true);
    });
    expect(sumarColumna(tabla.ejemplo, 1)).toBe(3_370_000);
  });

  it("los radicados del ejemplo tienen 23 números", () => {
    for (const fila of PLANTILLAS.procesos_judiciales.tabla!.ejemplo) {
      expect(fila[2]).toMatch(/^\d{23}$/);
    }
  });

  it("el informe tiene secciones con preguntas y ejemplo, y cierra con la declaración", () => {
    const informe = PLANTILLAS.informe_causas;
    expect(informe.secciones?.length).toBeGreaterThanOrEqual(3);
    for (const seccion of informe.secciones ?? []) {
      expect(seccion.ayuda).toContain("?");
      expect(seccion.ejemplo.length).toBeGreaterThan(40);
    }
    expect(informe.cierre.join(" ")).toMatch(/verdadera/);
  });

  it("no cita normas y no usa datos de personas reales", () => {
    for (const tipo of TIPOS_CON_PLANTILLA) {
      for (const texto of textos(tipo))
        expect(texto).not.toMatch(/\bart(?:[íi]culo|\.)\s*\d|\bley\s+\d/i);
    }
    expect(PERSONA_EJEMPLO.documento).toBe("12.345.678");
  });

  it("nombra los archivos para descargar", () => {
    expect(nombreArchivoPlantilla("relacion_bienes", false)).toBe(
      "Formato - Relación de bienes del deudor.docx",
    );
    expect(nombreArchivoPlantilla("gastos_familiares", true, "pdf")).toBe(
      "Ejemplo - Relación de gastos familiares mensuales.pdf",
    );
  });
});

describe("formatos en Word", () => {
  it.each(TIPOS_CON_PLANTILLA)("genera el formato en blanco de %s", async (tipo) => {
    const docx = await generarPlantillaDocx(tipo, { ejemplo: false });
    expect(docx.subarray(0, 2).toString("latin1")).toBe("PK");
    const xml = documentoXml(docx);
    expect(xml).toContain(PLANTILLAS[tipo].titulo.toUpperCase());
    expect(xml).toContain("Cómo llenarlo");
    expect(xml).not.toContain(PERSONA_EJEMPLO.nombre);
  });

  it.each(TIPOS_CON_PLANTILLA)("genera el ejemplo diligenciado de %s", async (tipo) => {
    const xml = documentoXml(await generarPlantillaDocx(tipo, { ejemplo: true }));
    expect(xml).toContain("EJEMPLO.");
    expect(xml).toContain(PERSONA_EJEMPLO.nombre);
    const tabla = PLANTILLAS[tipo].tabla;
    if (tabla) expect(xml).toContain(tabla.ejemplo[0]![1]!);
  });

  it("pone en hoja horizontal las tablas de seis columnas", async () => {
    const bienes = documentoXml(await generarPlantillaDocx("relacion_bienes", { ejemplo: false }));
    const gastos = documentoXml(
      await generarPlantillaDocx("gastos_familiares", { ejemplo: false }),
    );
    expect(bienes).toContain('w:orient="landscape"');
    expect(gastos).not.toContain('w:orient="landscape"');
  });

  it("los gastos traen los conceptos escritos y el total en el ejemplo", async () => {
    const formato = documentoXml(
      await generarPlantillaDocx("gastos_familiares", { ejemplo: false }),
    );
    expect(formato).toContain("Arriendo o cuota de vivienda");
    expect(formato).toContain("Total de gastos mensuales");
    const ejemplo = documentoXml(
      await generarPlantillaDocx("gastos_familiares", { ejemplo: true }),
    );
    expect(ejemplo).toContain("$3.370.000");
  });
});

const INFORME = {
  nombre: "María Pérez Gómez",
  documento: "12.345.678",
  ciudad: "Bogotá",
  fecha: "2026-12-15",
  texto:
    "## Antecedentes\n\nTrabajé doce años como auxiliar administrativa.\nGanaba **$2.300.000** al mes.\n\n- Perdí el empleo en 2024.\n- Mi mamá se enfermó.",
};

describe("informe de causas", () => {
  it("ubica la fecha en Colombia aunque llegue sin hora", () => {
    expect(lugarYFechaInforme({ ciudad: "Bogotá", fecha: "2026-12-15" })).toBe(
      "Bogotá, 15 de diciembre de 2026",
    );
    expect(lugarYFechaInforme({ ciudad: " ", fecha: "2026-01-01" })).toBe("1 de enero de 2026");
  });

  it("convierte el texto en títulos, párrafos, negritas y viñetas", () => {
    const bloques = bloquesInforme(INFORME.texto);
    expect(bloques).toHaveLength(3);
    expect(bloques[0]).toEqual({
      titulo: true,
      lineas: [[{ texto: "Antecedentes", negrita: false }]],
    });
    expect(bloques[1]!.titulo).toBe(false);
    expect(bloques[1]!.lineas[1]).toEqual([
      { texto: "Ganaba ", negrita: false },
      { texto: "$2.300.000", negrita: true },
      { texto: " al mes.", negrita: false },
    ]);
    expect(bloques[2]!.lineas.map((l) => l[0]!.texto)).toEqual([
      "• Perdí el empleo en 2024.",
      "• Mi mamá se enfermó.",
    ]);
    expect(bloquesInforme("**Lo que pasó**")[0]!.titulo).toBe(true);
    expect(bloquesInforme("\n\n  \n")).toEqual([]);
  });

  it("genera el Word con la introducción, el texto, la declaración y la firma", async () => {
    const docx = await generarInformeDocx(INFORME);
    expect(docx.subarray(0, 2).toString("latin1")).toBe("PK");
    const xml = documentoXml(docx);
    expect(xml).toContain("INFORME DE CAUSAS DE LA CESACIÓN DE PAGOS");
    expect(xml).toContain("Bogotá, 15 de diciembre de 2026");
    expect(xml).toContain("Yo, María Pérez Gómez, con cédula de ciudadanía No. 12.345.678");
    expect(xml).toContain("$2.300.000");
    expect(xml).toContain("Declaro que la información de este informe es verdadera");
    expect(xml).toContain("C.C. 12.345.678");
    expect(xml).not.toContain("**");
  });

  it("genera el PDF", async () => {
    const pdf = await generarInformePdf(INFORME);
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(10_000);
  });
});
