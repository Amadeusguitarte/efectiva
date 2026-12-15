import "server-only";

import { siteConfig } from "@/config/site";
import { requerirAdmin, requerirCliente } from "@/lib/auth/sesion";
import {
  ordenarParaCliente,
  resumirDocumentos,
  type EstadoDocumento,
  type ResumenDocumentos,
} from "@/lib/documentos/estados";
import { createClient } from "@/lib/supabase/server";

/**
 * Documentos requeridos de los clientes. Devuelve objetos mínimos: nunca la ruta interna del
 * archivo en Storage (las descargas pasan por /documentos/clientes/[archivoId]).
 */

export const MENSAJE_MIGRACION_DOCUMENTOS =
  "Falta aplicar la migración 20261215110000_documentos_cliente.sql en Supabase para usar los documentos del cliente.";

/** True si el error indica que las tablas de documentos aún no existen en la base. */
function faltaMigracion(error: { code?: string } | null): boolean {
  return error?.code === "PGRST205" || error?.code === "42P01" || error?.code === "PGRST200";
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
  cargadoAt: string | null;
  revisadoAt: string | null;
  archivos: ArchivoDocumento[];
};

const COLUMNAS_DOCUMENTO = `id, tipo, nombre, referencia, instrucciones, obligatorio, orden, origen, estado,
  motivo_rechazo, cargado_at, revisado_at,
  documentos_archivos(id, nombre_original, tipo_mime, tamano, subido_por, created_at)`;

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
  cargado_at: string | null;
  revisado_at: string | null;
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

export type MisDocumentos =
  | { estado: "sin_migracion" }
  | { estado: "sin_expediente" }
  | {
      estado: "ok";
      consentimientoVigente: boolean;
      documentos: DocumentoCliente[];
      resumen: ResumenDocumentos;
    };

/** Documentos del cliente que tiene la sesión, en el orden en que debe atenderlos. */
export async function obtenerMisDocumentos(): Promise<MisDocumentos> {
  const usuario = await requerirCliente();
  const supabase = await createClient();

  const [cliente, consentimiento] = await Promise.all([
    supabase.from("clientes").select("id").eq("perfil_id", usuario.id).maybeSingle(),
    supabase
      .from("consentimientos")
      .select("id")
      .eq("perfil_id", usuario.id)
      .eq("tipo", "tratamiento_datos")
      .eq("version", siteConfig.legal.politicaDatosVersion)
      .maybeSingle(),
  ]);
  if (cliente.error) throw cliente.error;
  if (consentimiento.error) throw consentimiento.error;
  if (!cliente.data) return { estado: "sin_expediente" };

  const { data, error } = await supabase
    .from("documentos_requeridos")
    .select(COLUMNAS_DOCUMENTO)
    .eq("cliente_id", cliente.data.id)
    .order("orden")
    .order("created_at");
  if (faltaMigracion(error)) return { estado: "sin_migracion" };
  if (error) throw error;

  const documentos = ordenarParaCliente(data.map((fila) => aDocumento(fila, usuario.id)));
  return {
    estado: "ok",
    consentimientoVigente: Boolean(consentimiento.data),
    documentos,
    resumen: resumirDocumentos(documentos),
  };
}

/** Resumen para la tarjeta de «Mi proceso»; null si no hay nada que mostrar. */
export async function obtenerResumenMisDocumentos(): Promise<ResumenDocumentos | null> {
  const usuario = await requerirCliente();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documentos_requeridos")
    .select("estado, clientes!inner(perfil_id)")
    .eq("clientes.perfil_id", usuario.id);
  if (error || data.length === 0) return null;
  return resumirDocumentos(data);
}

export type DocumentosDeCliente =
  | { disponible: false }
  | {
      disponible: true;
      documentos: DocumentoCliente[];
      resumen: ResumenDocumentos;
      /** Tiene matriz de diagnóstico guardada (de ahí sale la lista automática). */
      tieneMatriz: boolean;
    };

/** Documentos de un cliente para su ficha en el panel. */
export async function obtenerDocumentosCliente(clienteId: string): Promise<DocumentosDeCliente> {
  await requerirAdmin();
  const supabase = await createClient();

  const [documentos, cliente] = await Promise.all([
    supabase
      .from("documentos_requeridos")
      .select(COLUMNAS_DOCUMENTO)
      .eq("cliente_id", clienteId)
      .order("orden")
      .order("created_at"),
    supabase
      .from("clientes")
      .select("perfil_id, diagnosticos(id)")
      .eq("id", clienteId)
      .maybeSingle(),
  ]);
  if (faltaMigracion(documentos.error)) return { disponible: false };
  if (documentos.error) throw documentos.error;
  if (cliente.error) throw cliente.error;

  const perfilCliente = cliente.data?.perfil_id ?? null;
  const lista = documentos.data.map((fila) => aDocumento(fila, perfilCliente));
  return {
    disponible: true,
    documentos: lista,
    resumen: resumirDocumentos(lista),
    tieneMatriz: Boolean(cliente.data?.diagnosticos),
  };
}

export const VISTAS_BANDEJA = ["por_revisar", "rechazados", "pendientes"] as const;
export type VistaBandeja = (typeof VISTAS_BANDEJA)[number];

const ESTADO_POR_VISTA: Record<VistaBandeja, EstadoDocumento> = {
  por_revisar: "cargado",
  rechazados: "rechazado",
  pendientes: "pendiente",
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
  await requerirAdmin();
  const supabase = await createClient();

  const contar = (estado: EstadoDocumento) =>
    supabase
      .from("documentos_requeridos")
      .select("id", { count: "exact", head: true })
      .eq("estado", estado);

  const [lista, porRevisar, rechazados, pendientes] = await Promise.all([
    supabase
      .from("documentos_requeridos")
      .select(`${COLUMNAS_DOCUMENTO}, clientes!inner(id, nombre_completo, perfil_id)`)
      .eq("estado", ESTADO_POR_VISTA[vista])
      // Lo que lleva más tiempo esperando, primero.
      .order(vista === "por_revisar" ? "cargado_at" : "updated_at", { ascending: true })
      .limit(LIMITE_BANDEJA),
    contar("cargado"),
    contar("rechazado"),
    contar("pendiente"),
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

/** Contador del menú: documentos cargados por los clientes que el equipo no ha revisado. */
export async function contarDocumentosPorRevisar(): Promise<number> {
  await requerirAdmin();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("documentos_requeridos")
    .select("id", { count: "exact", head: true })
    .eq("estado", "cargado");
  return error ? 0 : (count ?? 0);
}
