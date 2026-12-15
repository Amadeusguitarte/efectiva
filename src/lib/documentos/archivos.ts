/**
 * Reglas de los archivos que se cargan para los documentos del cliente. Las mismas que aplica el
 * bucket «documentos-clientes» y la tabla `documentos_archivos`; aquí se validan antes de subir
 * para dar un mensaje claro.
 */

export const BUCKET_DOCUMENTOS_CLIENTES = "documentos-clientes";

export const TAMANO_MAXIMO_ARCHIVO = 10 * 1024 * 1024;

export const TIPOS_ARCHIVO = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;
export type TipoArchivo = (typeof TIPOS_ARCHIVO)[number];

const EXTENSION_POR_TIPO: Record<TipoArchivo, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

const TIPO_POR_EXTENSION: Record<string, TipoArchivo> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Valor del atributo `accept` del selector de archivos. */
export const ACEPTAR_ARCHIVOS = [
  ...TIPOS_ARCHIVO,
  ".heic",
  ".heif",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
].join(",");

/** Solo fotos, para el botón «Tomar foto» (abre la cámara del celular). */
export const ACEPTAR_FOTOS = "image/*";

/** Es una imagen (se puede mostrar en miniatura). */
export function esImagen(tipo: string): boolean {
  return tipo.startsWith("image/");
}

export function esTipoArchivo(valor: unknown): valor is TipoArchivo {
  return typeof valor === "string" && (TIPOS_ARCHIVO as readonly string[]).includes(valor);
}

export function extensionDeTipo(tipo: TipoArchivo): string {
  return EXTENSION_POR_TIPO[tipo];
}

/**
 * Tipo del archivo. Algunos navegadores no reconocen las fotos HEIC del iPhone y las entregan
 * sin tipo: en ese caso se deduce por la extensión.
 */
export function tipoDeArchivo(nombre: string, tipoNavegador: string): TipoArchivo | null {
  const tipo = tipoNavegador.toLowerCase() === "image/jpg" ? "image/jpeg" : tipoNavegador;
  if (esTipoArchivo(tipo)) return tipo;
  if (tipo && tipo !== "application/octet-stream") return null;
  const extension = nombre.split(".").pop()?.toLowerCase() ?? "";
  return TIPO_POR_EXTENSION[extension] ?? null;
}

export type ResultadoValidacionArchivo =
  { ok: true; tipo: TipoArchivo } | { ok: false; mensaje: string };

export function validarArchivo(archivo: {
  nombre: string;
  tipo: string;
  tamano: number;
}): ResultadoValidacionArchivo {
  const tipo = tipoDeArchivo(archivo.nombre, archivo.tipo);
  if (!tipo) {
    return {
      ok: false,
      mensaje: `«${archivo.nombre}» no se puede subir. Sube un PDF, un Word, un Excel o una foto (JPG o PNG).`,
    };
  }
  if (archivo.tamano <= 0) {
    return { ok: false, mensaje: `«${archivo.nombre}» está vacío.` };
  }
  if (archivo.tamano > TAMANO_MAXIMO_ARCHIVO) {
    return {
      ok: false,
      mensaje: `«${archivo.nombre}» pesa ${formatearTamano(archivo.tamano)} y el máximo es 10 MB. Tómale una foto con menos calidad o divídelo en varios archivos.`,
    };
  }
  return { ok: true, tipo };
}

export function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
}

/** Nombre seguro para guardar y mostrar (sin rutas ni caracteres de control). */
export function nombreArchivoSeguro(nombre: string): string {
  const base = nombre.split(/[\\/]/).pop() ?? "";
  const limpio = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (limpio || "archivo").slice(0, 200);
}

/** Ruta en el bucket: {cliente}/{documento}/{archivo}.{ext}. La decide siempre el servidor. */
export function rutaArchivoDocumento(
  clienteId: string,
  documentoId: string,
  archivoId: string,
  tipo: TipoArchivo,
): string {
  return `${clienteId}/${documentoId}/${archivoId}.${extensionDeTipo(tipo)}`;
}

/** Respuesta de la acción que prepara una carga (URL firmada de subida, de un solo uso). */
export type ResultadoPreparacion =
  { ok: true; url: string; cargaId: string; tipo: TipoArchivo } | { ok: false; mensaje: string };

export type ResultadoOperacion = { ok: true; mensaje?: string } | { ok: false; mensaje: string };
