import { describe, expect, it } from "vitest";

import { entregaPropuestaSchema, redaccionSchema } from "./redaccion";

const base = {
  tratamiento: "senora",
  situacion_economica: "  Texto.  ",
  analisis_acreencias: "",
  situacion_legal: "",
  recomendacion: "   ",
  honorarios: "Otro.",
};

describe("redaccionSchema", () => {
  it("recorta los textos y convierte los vacíos en null", () => {
    expect(redaccionSchema.parse(base)).toEqual({
      tratamiento: "senora",
      situacion_economica: "Texto.",
      analisis_acreencias: null,
      situacion_legal: null,
      recomendacion: null,
      honorarios: "Otro.",
    });
  });

  it("rechaza tratamientos desconocidos y textos demasiado largos", () => {
    expect(redaccionSchema.safeParse({ ...base, tratamiento: "doctor" }).success).toBe(false);
    const largo = redaccionSchema.safeParse({ ...base, honorarios: "a".repeat(8001) });
    expect(largo.success).toBe(false);
    expect(largo.error?.issues[0]?.path).toEqual(["honorarios"]);
  });
});

describe("entregaPropuestaSchema", () => {
  it("deja el mensaje en null si está vacío y limita su longitud", () => {
    expect(entregaPropuestaSchema.parse({ mensaje_cliente: "   " })).toEqual({
      mensaje_cliente: null,
    });
    expect(entregaPropuestaSchema.parse({ mensaje_cliente: " Lista. " }).mensaje_cliente).toBe(
      "Lista.",
    );
    expect(entregaPropuestaSchema.safeParse({ mensaje_cliente: "a".repeat(1001) }).success).toBe(
      false,
    );
  });
});
