/**
 * Fechas de los pagos: siempre "AAAA-MM-DD" (columnas `date` de la base), sin hora ni zona, para
 * que un vencimiento no cambie de día al mostrarlo. "Hoy" es el día en Bogotá.
 */

const ZONA_HORARIA = "America/Bogota";

const formatoIso = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: ZONA_HORARIA,
});

/** Fecha de hoy en Bogotá: "2026-12-15". */
export function hoyEnBogota(ahora: Date = new Date()): string {
  return formatoIso.format(ahora);
}

const PATRON_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_MES = /^(\d{4})-(\d{2})$/;

function partes(fecha: string) {
  const coincidencia = PATRON_FECHA.exec(fecha);
  if (!coincidencia) throw new Error(`Fecha no válida: ${fecha}`);
  return {
    anio: Number(coincidencia[1]),
    mes: Number(coincidencia[2]),
    dia: Number(coincidencia[3]),
  };
}

function aIso(anio: number, mes: number, dia: number): string {
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** True si el texto es una fecha real "AAAA-MM-DD" (rechaza el 31 de abril). */
export function esFechaIso(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  const coincidencia = PATRON_FECHA.exec(valor);
  if (!coincidencia) return false;
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  return (
    anio >= 1900 &&
    anio <= 2200 &&
    mes >= 1 &&
    mes <= 12 &&
    dia >= 1 &&
    dia <= diasDelMes(anio, mes)
  );
}

export function diasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

export function diaDe(fecha: string): number {
  return partes(fecha).dia;
}

/**
 * Fecha `meses` meses después de `base`, en el día `dia` (o el último del mes si no existe):
 * (2026-01-31, 1, 31) -> 2026-02-28.
 */
export function fechaMensual(base: string, meses: number, dia: number): string {
  const { anio, mes } = partes(base);
  const indice = anio * 12 + (mes - 1) + meses;
  const anioDestino = Math.floor(indice / 12);
  const mesDestino = (indice % 12) + 1;
  return aIso(anioDestino, mesDestino, Math.min(dia, diasDelMes(anioDestino, mesDestino)));
}

/** Días de `desde` a `hasta` (negativo si `hasta` es anterior). */
export function diasEntre(desde: string, hasta: string): number {
  const a = partes(desde);
  const b = partes(hasta);
  return Math.round(
    (Date.UTC(b.anio, b.mes - 1, b.dia) - Date.UTC(a.anio, a.mes - 1, a.dia)) / 86_400_000,
  );
}

/** Mes de una fecha: "2026-04-05" -> "2026-04". */
export function mesDe(fecha: string): string {
  return fecha.slice(0, 7);
}

export function esMesIso(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  const coincidencia = PATRON_MES.exec(valor);
  if (!coincidencia) return false;
  const mes = Number(coincidencia[2]);
  return mes >= 1 && mes <= 12 && Number(coincidencia[1]) >= 1900;
}

/** Mes desplazado: ("2026-12", 1) -> "2027-01". */
export function sumarMeses(mes: string, cantidad: number): string {
  return fechaMensual(`${mes}-01`, cantidad, 1).slice(0, 7);
}

export const NOMBRES_MES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const formatoDia = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const formatoDiaLargo = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function comoFechaUtc(fecha: string): Date {
  const { anio, mes, dia } = partes(fecha);
  return new Date(Date.UTC(anio, mes - 1, dia));
}

/** "2026-04-05" -> "5 de abr de 2026" (sin desfase de zona horaria). */
export function formatearDia(fecha: string): string {
  return formatoDia.format(comoFechaUtc(fecha));
}

/** "2026-04-05" -> "5 de abril de 2026". */
export function formatearDiaLargo(fecha: string): string {
  return formatoDiaLargo.format(comoFechaUtc(fecha));
}

/** "2026-04" -> "Abril de 2026". */
export function formatearMes(mes: string): string {
  const [anio, numero] = mes.split("-");
  return `${NOMBRES_MES[Number(numero) - 1] ?? ""} de ${anio}`;
}
