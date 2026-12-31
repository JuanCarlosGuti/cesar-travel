import { ParamMap } from '@angular/router';
import { esFecha } from './fechas';

export type Orden = 'precio_asc' | 'precio_desc';

/** La búsqueda completa. Vive en la URL: así se comparte y sobrevive a "atrás". */
export interface Filtros {
  municipioId: number | null;
  categoriaId: number | null;
  desde: string | null;
  hasta: string | null;
  personas: number | null;
  precioMax: number | null;
  /** Ids: el alojamiento tiene que tenerlos todos. */
  servicios: number[];
  orden: Orden | null;
}

export const SIN_FILTROS: Filtros = {
  municipioId: null,
  categoriaId: null,
  desde: null,
  hasta: null,
  personas: null,
  precioMax: null,
  servicios: [],
  orden: null,
};

/** Entero positivo, o null con basura como `?municipioId=abc`. */
export function enteroPositivo(valor: string | null): number | null {
  const convertido = Number(valor);
  return valor && Number.isInteger(convertido) && convertido > 0 ? convertido : null;
}

export function leerFiltros(parametros: ParamMap): Filtros {
  const desde = parametros.get('desde');
  const hasta = parametros.get('hasta');
  const orden = parametros.get('orden');
  // Medio rango no sirve para calcular disponibilidad.
  const rango = esFecha(desde) && esFecha(hasta) && desde < hasta;
  return {
    municipioId: enteroPositivo(parametros.get('municipioId')),
    categoriaId: enteroPositivo(parametros.get('categoriaId')),
    desde: rango ? desde : null,
    hasta: rango ? hasta : null,
    personas: enteroPositivo(parametros.get('personas')),
    precioMax: enteroPositivo(parametros.get('precioMax')),
    servicios: (parametros.get('servicios') ?? '')
      .split(',')
      .map(enteroPositivo)
      .filter((id) => id !== null),
    orden: orden === 'precio_asc' || orden === 'precio_desc' ? orden : null,
  };
}
