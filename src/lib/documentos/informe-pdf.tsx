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
import { ENCABEZADO_PROPUESTA, PIE_PROPUESTA } from "@/lib/propuestas/pdf/recursos";

import {
  DECLARACION_INFORME,
  TITULO_INFORME,
  bloquesInforme,
  introduccionInforme,
  lugarYFechaInforme,
  type DatosInforme,
} from "./informe-texto";

/**
 * Informe de causas en PDF, con el encabezado y el pie de la plantilla oficial de la propuesta.
 * Mismo contenido que `generarInformeDocx`: lugar y fecha, título, introducción, el texto
 * aprobado, la declaración de veracidad y el espacio para la firma.
 */

// El separador silábico de react-pdf es para inglés; en español es mejor no partir palabras.
Font.registerHyphenationCallback((palabra) => [palabra]);

const ANCHO_PAGINA = 595.28; // A4 en puntos
const ALTO_ENCABEZADO = (ANCHO_PAGINA * ENCABEZADO_PROPUESTA.alto) / ENCABEZADO_PROPUESTA.ancho;
const ALTO_PIE = (ANCHO_PAGINA * PIE_PROPUESTA.alto) / PIE_PROPUESTA.ancho;
/** Parte visible del pie: la plantilla muestra solo la franja superior de la imagen. */
const PIE_VISIBLE = 60;
const NEGRITA = "Helvetica-Bold";
const AZUL_OSCURO = "#1F3864";

const estilos = StyleSheet.create({
  pagina: {
    paddingTop: ALTO_ENCABEZADO + 26,
    paddingBottom: PIE_VISIBLE + 28,
    paddingLeft: 72,
    paddingRight: 68,
    fontFamily: "Helvetica",
    fontSize: 12,
    lineHeight: 1.4,
    color: "#000000",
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
  lugarFecha: { marginBottom: 24 },
  titulo: {
    fontFamily: NEGRITA,
    fontSize: 13,
    textAlign: "center",
    color: AZUL_OSCURO,
    marginBottom: 20,
  },
  subtitulo: { fontFamily: NEGRITA, color: AZUL_OSCURO, marginTop: 6, marginBottom: 6 },
  parrafo: { textAlign: "justify", marginBottom: 10 },
  negrita: { fontFamily: NEGRITA },
  firmaEspacio: { height: 52 },
  firmaLinea: { width: 220, borderTopWidth: 0.8, borderColor: "#000000", marginBottom: 4 },
});

function DocumentoInforme({ datos }: { datos: DatosInforme }) {
  const { phones, email, address } = siteConfig.letterhead;
  return (
    <Document title={TITULO_INFORME} author={datos.nombre.trim()} creator={siteConfig.name}>
      <Page size="A4" style={estilos.pagina}>
        <Image fixed src={ENCABEZADO_PROPUESTA.uri} style={estilos.encabezado} />
        <View fixed style={estilos.pie}>
          <Image src={PIE_PROPUESTA.uri} style={estilos.pieImagen} />
          <Text style={[estilos.pieTexto, { top: 8 }]}>Tel: {phones.join("  ")}</Text>
          <Text style={[estilos.pieTexto, { top: 20 }]}>Email: {email}</Text>
          <Text style={[estilos.pieTexto, { top: 45 }]}>{address}</Text>
        </View>

        <Text style={estilos.lugarFecha}>{lugarYFechaInforme(datos)}</Text>
        <Text style={estilos.titulo}>{TITULO_INFORME.toUpperCase()}</Text>
        <Text style={estilos.parrafo}>{introduccionInforme(datos)}</Text>

        {bloquesInforme(datos.texto).map((bloque, i) =>
          bloque.titulo ? (
            <Text key={i} style={estilos.subtitulo} minPresenceAhead={40}>
              {bloque.lineas
                .flat()
                .map((s) => s.texto)
                .join("")}
            </Text>
          ) : (
            <Text key={i} style={estilos.parrafo}>
              {bloque.lineas.map((linea, j) => (
                <Text key={j}>
                  {j > 0 ? "\n" : ""}
                  {linea.map((segmento, k) =>
                    segmento.negrita ? (
                      <Text key={k} style={estilos.negrita}>
                        {segmento.texto}
                      </Text>
                    ) : (
                      segmento.texto
                    ),
                  )}
                </Text>
              ))}
            </Text>
          ),
        )}

        <View wrap={false}>
          <Text style={[estilos.parrafo, { marginTop: 8 }]}>{DECLARACION_INFORME}</Text>
          <Text>Atentamente,</Text>
          <View style={estilos.firmaEspacio} />
          <View style={estilos.firmaLinea} />
          <Text style={estilos.negrita}>{datos.nombre.trim()}</Text>
          <Text>C.C. {datos.documento.trim()}</Text>
        </View>
      </Page>
    </Document>
  );
}

/** PDF del informe de causas (mismos datos que `generarInformeDocx`). */
export async function generarInformePdf(datos: DatosInforme): Promise<Buffer> {
  return renderToBuffer(<DocumentoInforme datos={datos} />);
}
