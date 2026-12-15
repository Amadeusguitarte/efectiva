import { describe, expect, it } from "vitest";

import {
  aplicarPagos,
  flujoDeCaja,
  generarCuotas,
  planDesdeHonorarios,
  programacionDelMes,
  resumenAnual,
  resumirCuenta,
  totalesControl,
  totalProgramadoPlan,
  type Cuota,
  type DatosPlan,
  type Movimiento,
} from "./calculo";

const PLAN: DatosPlan = {
  fechaIngreso: "2026-01-20",
  valorContrato: 5_835_000,
  cuotaInicial: 0,
  numeroCuotas: 6,
  valorCuota: 1_000_000,
  valorUltimaCuota: 835_000,
  primerVencimiento: "2026-01-31",
  diaPago: 31,
};

const cuota = (orden: number, vencimiento: string, valor: number): Cuota => ({
  orden,
  etiqueta: `${orden}/3`,
  vencimiento,
  valor,
  concepto: "honorarios",
  nota: null,
});

const TRES_CUOTAS = [
  cuota(1, "2026-03-05", 1_000_000),
  cuota(2, "2026-04-05", 1_000_000),
  cuota(3, "2026-05-05", 1_000_000),
];

describe("generarCuotas", () => {
  it("programa una cuota por mes con la última diferente y ajusta los meses cortos", () => {
    const cuotas = generarCuotas(PLAN);
    expect(cuotas.map((c) => [c.etiqueta, c.vencimiento, c.valor])).toEqual([
      ["1/6", "2026-01-31", 1_000_000],
      ["2/6", "2026-02-28", 1_000_000],
      ["3/6", "2026-03-31", 1_000_000],
      ["4/6", "2026-04-30", 1_000_000],
      ["5/6", "2026-05-31", 1_000_000],
      ["6/6", "2026-06-30", 835_000],
    ]);
    expect(totalProgramadoPlan(PLAN)).toBe(5_835_000);
  });

  it("agrega la cuota inicial el día de ingreso, con orden 0", () => {
    const cuotas = generarCuotas({
      ...PLAN,
      cuotaInicial: 1_500_000,
      numeroCuotas: 2,
      valorUltimaCuota: null,
      primerVencimiento: "2026-12-15",
      diaPago: 15,
    });
    expect(cuotas.map((c) => [c.orden, c.etiqueta, c.vencimiento, c.valor])).toEqual([
      [0, "Inicial", "2026-01-20", 1_500_000],
      [1, "1/2", "2026-12-15", 1_000_000],
      [2, "2/2", "2027-01-15", 1_000_000],
    ]);
  });
});

describe("planDesdeHonorarios", () => {
  it("toma los honorarios de la matriz y deja en la última cuota el redondeo", () => {
    const plan = planDesdeHonorarios(
      { valor: 5_660_000, cuotas: 3, valorCuota: 1_886_667 },
      "2026-12-15",
    );
    expect(plan).toMatchObject({
      fechaIngreso: "2026-12-15",
      valorContrato: 5_660_000,
      numeroCuotas: 3,
      valorCuota: 1_886_667,
      valorUltimaCuota: 1_886_666,
      primerVencimiento: "2027-01-15",
      diaPago: 15,
    });
    expect(totalProgramadoPlan(plan)).toBe(5_660_000);
  });

  it("sin redondeo no hay última cuota diferente", () => {
    const plan = planDesdeHonorarios(
      { valor: 5_660_000, cuotas: 10, valorCuota: 566_000 },
      "2026-01-31",
    );
    expect(plan.valorUltimaCuota).toBeNull();
    expect(plan.primerVencimiento).toBe("2026-02-28");
  });
});

