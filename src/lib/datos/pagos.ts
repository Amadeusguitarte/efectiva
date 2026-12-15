import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { siteConfig } from "@/config/site";
import { requerirAdmin, requerirCliente } from "@/lib/auth/sesion";
import { obtenerDiagnosticoCliente } from "@/lib/datos/diagnostico";
import {
  flujoDeCaja,
  planDesdeHonorarios,
  programacionDelMes,
  resumenAnual,
  resumirCuenta,
  totalesControl,
  type Cuota,
  type CuotaAplicada,
  type DatosPlan,
  type ResumenCuenta,
} from "@/lib/pagos/calculo";
import { DIAS_AVISO_POR_DEFECTO, type EstadoPlan } from "@/lib/pagos/catalogos";
import { hoyEnBogota } from "@/lib/pagos/fechas";
import { createClient } from "@/lib/supabase/server";

/**
 * Capa de datos del módulo de pagos de honorarios. Si la migración aún no se aplicó, cada función
 * devuelve `migracionPendiente: true` (y los contadores, 0) para que el panel muestre un aviso en
 * lugar de fallar.
 */

export const MIGRACION_PAGOS = "20261215120000_pagos_honorarios.sql";
export const AVISO_MIGRACION_PAGOS = `Falta aplicar la migración ${MIGRACION_PAGOS} en Supabase. El módulo de pagos se activa en cuanto se aplique.`;

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** La tabla o la función todavía no existe: falta aplicar la migración. */
export function esMigracionPagosPendiente(error: { code?: string } | null): boolean {
  return (
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    error?.code === "42883" ||
    error?.code === "PGRST202"
  );
}

class MigracionPendiente extends Error {}

/** Lanza `MigracionPendiente` si el error es por la migración; cualquier otro error se propaga. */
function comprobar(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (esMigracionPagosPendiente(error)) throw new MigracionPendiente(error.message);
  throw error;
}

const PENDIENTE = { migracionPendiente: true } as const;

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

export type AjustesPagos = { mediosPago: string | null; diasAviso: number };

async function leerAjustes(supabase: Supabase): Promise<AjustesPagos> {
  const { data, error } = await supabase
    .from("pagos_ajustes")
    .select("medios_pago, dias_aviso")
    .maybeSingle();
  comprobar(error);
  return {
    mediosPago: data?.medios_pago?.trim() || null,
    diasAviso: data?.dias_aviso ?? DIAS_AVISO_POR_DEFECTO,
  };
}

