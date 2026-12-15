import type { ConceptoCuota, EstadoPlan, TipoMovimiento } from "./catalogos";
import { diaDe, diasEntre, fechaMensual, mesDe } from "./fechas";

/**
 * Motor del módulo de pagos: replica las fórmulas del Excel «PROGRAMACIÓN PAGOS DE HONORARIOS»
 * (total a pagar, total pagado, saldo, cuota actual, próximo pago, días para vencer y estado de
 * la hoja «Control de clientes»; ingresos, gastos, utilidad y saldo acumulado del «Flujo de
 * caja»). Funciones puras: las fechas son "AAAA-MM-DD" y "hoy" llega como parámetro.
 */

/** Tolerancia para comparar pesos (las columnas son numeric(15, 2)). */
const CENTAVO = 0.005;

// ---------------------------------------------------------------------------
// Programación
// ---------------------------------------------------------------------------

export type DatosPlan = {
  fechaIngreso: string;
  valorContrato: number;
  cuotaInicial: number;
  numeroCuotas: number;
  valorCuota: number;
  /** Última cuota diferente; null = igual a las demás. */
  valorUltimaCuota: number | null;
  primerVencimiento: string;
  diaPago: number;
};

export type Cuota = {
  orden: number;
  etiqueta: string;
  vencimiento: string;
  valor: number;
  concepto: ConceptoCuota;
  nota: string | null;
};

/**
 * Cuotas del plan: la cuota inicial (si la hay) vence el día de ingreso; las demás, una por mes
 * desde el primer vencimiento, el día de pago (o el último día de los meses más cortos).
 */
export function generarCuotas(plan: DatosPlan): Cuota[] {
  const cuotas: Cuota[] = [];
  if (plan.cuotaInicial > 0) {
    cuotas.push({
      orden: 0,
      etiqueta: "Inicial",
      vencimiento: plan.fechaIngreso,
      valor: plan.cuotaInicial,
      concepto: "honorarios",
      nota: null,
    });
  }
  const total = Math.max(1, Math.trunc(plan.numeroCuotas));
  for (let numero = 1; numero <= total; numero += 1) {
    const ultima = numero === total && plan.valorUltimaCuota !== null;
    cuotas.push({
      orden: numero,
      etiqueta: `${numero}/${total}`,
      vencimiento: fechaMensual(plan.primerVencimiento, numero - 1, plan.diaPago),
      valor: ultima ? (plan.valorUltimaCuota ?? plan.valorCuota) : plan.valorCuota,
      concepto: "honorarios",
      nota: null,
    });
  }
  return cuotas;
}

/** Suma de lo que programa el plan (cuota inicial + cuotas, con la última diferente). */
export function totalProgramadoPlan(plan: DatosPlan): number {
  return generarCuotas(plan).reduce((suma, cuota) => suma + cuota.valor, 0);
}

/**
 * Valores iniciales de un plan nuevo a partir de los honorarios de la matriz: la primera cuota
 * vence un mes después de hoy y, si el valor de la cuota está redondeado, la última absorbe la
 * diferencia para que la programación sume exactamente los honorarios.
 */
export function planDesdeHonorarios(
  honorarios: { valor: number; cuotas: number; valorCuota: number },
  hoy: string,
): DatosPlan {
  const cuotas = Math.max(1, Math.trunc(honorarios.cuotas));
  const valorCuota = Math.round(honorarios.valorCuota);
  const ultima = Math.round(honorarios.valor) - valorCuota * (cuotas - 1);
  return {
    fechaIngreso: hoy,
    valorContrato: Math.round(honorarios.valor),
    cuotaInicial: 0,
    numeroCuotas: cuotas,
    valorCuota,
    valorUltimaCuota: cuotas > 1 && ultima > 0 && ultima !== valorCuota ? ultima : null,
    primerVencimiento: fechaMensual(hoy, 1, diaDe(hoy)),
    diaPago: diaDe(hoy),
  };
}

// ---------------------------------------------------------------------------
// Aplicación de pagos
// ---------------------------------------------------------------------------

export type Pago = { fecha: string; valor: number };

export type EstadoCuota = "pagada" | "parcial" | "pendiente" | "vencida";

export type CuotaAplicada = Cuota & {
  abonado: number;
  saldo: number;
  estado: EstadoCuota;
  /** Fecha del pago que la completó; null si no está pagada. */
  fechaPago: string | null;
};

const porVencimiento = <T extends { vencimiento: string; orden: number }>(a: T, b: T) =>
  a.vencimiento.localeCompare(b.vencimiento) || a.orden - b.orden;

/**
 * Aplica los pagos a las cuotas en orden de vencimiento, como se lleva en el Excel: cada pago
 * completa primero la cuota más antigua pendiente. Devuelve las cuotas en ese orden y lo pagado
 * de más (saldo a favor).
 */
