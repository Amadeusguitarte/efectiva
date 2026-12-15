import { INFO_DOCUMENTO, type TipoDocumento } from "./catalogo";

/**
 * Lista automática de documentos: «el sistema calcula qué falta leyendo la ficha». A partir de la
 * matriz de diagnóstico decide qué pedirle a cada cliente. Funciones puras, con pruebas.
 */

/** Lo que se necesita de la matriz de diagnóstico (independiente del resto de sus campos). */
export type MatrizParaDocumentos = {
  ocupacion: string | null;
  bienes: string | null;
  observacionesJuridicas: string | null;
  situacionUrgencia: string | null;
  obligaciones: { acreedor: string; concepto?: string | null; tipoGarantia?: string | null }[];
};

export type RequisitoSugerido = {
  tipo: TipoDocumento;
  nombre: string;
  referencia: string | null;
  instrucciones: string | null;
  obligatorio: boolean;
  orden: number;
};

export type TipoOcupacion =
  "empleado" | "pensionado" | "independiente" | "sin_ingresos" | "general";

/** Minúsculas, sin tildes y con espacios simples, para comparar textos escritos a mano. */
export function normalizarTexto(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const PATRON_SIN_INGRESOS =
  /\b(desemplead[oa]|cesante|sin (empleo|trabajo|ingresos)|ama de casa|hogar)\b/;
const PATRON_PENSIONADO = /\b(pensionad[oa]|jubilad[oa]|pension)\b/;
const PATRON_INDEPENDIENTE =
  /\b(independiente|contratista|prestacion de servicios|comerciante|negocio propio|emprendedor[a]?|cuenta propia|freelance|conductor de plataforma|taxista|vendedor[a]? (ambulante|informal)|trabajo informal|honorarios)\b/;
const PATRON_EMPLEADO =
  /\b(emplead[oa]|asalariad[oa]|nomina|contrato (a termino|laboral|fijo|indefinido)|funcionari[oa]|servidor[a]? public[oa]|docente|profesor[a]?|operari[oa]|auxiliar|asesor[a]?|analista|enfermer[oa]|vigilante|celador|secretari[oa]|policia|militar|soldado|trabaja (en|para))\b/;

export function clasificarOcupacion(ocupacion: string | null): TipoOcupacion {
  const texto = normalizarTexto(ocupacion);
  if (!texto) return "general";
  if (PATRON_SIN_INGRESOS.test(texto)) return "sin_ingresos";
  if (PATRON_PENSIONADO.test(texto)) return "pensionado";
  if (PATRON_INDEPENDIENTE.test(texto)) return "independiente";
  if (PATRON_EMPLEADO.test(texto)) return "empleado";
  return "general";
}

const INGRESOS_POR_OCUPACION: Record<TipoOcupacion, { nombre: string; instrucciones: string }> = {
  empleado: {
    nombre: "Desprendibles de nómina y certificación laboral",
    instrucciones:
      "Carga tus tres últimos desprendibles de nómina y una certificación laboral reciente (la pides a recursos humanos).",
  },
  pensionado: {
    nombre: "Desprendibles de pago de tu pensión",
    instrucciones:
      "Carga los tres últimos desprendibles de tu pensión. Los descargas en la página de tu fondo de pensiones.",
  },
  independiente: {
    nombre: "Soportes de tus ingresos como independiente",
    instrucciones:
      "Carga una certificación de ingresos firmada por un contador, o tus contratos y los extractos bancarios de los últimos tres meses.",
  },
  sin_ingresos: {
    nombre: "Soporte de tu situación de ingresos",
    instrucciones:
      "Si hoy no tienes ingresos fijos, escríbenos antes de cargar este documento: te diremos cómo certificarlo.",
  },
  general: {
    nombre: INFO_DOCUMENTO.soportes_ingresos.nombre,
    instrucciones: "",
  },
};

const PALABRAS_INMUEBLE =
  /\b(apartamento|apto|casa|lote|finca|inmueble|predio|local|bodega|terreno|parqueadero|garaje|vivienda|apartaestudio|hipoteca(do|da)?)\b/;
const PALABRAS_VEHICULO =
  /\b(carro|vehiculo|moto|motocicleta|camioneta|automovil|camion|taxi|buseta|volqueta|tractomula|campero)\b/;
const PALABRAS_PROCESO =
  /(embarg|proceso (ejecutivo|judicial|juridico)|cobro (pre)?juridico|demanda|juzgado|medida(s)? cautelar|notificaci|mandamiento de pago|secuestro|remate)/;
const NEGACION = /^(no|ni|sin|ningun[oa]?|nada)\b/;

/**
 * True si algún fragmento afirmativo del texto menciona el patrón. Así «no tiene casa ni carro»
 * no cuenta como bienes, pero «casa propia; no tiene carro» sí cuenta la casa.
 */
function mencionaAfirmando(texto: string | null, patron: RegExp): boolean {
  return normalizarTexto(texto)
    .split(/[.;,\n]|\by\b|\be\b/)
    .map((fragmento) => fragmento.trim())
    .some((fragmento) => fragmento && !NEGACION.test(fragmento) && patron.test(fragmento));
}

const LIMITE_REFERENCIA = 120;

function recortar(texto: string, limite: number): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  return limpio.length > limite ? `${limpio.slice(0, limite - 1).trimEnd()}…` : limpio;
}

