import { describe, expect, it } from "vitest";

import {
  leerValorEnPesos,
  respuestasAlimentosSchema,
  respuestasSociedadSchema,
} from "@/lib/validaciones/documentos";

import { describirRespuestas, leerRespuestas } from "./respuestas";

describe("respuestas de los documentos con preguntas", () => {
  it("lee el valor en pesos como lo escriba el cliente", () => {
    expect(leerValorEnPesos("450.000")).toBe(450000);
    expect(leerValorEnPesos("$ 1 200 000")).toBe(1200000);
    expect(leerValorEnPesos("")).toBeNull();
    expect(leerValorEnPesos(300000)).toBe(300000);
  });

  it("valida sí/no y la lista de obligaciones alimentarias", () => {
    expect(respuestasSociedadSchema.parse({ actual: "si", anterior: "no" })).toEqual({
      actual: true,
      anterior: false,
    });
    expect(respuestasSociedadSchema.safeParse({ actual: "", anterior: "no" }).success).toBe(false);

    expect(respuestasAlimentosSchema.parse({ tiene: false })).toEqual({ tiene: false });
    const sinLista = respuestasAlimentosSchema.safeParse({ tiene: true, obligaciones: [] });
    expect(sinLista.success).toBe(false);
    expect(
      respuestasAlimentosSchema.parse({
        tiene: true,
        obligaciones: [{ beneficiario: "Sofía", relacion: "Hija", valor_mensual: "450.000" }],
      }),
    ).toEqual({
      tiene: true,
      obligaciones: [
        { beneficiario: "Sofía", relacion: "Hija", valor_mensual: 450000, observaciones: "" },
      ],
    });
  });

  it("lee y describe lo guardado", () => {
    const alimentos = leerRespuestas("obligaciones_alimentarias", {
      tiene: true,
      obligaciones: [
        { beneficiario: "Sofía", relacion: "Hija", valor_mensual: 450000, observaciones: "" },
      ],
    });
    expect(alimentos && describirRespuestas(alimentos)).toEqual(["Sofía (Hija): $450.000 al mes"]);
    const procesos = leerRespuestas("procesos_judiciales", { tiene: false });
    expect(procesos && describirRespuestas(procesos)).toEqual(["No tiene procesos judiciales."]);
    expect(leerRespuestas("cedula", { tiene: true })).toBeNull();
    expect(leerRespuestas("sociedad_conyugal", null)).toBeNull();
  });
});
