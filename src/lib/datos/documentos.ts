import "server-only";

import { siteConfig } from "@/config/site";
import { requerirCliente, requerirEquipo, requerirUsuario } from "@/lib/auth/sesion";
import { listarRecursosDocumentos, type RecursoDocumento } from "@/lib/datos/recursos-documentos";
import {
  resumirDocumentos,
  type EstadoDocumento,
  type ResumenDocumentos,
} from "@/lib/documentos/estados";
import { recursosVisibles, type RecursosVisibles } from "@/lib/documentos/recursos";
import { leerRespuestas, type RespuestasDocumento } from "@/lib/documentos/respuestas";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

/**
 * Documentos requeridos de los clientes. Devuelve objetos mínimos: nunca la ruta interna del
 * archivo en Storage (las descargas pasan por /documentos/clientes/[archivoId]).
 */

export const MENSAJE_MIGRACION_DOCUMENTOS =
  "Faltan aplicar en Supabase las migraciones de documentos: 20261216100000_rol_abogado_y_estado_en_revision.sql y luego 20261216110000_asistente_documental.sql.";

/**
 * True si el error indica que las migraciones de documentos aún no están aplicadas: faltan tablas
 * o columnas, o el estado «en_revision» todavía no existe (22P02 al filtrar por él).
 */
function faltaMigracion(error: { code?: string } | null): boolean {
  return ["PGRST205", "42P01", "PGRST200", "42703", "PGRST204", "22P02"].includes(
    error?.code ?? "",
  );
}

export type ArchivoDocumento = {
  id: string;
  nombre: string;
  tipo: string;
  tamano: number;
  subidoAt: string;
  /** Lo cargó el cliente (y no el equipo en su nombre). */
  delCliente: boolean;
};

export type DocumentoCliente = {
  id: string;
  tipo: string;
  nombre: string;
  referencia: string | null;
  instrucciones: string | null;
  obligatorio: boolean;
  orden: number;
  origen: "automatico" | "equipo";
  estado: EstadoDocumento;
  motivoRechazo: string | null;
  observacion: string | null;
  observacionAt: string | null;
  respuestas: RespuestasDocumento | null;
  /** Las respuestas bastan sin archivo (p. ej. «No tengo procesos judiciales»). */
  respondido: boolean;
  cargadoAt: string | null;
  revisadoAt: string | null;
  archivos: ArchivoDocumento[];
};

const COLUMNAS_DOCUMENTO = `id, tipo, nombre, referencia, instrucciones, obligatorio, orden, origen, estado,
  motivo_rechazo, observacion, observacion_at, respuestas, respondido_at, cargado_at, revisado_at,
  revisado_por, documentos_archivos(id, nombre_original, tipo_mime, tamano, subido_por, created_at)`;

type FilaDocumento = {
  id: string;
  tipo: string;
  nombre: string;
  referencia: string | null;
  instrucciones: string | null;
  obligatorio: boolean;
  orden: number;
  origen: string;
  estado: EstadoDocumento;
  motivo_rechazo: string | null;
  observacion: string | null;
  observacion_at: string | null;
  respuestas: Json | null;
  respondido_at: string | null;
  cargado_at: string | null;
  revisado_at: string | null;
  revisado_por: string | null;
  documentos_archivos: {
    id: string;
    nombre_original: string;
    tipo_mime: string;
    tamano: number;
    subido_por: string | null;
    created_at: string;
  }[];
};

