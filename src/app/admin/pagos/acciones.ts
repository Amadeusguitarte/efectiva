"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  erroresDeValidacion,
  erroresPorRuta,
  valoresTexto,
  type EstadoAccion,
} from "@/lib/acciones";
import { requerirAdmin } from "@/lib/auth/sesion";
import { AVISO_MIGRACION_PAGOS, esMigracionPagosPendiente } from "@/lib/datos/pagos";
import { generarCuotas } from "@/lib/pagos/calculo";
import { createClient } from "@/lib/supabase/server";
import {
  ajustesPagosSchema,
  BUCKET_SOPORTES,
  CAMPOS_AJUSTES,
  CAMPOS_MOVIMIENTO,
  CAMPOS_PAGO,
  CAMPOS_PLAN,
  cuotasSchema,
  esRutaSoporteValida,
  esTipoSoporte,
  movimientoSchema,
  nombreArchivoSeguro,
  pagoSchema,
  planSchema,
  SOPORTE_MAX_BYTES,
  TIPOS_SOPORTE,
} from "@/lib/validaciones/pagos";

/**
 * Acciones del módulo de pagos. Todas validan la sesión del equipo: se pueden invocar por POST
 * aunque el panel ya esté protegido.
 */

const uuid = z.uuid();

/** Revalida el panel (contador del menú, ficha del cliente y hojas de pagos) y el portal. */
function revalidarPagos() {
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
}

function errorGuardado(
  error: { code?: string; message: string },
  mensaje: string,
  valores?: Record<string, string>,
): EstadoAccion {
  if (esMigracionPagosPendiente(error))
    return { ok: false, mensaje: AVISO_MIGRACION_PAGOS, valores };
  console.error(`${mensaje}:`, error.message);
  return { ok: false, mensaje: `${mensaje}. Inténtalo de nuevo.`, valores };
}

// ---------------------------------------------------------------------------
// Plan y programación
// ---------------------------------------------------------------------------

/**
 * Crea o actualiza el plan de pagos. Un plan nuevo (o con «Volver a generar las cuotas») recibe
 * su programación calculada; si no, las cuotas editadas a mano se conservan.
 */
export async function guardarPlan(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!uuid.safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresTexto(formData, CAMPOS_PLAN);
  const datos = planSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);
  const plan = datos.data;

  const supabase = await createClient();
  const { data: existente, error: errorLectura } = await supabase
    .from("pagos_planes")
    .select("id")
    .eq("cliente_id", clienteId)
    .maybeSingle();
  if (errorLectura) return errorGuardado(errorLectura, "No pudimos leer el plan", valores);

  const regenerar = !existente || plan.regenerar;
  const cuotas = regenerar
    ? generarCuotas({
        fechaIngreso: plan.fecha_ingreso,
        valorContrato: plan.valor_contrato,
        cuotaInicial: plan.cuota_inicial,
        numeroCuotas: plan.numero_cuotas,
        valorCuota: plan.valor_cuota,
        valorUltimaCuota: plan.valor_ultima_cuota,
        primerVencimiento: plan.primer_vencimiento,
        diaPago: plan.dia_pago,
      })
    : null;

  const { error } = await supabase.rpc("guardar_plan_pagos", {
    p_cliente_id: clienteId,
    p_plan: {
      fecha_ingreso: plan.fecha_ingreso,
      valor_contrato: plan.valor_contrato,
      cuota_inicial: plan.cuota_inicial,
      numero_cuotas: plan.numero_cuotas,
      valor_cuota: plan.valor_cuota,
      valor_ultima_cuota: plan.valor_ultima_cuota,
      primer_vencimiento: plan.primer_vencimiento,
      dia_pago: plan.dia_pago,
      estado: plan.estado,
      notas: plan.notas,
    },
    p_cuotas: cuotas,
  });
  if (error) return errorGuardado(error, "No pudimos guardar el plan", valores);

  revalidarPagos();
  return {
    ok: true,
    mensaje: !existente
      ? "Plan creado con su programación de cuotas."
      : regenerar
        ? "Plan actualizado y cuotas generadas de nuevo."
        : "Plan actualizado. La programación de cuotas no cambió.",
  };
}

/** Reemplaza la programación (cuotas editadas, reprogramadas o acuerdos de pago). */
export async function guardarCuotas(clienteId: string, cuotas: unknown): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!uuid.safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const datos = cuotasSchema.safeParse(cuotas);
  if (!datos.success) return erroresPorRuta(datos.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("guardar_plan_pagos", {
    p_cliente_id: clienteId,
    p_plan: null,
    p_cuotas: datos.data,
  });
  if (error) return errorGuardado(error, "No pudimos guardar la programación");

  revalidarPagos();
  return { ok: true, mensaje: "Programación de cuotas guardada." };
}

