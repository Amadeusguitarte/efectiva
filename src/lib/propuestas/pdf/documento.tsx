/* eslint-disable jsx-a11y/alt-text -- <Image> de react-pdf no es un <img> del DOM */
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

import { siteConfig } from "@/config/site";
import { formatearPesos } from "@/lib/formato";

import type { ContenidoPropuesta } from "../contenido";
import { FRASES_EN_NEGRITA, TITULOS_SECCIONES } from "../textos-fijos";
import { ENCABEZADO_PROPUESTA, PIE_PROPUESTA } from "./recursos";

/**
 * Propuesta legal en PDF con el formato de la plantilla oficial: encabezado y pie con la marca,
 * tabla de acreencias y las seis secciones. Se renderiza en el servidor con @react-pdf/renderer
 * (fuente Helvetica incorporada, sin archivos externos).
 */

// El separador silábico de react-pdf es para inglés; en español es mejor no partir palabras.
Font.registerHyphenationCallback((palabra) => [palabra]);

const ANCHO_PAGINA = 595.28; // A4 en puntos
const ALTO_ENCABEZADO = (ANCHO_PAGINA * ENCABEZADO_PROPUESTA.alto) / ENCABEZADO_PROPUESTA.ancho;
const ALTO_PIE = (ANCHO_PAGINA * PIE_PROPUESTA.alto) / PIE_PROPUESTA.ancho;

// Medidas tomadas de la propuesta de ejemplo del equipo (Word exportado a PDF, A4).
const AZUL_TABLA = "#4472C4";
const BORDE_TABLA = "#808080";
const TINTA = "#000000";
const NEGRITA = "Helvetica-Bold";
/** Parte visible del pie: la plantilla muestra solo la franja superior de la imagen. */
const PIE_VISIBLE = 60;

const estilos = StyleSheet.create({
  pagina: {
    paddingTop: ALTO_ENCABEZADO + 26,
    paddingBottom: PIE_VISIBLE + 28,
    paddingLeft: 72,
    paddingRight: 68,
    fontFamily: "Helvetica",
    fontSize: 10.6,
    lineHeight: 1.13,
    color: TINTA,
  },
  encabezado: {
    position: "absolute",
    top: 0,
    left: 0,
    width: ANCHO_PAGINA,
    height: ALTO_ENCABEZADO,
  },
  pie: {
    position: "absolute",
    bottom: PIE_VISIBLE - ALTO_PIE,
    left: 0,
    width: ANCHO_PAGINA,
    height: ALTO_PIE,
  },
  pieImagen: { position: "absolute", top: 0, left: 0, width: ANCHO_PAGINA, height: ALTO_PIE },
  pieTexto: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 9.1,
    lineHeight: 1,
  },
  titulo: {
    fontFamily: NEGRITA,
    fontSize: 12,
    textAlign: "center",
    marginTop: 16,
    marginBottom: 34,
  },
  fecha: { fontSize: 11, marginBottom: 36 },
  destinatario: { fontFamily: NEGRITA, fontSize: 11, marginBottom: 6 },
  negrita: { fontFamily: NEGRITA },
  saludo: { fontSize: 12, marginTop: 2, marginBottom: 34 },
  /** Textos variables (los redacta el equipo o la IA). */
  parrafo: { textAlign: "justify", marginBottom: 6 },
  /** Textos fijos de la plantilla. */
  parrafoFijo: { textAlign: "justify", fontSize: 11, lineHeight: 1.32, marginBottom: 8 },
  parrafoGrande: { textAlign: "justify", fontSize: 12, lineHeight: 1.33, marginBottom: 8 },
  seccion: {
    fontFamily: NEGRITA,
    fontSize: 12,
    lineHeight: 1.13,
    marginTop: 4,
    marginBottom: 6,
  },
  subrayado: { textDecoration: "underline" },
  /** La plantilla deja una línea en blanco entre estos párrafos. */
  separado: { marginBottom: 20 },
  tabla: {
    marginTop: 6,
    marginBottom: 18,
    marginHorizontal: 26,
    borderTopWidth: 0.5,
    borderLeftWidth: 0.5,
    borderColor: BORDE_TABLA,
  },
  fila: { flexDirection: "row" },
  celda: {
    paddingVertical: 1.5,
    paddingHorizontal: 2,
    fontSize: 7.9,
    lineHeight: 1.1,
    textAlign: "center",
    borderRightWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: BORDE_TABLA,
    justifyContent: "center",
  },
  celdaEncabezado: {
    backgroundColor: AZUL_TABLA,
    color: "#FFFFFF",
    fontFamily: NEGRITA,
    paddingVertical: 3,
  },
  ruta: { fontSize: 9.1, lineHeight: 1.1, marginBottom: 6.5 },
  cierre: { fontSize: 12, lineHeight: 1.33 },
  firmaEspacio: { height: 58 },
  firmaImagen: {
    height: 54,
    maxWidth: 200,
    objectFit: "contain",
    objectPositionX: 0,
    marginTop: 2,
    marginBottom: 2,
  },
  firmaLinea: { fontSize: 12, lineHeight: 1.75 },
  alerta: {
    borderWidth: 1,
    borderColor: "#B91C1C",
    backgroundColor: "#FEF2F2",
    padding: 8,
    marginBottom: 12,
    color: "#991B1B",
    fontSize: 9.5,
  },
});

