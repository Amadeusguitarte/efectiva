/**
 * Borradores de los formatos que el cliente descarga, diligencia y sube en el portal, con un
 * ejemplo ya diligenciado de cada uno. Son borradores: el equipo puede reemplazar el formato o el
 * ejemplo por su propio archivo desde Configuración → Formatos y guías (`documentos_recursos`).
 *
 * Los textos están pensados para personas mayores: frases cortas, sin palabras legales ni citas
 * de normas. Todos los datos de los ejemplos son ficticios.
 *
 * Archivo puro (sin `server-only`): lo usan el generador de Word en el servidor y el portal para
 * mostrar el ejemplo en pantalla.
 */

export const TIPOS_CON_PLANTILLA = [
  "informe_causas",
  "relacion_bienes",
  "procesos_judiciales",
  "gastos_familiares",
] as const;

export type TipoConPlantilla = (typeof TIPOS_CON_PLANTILLA)[number];

export type TablaPlantilla = {
  columnas: string[];
  /** Filas en blanco que trae el formato para diligenciar (además de `filasFijas`). */
  filasVacias: number;
  /** Filas del ejemplo diligenciado; cada una tiene tantas celdas como columnas. */
  ejemplo: string[][];
  /** Fila final con la suma de una columna de valores (índice de la columna). */
  total?: { etiqueta: string; columna: number };
  /** Primera columna ya escrita en el formato en blanco (por ejemplo, los conceptos de gasto). */
  filasFijas?: string[];
};

export type SeccionPlantilla = {
  titulo: string;
  /** Preguntas que guían lo que se escribe en la sección. */
  ayuda: string;
  /** Texto de ejemplo, escrito en primera persona como lo escribiría el cliente. */
  ejemplo: string;
};

export type DefinicionPlantilla = {
  tipo: TipoConPlantilla;
  titulo: string;
  /** Pasos para diligenciar el formato, uno por elemento. */
  instrucciones: string[];
  /** Datos de la persona al inicio del formato. */
  campos: { etiqueta: string; ejemplo: string }[];
  tabla?: TablaPlantilla;
  secciones?: SeccionPlantilla[];
  /** Declaración final, antes de la firma. */
  cierre: string[];
};

export function esTipoConPlantilla(valor: unknown): valor is TipoConPlantilla {
  return typeof valor === "string" && (TIPOS_CON_PLANTILLA as readonly string[]).includes(valor);
}

/** Datos de la persona del ejemplo (ficticios). */
export const PERSONA_EJEMPLO = {
  nombre: "María Pérez Gómez",
  documento: "12.345.678",
  ciudad: "Bogotá",
  fecha: "10 de diciembre de 2026",
} as const;

const CAMPOS_PERSONA: DefinicionPlantilla["campos"] = [
  { etiqueta: "Nombre completo", ejemplo: PERSONA_EJEMPLO.nombre },
  { etiqueta: "Cédula de ciudadanía", ejemplo: PERSONA_EJEMPLO.documento },
  { etiqueta: "Ciudad", ejemplo: PERSONA_EJEMPLO.ciudad },
  { etiqueta: "Fecha", ejemplo: PERSONA_EJEMPLO.fecha },
];

const COMO_ENTREGARLO =
  "Puedes llenarlo en el computador o imprimirlo y llenarlo a mano con letra clara. Después fírmalo y súbelo en el portal: sirve una foto o un PDF.";