/** Elimina un plan sin pagos registrados (con pagos, se marca como cancelado). */
export async function eliminarPlan(clienteId: string): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!uuid.safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const supabase = await createClient();
  const { count, error: errorConteo } = await supabase
    .from("pagos_recibidos")
    .select("id", { count: "exact", head: true })
    .eq("cliente_id", clienteId);
  if (errorConteo) return errorGuardado(errorConteo, "No pudimos eliminar el plan");
  if (count) {
    return {
      ok: false,
      mensaje:
        "El plan tiene pagos registrados y no se puede eliminar. Cambia su estado a «Cancelado».",
    };
  }

  const { error } = await supabase.from("pagos_planes").delete().eq("cliente_id", clienteId);
  if (error) {
    if (error.code === "23503") {
      return { ok: false, mensaje: "El plan tiene pagos registrados y no se puede eliminar." };
    }
    return errorGuardado(error, "No pudimos eliminar el plan");
  }

  revalidarPagos();
  return { ok: true, mensaje: "Plan eliminado." };
}

// ---------------------------------------------------------------------------
// Soportes
// ---------------------------------------------------------------------------

type ResultadoSubida = { ok: true; ruta: string; token: string } | { ok: false; mensaje: string };

/**
 * Autoriza la carga directa de un soporte al bucket privado (evita el límite de tamaño de las
 * funciones del servidor): los de pagos van en la carpeta del cliente; los de caja, en «caja».
 */
export async function prepararSubidaSoporte(
  destino: { clienteId: string } | "caja",
  archivo: { tipo: string; tamano: number },
): Promise<ResultadoSubida> {
  await requerirAdmin();
  if (destino !== "caja" && !uuid.safeParse(destino?.clienteId).success) {
    return { ok: false, mensaje: "Cliente no válido." };
  }
  if (!esTipoSoporte(archivo?.tipo ?? "")) {
    return {
      ok: false,
      mensaje: "El soporte debe ser un PDF o una imagen (JPG, PNG, WEBP o HEIC).",
    };
  }
  if (!(archivo.tamano > 0) || archivo.tamano > SOPORTE_MAX_BYTES) {
    return { ok: false, mensaje: "El soporte supera el máximo de 10 MB." };
  }

  const carpeta = destino === "caja" ? "caja" : destino.clienteId;
  const nombre = `${Date.now()}-${randomBytes(8).toString("hex")}.${TIPOS_SOPORTE[archivo.tipo as keyof typeof TIPOS_SOPORTE]}`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET_SOPORTES)
    .createSignedUploadUrl(`${carpeta}/${nombre}`);
  if (error || !data) {
    console.error("Error al preparar la carga del soporte:", error?.message);
    return { ok: false, mensaje: "No pudimos preparar la carga del soporte." };
  }
  return { ok: true, ruta: data.path, token: data.token };
}

/** Comprueba que el soporte declarado lo generó el servidor y ya está en el bucket. */
async function soporteValido(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ruta: string | null,
  carpeta: string,
): Promise<string | null> {
  if (!ruta) return null;
  if (!esRutaSoporteValida(ruta, carpeta)) return "La ruta del soporte no es válida.";
  const { data: existe } = await supabase.storage.from(BUCKET_SOPORTES).exists(ruta);
  return existe ? null : "No encontramos el soporte cargado. Súbelo de nuevo.";
}

// ---------------------------------------------------------------------------
// Pagos recibidos
// ---------------------------------------------------------------------------

/** Registra un pago del cliente; la base crea su ingreso en el flujo de caja en la misma operación. */
export async function registrarPago(
  clienteId: string,
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();
  if (!uuid.safeParse(clienteId).success) return { ok: false, mensaje: "Cliente no válido." };

  const valores = valoresTexto(formData, CAMPOS_PAGO);
  const datos = pagoSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);
  const pago = datos.data;

  const supabase = await createClient();
  const { data: plan, error: errorPlan } = await supabase
    .from("pagos_planes")
    .select("id")
    .eq("cliente_id", clienteId)
    .maybeSingle();
  if (errorPlan) return errorGuardado(errorPlan, "No pudimos registrar el pago", valores);
  if (!plan) return { ok: false, mensaje: "Primero crea el plan de pagos del cliente.", valores };

  const problemaSoporte = await soporteValido(supabase, pago.soporte_ruta, clienteId);
  if (problemaSoporte) return { ok: false, mensaje: problemaSoporte, valores };

  const { error } = await supabase.from("pagos_recibidos").insert({
    cliente_id: clienteId,
    plan_id: plan.id,
    fecha: pago.fecha,
    valor: pago.valor,
    medio: pago.medio,
    referencia: pago.referencia,
    nota: pago.nota,
    soporte_path: pago.soporte_ruta,
    soporte_nombre: pago.soporte_ruta
      ? nombreArchivoSeguro(pago.soporte_nombre ?? "soporte")
      : null,
    registrado_por: admin.id,
  });
  if (error) {
    if (pago.soporte_ruta) {
      await supabase.storage.from(BUCKET_SOPORTES).remove([pago.soporte_ruta]);
    }
    return errorGuardado(error, "No pudimos registrar el pago", valores);
  }

  revalidarPagos();
  return { ok: true, mensaje: "Pago registrado y sumado al flujo de caja." };
}

