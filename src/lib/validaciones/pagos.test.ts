import { describe, expect, it } from "vitest";

import {
  ajustesPagosSchema,
  cuotasSchema,
  esRutaSoporteValida,
  movimientoSchema,
  nombreArchivoSeguro,
  pagoSchema,
  planSchema,
} from "./pagos";

const planBase = {
  fecha_ingreso: "2026-03-10",
  valor_contrato: "$ 4.200.000",
  cuota_inicial: "",
  numero_cuotas: "12",
  valor_cuota: "350.000",
  valor_ultima_cuota: "",
  primer_vencimiento: "2026-04-10",
  dia_pago: "10",
  estado: "activo",
  notas: "  ",
};

describe("planSchema", () => {
  it("convierte los importes escritos con separadores", () => {
    const plan = planSchema.parse(planBase);
    expect(plan).toMatchObject({
      valor_contrato: 4_200_000,
      cuota_inicial: 0,
      numero_cuotas: 12,
      valor_cuota: 350_000,
      valor_ultima_cuota: null,
      dia_pago: 10,
      notas: null,
      regenerar: false,
    });
  });

  it("lee la casilla de regenerar cuotas", () => {
    expect(planSchema.parse({ ...planBase, regenerar: "on" }).regenerar).toBe(true);
  });

  it("exige valores obligatorios y rangos", () => {
    const resultado = planSchema.safeParse({
      ...planBase,
      valor_cuota: "0",
      numero_cuotas: "0",
      dia_pago: "32",
      fecha_ingreso: "2026-02-30",
    });
    expect(resultado.success).toBe(false);
    const campos = resultado.error?.issues.map((issue) => issue.path[0]);
    expect(campos).toEqual(
      expect.arrayContaining(["valor_cuota", "numero_cuotas", "dia_pago", "fecha_ingreso"]),
    );
  });

  it("no deja que la primera cuota venza antes del ingreso", () => {
    const resultado = planSchema.safeParse({ ...planBase, primer_vencimiento: "2026-03-01" });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.path).toEqual(["primer_vencimiento"]);
  });
});

describe("cuotasSchema", () => {
  const cuota = {
    orden: 1,
    etiqueta: "1/2",
    vencimiento: "2026-04-10",
    valor: 100_000,
    concepto: "honorarios",
    nota: "",
  };

  it("acepta una programación válida y limpia las notas vacías", () => {
    const cuotas = cuotasSchema.parse([cuota, { ...cuota, orden: 2, etiqueta: "2/2" }]);
    expect(cuotas[0]?.nota).toBeNull();
  });

  it("rechaza órdenes repetidos, valores en cero y listas vacías", () => {
    expect(cuotasSchema.safeParse([]).success).toBe(false);
    const repetidas = cuotasSchema.safeParse([cuota, cuota]);
    expect(repetidas.error?.issues[0]?.path).toEqual([1, "orden"]);
    expect(cuotasSchema.safeParse([{ ...cuota, valor: 0 }]).success).toBe(false);
  });
});

describe("pagoSchema", () => {
  it("valida el pago y deja el soporte como opcional", () => {
    const pago = pagoSchema.parse({
      fecha: "2026-04-11",
      valor: "350.000",
      medio: "nequi",
      referencia: "",
    });
    expect(pago).toMatchObject({ valor: 350_000, medio: "nequi", soporte_ruta: null });
  });

  it("rechaza medios desconocidos y valores vacíos", () => {
    const resultado = pagoSchema.safeParse({ fecha: "2026-04-11", valor: "", medio: "cheque" });
    expect(resultado.error?.issues.map((issue) => issue.path[0]).sort()).toEqual([
      "medio",
      "valor",
    ]);
  });
});

describe("movimientoSchema", () => {
  it("usa la categoría «Otro» si no se elige ninguna", () => {
    const movimiento = movimientoSchema.parse({
      fecha: "2026-04-01",
      tipo: "gasto",
      concepto: "Licencia de software",
      categoria: "",
      valor: "89.900",
    });
    expect(movimiento).toMatchObject({ categoria: "Otro", valor: 89_900, nota: null });
  });
});

describe("ajustesPagosSchema", () => {
  it("valida los días de aviso", () => {
    expect(ajustesPagosSchema.parse({ medios_pago: "", dias_aviso: "5" })).toEqual({
      medios_pago: null,
      dias_aviso: 5,
    });
    expect(ajustesPagosSchema.safeParse({ dias_aviso: "61" }).success).toBe(false);
  });
});

describe("soportes", () => {
  it("solo acepta rutas generadas por el servidor dentro de su carpeta", () => {
    const cliente = "6f1c2b9e-0000-4000-8000-000000000001";
    expect(esRutaSoporteValida(`${cliente}/1765843200000-a1b2c3d4.pdf`, cliente)).toBe(true);
    expect(esRutaSoporteValida(`caja/1765843200000-a1b2c3d4.png`, "caja")).toBe(true);
    expect(esRutaSoporteValida(`otro/1765843200000-a1b2c3d4.pdf`, cliente)).toBe(false);
    expect(esRutaSoporteValida(`${cliente}/../caja/x.pdf`, cliente)).toBe(false);
    expect(esRutaSoporteValida(`${cliente}/1765843200000-a1b2c3d4.exe`, cliente)).toBe(false);
  });

  it("limpia el nombre original del archivo", () => {
    expect(nombreArchivoSeguro("C:\\fotos\\recibo\u0007.jpg")).toBe("recibo.jpg");
    expect(nombreArchivoSeguro("")).toBe("soporte");
  });
});