/** Documentos que corresponde pedirle al cliente según su matriz de diagnóstico. */
export function documentosDesdeMatriz(matriz: MatrizParaDocumentos): RequisitoSugerido[] {
  const lista: RequisitoSugerido[] = [];
  const agregar = (
    tipo: TipoDocumento,
    orden: number,
    extra: Partial<Omit<RequisitoSugerido, "tipo" | "orden">> = {},
  ) =>
    lista.push({
      tipo,
      orden,
      nombre: extra.nombre ?? INFO_DOCUMENTO[tipo].nombre,
      referencia: extra.referencia ?? null,
      instrucciones: extra.instrucciones || null,
      obligatorio: extra.obligatorio ?? true,
    });

  agregar("cedula", 10);
  agregar("redam", 20);
  agregar("soportes_ingresos", 30, INGRESOS_POR_OCUPACION[clasificarOcupacion(matriz.ocupacion)]);

  // Un certificado por acreedor, aunque tenga varias obligaciones con él.
  const acreedores = new Map<string, string>();
  for (const { acreedor } of matriz.obligaciones) {
    const clave = normalizarTexto(acreedor);
    if (clave && !acreedores.has(clave))
      acreedores.set(clave, recortar(acreedor, LIMITE_REFERENCIA));
  }
  [...acreedores.values()].forEach((acreedor, indice) =>
    agregar("certificado_deuda", 40 + Math.min(indice, 29), {
      nombre: `Certificado de deuda o extracto: ${acreedor}`,
      referencia: acreedor,
    }),
  );

  const textoObligaciones = matriz.obligaciones
    .map((o) => [o.concepto, o.tipoGarantia === "hipoteca" ? "hipoteca" : null].join(" "))
    .join(". ");
  const tieneInmueble =
    mencionaAfirmando(matriz.bienes, PALABRAS_INMUEBLE) ||
    matriz.obligaciones.some((o) => o.tipoGarantia === "hipoteca");
  const tieneVehiculo =
    mencionaAfirmando(matriz.bienes, PALABRAS_VEHICULO) ||
    mencionaAfirmando(textoObligaciones, PALABRAS_VEHICULO);
  if (tieneInmueble) agregar("certificado_tradicion", 70);
  if (tieneVehiculo) agregar("certificado_vehiculo", 80);

  const textoJuridico = `${matriz.observacionesJuridicas ?? ""}. ${matriz.situacionUrgencia ?? ""}`;
  if (PALABRAS_PROCESO.test(normalizarTexto(textoJuridico))) agregar("procesos_judiciales", 90);

  return lista;
}

/** Clave para no duplicar: el tipo y la referencia, sin importar mayúsculas ni tildes. */
export function claveRequisito(tipo: string, referencia: string | null): string {
  return `${tipo}|${normalizarTexto(referencia)}`;
}

export type RequisitoExistente = {
  id: string;
  tipo: string;
  referencia: string | null;
  origen: "automatico" | "equipo";
  estado: "pendiente" | "cargado" | "aprobado" | "rechazado";
  archivos: number;
};

/**
 * Qué cambiar al actualizar la lista desde la matriz: agrega lo que falte (sin duplicar lo que ya
 * se pidió, ni siquiera a mano) y quita solo lo automático que ya no aplica y que el cliente no
 * ha empezado a cargar. Lo que tiene archivos o ya se revisó nunca se borra.
 */
export function planSincronizacion(
  existentes: RequisitoExistente[],
  sugeridos: RequisitoSugerido[],
) {
  const actuales = new Set(existentes.map((r) => claveRequisito(r.tipo, r.referencia)));
  const vigentes = new Set(sugeridos.map((r) => claveRequisito(r.tipo, r.referencia)));
  return {
    insertar: sugeridos.filter((r) => !actuales.has(claveRequisito(r.tipo, r.referencia))),
    quitar: existentes
      .filter(
        (r) =>
          r.origen === "automatico" &&
          r.estado === "pendiente" &&
          r.archivos === 0 &&
          !vigentes.has(claveRequisito(r.tipo, r.referencia)),
      )
      .map((r) => r.id),
  };
}
