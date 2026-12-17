"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { siteConfig } from "@/config/site";
import { requerirCliente } from "@/lib/auth/sesion";
import {
  BUCKET_DOCUMENTOS_CLIENTES,
  nombreArchivoSeguro,
  rutaArchivoDocumento,
  type TipoArchivo,
} from "@/lib/documentos/archivos";
import {
  confirmarCarga,
  eliminarArchivo,
  prepararCarga,
  type ResultadoOperacion,
  type ResultadoPreparacion,
} from "@/lib/documentos/carga-servidor";
import { generarInformeDocx } from "@/lib/documentos/docx";
import { generarInformePdf } from "@/lib/documentos/informe-pdf";
import { createClient } from "@/lib/supabase/server";
import {
  aprobacionInformeSchema,
  relatoInformeSchema,
  respuestasAlimentosSchema,
  respuestasProcesosSchema,
  respuestasSociedadSchema,
} from "@/lib/validaciones/documentos";

/**
 * Acciones del portal en «Mis documentos». Cada una valida la sesión de cliente y que haya
 * aceptado la política de tratamiento de datos (Ley 1581): sin autorización no se recibe ningún
 * documento ni respuesta. RLS y las funciones de la base limitan todo a lo propio y no aprobado.
 */

const SIN_CONSENTIMIENTO =
  "Antes de cargar documentos debes aceptar la política de tratamiento de datos en «Mi proceso».";
const NO_DISPONIBLE = "Este documento ya no está disponible. Recarga la página.";

const esUuid = (valor: unknown): valor is string => z.uuid().safeParse(valor).success;

async function sesionConConsentimiento() {
  const usuario = await requerirCliente();
  const supabase = await createClient();
  const { data } = await supabase
    .from("consentimientos")
    .select("id")
    .eq("perfil_id", usuario.id)
    .eq("tipo", "tratamiento_datos")
    .eq("version", siteConfig.legal.politicaDatosVersion)
    .maybeSingle();
  return { usuario, supabase, autorizado: Boolean(data) };
}

function refrescarPortal() {
  revalidatePath("/portal/documentos");
  revalidatePath("/portal");
}

/** Traduce los errores de las funciones de la base a un mensaje para el cliente. */
function mensajeDeError(error: { code?: string; message?: string }, porDefecto: string): string {
  switch (error.code) {
    case "P0002":
      return NO_DISPONIBLE;
    case "42501":
      return "No tienes permiso para cambiar este documento.";
    case "55000":
    case "54000":
    case "22023":
      // Mensajes escritos para el cliente en la propia base.
      return error.message ?? porDefecto;
    default:
      return porDefecto;
  }
}

// ---------------------------------------------------------------------------
// Archivos
// ---------------------------------------------------------------------------

export async function prepararCargaCliente(
  documentoId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoPreparacion> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };
  return prepararCarga(supabase, documentoId, archivo);
}

export async function confirmarCargaCliente(
  documentoId: string,
  cargaId: string,
  archivo: { nombre: string; tipo: string; tamano: number },
): Promise<ResultadoOperacion> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };
  const resultado = await confirmarCarga(supabase, documentoId, cargaId, archivo);
  if (resultado.ok) refrescarPortal();
  return resultado;
}

export async function eliminarArchivoCliente(archivoId: string): Promise<ResultadoOperacion> {
  await requerirCliente();
  if (!esUuid(archivoId)) return { ok: false, mensaje: "Archivo no válido." };
  const supabase = await createClient();
  const resultado = await eliminarArchivo(supabase, archivoId);
  if (resultado.ok) refrescarPortal();
  return resultado;
}

// ---------------------------------------------------------------------------
// Respuestas (procesos judiciales, sociedad conyugal, obligaciones alimentarias)
// ---------------------------------------------------------------------------

export type ResultadoRespuestas =
  { ok: true; mensaje: string } | { ok: false; mensaje: string; errores?: Record<string, string> };

const ESQUEMAS_RESPUESTAS = {
  procesos_judiciales: respuestasProcesosSchema,
  sociedad_conyugal: respuestasSociedadSchema,
  obligaciones_alimentarias: respuestasAlimentosSchema,
} as const;

function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const problema of error.issues) {
    const clave = problema.path.join(".") || "general";
    errores[clave] ??= problema.message;
  }
  return errores;
}

