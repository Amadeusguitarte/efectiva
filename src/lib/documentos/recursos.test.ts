import { describe, expect, it } from "vitest";

import { INFO_DOCUMENTO } from "./catalogo";
import {
  clasesDisponibles,
  esRutaRecursoValida,
  recursosVisibles,
  rutaArchivoRecurso,
  tipoMimeRecurso,
  type RecursoDocumento,
} from "./recursos";

const UUID = "0b8f2c1e-3d4a-4f5b-9c6d-7e8f9a0b1c2d";

const recurso = (cambios: Partial<RecursoDocumento>): RecursoDocumento => ({
  tipo: "redam",
  enlace: null,
  guia: null,
  formatoNombre: null,
  ejemploNombre: null,
  actualizadoAt: null,
  ...cambios,
});

describe("recursos de los documentos", () => {
  it("sabe qué documentos tienen formato y ejemplo", () => {
    expect(clasesDisponibles("relacion_bienes")).toEqual(["formato", "ejemplo"]);
    expect(clasesDisponibles("informe_causas")).toEqual(["formato", "ejemplo"]);
    expect(clasesDisponibles("datacredito")).toEqual([]);
    expect(clasesDisponibles("no_existe")).toEqual([]);
  });

  it("reconoce el tipo de archivo por el navegador o por la extensión", () => {
    expect(tipoMimeRecurso("a.pdf", "application/pdf")).toBe("application/pdf");
    expect(tipoMimeRecurso("Formato.DOCX", "")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(tipoMimeRecurso("foto.jpeg", "")).toBe("image/jpeg");
    expect(tipoMimeRecurso("virus.exe", "application/x-msdownload")).toBeNull();
  });

  it("arma y valida la ruta del archivo en el bucket", () => {
    const ruta = rutaArchivoRecurso("relacion_bienes", "formato", UUID, "application/pdf");
    expect(ruta).toBe(`relacion_bienes/formato-${UUID}.pdf`);
    expect(esRutaRecursoValida(ruta, "relacion_bienes", "formato")).toBe(true);
    expect(esRutaRecursoValida(ruta, "relacion_bienes", "ejemplo")).toBe(false);
    expect(esRutaRecursoValida(ruta, "gastos_familiares", "formato")).toBe(false);
    expect(
      esRutaRecursoValida(`relacion_bienes/formato-../${UUID}.pdf`, "relacion_bienes", "formato"),
    ).toBe(false);
    expect(
      esRutaRecursoValida(`relacion_bienes/formato-${UUID}.exe`, "relacion_bienes", "formato"),
    ).toBe(false);
  });

  it("usa los borradores del catálogo cuando el equipo no ha cambiado nada", () => {
    const visibles = recursosVisibles("redam");
    expect(visibles.sitio).toEqual(INFO_DOCUMENTO.redam.sitio);
    expect(visibles.guia).toEqual(INFO_DOCUMENTO.redam.guia);
    expect(visibles.formatoUrl).toBeNull();
    expect(visibles.ejemploUrl).toBeNull();

    const bienes = recursosVisibles("relacion_bienes");
    expect(bienes.formatoUrl).toBe("/documentos/formatos/relacion_bienes/formato");
    expect(bienes.ejemploUrl).toBe("/documentos/formatos/relacion_bienes/ejemplo");
    expect(bienes.ejemploPersonalizado).toBe(false);
    expect(bienes.sitio).toBeNull();
    expect(bienes.guia).toEqual([]);
  });

  it("aplica el enlace, la guía y el ejemplo propios del equipo", () => {
    const visibles = recursosVisibles(
      "redam",
      recurso({ enlace: "https://ejemplo.gov.co/redam", guia: ["Paso uno"] }),
    );
    expect(visibles.sitio).toEqual({
      texto: INFO_DOCUMENTO.redam.sitio!.texto,
      url: "https://ejemplo.gov.co/redam",
    });
    expect(visibles.guia).toEqual(["Paso uno"]);

    const gastos = recursosVisibles(
      "gastos_familiares",
      recurso({ tipo: "gastos_familiares", enlace: "https://ejemplo.com", ejemploNombre: "e.pdf" }),
    );
    expect(gastos.sitio?.url).toBe("https://ejemplo.com");
    expect(gastos.ejemploPersonalizado).toBe(true);
  });
});