const COLUMNAS: { titulo: string; ancho: string }[] = [
  { titulo: "CLASE", ancho: "13.6%" },
  { titulo: "ACREEDOR", ancho: "17.7%" },
  { titulo: "CONCEPTO", ancho: "22%" },
  { titulo: "VR. ADEUDADO", ancho: "16.9%" },
  { titulo: "TIPO DE GARANTÍA", ancho: "17.7%" },
  { titulo: "MORA", ancho: "12.1%" },
];

/**
 * Devuelve el texto con negritas: lo marcado entre dos asteriscos (`**$1.066.000**`, como lo
 * escriben la IA y el equipo) y las frases fijas que la plantilla resalta.
 */
export function resaltar(texto: string, frases: readonly string[] = FRASES_EN_NEGRITA) {
  const escapar = (f: string) => f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patron = new RegExp(`(\\*\\*[^*]+?\\*\\*|${frases.map(escapar).join("|")})`);
  return texto
    .split(patron)
    .filter((parte) => parte !== "")
    .map((parte, indice) => {
      const marcada = /^\*\*[^*]+\*\*$/.test(parte);
      if (!marcada && !frases.includes(parte)) return parte.replace(/\*\*/g, "");
      return (
        <Text key={indice} style={estilos.negrita}>
          {marcada ? parte.slice(2, -2) : parte}
        </Text>
      );
    });
}

type Tamano = "variable" | "fijo" | "grande";

const ESTILO_PARRAFO = {
  variable: estilos.parrafo,
  fijo: estilos.parrafoFijo,
  grande: estilos.parrafoGrande,
} as const;

function Parrafo({
  children,
  tamano = "variable",
  separado = false,
}: {
  children: React.ReactNode;
  tamano?: Tamano;
  separado?: boolean;
}) {
  return (
    <Text style={separado ? [ESTILO_PARRAFO[tamano], estilos.separado] : ESTILO_PARRAFO[tamano]}>
      {children}
    </Text>
  );
}

/** Párrafos con sus negritas. Los variables (equipo o IA) van en letra algo menor, como en la plantilla. */
function Parrafos({
  textos,
  tamano,
  separados = false,
}: {
  textos: readonly string[];
  tamano?: Tamano;
  separados?: boolean;
}) {
  return textos.map((parrafo, indice) => (
    <Parrafo key={indice} tamano={tamano} separado={separados && indice < textos.length - 1}>
      {resaltar(parrafo)}
    </Parrafo>
  ));
}

/** Firma escaneada de la abogada (PNG o JPG del bucket privado «configuracion»). */
export type FirmaPropuesta = { data: Buffer; format: "png" | "jpg" };

function Seccion({ numero, titulo }: { numero: number; titulo: string }) {
  return (
    <Text style={estilos.seccion} minPresenceAhead={40}>
      {numero}. <Text style={estilos.subrayado}>{titulo}</Text>
    </Text>
  );
}

function Celda({
  ancho,
  encabezado,
  children,
}: {
  ancho: string;
  encabezado?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[estilos.celda, { width: ancho }, encabezado ? estilos.celdaEncabezado : {}]}>
      <Text>{children}</Text>
    </View>
  );
}

function TablaAcreencias({ contenido }: { contenido: ContenidoPropuesta }) {
  return (
    <View style={estilos.tabla}>
      <View style={estilos.fila}>
        {COLUMNAS.map((columna) => (
          <Celda key={columna.titulo} ancho={columna.ancho} encabezado>
            {columna.titulo}
          </Celda>
        ))}
      </View>
      {contenido.acreencias.map((a, indice) => (
        <View key={indice} style={estilos.fila} wrap={false}>
          <Celda ancho={COLUMNAS[0]!.ancho}>{a.clase}</Celda>
          <Celda ancho={COLUMNAS[1]!.ancho}>{a.acreedor}</Celda>
          <Celda ancho={COLUMNAS[2]!.ancho}>{a.concepto || "—"}</Celda>
          <Celda ancho={COLUMNAS[3]!.ancho}>{formatearPesos(a.valorAdeudado)}</Celda>
          <Celda ancho={COLUMNAS[4]!.ancho}>{a.tipoGarantia}</Celda>
          <Celda ancho={COLUMNAS[5]!.ancho}>{a.mora}</Celda>
        </View>
      ))}
    </View>
  );
}

