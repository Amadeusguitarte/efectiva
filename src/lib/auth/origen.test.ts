import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://insolvenciaefectiva.com" } }));

const { origenDesdeCabeceras } = await import("./origen");

const RESPALDO = "https://insolvenciaefectiva.com";
const cabeceras = (valores: Record<string, string>) => new Headers(valores);

describe("origenDesdeCabeceras", () => {
  it("usa el dominio que reenvía el proxy de Railway, no la dirección interna", () => {
    expect(
      origenDesdeCabeceras(
        cabeceras({
          host: "0.0.0.0:8080",
          "x-forwarded-host": "www.insolvenciaefectiva.com",
          "x-forwarded-proto": "https",
        }),
        RESPALDO,
      ),
    ).toBe("https://www.insolvenciaefectiva.com");
  });

  it("toma el primer valor cuando el proxy encadena varios", () => {
    expect(
      origenDesdeCabeceras(
        cabeceras({
          "x-forwarded-host": "insolvenciaefectiva.com, interno",
          "x-forwarded-proto": "https,http",
        }),
        RESPALDO,
      ),
    ).toBe("https://insolvenciaefectiva.com");
  });

  it("sin cabeceras reenviadas usa host, con https salvo en localhost", () => {
    expect(
      origenDesdeCabeceras(cabeceras({ host: "efectiva-production.up.railway.app" }), RESPALDO),
    ).toBe("https://efectiva-production.up.railway.app");
    expect(origenDesdeCabeceras(cabeceras({ host: "localhost:3000" }), RESPALDO)).toBe(
      "http://localhost:3000",
    );
  });

  it("nunca devuelve la dirección interna del contenedor", () => {
    expect(origenDesdeCabeceras(cabeceras({ host: "0.0.0.0:8080" }), RESPALDO)).toBe(RESPALDO);
    expect(origenDesdeCabeceras(cabeceras({}), RESPALDO)).toBe(RESPALDO);
  });
});
