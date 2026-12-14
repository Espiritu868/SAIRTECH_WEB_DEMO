export const HN_TIMEZONE = "America/Tegucigalpa";

/**
 * Extrae las partes numéricas de una fecha en la zona horaria oficial de Honduras (America/Tegucigalpa, UTC-6).
 */
export function getHNDateParts(date: Date | string | number = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: HN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(d);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || "0";

  return {
    year: parseInt(getPart("year"), 10),
    month: parseInt(getPart("month"), 10), // 1-12
    day: parseInt(getPart("day"), 10),     // 1-31
    hour: parseInt(getPart("hour"), 10),
    minute: parseInt(getPart("minute"), 10),
    second: parseInt(getPart("second"), 10),
  };
}

/**
 * Formatea una fecha en hora local de Honduras (America/Tegucigalpa),
 * evitando el desfase de +6 horas cuando el servidor (ej. Vercel) corre en UTC.
 */
export function formatHN(
  date: Date | string | number | null | undefined = new Date(),
  includeTime: boolean = true
): string {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";

  if (!includeTime) {
    return new Intl.DateTimeFormat("es-HN", {
      timeZone: HN_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  }

  return new Intl.DateTimeFormat("es-HN", {
    timeZone: HN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(d);
}

/**
 * Devuelve la clave de fecha YYYY-MM-DD en hora local de Honduras (America/Tegucigalpa).
 */
export function getHNDateKey(date: Date | string | number = new Date()): string {
  const { year, month, day } = getHNDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Devuelve el rango exacto en UTC para el día local en Honduras:
 * - start: 00:00:00.000 HN = 06:00:00.000 UTC de ese día
 * - end:   23:59:59.999 HN = 05:59:59.999 UTC del día siguiente
 */
export function getHNDayRange(date: Date | string | number = new Date()) {
  const { year, month, day } = getHNDateParts(date);
  const monthIndex = month - 1;

  const start = new Date(Date.UTC(year, monthIndex, day, 6, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex, day + 1, 5, 59, 59, 999));

  return {
    year,
    month,
    day,
    start,
    end,
  };
}

/**
 * Devuelve el inicio del día (00:00:00.000 HN = 06:00:00.000 UTC) de hace N días en Honduras.
 */
export function getHNDaysAgoStart(days: number, fromDate: Date | string | number = new Date()): Date {
  const { year, month, day } = getHNDateParts(fromDate);
  return new Date(Date.UTC(year, month - 1, day - days, 6, 0, 0, 0));
}

/**
 * Regla única y canónica para determinar si un turno de caja ha expirado.
 * Una caja se considera expirada si:
 * 1. Su fecha de apertura pertenece a un día calendario anterior en Honduras (America/Tegucigalpa), O
 * 2. Ha permanecido abierta por más de 24 horas continuas.
 */
export function isCajaExpirada(
  fechaApertura: Date | string | number,
  now: Date = new Date()
): boolean {
  const apertura = fechaApertura instanceof Date ? fechaApertura : new Date(fechaApertura);
  if (isNaN(apertura.getTime())) return false;

  const horasAbierta = (now.getTime() - apertura.getTime()) / (1000 * 60 * 60);
  if (horasAbierta > 24) return true;

  return getHNDateKey(apertura) !== getHNDateKey(now);
}