export async function guardarRespuestas(
  documentoId: string,
  respuestas: unknown,
): Promise<ResultadoRespuestas> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_DISPONIBLE };

  const { data: documento } = await supabase
    .from("documentos_requeridos")
    .select("tipo")
    .eq("id", documentoId)
    .maybeSingle();
  if (!documento) return { ok: false, mensaje: NO_DISPONIBLE };
  if (!(documento.tipo in ESQUEMAS_RESPUESTAS)) {
    return { ok: false, mensaje: "Este documento no tiene preguntas." };
  }

  const esquema = ESQUEMAS_RESPUESTAS[documento.tipo as keyof typeof ESQUEMAS_RESPUESTAS];
  const datos = esquema.safeParse(respuestas);
  if (!datos.success) {
    return {
      ok: false,
      mensaje: "Revisa los campos marcados.",
      errores: erroresPorCampo(datos.error),
    };
  }

  const { error } = await supabase.rpc("documento_guardar_respuestas", {
    p_documento: documentoId,
    p_respuestas: datos.data,
  });
  if (error) {
    console.error("Error al guardar las respuestas:", error.message);
    return {
      ok: false,
      mensaje: mensajeDeError(error, "No pudimos guardar tus respuestas. Inténtalo de nuevo."),
    };
  }

  refrescarPortal();
  const respuesta: Record<string, unknown> = datos.data;
  // Todo «No»: no hay nada que cargar y el paso queda completo.
  const todoNo =
    "tiene" in respuesta
      ? respuesta.tiene === false
      : respuesta.actual === false && respuesta.anterior === false;
  const pideArchivo = documento.tipo === "procesos_judiciales" && !todoNo;
  return {
    ok: true,
    mensaje: todoNo
      ? "Listo. Guardamos tu respuesta y este paso quedó completo."
      : pideArchivo
        ? "Guardamos tu respuesta. Ahora descarga el formato, llénalo y súbelo."
        : "Guardamos tus respuestas. Nuestro equipo las revisará.",
  };
}

// ---------------------------------------------------------------------------
// Informe de causas con ayuda de IA
// ---------------------------------------------------------------------------

export type EstadoRedaccionCliente = {
  id: string;
  estado: "pendiente" | "procesando" | "lista" | "fallida" | "aprobada";
  texto: string | null;
  error: string | null;
};

export async function solicitarRedaccion(
  documentoId: string,
  relato: string,
): Promise<
  | { ok: true; redaccionId: string }
  | { ok: false; mensaje: string; errores?: Record<string, string> }
> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };
  if (!esUuid(documentoId)) return { ok: false, mensaje: NO_DISPONIBLE };

  const datos = relatoInformeSchema.safeParse({ relato });
  if (!datos.success) {
    return {
      ok: false,
      mensaje: datos.error.issues[0]?.message ?? "Revisa lo que escribiste.",
      errores: erroresPorCampo(datos.error),
    };
  }

  const { data: disponible } = await supabase.rpc("ia_asistente_disponible");
  if (!disponible) {
    return {
      ok: false,
      mensaje:
        "La ayuda para redactar no está disponible en este momento. Puedes usar la plantilla Word o subir tu propio documento.",
    };
  }

  const { data, error } = await supabase.rpc("informe_solicitar_redaccion", {
    p_documento: documentoId,
    p_relato: datos.data.relato,
  });
  if (error || !data) {
    console.error("Error al pedir la redacción:", error?.message);
    return {
      ok: false,
      mensaje: mensajeDeError(error ?? {}, "No pudimos enviar tu relato. Inténtalo de nuevo."),
    };
  }
  return { ok: true, redaccionId: data };
}

/** El portal la consulta cada pocos segundos mientras el worker redacta. */
export async function consultarRedaccion(
  redaccionId: string,
): Promise<EstadoRedaccionCliente | null> {
  await requerirCliente();
  if (!esUuid(redaccionId)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("documentos_redacciones")
    .select("id, estado, texto, error")
    .eq("id", redaccionId)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    estado: data.estado as EstadoRedaccionCliente["estado"],
    texto: data.texto,
    error: data.error,
  };
}

