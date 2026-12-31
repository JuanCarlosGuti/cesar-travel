import { diasEntre, diaSemana, sumarDias } from '../../nucleo/fechas';
import { RangoOcupado } from '../../nucleo/modelos';
import { TipoOferta } from '../../nucleo/ofertas';

/*
 * Las reglas de reservas.service.ts, para no ofrecer fechas que el backend rechazaría.
 * Los rangos son semiabiertos [entrada, salida): se puede entrar el día que otro sale.
 */
export const MAX_ANTICIPACION_DIAS = 365;
export const MAX_NOCHES = 30;

export function nocheOcupada(dia: string, ocupados: RangoOcupado[]): boolean {
  return ocupados.some((r) => r.entrada <= dia && dia < r.salida);
}

function seCruza(entrada: string, salida: string, ocupados: RangoOcupado[]): boolean {
  return ocupados.some((r) => entrada < r.salida && salida > r.entrada);
}

/** Por qué no se puede entrar ese día, o null si se puede. */
export function problemaDeEntrada(
  dia: string,
  hoy: string,
  ocupados: RangoOcupado[],
): string | null {
  if (dia < hoy) {
    return 'Ese día ya pasó: no se puede reservar en el pasado.';
  }
  if (diasEntre(hoy, dia) > MAX_ANTICIPACION_DIAS) {
    return 'Solo se puede reservar con hasta un año de anticipación.';
  }
  return nocheOcupada(dia, ocupados) ? 'Ese día ya está ocupado.' : null;
}

/** Por qué no se puede salir ese día habiendo entrado en `entrada`, o null si se puede. */
export function problemaDeSalida(
  dia: string,
  entrada: string,
  ocupados: RangoOcupado[],
  tipo: TipoOferta = 'ALOJAMIENTO',
): string | null {
  const esVehiculo = tipo === 'VEHICULO';
  if (dia <= entrada) {
    return esVehiculo
      ? 'La entrega debe ser después de la recogida.'
      : 'La fecha de salida debe ser posterior a la de entrada.';
  }
  if (diasEntre(entrada, dia) > MAX_NOCHES) {
    return esVehiculo
      ? `El alquiler máximo es de ${MAX_NOCHES} días.`
      : `La estadía máxima es de ${MAX_NOCHES} noches.`;
  }
  return seCruza(entrada, dia, ocupados)
    ? 'Esas fechas se cruzan con una reserva existente. Elige otro rango.'
    : null;
}

export function problemaDeEstadia(
  entrada: string,
  salida: string,
  hoy: string,
  ocupados: RangoOcupado[],
  tipo: TipoOferta = 'ALOJAMIENTO',
): string | null {
  return (
    problemaDeEntrada(entrada, hoy, ocupados) ??
    problemaDeSalida(salida, entrada, ocupados, tipo)
  );
}

// Meses (`yyyy-MM`) ---------------------------------------------------------

export function sumarMeses(mes: string, cantidad: number): string {
  const [anio, numero] = mes.split('-').map(Number);
  return new Date(Date.UTC(anio, numero - 1 + cantidad, 1)).toISOString().slice(0, 7);
}

/** Las semanas del mes, de domingo a sábado; null en los huecos de las puntas. */
export function semanasDe(mes: string): (string | null)[][] {
  const primero = `${mes}-01`;
  const celdas: (string | null)[] = Array<null>(diaSemana(primero)).fill(null);
  for (let dia = primero; dia.startsWith(mes); dia = sumarDias(dia, 1)) {
    celdas.push(dia);
  }
  while (celdas.length % 7) {
    celdas.push(null);
  }
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7));
}
