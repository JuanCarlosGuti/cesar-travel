import { datosDe, esTipoOferta, totalDe } from './ofertas';

describe('ofertas', () => {
  it('cobra una experiencia por persona y lo demás por día', () => {
    expect(totalDe('EXPERIENCIA', 80_000, 1, 3)).toBe(240_000);
    expect(totalDe('VEHICULO', 90_000, 3, 2)).toBe(270_000);
    expect(totalDe('ALOJAMIENTO', 100_000, 2, 4)).toBe(200_000);
  });

  it('resume cada tipo con sus datos y sin huecos', () => {
    const base = { capacidad: 4, habitaciones: null, banos: null, detalles: null };
    expect(
      datosDe({
        ...base,
        tipo: 'VEHICULO',
        detalles: { marca: 'Jimny', anio: 2022, modalidad: 'SIN_CONDUCTOR' },
      }),
    ).toEqual(['4 puestos', 'Lo manejas tú', 'Jimny 2022']);
    expect(datosDe({ ...base, tipo: 'EXPERIENCIA', detalles: { duracionHoras: 1 } })).toEqual([
      '1 hora',
      'Hasta 4 personas',
    ]);
    expect(datosDe({ ...base, tipo: 'ALOJAMIENTO', capacidad: null, habitaciones: 2 })).toEqual([
      '2 habitaciones',
    ]);
  });

  it('no acepta tipos inventados de la URL', () => {
    expect(esTipoOferta('VEHICULO')).toBeTrue();
    expect(esTipoOferta('barco')).toBeFalse();
    expect(esTipoOferta(null)).toBeFalse();
  });
});
