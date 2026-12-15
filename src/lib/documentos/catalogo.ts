/**
 * Catálogo de los documentos que el equipo pide a los clientes. Cada tipo trae lo que el cliente
 * necesita para conseguirlo por su cuenta: para qué sirve, cómo obtenerlo paso a paso, enlaces
 * oficiales (verificados el 15 dic 2026) y consejos. Módulo puro: lo usan el portal y el panel.
 */

export const TIPOS_DOCUMENTO = [
  "cedula",
  "redam",
  "soportes_ingresos",
  "certificado_deuda",
  "certificado_tradicion",
  "certificado_vehiculo",
  "procesos_judiciales",
  "extractos_bancarios",
  "centrales_riesgo",
  "otro",
] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export function esTipoDocumento(valor: unknown): valor is TipoDocumento {
  return typeof valor === "string" && (TIPOS_DOCUMENTO as readonly string[]).includes(valor);
}

export type EnlaceOficial = { texto: string; url: string };

export type InfoDocumento = {
  /** Nombre por defecto al pedirlo. */
  nombre: string;
  /** Para qué lo necesitamos, en lenguaje sencillo. */
  paraQue: string;
  /** Cómo conseguirlo, paso a paso. */
  pasos: readonly string[];
  enlaces: readonly EnlaceOficial[];
  consejos: readonly string[];
};

export const FORMATOS_ACEPTADOS = "PDF o foto (JPG, PNG, WEBP o HEIC), de máximo 15 MB por archivo";