function aDocumento(fila: FilaDocumento, perfilCliente: string | null): DocumentoCliente {
  return {
    id: fila.id,
    tipo: fila.tipo,
    nombre: fila.nombre,
    referencia: fila.referencia,
    instrucciones: fila.instrucciones,
    obligatorio: fila.obligatorio,
    orden: fila.orden,
    origen: fila.origen === "automatico" ? "automatico" : "equipo",
    estado: fila.estado,
    motivoRechazo: fila.motivo_rechazo,
    observacion: fila.observacion,
    observacionAt: fila.observacion_at,
    respuestas: leerRespuestas(fila.tipo, fila.respuestas),
    respondido: fila.respondido_at !== null,
    cargadoAt: fila.cargado_at,
    revisadoAt: fila.revisado_at,
    archivos: [...fila.documentos_archivos]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((a) => ({
        id: a.id,
        nombre: a.nombre_original,
        tipo: a.tipo_mime,
        tamano: a.tamano,
        subidoAt: a.created_at,
        delCliente: perfilCliente !== null && a.subido_por === perfilCliente,
      })),
  };
}

// ---------------------------------------------------------------------------
// Redacción del informe de causas con IA
// ---------------------------------------------------------------------------

export const ESTADOS_REDACCION = [
  "pendiente",
  "procesando",
  "lista",
  "fallida",
  "aprobada",
] as const;
export type EstadoRedaccion = (typeof ESTADOS_REDACCION)[number];

export type RedaccionInforme = {
  id: string;
  estado: EstadoRedaccion;
  relato: string;
  texto: string | null;
  error: string | null;
  creadaAt: string;
  veracidadConfirmadaAt: string | null;
};

function aRedaccion(fila: {
  id: string;
  estado: string;
  relato: string;
  texto: string | null;
  error: string | null;
  created_at: string;
  veracidad_confirmada_at: string | null;
}): RedaccionInforme {
  const estado = (ESTADOS_REDACCION as readonly string[]).includes(fila.estado)
    ? (fila.estado as EstadoRedaccion)
    : "fallida";
  return {
    id: fila.id,
    estado,
    relato: fila.relato,
    texto: fila.texto,
    error: fila.error,
    creadaAt: fila.created_at,
    veracidadConfirmadaAt: fila.veracidad_confirmada_at,
  };
}

const COLUMNAS_REDACCION = "id, estado, relato, texto, error, created_at, veracidad_confirmada_at";

/** Última redacción de un documento (o null). Con RLS: el cliente solo ve las suyas. */
export async function obtenerUltimaRedaccion(
  documentoId: string,
): Promise<RedaccionInforme | null> {
  await requerirUsuario();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documentos_redacciones")
    .select(COLUMNAS_REDACCION)
    .eq("documento_id", documentoId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    if (!faltaMigracion(error)) console.error("Error al leer la redacción:", error.message);
    return null;
  }
  return data ? aRedaccion(data) : null;
}

// ---------------------------------------------------------------------------
// Portal del cliente
// ---------------------------------------------------------------------------

export type DocumentoPortal = DocumentoCliente & {
  /** Enlace oficial, guía, formato y ejemplo, ya combinados con lo que cambió el equipo. */
  recursos: RecursosVisibles;
  /** Solo en el informe de causas: la última redacción con IA. */
  redaccion: RedaccionInforme | null;
  /**
   * Puede cambiar sus respuestas: el documento no está completo, o lo completó él mismo
   * respondiendo «No» (lo que aprobó el equipo ya no se cambia).
   */
  respuestaEditable: boolean;
};

export type MisDocumentos =
  | { estado: "sin_migracion" }
  | { estado: "sin_expediente" }
  | {
      estado: "ok";
      nombre: string;
      consentimientoVigente: boolean;
      documentos: DocumentoPortal[];
      resumen: ResumenDocumentos;
      /** Hay una IA configurada para ayudar a redactar el informe de causas. */
      iaDisponible: boolean;
    };