describe("aplicarPagos", () => {
  it("cada pago completa primero la cuota más antigua y guarda la fecha en que se completó", () => {
    const { cuotas, saldoAFavor } = aplicarPagos(
      [...TRES_CUOTAS].reverse(),
      [
        { fecha: "2026-03-04", valor: 600_000 },
        { fecha: "2026-03-20", valor: 900_000 },
      ],
      "2026-04-10",
    );
    expect(cuotas.map((c) => [c.orden, c.abonado, c.saldo, c.estado, c.fechaPago])).toEqual([
      [1, 1_000_000, 0, "pagada", "2026-03-20"],
      [2, 500_000, 500_000, "vencida", null],
      [3, 0, 1_000_000, "pendiente", null],
    ]);
    expect(saldoAFavor).toBe(0);
  });

  it("una cuota abonada que aún no vence es parcial, y lo pagado de más queda a favor", () => {
    const parcial = aplicarPagos(
      TRES_CUOTAS,
      [{ fecha: "2026-03-01", valor: 1_200_000 }],
      "2026-03-10",
    );
    expect(parcial.cuotas[1]).toMatchObject({ estado: "parcial", abonado: 200_000 });

    const deMas = aplicarPagos(
      TRES_CUOTAS,
      [{ fecha: "2026-03-01", valor: 3_250_000 }],
      "2026-03-10",
    );
    expect(deMas.cuotas.every((c) => c.estado === "pagada")).toBe(true);
    expect(deMas.saldoAFavor).toBe(250_000);
  });
});

describe("resumirCuenta", () => {
  const base = {
    estadoPlan: "activo" as const,
    valorContrato: 3_000_000,
    cuotas: TRES_CUOTAS,
    diasAviso: 5,
  };

  it("al día: la próxima cuota vence en más de 5 días", () => {
    const { resumen } = resumirCuenta({
      ...base,
      pagos: [{ fecha: "2026-03-05", valor: 1_000_000 }],
      hoy: "2026-03-20",
    });
    expect(resumen).toMatchObject({
      estado: "al_dia",
      totalAPagar: 3_000_000,
      totalPagado: 1_000_000,
      saldo: 2_000_000,
      cuotasPagadas: 1,
      totalCuotas: 3,
      diasParaVencer: 16,
      cuotasVencidas: 0,
      diferenciaContrato: 0,
    });
    expect(resumen.proxima?.orden).toBe(2);
  });

  it("próximo a vencer: faltan 5 días o menos (incluido el mismo día)", () => {
    for (const hoy of ["2026-03-31", "2026-04-05"]) {
      const { resumen } = resumirCuenta({
        ...base,
        pagos: [{ fecha: "2026-03-05", valor: 1_000_000 }],
        hoy,
      });
      expect(resumen.estado).toBe("proximo_a_vencer");
    }
  });

  it("en mora: hay una cuota vencida sin pagar; la próxima es la vencida", () => {
    const { resumen } = resumirCuenta({ ...base, pagos: [], hoy: "2026-04-10" });
    expect(resumen).toMatchObject({
      estado: "en_mora",
      cuotasVencidas: 2,
      valorVencido: 2_000_000,
      diasParaVencer: -36,
    });
    expect(resumen.proxima?.orden).toBe(1);
  });

  it("pagado cuando el saldo llega a cero; cancelado manda sobre todo", () => {
    const pagado = resumirCuenta({
      ...base,
      pagos: [{ fecha: "2026-03-01", valor: 3_000_000 }],
      hoy: "2027-01-01",
    });
    expect(pagado.resumen).toMatchObject({ estado: "pagado", saldo: 0, proxima: null });

    const cancelado = resumirCuenta({
      ...base,
      estadoPlan: "cancelado",
      pagos: [],
      hoy: "2027-01-01",
    });
    expect(cancelado.resumen.estado).toBe("cancelado");
  });

  it("avisa cuando la programación no suma el valor del contrato", () => {
    const { resumen } = resumirCuenta({
      ...base,
      valorContrato: 3_500_000,
      pagos: [],
      hoy: "2026-01-01",
    });
    expect(resumen.diferenciaContrato).toBe(-500_000);
  });

  it("los totales del control excluyen los planes cancelados", () => {
    const activo = resumirCuenta({ ...base, pagos: [], hoy: "2026-04-10" }).resumen;
    const cancelado = resumirCuenta({
      ...base,
      estadoPlan: "cancelado",
      pagos: [],
      hoy: "2026-04-10",
    }).resumen;
    expect(totalesControl([activo, cancelado])).toEqual({
      clientesActivos: 1,
      valorContratos: 3_000_000,
      totalPagado: 0,
      saldoPendiente: 3_000_000,
      clientesEnMora: 1,
      valorVencido: 2_000_000,
      cuotasVencidas: 2,
    });
  });
});