export const INFO_DOCUMENTO: Record<TipoDocumento, InfoDocumento> = {
  cedula: {
    nombre: "Cédula de ciudadanía (ambas caras)",
    paraQue:
      "Te identifica ante el centro de conciliación o el juzgado que tramita tu proceso de insolvencia.",
    pasos: [
      "Pon tu cédula sobre una superficie oscura y lisa, con buena luz.",
      "Toma una foto de la parte de adelante y otra de la parte de atrás.",
      "Carga las dos fotos aquí, o un solo PDF con ambas caras.",
    ],
    enlaces: [],
    consejos: [
      "Deben leerse todos los números y la fecha de expedición.",
      "Evita el flash: los reflejos tapan los datos.",
    ],
  },
  redam: {
    nombre: "Certificado del REDAM",
    paraQue:
      "El trámite de insolvencia exige demostrar si tienes o no deudas de alimentos en mora. El certificado del Registro de Deudores Alimentarios Morosos (REDAM) lo prueba y es gratuito.",
    pasos: [
      "Entra a la Carpeta Ciudadana Digital e inicia sesión. Si es tu primera vez, regístrate con tu cédula y tu correo.",
      "Busca el certificado del REDAM y descárgalo en PDF.",
      "Carga aquí el PDF tal como lo descargaste.",
    ],
    enlaces: [
      { texto: "Carpeta Ciudadana Digital", url: "https://carpetaciudadana.and.gov.co" },
      { texto: "Información y guía del REDAM (MinTIC)", url: "https://www.redam.gov.co" },
    ],
    consejos: [
      "Carga el PDF original, no una foto de la pantalla.",
      "Descárgalo el mismo mes en que lo cargas.",
    ],
  },
  soportes_ingresos: {
    nombre: "Soportes de tus ingresos",
    paraQue:
      "Permiten demostrar cuánto recibes al mes, que es la base para proponer pagos que puedas cumplir.",
    pasos: [
      "Si eres empleado: tus tres últimos desprendibles de nómina y una certificación laboral reciente, que pides a recursos humanos.",
      "Si eres pensionado: los tres últimos desprendibles de tu pensión, que descargas en la página de tu fondo de pensiones.",
      "Si eres independiente o contratista: una certificación de ingresos firmada por un contador, o tus contratos y los extractos bancarios de los últimos tres meses.",
      "Si no tienes ingresos fijos, escríbenos y te decimos cómo certificarlo.",
    ],
    enlaces: [],
    consejos: ["Puedes cargar varios archivos en este mismo documento."],
  },
  certificado_deuda: {
    nombre: "Certificado de deuda o extracto",
    paraQue:
      "Muestra el valor exacto de lo que debes a cada acreedor (capital, intereses y mora). Con él relacionamos tus deudas sin errores.",
    pasos: [
      "Pide a la entidad un certificado de saldo de la obligación: por su aplicación, su página web, la línea de atención o en una oficina.",
      "Si no te lo entregan, carga el último extracto o estado de cuenta que tengas.",
      "Si la deuda la cobra una casa de cobranza, carga también la carta o el mensaje de cobro donde aparece el valor.",
    ],
    enlaces: [],
    consejos: [
      "Deben verse el nombre de la entidad, el número de la obligación y el saldo.",
      "Si tienes varias obligaciones con la misma entidad, carga aquí el soporte de cada una.",
    ],
  },
  certificado_tradicion: {
    nombre: "Certificado de tradición y libertad del inmueble",
    paraQue:
      "Identifica tus inmuebles y muestra si tienen hipoteca, embargo o patrimonio de familia.",
    pasos: [
      "Entra al sitio oficial de certificados de la Superintendencia de Notariado y Registro.",
      "Elige la oficina de registro de la ciudad del inmueble y escribe el número de matrícula inmobiliaria. Lo encuentras en la escritura o en el recibo del impuesto predial.",
      "Paga el certificado en línea y descárgalo en PDF.",
      "Carga aquí el PDF.",
    ],
    enlaces: [
      {
        texto: "Certificados de la Supernotariado",
        url: "https://certificados.supernotariado.gov.co",
      },
    ],
    consejos: [
      "Que no tenga más de 30 días de expedido.",
      "Si tienes varios inmuebles, carga un certificado por cada uno.",
      "Escribe tú mismo la dirección del sitio: no pagues en enlaces que te lleguen por WhatsApp o por correo.",
    ],
  },
  certificado_vehiculo: {
    nombre: "Documentos del vehículo",
    paraQue: "Identifican tus vehículos y si tienen prenda (garantía) a favor de algún acreedor.",
    pasos: [
      "Toma una foto de la licencia de tránsito (tarjeta de propiedad) por ambas caras.",
      "Si puedes, pide el certificado de tradición del vehículo en el organismo de tránsito (secretaría de movilidad) donde está matriculado.",
      "También puedes consultar los datos del vehículo con la placa en el RUNT.",
    ],
    enlaces: [
      {
        texto: "Consulta de vehículos por placa (RUNT)",
        url: "https://www.runt.gov.co/actores/ciudadano/consulta-de-vehiculos-por-placa",
      },
    ],
    consejos: ["Si tienes varios vehículos, carga los documentos de cada uno."],
  },
  procesos_judiciales: {
    nombre: "Documentos de cobros, procesos o embargos",
    paraQue:
      "Nos muestran las demandas, cobros jurídicos o embargos en tu contra, para pedir su suspensión cuando corresponda.",
    pasos: [
      "Reúne las notificaciones, citaciones, cartas de cobro jurídico, demandas o autos de embargo que hayas recibido.",
      "Si te descuentan de la nómina o de la pensión por un embargo, incluye el desprendible donde aparece el descuento.",
      "Si conoces el número de radicado del proceso, puedes consultarlo en la Consulta de Procesos de la Rama Judicial.",
      "Toma una foto clara de cada página o escanéalas en un solo PDF.",
    ],
    enlaces: [
      {
        texto: "Consulta de Procesos de la Rama Judicial",
        url: "https://consultaprocesos.ramajudicial.gov.co",
      },
    ],
    consejos: ["Si no has recibido ningún documento de este tipo, escríbenos y lo revisamos."],
  },
  extractos_bancarios: {
    nombre: "Extractos bancarios de los últimos tres meses",
    paraQue: "Ayudan a soportar tus ingresos y tus gastos mensuales.",
    pasos: [
      "Entra a la banca en línea o a la aplicación de tu banco.",
      "Descarga en PDF los extractos de los últimos tres meses de cada cuenta.",
      "Cárgalos aquí; puedes subir varios archivos.",
    ],
    enlaces: [],
    consejos: ["Carga los PDF que descargas del banco, no capturas de pantalla."],
  },
  centrales_riesgo: {
    nombre: "Reporte de centrales de riesgo",
    paraQue:
      "Tu historial crediticio muestra todas las deudas reportadas a tu nombre y evita que dejemos por fuera a algún acreedor.",
    pasos: [
      "Consulta tu historial en DataCrédito Experian o en TransUnion (CIFIN), desde sus páginas o aplicaciones oficiales.",
      "Descarga el reporte en PDF y cárgalo aquí.",
    ],
    enlaces: [],
    consejos: ["Consulta tu historial solo en las páginas oficiales de cada central."],
  },
  otro: {
    nombre: "Otro documento",
    paraQue: "Es un documento adicional que nuestro equipo necesita para tu caso.",
    pasos: [
      "Lee las indicaciones del equipo en esta tarjeta.",
      "Si tienes dudas, escríbenos por WhatsApp antes de cargarlo.",
    ],
    enlaces: [],
    consejos: [],
  },
};

/** Opciones para pedir un documento a mano desde el panel. */
export const OPCIONES_TIPO_DOCUMENTO = TIPOS_DOCUMENTO.map((tipo) => ({
  valor: tipo,
  etiqueta: INFO_DOCUMENTO[tipo].nombre,
}));
