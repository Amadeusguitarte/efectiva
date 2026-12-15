import { describe, expect, it } from "vitest";

import {
  claveRequisito,
  clasificarOcupacion,
  documentosDesdeMatriz,
  planSincronizacion,
  type MatrizParaDocumentos,
  type RequisitoExistente,
} from "./requisitos";

const MATRIZ_VACIA: MatrizParaDocumentos = {
  ocupacion: null,
  bienes: null,
  observacionesJuridicas: null,
  situacionUrgencia: null,
  obligaciones: [],
};

const tipos = (matriz: Partial<MatrizParaDocumentos>) =>
  documentosDesdeMatriz({ ...MATRIZ_VACIA, ...matriz }).map((d) => d.tipo);

describe("clasificarOcupacion", () => {
  it.each([
    ["Empleada de una empresa de aseo", "empleado"],
    ["Trabaja en Almacenes Éxito como cajero", "empleado"],
    ["Docente del distrito", "empleado"],
    ["Pensionado de Colpensiones", "pensionado"],
    ["Contratista para una empresa de energía", "independiente"],
    ["Comerciante, tiene un negocio propio", "independiente"],
    ["Desempleado desde marzo", "sin_ingresos"],
    ["Ama de casa", "sin_ingresos"],
    ["", "general"],
    [null, "general"],
    ["Músico", "general"],
  ])("«%s» → %s", (ocupacion, esperado) => {
    expect(clasificarOcupacion(ocupacion)).toBe(esperado);
  });
});

describe("documentosDesdeMatriz", () => {
  it("siempre pide cédula, REDAM y soportes de ingresos", () => {
    expect(tipos({})).toEqual(["cedula", "redam", "soportes_ingresos"]);
  });

  it("ajusta el soporte de ingresos a la ocupación", () => {
    const [, , ingresos] = documentosDesdeMatriz({ ...MATRIZ_VACIA, ocupacion: "Pensionada" });
    expect(ingresos).toMatchObject({
      tipo: "soportes_ingresos",
      nombre: "Desprendibles de pago de tu pensión",
    });
    expect(ingresos!.instrucciones).toContain("fondo de pensiones");

    const [, , general] = documentosDesdeMatriz(MATRIZ_VACIA);
    expect(general!.instrucciones).toBeNull();
  });

  it("pide un certificado por acreedor, sin repetir el mismo acreedor", () => {
    const lista = documentosDesdeMatriz({
      ...MATRIZ_VACIA,
      obligaciones: [
        { acreedor: "Banco Uno" },
        { acreedor: "Tienda Dos" },
        { acreedor: "  banco uno " },
        { acreedor: "" },
      ],
    });
    const certificados = lista.filter((d) => d.tipo === "certificado_deuda");
    expect(certificados.map((d) => d.referencia)).toEqual(["Banco Uno", "Tienda Dos"]);
    expect(certificados[0]!.nombre).toBe("Certificado de deuda o extracto: Banco Uno");
    expect(new Set(lista.map((d) => d.orden)).size).toBe(lista.length);
  });

  it("detecta inmuebles y vehículos en los bienes, sin contar los negados", () => {
    expect(tipos({ bienes: "Apartamento hipotecado con patrimonio de familia" })).toContain(
      "certificado_tradicion",
    );
    expect(tipos({ bienes: "Una moto y una casa en el pueblo" })).toEqual(
      expect.arrayContaining(["certificado_tradicion", "certificado_vehiculo"]),
    );
    const sinBienes = tipos({ bienes: "No tiene casa ni carro" });
    expect(sinBienes).not.toContain("certificado_tradicion");
    expect(sinBienes).not.toContain("certificado_vehiculo");
    const mixto = tipos({ bienes: "Casa propia; no tiene carro" });
    expect(mixto).toContain("certificado_tradicion");
    expect(mixto).not.toContain("certificado_vehiculo");
  });

  it("deduce bienes de las obligaciones con garantía", () => {
    expect(tipos({ obligaciones: [{ acreedor: "Banco", tipoGarantia: "hipoteca" }] })).toContain(
      "certificado_tradicion",
    );
    expect(
      tipos({
        obligaciones: [
          {
            acreedor: "Financiera",
            concepto: "Crédito de vehículo",
            tipoGarantia: "garantia_mobiliaria",
          },
        ],
      }),
    ).toContain("certificado_vehiculo");
  });

  it("pide documentos de procesos cuando la ficha menciona embargos o cobros jurídicos", () => {
    expect(tipos({ observacionesJuridicas: "Tiene un embargo sobre el salario" })).toContain(
      "procesos_judiciales",
    );
    expect(
      tipos({ situacionUrgencia: "La obligación se encuentra en proceso jurídico" }),
    ).toContain("procesos_judiciales");
    expect(tipos({ observacionesJuridicas: "Quiere conservar su vivienda" })).not.toContain(
      "procesos_judiciales",
    );
  });
});

describe("planSincronizacion", () => {
  const existente = (parcial: Partial<RequisitoExistente>): RequisitoExistente => ({
    id: "x",
    tipo: "cedula",
    referencia: null,
    origen: "automatico",
    estado: "pendiente",
    archivos: 0,
    ...parcial,
  });

  it("solo agrega lo que falta, aunque el equipo lo haya pedido a mano", () => {
    const sugeridos = documentosDesdeMatriz({
      ...MATRIZ_VACIA,
      obligaciones: [{ acreedor: "Banco Uno" }],
    });
    const plan = planSincronizacion(
      [
        existente({ id: "1", tipo: "cedula" }),
        existente({
          id: "2",
          tipo: "certificado_deuda",
          referencia: "BANCO UNO",
          origen: "equipo",
        }),
      ],
      sugeridos,
    );
    expect(plan.insertar.map((r) => r.tipo)).toEqual(["redam", "soportes_ingresos"]);
    expect(plan.quitar).toEqual([]);
  });

  it("quita lo automático que ya no aplica solo si nadie lo ha tocado", () => {
    const plan = planSincronizacion(
      [
        existente({ id: "a", tipo: "certificado_deuda", referencia: "Viejo" }),
        existente({ id: "b", tipo: "certificado_deuda", referencia: "Con archivo", archivos: 1 }),
        existente({
          id: "c",
          tipo: "certificado_deuda",
          referencia: "Aprobado",
          estado: "aprobado",
        }),
        existente({ id: "d", tipo: "otro", referencia: "Del equipo", origen: "equipo" }),
      ],
      documentosDesdeMatriz(MATRIZ_VACIA),
    );
    expect(plan.quitar).toEqual(["a"]);
  });

  it("compara referencias sin importar mayúsculas ni tildes", () => {
    expect(claveRequisito("certificado_deuda", "Banco Bogotá")).toBe(
      claveRequisito("certificado_deuda", "  BANCO  BOGOTA "),
    );
    expect(claveRequisito("cedula", null)).toBe(claveRequisito("cedula", ""));
  });
});
