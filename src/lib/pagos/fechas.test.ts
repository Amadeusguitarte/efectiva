import { describe, expect, it } from "vitest";

import {
  diasEntre,
  esFechaIso,
  esMesIso,
  fechaMensual,
  formatearDia,
  formatearMes,
  hoyEnBogota,
  sumarMeses,
} from "./fechas";

describe("fechas de pagos", () => {
  it("hoy es el día en Bogotá, no en UTC", () => {
    // 15 dic. 2026, 02:00 UTC = 14 dic., 21:00 en Bogotá.
    expect(hoyEnBogota(new Date("2026-12-15T02:00:00Z"))).toBe("2026-12-14");
  });

  it("valida fechas reales", () => {
    expect(esFechaIso("2026-02-28")).toBe(true);
    expect(esFechaIso("2026-02-29")).toBe(false);
    expect(esFechaIso("2028-02-29")).toBe(true);
    expect(esFechaIso("2026-4-1")).toBe(false);
    expect(esMesIso("2026-12")).toBe(true);
    expect(esMesIso("2026-13")).toBe(false);
  });

  it("suma meses con el día de pago y cruza de año", () => {
    expect(fechaMensual("2026-11-30", 3, 30)).toBe("2027-02-28");
    expect(fechaMensual("2026-12-05", 1, 5)).toBe("2027-01-05");
    expect(sumarMeses("2026-12", 1)).toBe("2027-01");
    expect(sumarMeses("2027-01", -1)).toBe("2026-12");
  });

  it("cuenta días en ambos sentidos", () => {
    expect(diasEntre("2026-12-15", "2027-01-01")).toBe(17);
    expect(diasEntre("2026-12-15", "2026-12-10")).toBe(-5);
  });

  it("muestra el día sin desfase de zona horaria", () => {
    // Con el formato de las demás fechas del panel: «1 de mar de 2026».
    expect(formatearDia("2026-03-01")).toMatch(/^1 de mar.* 2026$/);
    expect(formatearMes("2026-09")).toBe("Septiembre de 2026");
  });
});
