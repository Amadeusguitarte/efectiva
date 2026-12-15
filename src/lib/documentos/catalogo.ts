/**
 * Catálogo de los documentos del proceso de insolvencia. Los 10 primeros (TIPOS_BASE) son la
 * lista que recibe todo cliente, según el Word «MÓDULO DE DOCUMENTOS – PORTAL DEL CLIENTE»; los
 * demás son extras que el equipo puede pedir a mano.
 *
 * Cada tipo trae todo lo que el cliente necesita dentro de su tarjeta: qué es, cómo conseguirlo,
 * enlaces oficiales y la guía paso a paso. El equipo puede cambiar el enlace, la guía, el formato
 * y el ejemplo desde Configuración → Formatos y guías (tabla `documentos_recursos`); lo que no
 * cambie usa lo de aquí. Módulo puro: lo usan el portal, el panel y las pruebas.
 */

export const TIPOS_BASE = [
  "cedula",
  "informe_causas",
  "datacredito",
  "relacion_bienes",
  "procesos_judiciales",
  "ingresos",
  "sociedad_conyugal",
  "obligaciones_alimentarias",
  "redam",
  "gastos_familiares",
] as const;
export type TipoBase = (typeof TIPOS_BASE)[number];

export const TIPOS_EXTRA = [
  "certificado_deuda",
  "certificado_tradicion",
  "certificado_vehiculo",
  "extractos_bancarios",
  "otro",
] as const;

export const TIPOS_DOCUMENTO = [...TIPOS_BASE, ...TIPOS_EXTRA] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export function esTipoDocumento(valor: unknown): valor is TipoDocumento {
  return typeof valor === "string" && (TIPOS_DOCUMENTO as readonly string[]).includes(valor);
}

export function esTipoBase(valor: unknown): valor is TipoBase {
  return typeof valor === "string" && (TIPOS_BASE as readonly string[]).includes(valor);
}

/**
 * Cómo se completa cada documento:
 * - archivo: se sube uno o varios archivos.
 * - informe: plantilla Word, documento propio o redacción con ayuda de IA.
 * - pregunta_procesos: «¿Tienes procesos judiciales?»; si es «Sí», formato y carga.
 * - formulario_sociedad: dos preguntas de sí o no.
 * - formulario_alimentos: «¿Tienes obligaciones alimentarias?»; si es «Sí», una lista.
 */
export type ModoDocumento =
  "archivo" | "informe" | "pregunta_procesos" | "formulario_sociedad" | "formulario_alimentos";

export type IconoDocumento =
  | "identificacion"
  | "informe"
  | "credito"
  | "casa"
  | "juzgado"
  | "ingresos"
  | "anillos"
  | "familia"
  | "certificado"
  | "gastos"
  | "documento"
  | "vehiculo"
  | "banco";

export type EnlaceOficial = { texto: string; url: string };

export type InfoDocumento = {
  /** Nombre por defecto (el de la lista base sale de la base de datos). */
  nombre: string;
  /** Línea corta bajo el nombre, en la tarjeta. */
  descripcion: string;
  /** Explicación para el cliente al abrir la tarjeta. */
  texto: string;
  icono: IconoDocumento;
  modo: ModoDocumento;
  /** Tiene formato para descargar y diligenciar. */
  formato?: boolean;
  /** Tiene ejemplo diligenciado. */
  ejemplo?: boolean;
  /** Página oficial donde se obtiene («Ir al sitio») y la frase que la acompaña. */
  sitio?: EnlaceOficial;
  /** Guía paso a paso por defecto («Ver paso a paso»). */
  guia?: readonly string[];
  /** Ayudas y consejos dentro de la tarjeta. */
  ayuda?: readonly string[];
  /** Texto del botón de carga. */
  botonSubir?: string;
  /** Ofrece tomar la foto con la cámara del celular. */
  camara?: boolean;
  /** Pregunta inicial de los documentos con preguntas. */
  pregunta?: string;
};

export const FORMATOS_ACEPTADOS = "PDF, Word, Excel o foto (JPG o PNG), de máximo 10 MB cada uno";

export const AYUDA_REDAM =
  "¿Problemas para entrar a la Carpeta Ciudadana? Escribe a soporteccc@mintic.gov.co o llama gratis al 01 8000 914014.";