export function aplicarPagos(
  cuotas: readonly Cuota[],
  pagos: readonly Pago[],
  hoy: string,
): { cuotas: CuotaAplicada[]; saldoAFavor: number } {
  const ordenadas = [...cuotas].sort(porVencimiento);
  const abonado = ordenadas.map(() => 0);
  const fechaPago: (string | null)[] = ordenadas.map(() => null);
  let indice = 0;
  let saldoAFavor = 0;

  const cronologicos = [...pagos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const pago of cronologicos) {
    let restante = pago.valor;
    while (restante > CENTAVO && indice < ordenadas.length) {
      const falta = ordenadas[indice]!.valor - abonado[indice]!;
      const aplicado = Math.min(falta, restante);
      abonado[indice] = abonado[indice]! + aplicado;
      restante -= aplicado;
      if (ordenadas[indice]!.valor - abonado[indice]! <= CENTAVO) {
        fechaPago[indice] = pago.fecha;
        indice += 1;
      }
    }
    if (restante > CENTAVO) saldoAFavor += restante;
  }

  return {
    cuotas: ordenadas.map((cuota, i) => {
      const saldo = Math.max(0, cuota.valor - abonado[i]!);
      const pagada = saldo <= CENTAVO;
      const estado: EstadoCuota = pagada
        ? "pagada"
        : cuota.vencimiento < hoy
          ? "vencida"
          : abonado[i]! > CENTAVO
            ? "parcial"
            : "pendiente";
      return {
        ...cuota,
        abonado: abonado[i]!,
        saldo: pagada ? 0 : saldo,
        estado,
        fechaPago: fechaPago[i]!,
      };
    }),
    saldoAFavor,
  };
}

// ---------------------------------------------------------------------------
// Estado de cuenta (hoja «Control de clientes»)
// ---------------------------------------------------------------------------

export type EstadoCuenta = "al_dia" | "proximo_a_vencer" | "en_mora" | "pagado" | "cancelado";

export type ResumenCuenta = {
  /** Suma de la programación (columna «Total a pagar»). */
  totalAPagar: number;
  totalPagado: number;
  saldo: number;
  saldoAFavor: number;
  /** Cuotas completas («Cuota actual» del Excel). */
  cuotasPagadas: number;
  totalCuotas: number;
  /** La cuota más antigua sin pagar (vencida o por vencer); null si no queda ninguna. */
  proxima: CuotaAplicada | null;
  /** Días hasta la próxima cuota; negativo si ya venció. */
  diasParaVencer: number | null;
  cuotasVencidas: number;
  valorVencido: number;
  estado: EstadoCuenta;
  /** Programación menos valor del contrato (0 si cuadran). */
  diferenciaContrato: number;
};

export function resumirCuenta({
  estadoPlan,
  valorContrato,
  cuotas,
  pagos,
  hoy,
  diasAviso,
}: {
  estadoPlan: EstadoPlan;
  valorContrato: number;
  cuotas: readonly Cuota[];
  pagos: readonly Pago[];
  hoy: string;
  diasAviso: number;
}): { cuotas: CuotaAplicada[]; resumen: ResumenCuenta } {
  const aplicacion = aplicarPagos(cuotas, pagos, hoy);
  const aplicadas = aplicacion.cuotas;
  const totalAPagar = aplicadas.reduce((suma, cuota) => suma + cuota.valor, 0);
  const totalPagado = pagos.reduce((suma, pago) => suma + pago.valor, 0);
  const saldo = Math.max(
    0,
    aplicadas.reduce((suma, cuota) => suma + cuota.saldo, 0),
  );
  const vencidas = aplicadas.filter((cuota) => cuota.estado === "vencida");
  const proxima = aplicadas.find((cuota) => cuota.estado !== "pagada") ?? null;
  const diasParaVencer = proxima ? diasEntre(hoy, proxima.vencimiento) : null;

  let estado: EstadoCuenta;
  if (estadoPlan === "cancelado") estado = "cancelado";
  else if (estadoPlan === "pagado" || (aplicadas.length > 0 && saldo <= CENTAVO)) {
    estado = "pagado";
  } else if (vencidas.length > 0) estado = "en_mora";
  else if (diasParaVencer !== null && diasParaVencer <= diasAviso) estado = "proximo_a_vencer";
  else estado = "al_dia";

  return {
    cuotas: aplicadas,
    resumen: {
      totalAPagar,
      totalPagado,
      saldo,
      saldoAFavor: aplicacion.saldoAFavor,
      cuotasPagadas: aplicadas.filter((cuota) => cuota.estado === "pagada").length,
      totalCuotas: aplicadas.length,
      proxima,
      diasParaVencer,
      cuotasVencidas: vencidas.length,
      valorVencido: vencidas.reduce((suma, cuota) => suma + cuota.saldo, 0),
      estado,
      diferenciaContrato: Math.round(totalAPagar - valorContrato),
    },
  };
}

export type TotalesControl = {
  /** Planes que no están cancelados (como «Clientes activos» del Excel). */
  clientesActivos: number;
  /** Suma de lo programado («Valor contratos» del Excel suma el total a pagar). */
  valorContratos: number;
  totalPagado: number;
  saldoPendiente: number;
  clientesEnMora: number;
  valorVencido: number;
  cuotasVencidas: number;
};

