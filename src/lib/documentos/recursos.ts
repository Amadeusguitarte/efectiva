import {
  INFO_DOCUMENTO,
  TIPOS_CON_RECURSOS,
  esTipoDocumento,
  type EnlaceOficial,
} from "./catalogo";

/**
 * Formatos, ejemplos, guías y enlaces de cada documento. La aplicación trae un borrador de todo
 * (`catalogo.ts` y `plantillas.ts`); el equipo puede reemplazar cualquier parte desde
 * Configuración → Formatos y guías, y lo que no cambie sigue usando el borrador.
 *
 * Archivo puro: lo usan el panel, el portal y la ruta de descarga.
 */

/** Bucket privado con los archivos propios del equipo (se descargan con URL firmada). */
export const BUCKET_FORMATOS = "documentos-formatos";

export const RECURSO_MAX_BYTES = 10 * 1024 * 1024;

export const MAXIMO_PASOS_GUIA = 15;
export const MAXIMO_CARACTERES_PASO = 300;
/** Límite de la columna `guia` (texto JSON) en la base. */
export const MAXIMO_BYTES_GUIA = 6000;

export const CLASES_RECURSO = ["formato", "ejemplo"] as const;
export type ClaseRecurso = (typeof CLASES_RECURSO)[number];

export function esClaseRecurso(valor: unknown): valor is ClaseRecurso {
  return typeof valor === "string" && (CLASES_RECURSO as readonly string[]).includes(valor);
}

/** Tipos de archivo que el equipo puede subir como formato o ejemplo, con su extensión. */
export const TIPOS_MIME_RECURSO = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
} as const;

export type TipoMimeRecurso = keyof typeof TIPOS_MIME_RECURSO;

const EXTENSIONES: Record<string, TipoMimeRecurso> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Valor del atributo `accept` del selector de archivos. */
export const ACEPTAR_RECURSOS = [
  ...Object.keys(EXTENSIONES).map((extension) => `.${extension}`),
  ...Object.keys(TIPOS_MIME_RECURSO),
].join(",");

export function esTipoMimeRecurso(valor: unknown): valor is TipoMimeRecurso {
  return typeof valor === "string" && Object.hasOwn(TIPOS_MIME_RECURSO, valor);
}

/** Tipo del archivo según el navegador o, si no lo informa, según la extensión del nombre. */
export function tipoMimeRecurso(nombre: string, tipoNavegador: string): TipoMimeRecurso | null {
  if (esTipoMimeRecurso(tipoNavegador)) return tipoNavegador;
  const extension = nombre.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSIONES[extension] ?? null;
}

/** Tipos de documento cuya guía, enlace, formato o ejemplo puede cambiar el equipo. */
export function esTipoConRecursos(valor: unknown): valor is (typeof TIPOS_CON_RECURSOS)[number] {
  return typeof valor === "string" && (TIPOS_CON_RECURSOS as readonly string[]).includes(valor);
}

/** Formato y ejemplo que tiene el documento (según el catálogo). */
export function clasesDisponibles(tipo: string): ClaseRecurso[] {
  if (!esTipoDocumento(tipo)) return [];
  const info = INFO_DOCUMENTO[tipo];
  return CLASES_RECURSO.filter((clase) => (clase === "formato" ? info.formato : info.ejemplo));
}

/** Ruta en el bucket: {tipo}/{clase}-{uuid}.{ext}. La decide siempre el servidor. */
export function rutaArchivoRecurso(
  tipo: string,
  clase: ClaseRecurso,
  id: string,
  tipoMime: TipoMimeRecurso,
): string {
  return `${tipo}/${clase}-${id}.${TIPOS_MIME_RECURSO[tipoMime]}`;
}

export function esRutaRecursoValida(ruta: string, tipo: string, clase: ClaseRecurso): boolean {
  const prefijo = `${tipo}/${clase}-`;
  return (
    ruta.startsWith(prefijo) &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png|docx?|xlsx?)$/.test(
      ruta.slice(prefijo.length),
    )
  );
}

/** Enlace de descarga del formato o del ejemplo (archivo del equipo o borrador en Word). */
export function rutaDescargaRecurso(tipo: string, clase: ClaseRecurso): string {
  return `/documentos/formatos/${tipo}/${clase}`;
}

/** Ajustes del equipo para un tipo de documento (sin rutas internas de Storage). */
export type RecursoDocumento = {
  tipo: string;
  /** Enlace propio del equipo; null usa el del catálogo. */
  enlace: string | null;
  /** Guía propia del equipo; null usa la del catálogo. */
  guia: string[] | null;
  /** Nombre del archivo propio del equipo; null usa el borrador de la aplicación. */
  formatoNombre: string | null;
  ejemploNombre: string | null;
  actualizadoAt: string | null;
};

/** Lo que ve el cliente en la tarjeta del documento, ya combinado con los borradores. */
export type RecursosVisibles = {
  sitio: EnlaceOficial | null;
  guia: readonly string[];
  /** «Descargar formato». */
  formatoUrl: string | null;
  /** «Ver ejemplo» como descarga (archivo del equipo o borrador en Word). */
  ejemploUrl: string | null;
  /**
   * El equipo subió su propio ejemplo: muéstralo con `ejemploUrl` en lugar de dibujar el ejemplo
   * de `PLANTILLAS` en pantalla.
   */
  ejemploPersonalizado: boolean;
};

const TEXTO_ENLACE_EQUIPO = "Ábrelo desde la página que te indicamos.";

export function recursosVisibles(
  tipo: string,
  recurso?: RecursoDocumento | null,
): RecursosVisibles {
  const info = esTipoDocumento(tipo) ? INFO_DOCUMENTO[tipo] : null;
  const clases = clasesDisponibles(tipo);
  const enlace = recurso?.enlace ?? null;
  const sitio = enlace
    ? { texto: info?.sitio?.texto ?? TEXTO_ENLACE_EQUIPO, url: enlace }
    : (info?.sitio ?? null);

  return {
    sitio,
    guia: recurso?.guia?.length ? recurso.guia : (info?.guia ?? []),
    formatoUrl: clases.includes("formato") ? rutaDescargaRecurso(tipo, "formato") : null,
    ejemploUrl: clases.includes("ejemplo") ? rutaDescargaRecurso(tipo, "ejemplo") : null,
    ejemploPersonalizado: clases.includes("ejemplo") && Boolean(recurso?.ejemploNombre),
  };
}