export function DocumentoPropuesta({
  contenido: c,
  firma = null,
}: {
  contenido: ContenidoPropuesta;
  firma?: FirmaPropuesta | null;
}) {
  return (
    <Document
      title={`Propuesta legal - ${c.nombreCliente}`}
      author={siteConfig.name}
      subject={c.titulo}
      language="es"
    >
      <Page size="A4" style={estilos.pagina}>
        <Image fixed src={ENCABEZADO_PROPUESTA.uri} style={estilos.encabezado} />
        <View fixed style={estilos.pie}>
          <Image src={PIE_PROPUESTA.uri} style={estilos.pieImagen} />
          <Text style={[estilos.pieTexto, { top: 8 }]}>Tel: {c.membrete.telefonos}</Text>
          <Text style={[estilos.pieTexto, { top: 20 }]}>Email: {c.membrete.email}</Text>
          <Text style={[estilos.pieTexto, { top: 45 }]}>{c.membrete.direccion}</Text>
        </View>

        {c.errores.length > 0 ? (
          <View style={estilos.alerta}>
            <Text style={estilos.negrita}>REQUIERE REVISIÓN ANTES DE GENERAR PROPUESTA</Text>
            {c.errores.map((error, indice) => (
              <Text key={indice}>• {error}</Text>
            ))}
          </View>
        ) : null}

        <Text style={estilos.titulo}>{c.titulo}</Text>
        <Text style={estilos.fecha}>{c.lugarYFecha}</Text>
        <Text style={estilos.destinatario}>{c.tratamiento}</Text>
        <Text style={estilos.destinatario}>{c.nombreCliente}</Text>
        <Text style={estilos.saludo}>{c.saludo}</Text>
        <Parrafo tamano="grande" separado>
          {c.introduccion}
        </Parrafo>

        <Seccion numero={1} titulo={TITULOS_SECCIONES.situacionEconomica} />
        <Parrafos textos={c.situacionEconomica} />
        <Parrafo>{c.pasivo}</Parrafo>
        <TablaAcreencias contenido={c} />
        <Parrafos textos={c.analisisAcreencias} />

        <Seccion numero={2} titulo={TITULOS_SECCIONES.situacionLegal} />
        <Parrafos textos={c.situacionLegal} />

        <Seccion numero={3} titulo={TITULOS_SECCIONES.recomendacion} />
        <Parrafos textos={c.recomendacion} />
        <Parrafo tamano="fijo">{resaltar(c.parrafoFijoRecomendacion)}</Parrafo>

        <Seccion numero={4} titulo={TITULOS_SECCIONES.honorarios} />
        <Parrafos textos={c.honorarios} />

        <Seccion numero={5} titulo={TITULOS_SECCIONES.gestion} />
        <Parrafos textos={c.gestion} tamano="fijo" separados />

        <Seccion numero={6} titulo={TITULOS_SECCIONES.idoneidad} />
        <Parrafos textos={c.idoneidad.parrafos} tamano="fijo" />
        {c.idoneidad.rutaConsulta.map((linea, indice) => (
          <Text key={indice} style={estilos.ruta}>
            {linea}
          </Text>
        ))}
        <Parrafos textos={c.idoneidad.cierre} tamano="grande" separados />

        <View wrap={false}>
          <Text style={estilos.cierre}>{c.despedida}</Text>
          <Text style={[estilos.cierre, { marginTop: 6 }]}>{c.cordialmente}</Text>
          {firma ? (
            <Image src={firma} style={estilos.firmaImagen} />
          ) : (
            <View style={estilos.firmaEspacio} />
          )}
          <Text style={[estilos.firmaLinea, estilos.negrita]}>{c.firma.nombre}</Text>
          <Text style={estilos.firmaLinea}>{c.firma.cargo}</Text>
          <Text style={[estilos.firmaLinea, estilos.negrita]}>{c.firma.empresa}</Text>
        </View>
      </Page>
    </Document>
  );
}

/** Genera el PDF y lo devuelve como bytes listos para la respuesta HTTP. */
export async function renderizarPropuestaPdf(
  contenido: ContenidoPropuesta,
  firma: FirmaPropuesta | null = null,
): Promise<Uint8Array<ArrayBuffer>> {
  const buffer = await renderToBuffer(<DocumentoPropuesta contenido={contenido} firma={firma} />);
  return new Uint8Array(buffer);
}