describe("programacionDelMes", () => {
  it("lista las cuotas del mes de todos los clientes con lo recaudado y lo pendiente", () => {
    const ana = aplicarPagos(
      TRES_CUOTAS,
      [{ fecha: "2026-04-02", valor: 1_500_000 }],
      "2026-04-10",
    );
    const beto = aplicarPagos(
      [cuota(1, "2026-04-01", 2_000_000), cuota(2, "2026-05-01", 2_000_000)],
      [],
      "2026-04-10",
    );
    const mes = programacionDelMes(
      [
        { clienteId: "a", cliente: "Ana", cuotas: ana.cuotas },
        { clienteId: "b", cliente: "Beto", cuotas: beto.cuotas },
      ],
      "2026-04",
    );
    expect(mes.filas.map((f) => [f.cliente, f.vencimiento, f.estado])).toEqual([
      ["Beto", "2026-04-01", "vencida"],
      ["Ana", "2026-04-05", "vencida"],
    ]);
    expect(mes).toMatchObject({
      programado: 3_000_000,
      recaudado: 500_000,
      porCobrar: 2_500_000,
      vencido: 2_500_000,
    });
  });
});

describe("flujo de caja", () => {
  const movimientos: (Movimiento & { concepto: string })[] = [
    {
      id: "1",
      fecha: "2026-03-18",
      tipo: "ingreso",
      valor: 3_114_000,
      creadoAt: "1",
      concepto: "Cuota inicial",
    },
    { id: "2", fecha: "2026-04-08", tipo: "gasto", valor: 640_000, creadoAt: "3", concepto: "CRM" },
    {
      id: "3",
      fecha: "2026-04-01",
      tipo: "ingreso",
      valor: 14_700,
      creadoAt: "2",
      concepto: "Intereses",
    },
    {
      id: "4",
      fecha: "2026-04-08",
      tipo: "ingreso",
      valor: 2_500_000,
      creadoAt: "4",
      concepto: "Cuota",
    },
    {
      id: "5",
      fecha: "2026-05-04",
      tipo: "gasto",
      valor: 2_000_000,
      creadoAt: "5",
      concepto: "Pauta",
    },
  ];

  it("calcula el saldo acumulado y los totales del mes", () => {
    const abril = flujoDeCaja(movimientos, "2026-04");
    expect(abril.filas.map((m) => [m.id, m.saldo])).toEqual([
      ["3", 3_128_700],
      ["2", 2_488_700],
      ["4", 4_988_700],
    ]);
    expect(abril).toMatchObject({
      saldoInicial: 3_114_000,
      saldoFinal: 4_988_700,
      ingresos: 2_514_700,
      gastos: 640_000,
      utilidad: 1_874_700,
    });
  });

  it("un mes sin movimientos conserva el saldo anterior", () => {
    expect(flujoDeCaja(movimientos, "2026-06")).toMatchObject({
      filas: [],
      saldoInicial: 2_988_700,
      saldoFinal: 2_988_700,
      utilidad: 0,
    });
  });

  it("resume los doce meses del año", () => {
    const anio = resumenAnual(movimientos, 2026);
    expect(anio).toHaveLength(12);
    expect(anio[3]).toEqual({
      mes: "2026-04",
      ingresos: 2_514_700,
      gastos: 640_000,
      utilidad: 1_874_700,
    });
    expect(anio[4]?.utilidad).toBe(-2_000_000);
    expect(resumenAnual(movimientos, 2025).every((m) => m.ingresos === 0 && m.gastos === 0)).toBe(
      true,
    );
  });
});
