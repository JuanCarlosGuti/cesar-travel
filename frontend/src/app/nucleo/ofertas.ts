import type { DetallesOferta, PropiedadResumen } from './modelos';

/** Lo que se puede publicar y reservar (backend/src/propiedades/ofertas.ts). */
export type TipoOferta = 'ALOJAMIENTO' | 'VEHICULO' | 'EXPERIENCIA';

interface TextosOferta {
  ruta: string;
  nombre: string;
  plural: string;
  titulo: string;
  este: string;
  sobre: string;
  /** Con el precio: "$90.000 por día". */
  por: string;
  unidad: [uno: string, varios: string];
  entrada: string;
  salida: string;
  /** Etiqueta de la búsqueda por lugar. */
  donde: string;
  capacidad: [uno: string, varios: string];
  ofrece: string;
  /** Lo que se le dice a quien publica. */
  publicar: string;
  invitacion: string;
}

/** Los textos que cambian según lo que sea. Las reglas las valida el backend. */
export const OFERTAS: Record<TipoOferta, TextosOferta> = {
  ALOJAMIENTO: {
    ruta: '/alojamientos',
    nombre: 'alojamiento',
    plural: 'alojamientos',
    titulo: 'Alojamientos',
    este: 'este alojamiento',
    sobre: 'Sobre este alojamiento',
    por: 'por noche',
    unidad: ['noche', 'noches'],
    entrada: 'Entrada',
    salida: 'Salida',
    donde: '¿A dónde vas?',
    capacidad: ['persona', 'personas'],
    ofrece: '¿Qué ofrece este lugar?',
    publicar: 'Tu casa, finca o cabaña',
    invitacion: 'Recibe viajeros por noches.',
  },
  VEHICULO: {
    ruta: '/vehiculos',
    nombre: 'vehículo',
    plural: 'vehículos',
    titulo: 'Vehículos',
    este: 'este vehículo',
    sobre: 'Sobre este vehículo',
    por: 'por día',
    unidad: ['día', 'días'],
    entrada: 'Recogida',
    salida: 'Entrega',
    donde: '¿Dónde lo recoges?',
    capacidad: ['puesto', 'puestos'],
    ofrece: '¿Qué trae?',
    publicar: 'Tu carro, moto o bicicleta',
    invitacion: 'Alquílalo por días.',
  },
  EXPERIENCIA: {
    ruta: '/experiencias',
    nombre: 'experiencia',
    plural: 'experiencias',
    titulo: 'Experiencias',
    este: 'esta experiencia',
    sobre: 'Qué vas a vivir',
    por: 'por persona',
    unidad: ['persona', 'personas'],
    entrada: 'Fecha',
    salida: 'Hasta',
    donde: '¿Dónde quieres vivirla?',
    capacidad: ['cupo', 'cupos'],
    ofrece: 'Ten en cuenta',
    publicar: 'Lo que sabes hacer',
    invitacion: 'Acompaña a otros en lo que conoces.',
  },
};

export const TIPOS_OFERTA: TipoOferta[] = ['ALOJAMIENTO', 'VEHICULO', 'EXPERIENCIA'];

export function esTipoOferta(valor: string | null | undefined): valor is TipoOferta {
  return TIPOS_OFERTA.includes(valor as TipoOferta);
}

export function cuantos(n: number, [uno, varios]: [string, string]): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** El total de una reserva: en una experiencia cuentan las personas, no los días. */
export function totalDe(
  tipo: TipoOferta,
  precio: number,
  dias: number,
  personas: number,
): number {
  return precio * (tipo === 'EXPERIENCIA' ? personas : dias);
}

function deVehiculo(d: DetallesOferta): (string | false | undefined)[] {
  return [
    d.modalidad === 'CON_CONDUCTOR' ? 'Con conductor' : 'Lo manejas tú',
    d.marca && [d.marca, d.anio].filter(Boolean).join(' '),
    d.transmision && (d.transmision === 'AUTOMATICA' ? 'Automático' : 'Mecánico'),
  ];
}

/** Los datos cortos de la tarjeta y la ficha: "4 puestos · Con conductor · Automático". */
export function datosDe(
  p: Pick<PropiedadResumen, 'tipo' | 'capacidad' | 'habitaciones' | 'banos' | 'detalles'>,
): string[] {
  const n = p.capacidad;
  const d = p.detalles ?? {};
  const datos: (string | false | null | undefined)[] =
    p.tipo === 'VEHICULO'
      ? [n && cuantos(n, ['puesto', 'puestos']), ...deVehiculo(d)].map((dato) => dato || null)
      : p.tipo === 'EXPERIENCIA'
        ? [
            d.duracionHoras ? cuantos(d.duracionHoras, ['hora', 'horas']) : null,
            n ? `Hasta ${cuantos(n, ['persona', 'personas'])}` : null,
            d.idiomas,
          ]
        : [
            n ? `Hasta ${cuantos(n, ['persona', 'personas'])}` : null,
            p.habitaciones ? cuantos(p.habitaciones, ['habitación', 'habitaciones']) : null,
            p.banos ? cuantos(p.banos, ['baño', 'baños']) : null,
          ];
  return datos.filter((dato): dato is string => !!dato);
}