/** Documentos del cliente que tiene la sesión, en el orden del proceso. */
export async function obtenerMisDocumentos(): Promise<MisDocumentos> {
  const usuario = await requerirCliente();
  const supabase = await createClient();

  const [cliente, consentimiento, recursos, ia] = await Promise.all([
    supabase
      .from("clientes")
      .select("id, nombre_completo")
      .eq("perfil_id", usuario.id)
      .maybeSingle(),
    supabase
      .from("consentimientos")
      .select("id")
      .eq("perfil_id", usuario.id)
      .eq("tipo", "tratamiento_datos")
      .eq("version", siteConfig.legal.politicaDatosVersion)
      .maybeSingle(),
    listarRecursosDocumentos().catch(() => ({}) as Record<string, RecursoDocumento>),
    supabase.rpc("ia_asistente_disponible"),
  ]);
  if (cliente.error) throw cliente.error;
  if (consentimiento.error) throw consentimiento.error;
  if (!cliente.data) return { estado: "sin_expediente" };

  const [documentos, redacciones] = await Promise.all([
    supabase
      .from("documentos_requeridos")
      .select(COLUMNAS_DOCUMENTO)
      .eq("cliente_id", cliente.data.id)
      .order("orden")
      .order("created_at"),
    supabase
      .from("documentos_redacciones")
      .select(`${COLUMNAS_REDACCION}, documento_id`)
      .eq("cliente_id", cliente.data.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (faltaMigracion(documentos.error)) return { estado: "sin_migracion" };
  if (documentos.error) throw documentos.error;

  const ultimaPorDocumento = new Map<string, RedaccionInforme>();
  for (const fila of redacciones.data ?? []) {
    if (!ultimaPorDocumento.has(fila.documento_id)) {
      ultimaPorDocumento.set(fila.documento_id, aRedaccion(fila));
    }
  }

  const lista: DocumentoPortal[] = documentos.data.map((fila) => ({
    ...aDocumento(fila, usuario.id),
    recursos: recursosVisibles(fila.tipo, recursos[fila.tipo]),
    redaccion: ultimaPorDocumento.get(fila.id) ?? null,
    respuestaEditable: fila.estado !== "aprobado" || fila.revisado_por === usuario.id,
  }));
  return {
    estado: "ok",
    nombre: cliente.data.nombre_completo,
    consentimientoVigente: Boolean(consentimiento.data),
    documentos: lista,
    resumen: resumirDocumentos(lista),
    iaDisponible: ia.error ? false : Boolean(ia.data),
  };
}

/** Resumen para la tarjeta de «Mi proceso»; null si no hay nada que mostrar. */
export async function obtenerResumenMisDocumentos(): Promise<ResumenDocumentos | null> {
  const usuario = await requerirCliente();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documentos_requeridos")
    .select("estado, obligatorio, clientes!inner(perfil_id)")
    .eq("clientes.perfil_id", usuario.id);
  if (error || data.length === 0) return null;
  return resumirDocumentos(data);
}

// ---------------------------------------------------------------------------
// Avisos del portal (campana del cliente)
// ---------------------------------------------------------------------------

export async function obtenerAvisosPortal(limite = 15) {
  const usuario = await requerirCliente();
  const supabase = await createClient();
  const [lista, noLeidas] = await Promise.all([
    supabase
      .from("portal_notificaciones")
      .select("id, titulo, cuerpo, enlace, leida_at, created_at")
      .eq("perfil_id", usuario.id)
      .order("id", { ascending: false })
      .limit(limite),
    supabase
      .from("portal_notificaciones")
      .select("id", { count: "exact", head: true })
      .eq("perfil_id", usuario.id)
      .is("leida_at", null),
  ]);
  if (lista.error || noLeidas.error) return { notificaciones: [], noLeidas: 0 };
  return {
    notificaciones: lista.data.map((n) => ({
      id: n.id,
      titulo: n.titulo,
      cuerpo: n.cuerpo,
      enlace: n.enlace,
      leida: n.leida_at !== null,
      createdAt: n.created_at,
    })),
    noLeidas: noLeidas.count ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Panel (administradores y abogados)
// ---------------------------------------------------------------------------

export type EntradaHistorial = {
  id: number;
  documentoId: string | null;
  documento: string;
  accion: string;
  detalle: string | null;
  autor: string | null;
  fecha: string;
};

export type DocumentoEquipo = DocumentoCliente & {
  /** Informe de causas: la última redacción con IA (relato del cliente y texto aprobado). */
  redaccion: RedaccionInforme | null;
};

export type DocumentosDeCliente =
  | { disponible: false }
  | {
      disponible: true;
      documentos: DocumentoEquipo[];
      resumen: ResumenDocumentos;
      historial: EntradaHistorial[];
      /** Faltan documentos de la lista base (p. ej. se quitaron): se puede restablecer. */
      faltaListaBase: boolean;
    };

/** Documentos de un cliente para su ficha en el panel. */
export async function obtenerDocumentosCliente(clienteId: string): Promise<DocumentosDeCliente> {
  await requerirEquipo();
  const supabase = await createClient();

  const [documentos, cliente, historial, redacciones] = await Promise.all([
    supabase
      .from("documentos_requeridos")
      .select(COLUMNAS_DOCUMENTO)
      .eq("cliente_id", clienteId)
      .order("orden")
      .order("created_at"),
    supabase.from("clientes").select("perfil_id").eq("id", clienteId).maybeSingle(),
    supabase
      .from("documentos_historial")
      .select(
        "id, documento_id, documento_nombre, accion, detalle, created_at, autor:perfiles(nombre_completo, email)",
      )
      .eq("cliente_id", clienteId)
      .order("id", { ascending: false })
      .limit(80),
    supabase
      .from("documentos_redacciones")
      .select(`${COLUMNAS_REDACCION}, documento_id`)
      .eq("cliente_id", clienteId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (faltaMigracion(documentos.error)) return { disponible: false };
  if (documentos.error) throw documentos.error;
  if (cliente.error) throw cliente.error;

  const perfilCliente = cliente.data?.perfil_id ?? null;
  // Para el equipo: la última aprobada o, si no hay, la más reciente.
  const redaccionPorDocumento = new Map<string, RedaccionInforme>();
  for (const fila of redacciones.data ?? []) {
    const actual = redaccionPorDocumento.get(fila.documento_id);
    if (!actual || (actual.estado !== "aprobada" && fila.estado === "aprobada")) {
      redaccionPorDocumento.set(fila.documento_id, aRedaccion(fila));
    }
  }
  const lista: DocumentoEquipo[] = documentos.data.map((fila) => ({
    ...aDocumento(fila, perfilCliente),
    redaccion: redaccionPorDocumento.get(fila.id) ?? null,
  }));
  const tiposBase = new Set(lista.filter((d) => d.origen === "automatico").map((d) => d.tipo));

  return {
    disponible: true,
    documentos: lista,
    resumen: resumirDocumentos(lista),
    historial: (historial.data ?? []).map((h) => ({
      id: h.id,
      documentoId: h.documento_id,
      documento: h.documento_nombre,
      accion: h.accion,
      detalle: h.detalle,
      autor: h.autor ? h.autor.nombre_completo?.trim() || h.autor.email : null,
      fecha: h.created_at,
    })),
    faltaListaBase: tiposBase.size < 10,
  };
}

export const VISTAS_BANDEJA = ["por_revisar", "rechazados", "pendientes"] as const;
export type VistaBandeja = (typeof VISTAS_BANDEJA)[number];

const ESTADOS_POR_VISTA: Record<VistaBandeja, EstadoDocumento[]> = {
  por_revisar: ["cargado", "en_revision"],
  rechazados: ["rechazado"],
  pendientes: ["pendiente"],
};

const LIMITE_BANDEJA = 300;

export type GrupoBandeja = {
  cliente: { id: string; nombre: string };
  documentos: DocumentoCliente[];
};

export type BandejaDocumentos =
  | { disponible: false }
  | {
      disponible: true;
      vista: VistaBandeja;
      conteos: Record<VistaBandeja, number>;
      grupos: GrupoBandeja[];
    };

/** Documentos de todos los clientes en un estado, agrupados por cliente. */
export async function obtenerBandejaDocumentos(vista: VistaBandeja): Promise<BandejaDocumentos> {
  await requerirEquipo();
  const supabase = await createClient();

  const contar = (estados: EstadoDocumento[]) =>
    supabase
      .from("documentos_requeridos")
      .select("id", { count: "exact", head: true })
      .in("estado", estados);

  const [lista, porRevisar, rechazados, pendientes] = await Promise.all([
    supabase
      .from("documentos_requeridos")
      .select(`${COLUMNAS_DOCUMENTO}, clientes!inner(id, nombre_completo, perfil_id)`)
      .in("estado", ESTADOS_POR_VISTA[vista])
      // Lo que lleva más tiempo esperando, primero.
      .order(vista === "por_revisar" ? "cargado_at" : "updated_at", { ascending: true })
      .limit(LIMITE_BANDEJA),
    contar(ESTADOS_POR_VISTA.por_revisar),
    contar(ESTADOS_POR_VISTA.rechazados),
    contar(ESTADOS_POR_VISTA.pendientes),
  ]);
  if (faltaMigracion(lista.error)) return { disponible: false };
  if (lista.error) throw lista.error;

  const grupos = new Map<string, GrupoBandeja>();
  for (const fila of lista.data) {
    const { clientes: cliente } = fila;
    const grupo = grupos.get(cliente.id) ?? {
      cliente: { id: cliente.id, nombre: cliente.nombre_completo },
      documentos: [],
    };
    grupo.documentos.push(aDocumento(fila, cliente.perfil_id));
    grupos.set(cliente.id, grupo);
  }

  return {
    disponible: true,
    vista,
    conteos: {
      por_revisar: porRevisar.count ?? 0,
      rechazados: rechazados.count ?? 0,
      pendientes: pendientes.count ?? 0,
    },
    grupos: [...grupos.values()],
  };
}

/** Contador del menú: documentos cargados por los clientes que esperan revisión del equipo. */
export async function contarDocumentosPorRevisar(): Promise<number> {
  await requerirEquipo();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("documentos_requeridos")
    .select("id", { count: "exact", head: true })
    .in("estado", ESTADOS_POR_VISTA.por_revisar);
  return error ? 0 : (count ?? 0);
}

// ---------------------------------------------------------------------------
// Expediente básico para el abogado
// ---------------------------------------------------------------------------

export type ClienteBasico = {
  id: string;
  nombreCompleto: string;
  email: string;
  telefono: string | null;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  ciudad: string | null;
  createdAt: string;
  tieneCuenta: boolean;
};

/** Datos de contacto e identificación de un cliente (lo que necesita el abogado). */
export async function obtenerClienteBasico(clienteId: string): Promise<ClienteBasico | null> {
  await requerirEquipo();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clientes")
    .select(
      "id, nombre_completo, email, telefono, tipo_documento, numero_documento, ciudad, perfil_id, created_at",
    )
    .eq("id", clienteId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    nombreCompleto: data.nombre_completo,
    email: data.email,
    telefono: data.telefono,
    tipoDocumento: data.tipo_documento,
    numeroDocumento: data.numero_documento,
    ciudad: data.ciudad,
    createdAt: data.created_at,
    tieneCuenta: data.perfil_id !== null,
  };
}

/** Lista simple de expedientes para el abogado (sin propuestas ni pagos). */
export async function listarClientesEquipo(busqueda?: string) {
  await requerirEquipo();
  const supabase = await createClient();
  let consulta = supabase
    .from("clientes")
    .select("id, nombre_completo, email, telefono, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const texto = busqueda?.trim().replace(/[%,()]/g, " ");
  if (texto) {
    consulta = consulta.or(`nombre_completo.ilike.%${texto}%,email.ilike.%${texto}%`);
  }
  const { data, error } = await consulta;
  if (error) throw error;
  return data.map((c) => ({
    id: c.id,
    nombre: c.nombre_completo,
    email: c.email,
    telefono: c.telefono,
    createdAt: c.created_at,
  }));
}
