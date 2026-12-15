import { describe, expect, it } from "vitest";

import { PROMPT_MAXIMO } from "@/lib/propuestas/ia";

import { ajustesPropuestaSchema, formatoImagenFirma, rutaFirma } from "./propuesta-ia";

describe("ajustes de la propuesta con IA", () => {
  it("lee la casilla y recorta el prompt", () => {
    expect(ajustesPropuestaSchema.parse({ activo: "on", prompt: "  Hola  " })).toEqual({
      activo: true,
      prompt: "Hola",
    });
    expect(ajustesPropuestaSchema.parse({ prompt: "" }).activo).toBe(false);
  });

  it("rechaza un prompt demasiado largo", () => {
    expect(
      ajustesPropuestaSchema.safeParse({ prompt: "a".repeat(PROMPT_MAXIMO + 1) }).success,
    ).toBe(false);
  });
});

describe("firma", () => {
  it("reconoce PNG y JPEG por su contenido", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    expect(formatoImagenFirma(png)).toBe("png");
    expect(formatoImagenFirma(jpg)).toBe("jpg");
    expect(formatoImagenFirma(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });

  it("guarda la firma en la carpeta firma/", () => {
    expect(rutaFirma("png", 123)).toBe("firma/123.png");
  });
});
