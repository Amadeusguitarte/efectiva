import { describe, expect, it } from "vitest";

import { INFO_DOCUMENTO, TIPOS_BASE, TIPOS_CON_RECURSOS, TIPOS_DOCUMENTO } from "./catalogo";
import {
  formatearTamano,
  nombreArchivoSeguro,
  rutaArchivoDocumento,
  TAMANO_MAXIMO_ARCHIVO,
  tipoDeArchivo,
  validarArchivo,
} from "./archivos";
import { esperaRevision, requiereAccionDelCliente, resumirDocumentos } from "./estados";

describe("tipoDeArchivo", () => {
  it("acepta PDF e imágenes y normaliza image/jpg", () => {
    expect(tipoDeArchivo("a.pdf", "application/pdf")).toBe("application/pdf");
    expect(tipoDeArchivo("a.jpg", "image/jpg")).toBe("image/jpeg");
  });

  it("deduce las fotos HEIC del iPhone por la extensión cuando el navegador no da el tipo", () => {
    expect(tipoDeArchivo("IMG_0001.HEIC", "")).toBe("image/heic");
    expect(tipoDeArchivo("foto.heif", "application/octet-stream")).toBe("image/heif");
  });

  it("acepta Word y Excel, también cuando el navegador no da el tipo", () => {
    expect(tipoDeArchivo("bienes.xlsx", "")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(tipoDeArchivo("informe.docx", "application/octet-stream")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(tipoDeArchivo("viejo.doc", "application/msword")).toBe("application/msword");
  });

  it("rechaza otros tipos aunque la extensión parezca válida", () => {
    expect(tipoDeArchivo("a.pdf", "application/zip")).toBeNull();
    expect(tipoDeArchivo("programa.exe", "")).toBeNull();
  });
});

describe("validarArchivo", () => {
  it("valida tipo y tamaño con mensajes claros", () => {
    expect(validarArchivo({ nombre: "a.pdf", tipo: "application/pdf", tamano: 1000 })).toEqual({
      ok: true,
      tipo: "application/pdf",
    });
    const pesado = validarArchivo({
      nombre: "grande.pdf",
      tipo: "application/pdf",
      tamano: TAMANO_MAXIMO_ARCHIVO + 1,
    });
    expect(pesado).toMatchObject({ ok: false });
    expect(!pesado.ok && pesado.mensaje).toContain("máximo es 10 MB");
    expect(validarArchivo({ nombre: "a.txt", tipo: "text/plain", tamano: 10 })).toMatchObject({
      ok: false,
    });
    expect(validarArchivo({ nombre: "a.pdf", tipo: "application/pdf", tamano: 0 })).toMatchObject({
      ok: false,
    });
  });
});

describe("utilidades de archivos", () => {
  it("formatea tamaños", () => {
    expect(formatearTamano(500)).toBe("500 B");
    expect(formatearTamano(2048)).toBe("2 KB");
    expect(formatearTamano(3.5 * 1024 * 1024)).toBe("3,5 MB");
  });

  it("limpia los nombres de archivo", () => {
    expect(nombreArchivoSeguro("C:\\fotos\\cédula.jpg")).toBe("cédula.jpg");
    expect(nombreArchivoSeguro("../../x\u0000.pdf")).toBe("x.pdf");
    expect(nombreArchivoSeguro("")).toBe("archivo");
  });

  it("arma la ruta del bucket con la extensión del tipo", () => {
    expect(rutaArchivoDocumento("c", "d", "a", "image/jpeg")).toBe("c/d/a.jpg");
  });
});

describe("estados", () => {
  it("resume el avance", () => {
    expect(
      resumirDocumentos([
        { estado: "aprobado" },
        { estado: "aprobado" },
        { estado: "cargado" },
        { estado: "en_revision" },
        { estado: "pendiente" },
        { estado: "rechazado" },
        // Los opcionales no cuentan para la barra.
        { estado: "pendiente", obligatorio: false },
      ]),
    ).toEqual({
      total: 6,
      aprobados: 2,
      enRevision: 2,
      pendientes: 1,
      rechazados: 1,
      porCargar: 2,
      progreso: 2 / 6,
    });
    expect(resumirDocumentos([]).progreso).toBe(0);
  });

  it("distingue lo que hace el cliente de lo que revisa el equipo", () => {
    expect(requiereAccionDelCliente("pendiente")).toBe(true);
    expect(requiereAccionDelCliente("rechazado")).toBe(true);
    expect(requiereAccionDelCliente("en_revision")).toBe(false);
    expect(esperaRevision("cargado")).toBe(true);
    expect(esperaRevision("en_revision")).toBe(true);
    expect(esperaRevision("aprobado")).toBe(false);
  });
});

describe("catálogo", () => {
  it("la lista base tiene los 10 documentos del Word, en su orden", () => {
    expect(TIPOS_BASE.map((tipo) => INFO_DOCUMENTO[tipo].nombre)).toEqual([
      "Cédula de ciudadanía",
      "Informe de causas de cesación de pagos",
      "Datacrédito",
      "Relación de bienes del deudor",
      "Procesos judiciales",
      "Ingresos",
      "Sociedad conyugal",
      "Obligaciones alimentarias",
      "Certificado REDAM",
      "Gastos familiares",
    ]);
  });

  it("cada tipo explica qué es, y los sitios son oficiales con https", () => {
    const oficiales = /^https:\/\/([a-z.]+\.gov\.co|www\.midatacredito\.com)(\/|$)/;
    for (const tipo of TIPOS_DOCUMENTO) {
      const info = INFO_DOCUMENTO[tipo];
      expect(info.nombre.length).toBeGreaterThan(3);
      expect(info.descripcion.length).toBeGreaterThan(10);
      expect(info.texto.length).toBeGreaterThan(10);
      if (info.sitio) expect(info.sitio.url).toMatch(oficiales);
      if (info.sitio) expect(info.guia?.length ?? info.ayuda?.length).toBeGreaterThan(0);
      if (info.modo === "pregunta_procesos" || info.modo === "formulario_alimentos") {
        expect(info.pregunta).toMatch(/^¿.+\?$/);
      }
    }
  });

  it("los formatos, ejemplos y guías que el equipo puede cambiar son de la lista base", () => {
    expect(TIPOS_CON_RECURSOS).toEqual([
      "informe_causas",
      "datacredito",
      "relacion_bienes",
      "procesos_judiciales",
      "redam",
      "gastos_familiares",
    ]);
  });
});