export const INFO_DOCUMENTO: Record<TipoDocumento, InfoDocumento> = {
  cedula: {
    nombre: "Cédula de ciudadanía",
    descripcion: "Copia legible de tu cédula por ambas caras.",
    texto: "Sube una copia legible de tu cédula por ambas caras.",
    icono: "identificacion",
    modo: "archivo",
    camara: true,
    ayuda: [
      "Puedes subir un solo PDF con las dos caras, o dos fotos: una del frente y otra del reverso.",
      "Pon la cédula sobre una mesa oscura, con buena luz y sin flash.",
      "Revisa que se lean todos los números y la fecha de expedición.",
    ],
  },
  informe_causas: {
    nombre: "Informe de causas de cesación de pagos",
    descripcion: "Explica por qué no puedes cumplir tus obligaciones.",
    texto:
      "Cuéntanos cuáles fueron las situaciones que llevaron a que actualmente no puedas cumplir normalmente con tus obligaciones.",
    icono: "informe",
    modo: "informe",
    formato: true,
    ejemplo: true,
  },
  datacredito: {
    nombre: "Datacrédito",
    descripcion: "Reporte de tu historia crediticia más reciente.",
    texto: "Necesitamos el reporte más reciente de tus obligaciones financieras.",
    icono: "credito",
    modo: "archivo",
    sitio: {
      texto: "Descárgalo directamente desde la página oficial de Datacrédito.",
      url: "https://www.midatacredito.com",
    },
    guia: [
      "Pulsa «Ir al sitio». Se abre Mi Datacrédito, la página oficial de Datacrédito Experian para personas.",
      "Si es tu primera vez, elige «Regístrate» y escribe tu número de cédula, tu correo y tu celular.",
      "Responde las preguntas de seguridad. Son sobre tus propios créditos, por ejemplo con qué banco tienes una tarjeta.",
      "Ya dentro, elige la opción gratuita para consultar tu historia de crédito. No necesitas pagar ningún plan.",
      "Descarga el reporte en PDF. Si no ves el botón, usa la opción de imprimir y elige «Guardar como PDF».",
      "Vuelve aquí y pulsa «Subir Datacrédito».",
    ],
    ayuda: ["Preferiblemente en PDF."],
    botonSubir: "Subir Datacrédito",
  },
  relacion_bienes: {
    nombre: "Relación de bienes del deudor",
    descripcion: "Lista de tus bienes, vehículos o cuentas.",
    texto:
      "Indícanos los bienes que actualmente tienes, como inmuebles, vehículos, cuentas u otros activos.",
    icono: "casa",
    modo: "archivo",
    formato: true,
    ejemplo: true,
  },
  procesos_judiciales: {
    nombre: "Procesos judiciales",
    descripcion: "Procesos iniciados por ti o en tu contra.",
    texto: "Indícanos si tienes actualmente procesos judiciales iniciados por ti o en tu contra.",
    icono: "juzgado",
    modo: "pregunta_procesos",
    formato: true,
    ejemplo: true,
    pregunta: "¿Actualmente tienes procesos judiciales?",
    ayuda: [
      "En el formato anotas, por cada proceso: tipo de proceso, juzgado, número de radicado, demandante, demandado y estado actual.",
      "El número de radicado aparece en las notificaciones o citaciones que te llegaron.",
    ],
  },
  ingresos: {
    nombre: "Ingresos",
    descripcion: "Un documento que muestre tus ingresos actuales.",
    texto: "Sube un documento que nos permita conocer tus ingresos actuales.",
    icono: "ingresos",
    modo: "archivo",
    camara: true,
    ayuda: [
      "Sirve cualquiera de estos: certificado laboral, declaración de ingresos, certificación de un contador u otro documento equivalente.",
      "Puedes subir más de un archivo si lo necesitas.",
    ],
  },
  sociedad_conyugal: {
    nombre: "Sociedad conyugal",
    descripcion: "Dos preguntas sencillas sobre tu estado civil.",
    texto:
      "Responde estas dos preguntas. Según tus respuestas, nuestro equipo podrá pedirte algún documento adicional.",
    icono: "anillos",
    modo: "formulario_sociedad",
  },
  obligaciones_alimentarias: {
    nombre: "Obligaciones alimentarias",
    descripcion: "Cuotas de alimentos que pagas a hijos u otras personas.",
    texto: "Cuéntanos si actualmente pagas cuotas de alimentos.",
    icono: "familia",
    modo: "formulario_alimentos",
    pregunta: "¿Actualmente tienes obligaciones alimentarias?",
  },
  redam: {
    nombre: "Certificado REDAM",
    descripcion: "Certificado de que no estás inscrito en el REDAM.",
    texto: "Necesitamos tu certificado REDAM.",
    icono: "certificado",
    modo: "archivo",
    sitio: {
      texto: "Obtén tu certificado gratis desde la página oficial del Gobierno.",
      url: "https://carpetaciudadana.and.gov.co/inicio-de-sesion",
    },
    guia: [
      "Pulsa «Ir al sitio». Se abre la Carpeta Ciudadana Digital, la página oficial del Gobierno donde se descarga el certificado REDAM. Es gratis.",
      "Si es tu primera vez, pulsa «Regístrate»: ten a mano tu cédula, llena el formulario, crea tu contraseña y confirma la cuenta desde tu correo.",
      "Para entrar, elige «Cédula de ciudadanía», escribe tu número, pulsa «Ingresar» y luego escribe tu contraseña.",
      "La primera vez te pedirá autorizar el acceso a tus datos y aceptar los términos. Acéptalos.",
      "Busca el certificado del REDAM (Registro de Deudores Alimentarios Morosos) y descárgalo en PDF.",
      "Vuelve aquí y pulsa «Subir certificado».",
    ],
    ayuda: ["Preferiblemente en PDF.", AYUDA_REDAM],
    botonSubir: "Subir certificado",
  },
  gastos_familiares: {
    nombre: "Gastos familiares",
    descripcion: "Detalle de tus gastos mensuales.",
    texto: "Indícanos aproximadamente cuáles son tus gastos mensuales.",
    icono: "gastos",
    modo: "archivo",
    formato: true,
    ejemplo: true,
  },

  // ---- Extras que el equipo puede pedir a mano --------------------------------------------
  certificado_deuda: {
    nombre: "Certificado de deuda o extracto",
    descripcion: "Valor exacto de lo que debes a un acreedor.",
    texto:
      "Muestra el valor exacto de lo que debes a este acreedor (capital, intereses y mora). Con él relacionamos tus deudas sin errores.",
    icono: "banco",
    modo: "archivo",
    camara: true,
    guia: [
      "Pide a la entidad un certificado de saldo de la obligación: por su aplicación, su página web, la línea de atención o en una oficina.",
      "Si no te lo entregan, sube el último extracto o estado de cuenta que tengas.",
      "Si la deuda la cobra una casa de cobranza, sube también la carta o el mensaje de cobro donde aparece el valor.",
    ],
    ayuda: ["Deben verse el nombre de la entidad, el número de la obligación y el saldo."],
  },
  certificado_tradicion: {
    nombre: "Certificado de tradición y libertad del inmueble",
    descripcion: "Muestra si tu inmueble tiene hipoteca o embargo.",
    texto:
      "Identifica tus inmuebles y muestra si tienen hipoteca, embargo o patrimonio de familia.",
    icono: "casa",
    modo: "archivo",
    sitio: {
      texto: "Se compra en línea en la página oficial de la Superintendencia de Notariado.",
      url: "https://certificados.supernotariado.gov.co",
    },
    guia: [
      "Pulsa «Ir al sitio».",
      "Elige la oficina de registro de la ciudad del inmueble y escribe el número de matrícula inmobiliaria. Lo encuentras en la escritura o en el recibo del impuesto predial.",
      "Paga el certificado en línea y descárgalo en PDF.",
      "Vuelve aquí y súbelo.",
    ],
    ayuda: [
      "Que no tenga más de 30 días de expedido.",
      "Escribe tú mismo la dirección del sitio: no pagues en enlaces que te lleguen por WhatsApp o por correo.",
    ],
  },
  certificado_vehiculo: {
    nombre: "Documentos del vehículo",
    descripcion: "Licencia de tránsito o certificado del vehículo.",
    texto: "Identifican tus vehículos y si tienen prenda (garantía) a favor de algún acreedor.",
    icono: "vehiculo",
    modo: "archivo",
    camara: true,
    sitio: {
      texto: "Puedes consultar los datos del vehículo con la placa en el RUNT.",
      url: "https://www.runt.gov.co/actores/ciudadano/consulta-de-vehiculos-por-placa",
    },
    ayuda: [
      "Toma una foto de la licencia de tránsito (tarjeta de propiedad) por ambas caras.",
      "Si tienes varios vehículos, sube los documentos de cada uno.",
    ],
  },
  extractos_bancarios: {
    nombre: "Extractos bancarios de los últimos tres meses",
    descripcion: "Extractos de tus cuentas de los últimos tres meses.",
    texto: "Ayudan a soportar tus ingresos y tus gastos mensuales.",
    icono: "banco",
    modo: "archivo",
    guia: [
      "Entra a la banca en línea o a la aplicación de tu banco.",
      "Descarga en PDF los extractos de los últimos tres meses de cada cuenta.",
      "Vuelve aquí y súbelos; puedes subir varios archivos.",
    ],
    ayuda: ["Sube los PDF que descargas del banco, no capturas de pantalla."],
  },
  otro: {
    nombre: "Otro documento",
    descripcion: "Un documento adicional para tu caso.",
    texto: "Es un documento adicional que nuestro equipo necesita para tu caso.",
    icono: "documento",
    modo: "archivo",
    camara: true,
    ayuda: ["Si tienes dudas, escríbenos por WhatsApp antes de subirlo."],
  },
};

/** Información del tipo; los tipos desconocidos (datos antiguos) se tratan como «otro». */
export function infoDocumento(tipo: string): InfoDocumento {
  return esTipoDocumento(tipo) ? INFO_DOCUMENTO[tipo] : INFO_DOCUMENTO.otro;
}

/** Opciones para pedir un documento a mano desde el panel (los extras y «otro»). */
export const OPCIONES_TIPO_DOCUMENTO = TIPOS_EXTRA.map((tipo) => ({
  valor: tipo,
  etiqueta: INFO_DOCUMENTO[tipo].nombre,
}));

/** Tipos cuya guía, enlace, formato o ejemplo puede cambiar el equipo. */
export const TIPOS_CON_RECURSOS = TIPOS_BASE.filter((tipo) => {
  const info = INFO_DOCUMENTO[tipo];
  return Boolean(info.formato || info.ejemplo || info.sitio || info.guia);
});
