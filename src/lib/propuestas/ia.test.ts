import { describe, expect, it } from "vitest";

import {
  calcularDiagnostico,
  diagnosticoVacio,
  obligacionVacia,
  type DiagnosticoEntrada,
} from "@/lib/diagnostico/calcular";
import { construirDatosPropuesta } from "@/lib/diagnostico/propuesta";
import { formatearPesos } from "@/lib/formato";

import { redactarBorrador } from "./contenido";
import {
  construirMensajesPropuesta,
  huellaRedaccion,
  interpretarRedaccionIA,
  leerAjustesPropuesta,
  leerRedaccionIA,
  montosPermitidos,
  textosSugeridos,
} from "./ia";
import { PARRAFO_FIJO_RECOMENDACION } from "./textos-fijos";

// Caso ficticio.
const entrada: DiagnosticoEntrada = {
  ...diagnosticoVacio(),
  ocupacion: "conductor de una empresa de transporte; recibe un bono de $100.000",
  ingresosMensuales: 3_000_000,
  gastosMensuales: 2_500_000,
  bienes: "Una motocicleta con prenda",
  tipoServicio: "liquidacion_patrimonial",
  porcentajeHonorarios: 5,
  cuotasHonorarios: 10,
  requiereCentroConciliacion: true,
  cuotasCentroConciliacion: 2,
  objetivoCliente: "Detener los descuentos de nómina",
  obligaciones: [
    {
      ...obligacionVacia(),
      acreedor: "Banco Uno",
      concepto: "Libre inversión",
      capital: 30_000_000,
      mora: "mas_90_dias",
    },
    {
      ...obligacionVacia(),
      acreedor: "Banco Dos",
      concepto: "Tarjeta de crédito",
      capital: 20_000_000,
      mora: "mas_90_dias",
    },
  ],
};

const datos = construirDatosPropuesta("ANA MARIA LOPEZ", entrada, calcularDiagnostico(entrada));

function respuesta(campos: Record<string, unknown> = {}) {
  return JSON.stringify({
    estado: "ok",
    inconsistencias: [],
    situacion_economica: "La señora Ana Maria Lopez trabaja como conductora.",
    analisis_acreencias: "Las dos obligaciones reportadas presentan mora superior a 90 días.",
    situacion_legal: "Primer párrafo.\n\nSegundo párrafo.",
    recomendacion: "Se recomienda la liquidación patrimonial.",
    honorarios: `El costo total estimado del proceso corresponde a **${formatearPesos(datos.contrato.costoProceso)}**.`,
    ...campos,
  });
}

describe("mensajes", () => {
  it("usa el prompt oficial con el bloque de integración y envía los datos del caso", () => {
    const [sistema, usuario] = construirMensajesPropuesta("PROMPT OFICIAL", datos, "senora");
    expect(sistema?.role).toBe("system");
    expect(sistema?.content.startsWith("PROMPT OFICIAL")).toBe(true);
    expect(sistema?.content).toContain("INSTRUCCIONES DE INTEGRACIÓN");
    expect(sistema?.content).toContain('"analisis_acreencias"');
    expect(usuario?.role).toBe("user");
    expect(usuario?.content).toContain("DATOS PROPUESTA");
    expect(usuario?.content).toContain("Nombre: ANA MARIA LOPEZ");
    expect(usuario?.content).toContain("Pagos mensuales del centro de conciliación: 2");
    expect(usuario?.content).toContain("Señora");
  });
});

describe("huella", () => {
  const base = huellaRedaccion(datos, "senora", "PROMPT");

  it("es estable para los mismos datos", () => {
    expect(huellaRedaccion(datos, "senora", "PROMPT")).toBe(base);
  });

  it("cambia con los datos, el tratamiento o el prompt", () => {
    const otraEntrada = { ...entrada, cuotasHonorarios: 12 };
    const otros = construirDatosPropuesta(
      "ANA MARIA LOPEZ",
      otraEntrada,
      calcularDiagnostico(otraEntrada),
    );
    expect(huellaRedaccion(otros, "senora", "PROMPT")).not.toBe(base);
    expect(huellaRedaccion(datos, "senor", "PROMPT")).not.toBe(base);
    expect(huellaRedaccion(datos, "senora", "PROMPT 2")).not.toBe(base);
  });
});