export const PLANTILLAS: Record<TipoConPlantilla, DefinicionPlantilla> = {
  informe_causas: {
    tipo: "informe_causas",
    titulo: "Informe de causas de la cesación de pagos",
    instrucciones: [
      "Cuenta con tus propias palabras qué pasó. No necesitas usar palabras legales.",
      "Responde las preguntas de cada parte. Escribe solo hechos reales.",
      "Si no recuerdas una fecha exacta, escribe el mes y el año aproximados.",
      "Si lo prefieres, en el portal puedes escribirlo directamente y te ayudamos a ordenarlo.",
      COMO_ENTREGARLO,
    ],
    campos: CAMPOS_PERSONA,
    secciones: [
      {
        titulo: "1. Mi situación antes de las deudas",
        ayuda:
          "¿A qué te dedicabas? ¿Cuánto ganabas al mes? ¿Cómo pagabas tus obligaciones antes de los problemas?",
        ejemplo:
          "Trabajé durante doce años como auxiliar administrativa en una empresa de transporte, con un salario de $2.300.000 al mes. Con ese ingreso pagaba sin atrasos mis dos tarjetas de crédito y un crédito de libre inversión.",
      },
      {
        titulo: "2. Qué pasó",
        ayuda:
          "¿Qué situaciones te impidieron seguir pagando? Por ejemplo: pérdida del empleo, una enfermedad, una separación, el cierre de un negocio o una emergencia familiar. ¿Cuándo ocurrió?",
        ejemplo:
          "En marzo de 2024 la empresa cerró y quedé sin empleo. Ese mismo año mi mamá se enfermó y tuve que pagar sus medicamentos y sus transportes a las citas médicas.",
      },
      {
        titulo: "3. Cómo llegué a no poder pagar",
        ayuda:
          "¿Qué hiciste para seguir pagando? ¿Pediste otros préstamos o usaste las tarjetas para cubrir otras deudas? ¿Desde cuándo estás atrasado?",
        ejemplo:
          "Usé las tarjetas de crédito para el mercado y los gastos médicos, y pedí un préstamo para ponerme al día. Las cuotas siguieron creciendo y desde agosto de 2024 no he podido pagar ninguna de mis obligaciones.",
      },
      {
        titulo: "4. Mi situación hoy",
        ayuda:
          "¿Cuánto recibes hoy al mes y de dónde sale ese dinero? ¿Quiénes dependen de ti? ¿Qué quieres lograr con tus acreedores?",
        ejemplo:
          "Hoy trabajo por días y recibo cerca de $1.300.000 al mes. Vivo con mi hija de 15 años, que depende de mí. Quiero llegar a un acuerdo con mis acreedores para pagar lo que debo en cuotas que pueda cumplir.",
      },
    ],
    cierre: [
      "Declaro que la información de este informe es verdadera y corresponde a mi situación.",
    ],
  },

  relacion_bienes: {
    tipo: "relacion_bienes",
    titulo: "Relación de bienes del deudor",
    instrucciones: [
      "Escribe en una fila cada bien que tengas: casa, apartamento, lote, carro, moto, cuentas en bancos, CDT, ganado, maquinaria o muebles de valor.",
      "En «Descripción e identificación» anota lo que identifica el bien: la matrícula inmobiliaria, la placa o el banco y los últimos cuatro números de la cuenta.",
      "El valor es aproximado: lo que crees que vale hoy si lo vendieras.",
      "Si el bien tiene hipoteca, prenda o embargo, escribe «Sí» y con qué entidad. Si no, escribe «No».",
      "Si no tienes bienes, escribe «No tengo bienes» en la primera fila y firma el documento.",
      COMO_ENTREGARLO,
    ],
    campos: CAMPOS_PERSONA,
    tabla: {
      columnas: [
        "Tipo de bien",
        "Descripción e identificación",
        "Ubicación",
        "Valor aproximado",
        "¿Tiene hipoteca, prenda o embargo?",
        "Observaciones",
      ],
      filasVacias: 8,
      ejemplo: [
        [
          "Apartamento",
          "Apartamento de 60 m², matrícula inmobiliaria 50C-1234567",
          "Bogotá, barrio Kennedy",
          "$180.000.000",
          "Sí, hipoteca con el Banco Ejemplo",
          "Vivo allí con mi familia",
        ],
        [
          "Carro",
          "Automóvil modelo 2015, placa ABC123",
          "Bogotá",
          "$18.000.000",
          "Sí, prenda con Financiera Ejemplo",
          "Lo uso para trabajar",
        ],
        [
          "Cuenta de ahorros",
          "Banco Ejemplo, cuenta terminada en 4321",
          "Bogotá",
          "$350.000",
          "No",
          "Allí recibo mis ingresos",
        ],
        [
          "Muebles",
          "Nevera, televisor y muebles de sala",
          "Bogotá, en el apartamento",
          "$3.000.000",
          "No",
          "Bienes de uso diario",
        ],
      ],
    },
    cierre: [
      "Declaro que esta es la relación completa de mis bienes y que la información es verdadera.",
    ],
  },

  procesos_judiciales: {
    tipo: "procesos_judiciales",
    titulo: "Relación de procesos judiciales",
    instrucciones: [
      "Escribe en una fila cada proceso judicial que tengas, tanto los que iniciaste tú como los que alguien inició en tu contra.",
      "El juzgado y el número de radicado aparecen en las notificaciones, citaciones o cartas del juzgado que te llegaron.",
      "El número de radicado tiene 23 números. Cópialo completo, sin saltarte ninguno.",
      "En «Estado actual» cuenta en pocas palabras cómo va: si ya te notificaron, si hay embargos o si tienes una audiencia programada.",
      "Si no sabes algún dato, déjalo en blanco. Nuestro equipo te ayudará a completarlo.",
      COMO_ENTREGARLO,
    ],
    campos: CAMPOS_PERSONA,
    tabla: {
      columnas: [
        "Tipo de proceso",
        "Juzgado",
        "Número de radicado",
        "Demandante",
        "Demandado",
        "Estado actual",
      ],
      filasVacias: 6,
      ejemplo: [
        [
          "Proceso ejecutivo (cobro de una deuda)",
          "Juzgado 10 Civil Municipal de Bogotá",
          "11001400301020250012300",
          "Banco Ejemplo",
          "María Pérez Gómez",
          "Ya me notificaron. Hay embargo sobre mi cuenta de ahorros.",
        ],
        [
          "Proceso ejecutivo hipotecario",
          "Juzgado 5 Civil del Circuito de Bogotá",
          "11001310300520240045600",
          "Cooperativa Ejemplo",
          "María Pérez Gómez",
          "Presentaron la demanda. Todavía no me han notificado.",
        ],
      ],
    },
    cierre: [
      "Declaro que estos son todos los procesos judiciales que conozco, iniciados por mí o en mi contra.",
    ],
  },

  gastos_familiares: {
    tipo: "gastos_familiares",
    titulo: "Relación de gastos familiares mensuales",
    instrucciones: [
      "Escribe cuánto gastas al mes, aproximadamente, en cada concepto.",
      "Si en un concepto no gastas nada, escribe 0.",
      "Si un gasto no es de cada mes (por ejemplo, la matrícula del colegio o el SOAT), divide el valor del año entre 12 y anota ese resultado.",
      "En las filas en blanco puedes agregar otros gastos.",
      "Al final, suma todos los valores y escribe el total.",
      COMO_ENTREGARLO,
    ],
    campos: CAMPOS_PERSONA,
    tabla: {
      columnas: ["Concepto", "Valor mensual"],
      filasFijas: [
        "Alimentación (mercado)",
        "Arriendo o cuota de vivienda",
        "Servicios públicos (agua, luz, gas, internet y celular)",
        "Transporte",
        "Salud (medicamentos, citas y exámenes)",
        "Educación (colegio, universidad y útiles)",
        "Vestuario",
        "Cuotas de alimentos (a hijos u otras personas)",
        "Otros",
      ],
      filasVacias: 3,
      ejemplo: [
        ["Alimentación (mercado)", "$1.200.000"],
        ["Arriendo o cuota de vivienda", "$900.000"],
        ["Servicios públicos (agua, luz, gas, internet y celular)", "$350.000"],
        ["Transporte", "$250.000"],
        ["Salud (medicamentos, citas y exámenes)", "$150.000"],
        ["Educación (colegio, universidad y útiles)", "$300.000"],
        ["Vestuario", "$100.000"],
        ["Cuotas de alimentos (a hijos u otras personas)", "$0"],
        ["Otros: aseo y artículos personales", "$120.000"],
      ],
      total: { etiqueta: "Total de gastos mensuales", columna: 1 },
    },
    cierre: [
      "Declaro que estos son, de forma aproximada, mis gastos mensuales y los de las personas que dependen de mí.",
    ],
  },
};

/** Suma una columna de valores en pesos (toma solo los dígitos de cada celda). */
export function sumarColumna(filas: readonly (readonly string[])[], columna: number): number {
  return filas.reduce((suma, fila) => {
    const digitos = (fila[columna] ?? "").replace(/\D/g, "");
    return suma + (digitos ? Number(digitos) : 0);
  }, 0);
}

/** Nombre del archivo descargable: «Formato - Relación de bienes del deudor.docx». */
export function nombreArchivoPlantilla(
  tipo: TipoConPlantilla,
  ejemplo: boolean,
  extension = "docx",
): string {
  return `${ejemplo ? "Ejemplo" : "Formato"} - ${PLANTILLAS[tipo].titulo}.${extension}`;
}
