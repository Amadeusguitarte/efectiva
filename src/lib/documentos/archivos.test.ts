import { describe, expect, it } from "vitest";

import { INFO_DOCUMENTO, TIPOS_DOCUMENTO } from "./catalogo";
import {
  formatearTamano,
  nombreArchivoSeguro,
  rutaArchivoDocumento,
  TAMANO_MAXIMO_ARCHIVO,
  tipoDeArchivo,
  validarArchivo,
} from "./archivos";
import { ordenarParaCliente, resumirDocumentos } from "./estados";

describe("tipoDeArchivo", () => {
  it("acepta PDF e imágenes y normaliza image/jpg", () => {
    expect(tipoDeArchivo("a.pdf", "application/pdf")).toBe("application/pdf");
    expect(tipoDeArchivo("a.jpg", "image/jpg")).toBe("image/jpeg");
  });

  it("deduce las fotos HEIC del iPhone por la extensión cuando el navegador no da el tipo", () => {
    expect(tipoDeArchivo("IMG_0001.HEIC", "")).toBe("image/heic");
    expect(tipoDeArchivo("foto.heif", "application/octet-stream")).toBe("image/heif");
  });

  it("rechaza otros tipos aunque la extensión parezca válida", () => {
    expect(tipoDeArchivo("a.pdf", "application/zip")).toBeNull();
    expect(tipoDeArchivo("documento.docx", "")).toBeNull();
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
    expect(!pesado.ok && pesado.mensaje).toContain("máximo es 15 MB");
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
        { estado: "pendiente" },
        { estado: "rechazado" },
      ]),
    ).toEqual({
      total: 5,
      aprobados: 2,
      enRevision: 1,
      pendientes: 1,
      rechazados: 1,
      porCargar: 2,
      progreso: 0.4,
    });
    expect(resumirDocumentos([]).progreso).toBe(0);
  });

  it("muestra primero lo que el cliente debe hacer", () => {
    const orden = ordenarParaCliente([
      { estado: "aprobado" as const, orden: 1 },
      { estado: "pendiente" as const, orden: 3 },
      { estado: "rechazado" as const, orden: 9 },
      { estado: "pendiente" as const, orden: 2 },
      { estado: "cargado" as const, orden: 0 },
    ]).map((d) => `${d.estado}-${d.orden}`);
    expect(orden).toEqual(["rechazado-9", "pendiente-2", "pendiente-3", "cargado-0", "aprobado-1"]);
  });
});

describe("catálogo", () => {
  it("cada tipo tiene nombre, propósito y pasos, y los enlaces son oficiales con https", () => {
    for (const tipo of TIPOS_DOCUMENTO) {
      const info = INFO_DOCUMENTO[tipo];
      expect(info.nombre.length).toBeGreaterThan(3);
      expect(info.paraQue.length).toBeGreaterThan(10);
      expect(info.pasos.length).toBeGreaterThan(0);
      for (const enlace of info.enlaces) expect(enlace.url).toMatch(/^https:\/\/[a-z.]+\.gov\.co/);
    }
  });
});