export async function obtenerAjustesPagos() {
  await requerirAdmin();
  const supabase = await createClient();
  try {
    return { migracionPendiente: false as const, ajustes: await leerAjustes(supabase) };
  } catch (error) {
    if (error instanceof MigracionPendiente) return PENDIENTE;
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Planes de todos los clientes (panel)
// ---------------------------------------------------------------------------

type FilaPlan = {
  id: string;
  cliente_id: string;
  fecha_ingreso: string;
  valor_contrato: number;
  cuota_inicial: number;
  numero_cuotas: number;
  valor_cuota: number;
  valor_ultima_cuota: number | null;
  primer_vencimiento: string;
  dia_pago: number;
  estado: EstadoPlan;
  notas: string | null;
  updated_at: string;
};

const COLUMNAS_PLAN =
  "id, cliente_id, fecha_ingreso, valor_contrato, cuota_inicial, numero_cuotas, valor_cuota, valor_ultima_cuota, primer_vencimiento, dia_pago, estado, notas, updated_at";

const datosPlan = (fila: FilaPlan): DatosPlan => ({
  fechaIngreso: fila.fecha_ingreso,
  valorContrato: Number(fila.valor_contrato),
  cuotaInicial: Number(fila.cuota_inicial),
  numeroCuotas: fila.numero_cuotas,
  valorCuota: Number(fila.valor_cuota),
  valorUltimaCuota: fila.valor_ultima_cuota === null ? null : Number(fila.valor_ultima_cuota),
  primerVencimiento: fila.primer_vencimiento,
  diaPago: fila.dia_pago,
});

const comoCuota = (fila: {
  orden: number;
  etiqueta: string;
  vencimiento: string;
  valor: number;
  concepto: Cuota["concepto"];
  nota: string | null;
}): Cuota => ({
  orden: fila.orden,
  etiqueta: fila.etiqueta,
  vencimiento: fila.vencimiento,
  valor: Number(fila.valor),
  concepto: fila.concepto,
  nota: fila.nota,
});

export type PlanCalculado = {
  id: string;
  clienteId: string;
  cliente: string;
  estadoPlan: EstadoPlan;
  datos: DatosPlan;
  cuotas: CuotaAplicada[];
  resumen: ResumenCuenta;
};

/** Planes de todos los clientes con sus cuotas y pagos aplicados (una vez por petición). */
const leerPlanes = cache(async () => {
  const supabase = await createClient();
  const hoy = hoyEnBogota();
  try {
    const [ajustes, { data, error }] = await Promise.all([
      leerAjustes(supabase),
      supabase.from("pagos_planes").select(
        `${COLUMNAS_PLAN},
           cliente:clientes!pagos_planes_cliente_id_fkey(nombre_completo),
           pagos_cuotas(orden, etiqueta, vencimiento, valor, concepto, nota),
           pagos_recibidos!pagos_recibidos_plan_id_cliente_id_fkey(fecha, valor)`,
      ),
    ]);
    comprobar(error);
    const planes: PlanCalculado[] = (data ?? []).map((fila) => {
      const datos = datosPlan(fila);
      const { cuotas, resumen } = resumirCuenta({
        estadoPlan: fila.estado,
        valorContrato: datos.valorContrato,
        cuotas: fila.pagos_cuotas.map(comoCuota),
        pagos: fila.pagos_recibidos.map((pago) => ({
          fecha: pago.fecha,
          valor: Number(pago.valor),
        })),
        hoy,
        diasAviso: ajustes.diasAviso,
      });
      return {
        id: fila.id,
        clienteId: fila.cliente_id,
        cliente: fila.cliente?.nombre_completo ?? "Cliente",
        estadoPlan: fila.estado,
        datos,
        cuotas,
        resumen,
      };
    });
    planes.sort((a, b) => a.cliente.localeCompare(b.cliente, "es"));
    return { migracionPendiente: false as const, planes, hoy, ajustes };
  } catch (error) {
    if (error instanceof MigracionPendiente) return PENDIENTE;
    throw error;
  }
});

/** Datos de la hoja «Control de clientes». */
export async function obtenerControlPagos() {
  await requerirAdmin();
  const lectura = await leerPlanes();
  if (lectura.migracionPendiente) return lectura;
  const filas = lectura.planes.map((plan) => ({
    clienteId: plan.clienteId,
    cliente: plan.cliente,
    estadoPlan: plan.estadoPlan,
    fechaIngreso: plan.datos.fechaIngreso,
    valorContrato: plan.datos.valorContrato,
    cuotaInicial: plan.datos.cuotaInicial,
    numeroCuotas: plan.datos.numeroCuotas,
    valorCuota: plan.datos.valorCuota,
    valorUltimaCuota: plan.datos.valorUltimaCuota,
    resumen: resumenMinimo(plan.resumen),
  }));
  return {
    migracionPendiente: false as const,
    hoy: lectura.hoy,
    diasAviso: lectura.ajustes.diasAviso,
    filas,
    totales: totalesControl(lectura.planes.map((plan) => plan.resumen)),
  };
}

export type FilaControlPagos = Extract<
  Awaited<ReturnType<typeof obtenerControlPagos>>,
  { migracionPendiente: false }
>["filas"][number];

/** Resumen sin la cuota completa: solo lo que necesita la interfaz. */
function resumenMinimo(resumen: ResumenCuenta) {
  return {
    totalAPagar: resumen.totalAPagar,
    totalPagado: resumen.totalPagado,
    saldo: resumen.saldo,
    saldoAFavor: resumen.saldoAFavor,
    cuotasPagadas: resumen.cuotasPagadas,
    totalCuotas: resumen.totalCuotas,
    proxima: resumen.proxima
      ? {
          etiqueta: resumen.proxima.etiqueta,
          vencimiento: resumen.proxima.vencimiento,
          valor: resumen.proxima.valor,
          saldo: resumen.proxima.saldo,
        }
      : null,
    diasParaVencer: resumen.diasParaVencer,
    cuotasVencidas: resumen.cuotasVencidas,
    valorVencido: resumen.valorVencido,
    estado: resumen.estado,
    diferenciaContrato: resumen.diferenciaContrato,
  };
}

export type ResumenCuentaMinimo = ReturnType<typeof resumenMinimo>;

/** Cuotas que vencen en un mes ("AAAA-MM"), con lo recaudado (hoja de programación). */
export async function obtenerProgramacionMes(mes: string) {
  await requerirAdmin();
  const lectura = await leerPlanes();
  if (lectura.migracionPendiente) return lectura;
  const vigentes = lectura.planes.filter((plan) => plan.estadoPlan !== "cancelado");
  const programacion = programacionDelMes(vigentes, mes);
  return {
    migracionPendiente: false as const,
    hoy: lectura.hoy,
    ...programacion,
    filas: programacion.filas.map((fila) => ({
      clienteId: fila.clienteId,
      cliente: fila.cliente,
      orden: fila.orden,
      etiqueta: fila.etiqueta,
      vencimiento: fila.vencimiento,
      valor: fila.valor,
      abonado: fila.abonado,
      saldo: fila.saldo,
      estado: fila.estado,
      concepto: fila.concepto,
      nota: fila.nota,
      fechaPago: fila.fechaPago,
    })),
  };
}

export type FilaProgramacionMes = Extract<
  Awaited<ReturnType<typeof obtenerProgramacionMes>>,
  { migracionPendiente: false }
>["filas"][number];

/** Cuotas vencidas sin pagar de los planes activos (contador del menú). */
export async function contarCuotasVencidas(): Promise<number> {
  await requerirAdmin();
  const lectura = await leerPlanes();
  if (lectura.migracionPendiente) return 0;
  return lectura.planes
    .filter((plan) => plan.estadoPlan === "activo")
    .reduce((suma, plan) => suma + plan.resumen.cuotasVencidas, 0);
}

/** Clientes que aún no tienen plan de pagos (para «Nuevo plan»). */
export async function listarClientesSinPlan() {
  await requerirAdmin();
  const supabase = await createClient();
  const [clientes, planes] = await Promise.all([
    supabase.from("clientes").select("id, nombre_completo").order("nombre_completo"),
    supabase.from("pagos_planes").select("cliente_id"),
  ]);
  if (clientes.error) throw clientes.error;
  if (planes.error) {
    if (esMigracionPagosPendiente(planes.error)) return [];
    throw planes.error;
  }
  const conPlan = new Set(planes.data.map((plan) => plan.cliente_id));
  return clientes.data
    .filter((cliente) => !conPlan.has(cliente.id))
    .map((cliente) => ({ id: cliente.id, nombre: cliente.nombre_completo }));
}

// ---------------------------------------------------------------------------
// Flujo de caja
// ---------------------------------------------------------------------------

const PAGINA = 1000;

/** Ingresos, gastos y saldo acumulado de un mes ("AAAA-MM"), con el resumen de su año. */
export async function obtenerFlujoCaja(mes: string) {
  await requerirAdmin();
  const supabase = await createClient();
  const anio = Number(mes.slice(0, 4));
  try {
    // Todo hasta fin de año: el saldo acumulado necesita la historia completa y el resumen anual
    // los doce meses. PostgREST limita cada respuesta, así que se lee por páginas.
    const filas = [];
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await supabase
        .from("caja_movimientos")
        .select(
          "id, fecha, concepto, categoria, tipo, valor, nota, comprobante_path, pago_id, created_at, pago:pagos_recibidos(cliente_id)",
        )
        .lte("fecha", `${anio}-12-31`)
        .order("fecha")
        .order("created_at")
        .order("id")
        .range(desde, desde + PAGINA - 1);
      comprobar(error);
      filas.push(...(data ?? []));
      if (!data || data.length < PAGINA) break;
    }

    const movimientos = filas.map((fila) => ({
      id: fila.id,
      fecha: fila.fecha,
      tipo: fila.tipo,
      valor: Number(fila.valor),
      creadoAt: fila.created_at,
      concepto: fila.concepto,
      categoria: fila.categoria,
      nota: fila.nota,
      tieneComprobante: Boolean(fila.comprobante_path),
      desdePago: fila.pago_id !== null,
      clienteId: fila.pago?.cliente_id ?? null,
    }));
    const flujo = flujoDeCaja(movimientos, mes);
    return {
      migracionPendiente: false as const,
      ...flujo,
      filas: flujo.filas.map(({ creadoAt: _creadoAt, ...fila }) => fila),
      anual: resumenAnual(movimientos, anio),
    };
  } catch (error) {
    if (error instanceof MigracionPendiente) return PENDIENTE;
    throw error;
  }
}

export type MovimientoCaja = Extract<
  Awaited<ReturnType<typeof obtenerFlujoCaja>>,
  { migracionPendiente: false }
>["filas"][number];

// ---------------------------------------------------------------------------
// Detalle de un cliente (panel)
// ---------------------------------------------------------------------------

/** Plan sugerido a partir de los honorarios de la matriz de diagnóstico (solo lectura). */
async function sugerenciaDesdeMatriz(clienteId: string, hoy: string) {
  try {
    const diagnostico = await obtenerDiagnosticoCliente(clienteId);
    if (!diagnostico?.existe) return null;
    const { honorarios } = diagnostico.resultado;
    if (!(honorarios.valor > 0) || !(honorarios.cuotas > 0)) return null;
    return {
      plan: planDesdeHonorarios(honorarios, hoy),
      porcentaje: honorarios.porcentaje,
      valor: honorarios.valor,
      cuotas: honorarios.cuotas,
      valorCuota: honorarios.valorCuota,
    };
  } catch (error) {
    console.warn("No se pudo leer la matriz para sugerir el plan:", error);
    return null;
  }
}

export type SugerenciaPlan = NonNullable<Awaited<ReturnType<typeof sugerenciaDesdeMatriz>>>;

export async function obtenerPagosCliente(clienteId: string) {
  await requerirAdmin();
  const supabase = await createClient();
  const hoy = hoyEnBogota();

  const { data: cliente, error: errorCliente } = await supabase
    .from("clientes")
    .select("id, nombre_completo, email")
    .eq("id", clienteId)
    .maybeSingle();
  if (errorCliente) throw errorCliente;
  if (!cliente) return null;
  const datosCliente = { id: cliente.id, nombre: cliente.nombre_completo, email: cliente.email };

  try {
    const [ajustes, plan, pagos] = await Promise.all([
      leerAjustes(supabase),
      supabase
        .from("pagos_planes")
        .select(
          `${COLUMNAS_PLAN}, pagos_cuotas(orden, etiqueta, vencimiento, valor, concepto, nota),
           autor:perfiles!pagos_planes_actualizado_por_fkey(nombre_completo, email)`,
        )
        .eq("cliente_id", clienteId)
        .maybeSingle(),
      supabase
        .from("pagos_recibidos")
        .select(
          `id, fecha, valor, medio, referencia, nota, soporte_path, soporte_nombre, created_at,
           autor:perfiles!pagos_recibidos_registrado_por_fkey(nombre_completo, email)`,
        )
        .eq("cliente_id", clienteId)
        .order("fecha", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);
    comprobar(plan.error);
    comprobar(pagos.error);

    const listaPagos = (pagos.data ?? []).map((pago) => ({
      id: pago.id,
      fecha: pago.fecha,
      valor: Number(pago.valor),
      medio: pago.medio,
      referencia: pago.referencia,
      nota: pago.nota,
      soporteNombre: pago.soporte_path ? (pago.soporte_nombre ?? "Soporte") : null,
      registradoPor: pago.autor?.nombre_completo ?? pago.autor?.email ?? null,
      registradoAt: pago.created_at,
    }));

    if (!plan.data) {
      return {
        migracionPendiente: false as const,
        cliente: datosCliente,
        hoy,
        ajustes,
        plan: null,
        pagos: listaPagos,
        sugerencia: await sugerenciaDesdeMatriz(clienteId, hoy),
      };
    }

    const datos = datosPlan(plan.data);
    const cuenta = resumirCuenta({
      estadoPlan: plan.data.estado,
      valorContrato: datos.valorContrato,
      cuotas: plan.data.pagos_cuotas.map(comoCuota),
      pagos: listaPagos,
      hoy,
      diasAviso: ajustes.diasAviso,
    });

    return {
      migracionPendiente: false as const,
      cliente: datosCliente,
      hoy,
      ajustes,
      plan: {
        id: plan.data.id,
        estado: plan.data.estado,
        notas: plan.data.notas,
        datos,
        actualizadoAt: plan.data.updated_at,
        actualizadoPor: plan.data.autor?.nombre_completo ?? plan.data.autor?.email ?? null,
        cuotas: cuenta.cuotas,
        resumen: resumenMinimo(cuenta.resumen),
      },
      pagos: listaPagos,
      sugerencia: null,
    };
  } catch (error) {
    if (error instanceof MigracionPendiente) {
      return { migracionPendiente: true as const, cliente: datosCliente };
    }
    throw error;
  }
}

export type PagosCliente = Extract<
  NonNullable<Awaited<ReturnType<typeof obtenerPagosCliente>>>,
  { migracionPendiente: false }
>;
export type PagoRegistrado = PagosCliente["pagos"][number];

/** Resumen para la ficha del cliente. */
export async function obtenerResumenPagosFicha(clienteId: string) {
  await requerirAdmin();
  const supabase = await createClient();
  const hoy = hoyEnBogota();
  try {
    const [ajustes, plan, pagos] = await Promise.all([
      leerAjustes(supabase),
      supabase
        .from("pagos_planes")
        .select(
          `${COLUMNAS_PLAN}, pagos_cuotas(orden, etiqueta, vencimiento, valor, concepto, nota)`,
        )
        .eq("cliente_id", clienteId)
        .maybeSingle(),
      supabase.from("pagos_recibidos").select("fecha, valor").eq("cliente_id", clienteId),
    ]);
    comprobar(plan.error);
    comprobar(pagos.error);
    if (!plan.data) return { migracionPendiente: false as const, plan: null };
    const { resumen } = resumirCuenta({
      estadoPlan: plan.data.estado,
      valorContrato: Number(plan.data.valor_contrato),
      cuotas: plan.data.pagos_cuotas.map(comoCuota),
      pagos: (pagos.data ?? []).map((pago) => ({ fecha: pago.fecha, valor: Number(pago.valor) })),
      hoy,
      diasAviso: ajustes.diasAviso,
    });
    return {
      migracionPendiente: false as const,
      plan: { estado: plan.data.estado, resumen: resumenMinimo(resumen) },
    };
  } catch (error) {
    if (error instanceof MigracionPendiente) return PENDIENTE;
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Portal del cliente
// ---------------------------------------------------------------------------

/** Plan, cuotas y pagos del cliente que inició sesión (sin notas internas ni soportes). */
async function leerMiCuenta(perfilId: string) {
  const supabase = await createClient();
  const hoy = hoyEnBogota();
  const { data: cliente, error } = await supabase
    .from("clientes")
    .select("id, nombre_completo")
    .eq("perfil_id", perfilId)
    .maybeSingle();
  if (error) throw error;
  if (!cliente) return { migracionPendiente: false as const, cliente: null, hoy };

  try {
    const [ajustes, plan, pagos] = await Promise.all([
      leerAjustes(supabase),
      supabase
        .from("pagos_planes")
        .select(
          "id, estado, valor_contrato, numero_cuotas, valor_cuota, pagos_cuotas(orden, etiqueta, vencimiento, valor, concepto)",
        )
        .eq("cliente_id", cliente.id)
        .maybeSingle(),
      supabase
        .from("pagos_recibidos")
        .select("id, fecha, valor, medio, referencia")
        .eq("cliente_id", cliente.id)
        .order("fecha", { ascending: false }),
    ]);
    comprobar(plan.error);
    comprobar(pagos.error);

    const listaPagos = (pagos.data ?? []).map((pago) => ({
      id: pago.id,
      fecha: pago.fecha,
      valor: Number(pago.valor),
      medio: pago.medio,
      referencia: pago.referencia,
    }));
    const base = {
      migracionPendiente: false as const,
      cliente: { nombre: cliente.nombre_completo },
      hoy,
      mediosPago: ajustes.mediosPago,
      pagos: listaPagos,
    };
    if (!plan.data) return { ...base, plan: null };

    const cuenta = resumirCuenta({
      estadoPlan: plan.data.estado,
      valorContrato: Number(plan.data.valor_contrato),
      cuotas: plan.data.pagos_cuotas.map((cuota) => comoCuota({ ...cuota, nota: null })),
      pagos: listaPagos,
      hoy,
      diasAviso: ajustes.diasAviso,
    });
    return {
      ...base,
      plan: {
        estado: plan.data.estado,
        cuotas: cuenta.cuotas.map((cuota) => ({
          orden: cuota.orden,
          etiqueta: cuota.etiqueta,
          vencimiento: cuota.vencimiento,
          valor: cuota.valor,
          abonado: cuota.abonado,
          saldo: cuota.saldo,
          estado: cuota.estado,
          concepto: cuota.concepto,
        })),
        resumen: resumenMinimo(cuenta.resumen),
      },
    };
  } catch (error) {
    if (error instanceof MigracionPendiente) {
      return {
        migracionPendiente: true as const,
        cliente: { nombre: cliente.nombre_completo },
        hoy,
      };
    }
    throw error;
  }
}

/** Estado de cuenta del portal. Sin la autorización de datos vigente, vuelve a «Mi proceso». */
export async function obtenerMiEstadoDeCuenta() {
  const usuario = await requerirCliente();
  const supabase = await createClient();
  const { data: consentimiento, error } = await supabase
    .from("consentimientos")
    .select("id")
    .eq("perfil_id", usuario.id)
    .eq("tipo", "tratamiento_datos")
    .eq("version", siteConfig.legal.politicaDatosVersion)
    .maybeSingle();
  if (error) throw error;
  if (!consentimiento) redirect("/portal");
  return { usuario: { nombre: usuario.nombre }, ...(await leerMiCuenta(usuario.id)) };
}

export type MiEstadoDeCuenta = Awaited<ReturnType<typeof obtenerMiEstadoDeCuenta>>;

/** Tarjeta «Próximo pago» de «Mi proceso»: null si no hay plan o el módulo no está activo. */
export async function obtenerMiProximoPago() {
  const usuario = await requerirCliente();
  const cuenta = await leerMiCuenta(usuario.id);
  if (cuenta.migracionPendiente || !cuenta.cliente || !("plan" in cuenta) || !cuenta.plan) {
    return null;
  }
  return { estado: cuenta.plan.estado, resumen: cuenta.plan.resumen };
}
