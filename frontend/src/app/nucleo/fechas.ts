/**
 * Fechas de calendario como texto `yyyy-MM-dd`, igual que en la API. No se usa
 * `new Date(iso)` para mostrarlas: lo interpreta en UTC y en Colombia corre un día.
 */

export const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Empieza en domingo, como los calendarios colombianos (y `Date.getUTCDay`). */
export const DIAS_SEMANA = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

const DIA_MS = 86_400_000;
const formatoColombia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** El "hoy" con el que valida el backend, sin importar dónde esté el visitante. */
export function hoyEnColombia(): string {
  return formatoColombia.format(new Date());
}

/** Descarta basura de la URL, incluidas fechas que no existen como 2027-02-31. */
export function esFecha(texto: string | null): texto is string {
  if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return false;
  }
  const ms = Date.parse(texto);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === texto;
}

export function sumarDias(iso: string, dias: number): string {
  return new Date(Date.parse(iso) + dias * DIA_MS).toISOString().slice(0, 10);
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA_MS);
}

/** 0 = domingo. */
export function diaSemana(iso: string): number {
  return new Date(Date.parse(iso)).getUTCDay();
}

/** "10 de enero" */
export function fechaCorta(iso: string): string {
  const [, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  return `${dia} de ${MESES[mes - 1]}`;
}

/** "10 de enero de 2027" */
export function fechaLarga(iso: string): string {
  return `${fechaCorta(iso)} de ${iso.slice(0, 4)}`;
}