describe("interpretarRedaccionIA", () => {
  it("lee los textos y conserva la negrita solo en honorarios", () => {
    const r = interpretarRedaccionIA(
      respuesta({ situacion_legal: "**Primer** párrafo.\n\nSegundo párrafo." }),
      datos,
      "h",
    );
    expect(r.estado).toBe("ok");
    expect(r.advertencias).toEqual([]);
    expect(r.textos.situacionLegal).toBe("Primer párrafo.\n\nSegundo párrafo.");
    expect(r.textos.honorarios).toContain(`**${formatearPesos(datos.contrato.costoProceso)}**`);
    expect(r.huella).toBe("h");
  });

  it("acepta el JSON dentro de un bloque de código", () => {
    const r = interpretarRedaccionIA("```json\n" + respuesta() + "\n```", datos, "h");
    expect(r.estado).toBe("ok");
  });

  it("falla si la respuesta no es JSON", () => {
    expect(() => interpretarRedaccionIA("Hola, aquí va la propuesta", datos, "h")).toThrow(/JSON/);
  });

  it("quita los textos fijos que agrega la plataforma", () => {
    const r = interpretarRedaccionIA(
      respuesta({
        situacion_economica:
          "La señora trabaja como conductora. De acuerdo con la información suministrada, su pasivo total asciende a $50.000.000. Sus deudas reportadas son las siguientes:",
        recomendacion: `Se recomienda la liquidación patrimonial.\n\n${PARRAFO_FIJO_RECOMENDACION}`,
      }),
      datos,
      "h",
    );
    expect(r.textos.situacionEconomica).toBe("La señora trabaja como conductora.");
    expect(r.textos.recomendacion).toBe("Se recomienda la liquidación patrimonial.");
  });

  it("quita títulos y viñetas repetidos", () => {
    const r = interpretarRedaccionIA(
      respuesta({ recomendacion: "3. Recomendación jurídica\n- Se recomienda la liquidación." }),
      datos,
      "h",
    );
    expect(r.textos.recomendacion).toBe("Se recomienda la liquidación.");
  });

  it("descarta el texto que revela la denominación interna", () => {
    const r = interpretarRedaccionIA(
      respuesta({ recomendacion: "Proponemos un Acuerdo de Pago Bilateral." }),
      datos,
      "h",
    );
    expect(r.estado).toBe("requiere_revision");
    expect(r.textos.recomendacion).toBe("");
    expect(r.advertencias[0]).toMatch(/denominación interna/);
  });

  it("señala cifras que no están en la matriz", () => {
    const r = interpretarRedaccionIA(
      respuesta({ honorarios: "Los honorarios son de $9.999.999 y el bono de $100.000." }),
      datos,
      "h",
    );
    expect(r.estado).toBe("requiere_revision");
    expect(r.advertencias).toEqual([
      "«4. Honorarios» menciona cifras que no están en la matriz: $9.999.999.",
    ]);
  });

  it("respeta las inconsistencias que reporta la IA", () => {
    const r = interpretarRedaccionIA(
      respuesta({ estado: "requiere_revision", inconsistencias: ["Bienes contradictorios."] }),
      datos,
      "h",
    );
    expect(r.estado).toBe("requiere_revision");
    expect(r.inconsistencias).toEqual(["Bienes contradictorios."]);
  });

  it("avisa cuando falta un texto", () => {
    const r = interpretarRedaccionIA(respuesta({ situacion_legal: "" }), datos, "h");
    expect(r.estado).toBe("requiere_revision");
    expect(r.advertencias[0]).toMatch(/no redactó «2\./);
  });
});

describe("montosPermitidos", () => {
  it("incluye las cifras de la matriz y las escritas en las notas", () => {
    const permitidos = montosPermitidos(datos);
    expect(permitidos.has("$50.000.000")).toBe(true);
    expect(permitidos.has("$100.000")).toBe(true);
    expect(permitidos.has(formatearPesos(datos.contrato.pagoInicial))).toBe(true);
    expect(permitidos.has("$1.234.567")).toBe(false);
  });
});

describe("textos sugeridos", () => {
  const borrador = redactarBorrador(datos, "senora");
  const ia = interpretarRedaccionIA(respuesta(), datos, "h1");

  it("usa los textos de la IA cuando están vigentes y sin observaciones", () => {
    const { textos, deIA } = textosSugeridos(borrador, ia, "h1");
    expect(textos.recomendacion).toBe("Se recomienda la liquidación patrimonial.");
    expect(deIA.recomendacion).toBe(true);
  });

  it("vuelve al borrador si cambiaron los datos o la IA pidió revisión", () => {
    expect(textosSugeridos(borrador, ia, "h2").textos).toEqual(borrador);
    const revisar = { ...ia, estado: "requiere_revision" as const };
    expect(textosSugeridos(borrador, revisar, "h1").textos).toEqual(borrador);
    expect(textosSugeridos(borrador, null, "h1").deIA.honorarios).toBe(false);
  });

  it("se guarda y se lee desde jsonb", () => {
    expect(leerRedaccionIA(JSON.parse(JSON.stringify(ia)))).toEqual(ia);
    expect(leerRedaccionIA(null)).toBeNull();
    expect(leerRedaccionIA({ estado: "ok" })).toBeNull();
  });
});

describe("ajustes", () => {
  it("lee la fila con valores por defecto", () => {
    expect(leerAjustesPropuesta(null)).toEqual({
      activo: false,
      prompt: "",
      firmaPath: null,
      actualizadoAt: null,
    });
    expect(
      leerAjustesPropuesta({
        valor: { activo: true, prompt: "P", firma_path: "firma/1.png" },
        updated_at: "2026-12-15T00:00:00Z",
      }),
    ).toEqual({
      activo: true,
      prompt: "P",
      firmaPath: "firma/1.png",
      actualizadoAt: "2026-12-15T00:00:00Z",
    });
  });
});
