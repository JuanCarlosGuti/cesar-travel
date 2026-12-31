import { convertToParamMap } from '@angular/router';
import { SIN_FILTROS, leerFiltros } from './filtros';
import { fotoDeAncho } from './foto';

describe('leerFiltros', () => {
  it('lee la búsqueda de la URL', () => {
    const filtros = leerFiltros(
      convertToParamMap({
        personas: '4',
        precioMax: '200000',
        servicios: '3,1',
        orden: 'precio_asc',
        desde: '2027-02-01',
        hasta: '2027-02-05',
      }),
    );
    expect(filtros).toEqual({
      ...SIN_FILTROS,
      personas: 4,
      precioMax: 200_000,
      servicios: [3, 1],
      orden: 'precio_asc',
      desde: '2027-02-01',
      hasta: '2027-02-05',
    });
  });

  it('descarta la basura en vez de fallar', () => {
    const filtros = leerFiltros(
      convertToParamMap({
        personas: '-2',
        precioMax: 'abc',
        servicios: 'x,,0',
        orden: 'raro',
        desde: '2027-02-31',
        hasta: '2027-03-05',
      }),
    );
    expect(filtros).toEqual(SIN_FILTROS);
  });
});

describe('fotoDeAncho', () => {
  it('solo cambia el ancho de las fotos de Pexels', () => {
    expect(
      fotoDeAncho('https://images.pexels.com/photos/1/a.jpeg?auto=compress&w=1200', 640),
    ).toBe('https://images.pexels.com/photos/1/a.jpeg?auto=compress&w=640');
    expect(fotoDeAncho('/api/imagenes/7', 640)).toBe('/api/imagenes/7');
  });
});