/** Formatea «1234567» como «1.234.567»; deja igual lo que no sean solo dígitos. */
function formatearCedula(numero: string | null): string {
  const limpio = numero?.trim() ?? "";
  if (!/^\d+$/.test(limpio)) return limpio || "__________";
  return limpio.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * El cliente aprueba el texto (editado o no) y confirma que es verdadero. Se generan el Word y el
 * PDF del informe, se cargan como archivos del documento y este queda «En revisión».
 */
export async function aprobarInforme(datosAprobacion: {
  redaccionId: string;
  texto: string;
  confirmo: boolean;
}): Promise<ResultadoRespuestas> {
  const { supabase, autorizado } = await sesionConConsentimiento();
  if (!autorizado) return { ok: false, mensaje: SIN_CONSENTIMIENTO };

  const datos = aprobacionInformeSchema.safeParse(datosAprobacion);
  if (!datos.success) {
    return {
      ok: false,
      mensaje: datos.error.issues[0]?.message ?? "Revisa el texto del informe.",
      errores: erroresPorCampo(datos.error),
    };
  }

  const { data: redaccion } = await supabase
    .from("documentos_redacciones")
    .select("id, documento_id, cliente_id, estado")
    .eq("id", datos.data.redaccionId)
    .maybeSingle();
  if (!redaccion) return { ok: false, mensaje: NO_DISPONIBLE };
  if (redaccion.estado !== "lista") {
    return { ok: false, mensaje: "Este borrador ya no está disponible. Recarga la página." };
  }

  const { data: cliente } = await supabase
    .from("clientes")
    .select("nombre_completo, numero_documento, ciudad")
    .eq("id", redaccion.cliente_id)
    .maybeSingle();
  if (!cliente) return { ok: false, mensaje: NO_DISPONIBLE };

  const contenido = {
    nombre: cliente.nombre_completo,
    documento: formatearCedula(cliente.numero_documento),
    ciudad: cliente.ciudad ?? "",
    texto: datos.data.texto,
    fecha: new Date(),
  };

  let archivos: { tipo: TipoArchivo; extension: string; contenido: Buffer }[];
  try {
    const [word, pdf] = await Promise.all([
      generarInformeDocx(contenido),
      generarInformePdf(contenido),
    ]);
    archivos = [
      {
        tipo: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        extension: "docx",
        contenido: word,
      },
      { tipo: "application/pdf", extension: "pdf", contenido: pdf },
    ];
  } catch (error) {
    console.error("Error al generar el informe:", error);
    return { ok: false, mensaje: "No pudimos generar el documento. Inténtalo de nuevo." };
  }

  // Se suben con la sesión del cliente: Storage y RLS solo dejan escribir en su propia carpeta.
  const almacen = supabase.storage.from(BUCKET_DOCUMENTOS_CLIENTES);
  const cargados: { ruta: string; filaId?: string }[] = [];
  const deshacer = async () => {
    const filas = cargados.flatMap((c) => (c.filaId ? [c.filaId] : []));
    if (filas.length) await supabase.from("documentos_archivos").delete().in("id", filas);
    if (cargados.length) await almacen.remove(cargados.map((c) => c.ruta));
  };

  for (const archivo of archivos) {
    const ruta = rutaArchivoDocumento(
      redaccion.cliente_id,
      redaccion.documento_id,
      randomUUID(),
      archivo.tipo,
    );
    const { error: errorSubida } = await almacen.upload(ruta, archivo.contenido, {
      contentType: archivo.tipo,
      upsert: false,
    });
    if (errorSubida) {
      console.error("Error al subir el informe generado:", errorSubida.message);
      await deshacer();
      return { ok: false, mensaje: "No pudimos guardar el documento. Inténtalo de nuevo." };
    }
    const entrada: { ruta: string; filaId?: string } = { ruta };
    cargados.push(entrada);

    const { data: fila, error: errorFila } = await supabase
      .from("documentos_archivos")
      .insert({
        documento_id: redaccion.documento_id,
        ruta,
        nombre_original: nombreArchivoSeguro(`Informe de causas.${archivo.extension}`),
        tipo_mime: archivo.tipo,
        tamano: archivo.contenido.byteLength,
      })
      .select("id")
      .single();
    if (errorFila || !fila) {
      console.error("Error al registrar el informe generado:", errorFila?.message);
      await deshacer();
      return { ok: false, mensaje: "No pudimos guardar el documento. Inténtalo de nuevo." };
    }
    entrada.filaId = fila.id;
  }

  const { error } = await supabase.rpc("informe_aprobar_redaccion", {
    p_redaccion: datos.data.redaccionId,
    p_texto: datos.data.texto,
    p_confirmo: datos.data.confirmo,
  });
  if (error) {
    console.error("Error al aprobar la redacción:", error.message);
    await deshacer();
    return {
      ok: false,
      mensaje: mensajeDeError(error, "No pudimos confirmar el informe. Inténtalo de nuevo."),
    };
  }

  refrescarPortal();
  return {
    ok: true,
    mensaje: "Listo. Generamos tu informe en Word y PDF y quedó en revisión.",
  };
}
