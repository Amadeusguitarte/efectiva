import { describe, expect, it } from "vitest";

import { destinoTrasIngreso, rutaInicioPorRol, rutaSegura } from "./rutas";

describe("rutaSegura", () => {
  it("acepta rutas internas", () => {
    expect(rutaSegura("/portal")).toBe("/portal");
    expect(rutaSegura("/admin/clientes?estado=pendiente")).toBe("/admin/clientes?estado=pendiente");
  });

  it("rechaza destinos externos o mal formados", () => {
    for (const valor of [
      "https://evil.com",
      "//evil.com",
      String.raw`/\evil.com`,
      "evil.com",
      "",
      "javascript:alert(1)",
      null,
      undefined,
    ]) {
      expect(rutaSegura(valor)).toBeNull();
    }
  });
});

describe("destinoTrasIngreso", () => {
  it("envía a cada rol a su inicio", () => {
    expect(rutaInicioPorRol("admin")).toBe("/admin");
    expect(rutaInicioPorRol("abogado")).toBe("/admin/documentos");
    expect(destinoTrasIngreso("cliente", null)).toBe("/portal");
  });

  it("respeta la ruta solicitada si corresponde al rol", () => {
    expect(destinoTrasIngreso("admin", "/admin/clientes")).toBe("/admin/clientes");
    expect(destinoTrasIngreso("cliente", "/portal")).toBe("/portal");
  });

  it("no envía a un rol al área del otro", () => {
    expect(destinoTrasIngreso("cliente", "/admin")).toBe("/portal");
    expect(destinoTrasIngreso("admin", "/portal")).toBe("/admin");
    expect(destinoTrasIngreso("abogado", "/portal")).toBe("/admin/documentos");
  });

  it("el abogado solo entra a expedientes, documentos y notificaciones", () => {
    const ficha = "/admin/clientes/3469a398-8d41-4267-84dc-4520519b7d26";
    expect(destinoTrasIngreso("abogado", ficha)).toBe(ficha);
    expect(destinoTrasIngreso("abogado", "/admin/clientes")).toBe("/admin/clientes");
    for (const ruta of [
      "/admin",
      "/admin/crm",
      "/admin/pagos",
      "/admin/configuracion",
      "/admin/clientes/nuevo",
      "/admin/clientes/borrados",
      `${ficha}/propuesta`,
      `${ficha}/diagnostico`,
    ]) {
      expect(destinoTrasIngreso("abogado", ruta)).toBe("/admin/documentos");
    }
  });
});
