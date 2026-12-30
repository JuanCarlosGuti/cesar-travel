import { Pipe, PipeTransform } from '@angular/core';

const formato = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

/** Pesos colombianos como se escriben aquí: "$290.000", sin decimales. */
export function enPesos(valor: number): string {
  return `$${formato.format(valor)}`;
}

@Pipe({ name: 'pesos' })
export class PesosPipe implements PipeTransform {
  transform(valor: number): string {
    return enPesos(valor);
  }
}