/** Elimina un pago, su ingreso en la caja y su soporte. */
export async function eliminarPago(pagoId: string): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!uuid.safeParse(pagoId).success) return { ok: false, mensaje: "Pago no válido." };

  const supabase = await createClient();
  const { data: pago, error } = await supabase
    .from("pagos_recibidos")
    .delete()
    .eq("id", pagoId)
    .select("soporte_path")
    .maybeSingle();
  if (error) return errorGuardado(error, "No pudimos eliminar el pago");
  if (!pago) return { ok: false, mensaje: "El pago ya no existe." };

  if (pago.soporte_path) {
    await supabase.storage.from(BUCKET_SOPORTES).remove([pago.soporte_path]);
  }
  revalidarPagos();
  return { ok: true, mensaje: "Pago eliminado (también su ingreso en el flujo de caja)." };
}

// ---------------------------------------------------------------------------
// Flujo de caja
// ---------------------------------------------------------------------------

export async function registrarMovimiento(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();

  const valores = valoresTexto(formData, CAMPOS_MOVIMIENTO);
  const datos = movimientoSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);
  const movimiento = datos.data;

  const supabase = await createClient();
  const problemaSoporte = await soporteValido(supabase, movimiento.comprobante_ruta, "caja");
  if (problemaSoporte) return { ok: false, mensaje: problemaSoporte, valores };

  const { error } = await supabase.from("caja_movimientos").insert({
    fecha: movimiento.fecha,
    tipo: movimiento.tipo,
    concepto: movimiento.concepto,
    categoria: movimiento.categoria,
    valor: movimiento.valor,
    nota: movimiento.nota,
    comprobante_path: movimiento.comprobante_ruta,
    comprobante_nombre: movimiento.comprobante_ruta
      ? nombreArchivoSeguro(movimiento.comprobante_nombre ?? "comprobante")
      : null,
    registrado_por: admin.id,
  });
  if (error) {
    if (movimiento.comprobante_ruta) {
      await supabase.storage.from(BUCKET_SOPORTES).remove([movimiento.comprobante_ruta]);
    }
    return errorGuardado(error, "No pudimos registrar el movimiento", valores);
  }

  revalidarPagos();
  return {
    ok: true,
    mensaje: movimiento.tipo === "ingreso" ? "Ingreso registrado." : "Gasto registrado.",
  };
}

/** Elimina un movimiento manual. Los ingresos de pagos se quitan eliminando el pago. */
export async function eliminarMovimiento(movimientoId: string): Promise<EstadoAccion> {
  await requerirAdmin();
  if (!uuid.safeParse(movimientoId).success) return { ok: false, mensaje: "Movimiento no válido." };

  const supabase = await createClient();
  const { data: movimiento, error } = await supabase
    .from("caja_movimientos")
    .delete()
    .eq("id", movimientoId)
    .is("pago_id", null)
    .select("comprobante_path")
    .maybeSingle();
  if (error) return errorGuardado(error, "No pudimos eliminar el movimiento");
  if (!movimiento) {
    return {
      ok: false,
      mensaje:
        "No encontramos el movimiento, o es el ingreso de un pago de cliente: ese se elimina desde los pagos del cliente.",
    };
  }

  if (movimiento.comprobante_path) {
    await supabase.storage.from(BUCKET_SOPORTES).remove([movimiento.comprobante_path]);
  }
  revalidarPagos();
  return { ok: true, mensaje: "Movimiento eliminado." };
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

export async function guardarAjustesPagos(
  _estado: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const admin = await requerirAdmin();

  const valores = valoresTexto(formData, CAMPOS_AJUSTES);
  const datos = ajustesPagosSchema.safeParse(valores);
  if (!datos.success) return erroresDeValidacion(datos.error, valores);

  const supabase = await createClient();
  const { error } = await supabase
    .from("pagos_ajustes")
    .update({ ...datos.data, actualizado_por: admin.id })
    .eq("id", true);
  if (error) return errorGuardado(error, "No pudimos guardar los ajustes", valores);

  revalidarPagos();
  return { ok: true, mensaje: "Ajustes guardados. Los clientes ya ven los medios de pago." };
}
