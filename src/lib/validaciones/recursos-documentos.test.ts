import { describe, expect, it } from "vitest";

import {
  confirmacionRecursoSchema,
  guiaRecursoSchema,
  restablecerRecursoSchema,
  subidaRecursoSchema,
} from "./recursos-documentos";

const UUID = "0b8f2c1e-3d4a-4f5b-9c6d-7e8f9a0b1c2d";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("guiaRecursoSchema", () => {
  it("separa la guía en pasos y limpia líneas vacías", () => {
    const datos = guiaRecursoSchema.parse({
      tipo: "redam",
      enlace: " https://carpetaciudadana.and.gov.co/inicio-de-sesion ",
      guia: "Pulsa «Ir al sitio».\r\n\r\n  Regístrate con tu cédula.  \n",
    });
    expect(datos).toEqual({
      tipo: "redam",
      enlace: "https://carpetaciudadana.and.gov.co/inicio-de-sesion",
      guia: ["Pulsa «Ir al sitio».", "Regístrate con tu cédula."],
    });
  });

  it("vacío significa volver al texto de la aplicación", () => {
    expect(guiaRecursoSchema.parse({ tipo: "datacredito", enlace: "", guia: " \n " })).toEqual({
      tipo: "datacredito",
      enlace: null,
      guia: null,
    });
  });

  it("solo acepta enlaces https completos", () => {
    for (const enlace of ["http://midatacredito.com", "midatacredito.com", "javascript:alert(1)"]) {
      const resultado = guiaRecursoSchema.safeParse({ tipo: "datacredito", enlace, guia: "" });
      expect(resultado.success, enlace).toBe(false);
    }
  });

  it("limita la cantidad y el largo de los pasos", () => {
    const muchos = Array.from({ length: 16 }, (_, i) => `Paso ${i + 1}`).join("\n");
    expect(guiaRecursoSchema.safeParse({ tipo: "redam", enlace: "", guia: muchos }).success).toBe(
      false,
    );
    const largo = "a".repeat(301);
    expect(guiaRecursoSchema.safeParse({ tipo: "redam", enlace: "", guia: largo }).success).toBe(
      false,
    );
  });

  it("rechaza documentos que no tienen formatos ni guías", () => {
    expect(guiaRecursoSchema.safeParse({ tipo: "cedula", enlace: "", guia: "" }).success).toBe(
      false,
    );
  });
});

describe("subidaRecursoSchema", () => {
  const base = {
    tipo: "relacion_bienes",
    clase: "formato",
    nombre: "Formato bienes.pdf",
    tipoMime: "application/pdf",
    tamano: 120_000,
  };

  it("acepta PDF, Word, Excel e imágenes", () => {
    expect(subidaRecursoSchema.parse(base).tipoMime).toBe("application/pdf");
    expect(subidaRecursoSchema.parse({ ...base, nombre: "f.docx", tipoMime: "" }).tipoMime).toBe(
      DOCX,
    );
    expect(subidaRecursoSchema.safeParse({ ...base, nombre: "f.xlsx", tipoMime: "" }).success).toBe(
      true,
    );
  });

  it("rechaza otros tipos, archivos vacíos y de más de 10 MB", () => {
    for (const cambios of [
      { nombre: "x.exe", tipoMime: "application/x-msdownload" },
      { tamano: 0 },
      { tamano: 10 * 1024 * 1024 + 1 },
    ]) {
      expect(subidaRecursoSchema.safeParse({ ...base, ...cambios }).success).toBe(false);
    }
  });

  it("solo permite el formato o el ejemplo que el documento tiene", () => {
    expect(
      subidaRecursoSchema.safeParse({ ...base, tipo: "redam", clase: "ejemplo" }).success,
    ).toBe(false);
    expect(subidaRecursoSchema.safeParse({ ...base, tipo: "datacredito" }).success).toBe(false);
    expect(subidaRecursoSchema.safeParse({ ...base, clase: "otra" }).success).toBe(false);
  });
});

describe("confirmacionRecursoSchema y restablecerRecursoSchema", () => {
  it("solo confirma rutas decididas por el servidor para ese documento", () => {
    const ruta = `relacion_bienes/ejemplo-${UUID}.docx`;
    const base = { tipo: "relacion_bienes", clase: "ejemplo", ruta, nombre: "Ejemplo.docx" };
    expect(confirmacionRecursoSchema.safeParse(base).success).toBe(true);
    expect(
      confirmacionRecursoSchema.safeParse({
        ...base,
        ruta: `gastos_familiares/ejemplo-${UUID}.docx`,
      }).success,
    ).toBe(false);
    expect(
      confirmacionRecursoSchema.safeParse({
        ...base,
        ruta: `../relacion_bienes/ejemplo-${UUID}.docx`,
      }).success,
    ).toBe(false);
  });

  it("restablece solo lo que el documento tiene", () => {
    expect(
      restablecerRecursoSchema.safeParse({ tipo: "gastos_familiares", clase: "ejemplo" }).success,
    ).toBe(true);
    expect(restablecerRecursoSchema.safeParse({ tipo: "redam", clase: "ejemplo" }).success).toBe(
      false,
    );
  });
});