export function totalesControl(resumenes: readonly ResumenCuenta[]): TotalesControl {
  const vigentes = resumenes.filter((r) => r.estado !== "cancelado");
  const sumar = (campo: (r: ResumenCuenta) => number) =>
    vigentes.reduce((suma, r) => suma + campo(r), 0);
  return {
    clientesActivos: vigentes.length,
    valorContratos: sumar((r) => r.totalAPagar),
    totalPagado: sumar((r) => r.totalPagado),
    saldoPendiente: sumar((r) => r.saldo),
    clientesEnMora: vigentes.filter((r) => r.estado === "en_mora").length,
    valorVencido: sumar((r) => r.valorVencido),
    cuotasVencidas: sumar((r) => r.cuotasVencidas),
  };
}

// ---------------------------------------------------------------------------
// Programación mensual (Hoja1 del Excel)
// ---------------------------------------------------------------------------

export type FilaProgramacion = CuotaAplicada & { clienteId: string; cliente: string };

export type ProgramacionMes = {
  filas: FilaProgramacion[];
  programado: number;
  recaudado: number;
  porCobrar: number;
  vencido: number;
};

/** Cuotas que vencen en el mes ("AAAA-MM") de los planes vigentes, por fecha y cliente. */
export function programacionDelMes(
  planes: readonly { clienteId: string; cliente: string; cuotas: readonly CuotaAplicada[] }[],
  mes: string,
): ProgramacionMes {
  const filas = planes
    .flatMap((plan) =>
      plan.cuotas
        .filter((cuota) => mesDe(cuota.vencimiento) === mes)
        .map((cuota) => ({ ...cuota, clienteId: plan.clienteId, cliente: plan.cliente })),
    )
    .sort(
      (a, b) =>
        a.vencimiento.localeCompare(b.vencimiento) ||
        a.cliente.localeCompare(b.cliente, "es") ||
        a.orden - b.orden,
    );
  const sumar = (campo: (fila: FilaProgramacion) => number) =>
    filas.reduce((suma, fila) => suma + campo(fila), 0);
  return {
    filas,
    programado: sumar((fila) => fila.valor),
    recaudado: sumar((fila) => fila.abonado),
    porCobrar: sumar((fila) => fila.saldo),
    vencido: sumar((fila) => (fila.estado === "vencida" ? fila.saldo : 0)),
  };
}

// ---------------------------------------------------------------------------
// Flujo de caja
// ---------------------------------------------------------------------------

export type Movimiento = {
  id: string;
  fecha: string;
  tipo: TipoMovimiento;
  valor: number;
  /** Para ordenar los movimientos del mismo día en el orden en que se registraron. */
  creadoAt: string;
};

export type MovimientoConSaldo<M extends Movimiento> = M & { saldo: number };

const firmado = (movimiento: Movimiento) =>
  movimiento.tipo === "ingreso" ? movimiento.valor : -movimiento.valor;

const cronologico = (a: Movimiento, b: Movimiento) =>
  a.fecha.localeCompare(b.fecha) || a.creadoAt.localeCompare(b.creadoAt);

/**
 * Movimientos de un mes ("AAAA-MM") con el saldo acumulado de toda la caja, más los totales del
 * mes (ingresos, gastos y utilidad, como las celdas de la parte superior de la hoja).
 */
export function flujoDeCaja<M extends Movimiento>(movimientos: readonly M[], mes: string) {
  const ordenados = [...movimientos].sort(cronologico);
  let saldo = 0;
  let saldoInicial = 0;
  const filas: MovimientoConSaldo<M>[] = [];
  for (const movimiento of ordenados) {
    const mesMovimiento = mesDe(movimiento.fecha);
    if (mesMovimiento > mes) break;
    saldo += firmado(movimiento);
    if (mesMovimiento < mes) saldoInicial = saldo;
    else filas.push({ ...movimiento, saldo });
  }
  const ingresos = filas.reduce((s, m) => s + (m.tipo === "ingreso" ? m.valor : 0), 0);
  const gastos = filas.reduce((s, m) => s + (m.tipo === "gasto" ? m.valor : 0), 0);
  return {
    filas,
    saldoInicial,
    saldoFinal: saldoInicial + ingresos - gastos,
    ingresos,
    gastos,
    utilidad: ingresos - gastos,
  };
}

export type ResumenMensual = { mes: string; ingresos: number; gastos: number; utilidad: number };

/** Ingresos, gastos y utilidad de los doce meses de un año. */
export function resumenAnual(movimientos: readonly Movimiento[], anio: number): ResumenMensual[] {
  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: `${anio}-${String(i + 1).padStart(2, "0")}`,
    ingresos: 0,
    gastos: 0,
    utilidad: 0,
  }));
  for (const movimiento of movimientos) {
    if (!movimiento.fecha.startsWith(`${anio}-`)) continue;
    const fila = meses[Number(movimiento.fecha.slice(5, 7)) - 1];
    if (!fila) continue;
    if (movimiento.tipo === "ingreso") fila.ingresos += movimiento.valor;
    else fila.gastos += movimiento.valor;
    fila.utilidad = fila.ingresos - fila.gastos;
  }
  return meses;
}
