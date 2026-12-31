import { BadRequestException } from '@nestjs/common';

/**
 * Lo que se puede publicar. Los tres comparten tabla (`propiedades`), fotos, reservas,
 * reseñas y chat; aquí vive lo que cambia entre uno y otro.
 */
export const TIPOS_OFERTA = ['ALOJAMIENTO', 'VEHICULO', 'EXPERIENCIA'] as const;
export type TipoOferta = (typeof TIPOS_OFERTA)[number];

export const TRANSMISIONES = ['MECANICA', 'AUTOMATICA'] as const;
export const MODALIDADES = ['SIN_CONDUCTOR', 'CON_CONDUCTOR'] as const;

/** Datos propios de un vehículo o de una experiencia. Un alojamiento no tiene. */
export interface DetallesOferta {
  // Vehículo
  marca?: string;
  anio?: number;
  transmision?: (typeof TRANSMISIONES)[number];
  modalidad?: (typeof MODALIDADES)[number];
  /** Empresa habilitada para transporte especial: obligatoria con conductor. */
  empresaTransporte?: string;
  // Experiencia
  duracionHoras?: number;
  idiomas?: string;
  incluye?: string;
  /** Horas de salida, "08:00, 15:00". */
  horarios?: string;
  /** Tarjeta profesional de guía de turismo, si la tiene. */
  tarjetaGuia?: string;
}

export const TEXTOS: Record<
  TipoOferta,
  { este: string; tu: string; reserva: string }
> = {
  ALOJAMIENTO: {
    este: 'este alojamiento',
    tu: 'tu propio alojamiento',
    reserva: 'La estadía máxima es de 30 noches',
  },
  VEHICULO: {
    este: 'este vehículo',
    tu: 'tu propio vehículo',
    reserva: 'El alquiler máximo es de 30 días',
  },
  EXPERIENCIA: {
    este: 'esta experiencia',
    tu: 'tu propia experiencia',
    reserva: 'Una experiencia se reserva para un solo día',
  },
};

export function esTipoOferta(valor: unknown): valor is TipoOferta {
  return TIPOS_OFERTA.includes(valor as TipoOferta);
}

/** Deja solo lo que corresponde al tipo y exige lo que no puede faltar. */
export function detallesDe(
  tipo: TipoOferta,
  datos: DetallesOferta = {},
): DetallesOferta | null {
  if (tipo === 'ALOJAMIENTO') {
    return null;
  }
  if (tipo === 'VEHICULO') {
    const { marca, anio, transmision, modalidad, empresaTransporte } = datos;
    if (!marca?.trim()) {
      throw new BadRequestException('Escribe la marca y la línea del vehículo');
    }
    if (!modalidad) {
      throw new BadRequestException(
        'Indica si el vehículo va con conductor o sin conductor',
      );
    }
    // Llevar pasajeros cobrando es servicio público (Decreto 1079 de 2015): solo lo presta
    // una empresa habilitada por el Ministerio de Transporte, no un particular.
    if (modalidad === 'CON_CONDUCTOR' && !empresaTransporte?.trim()) {
      throw new BadRequestException(
        'Con conductor, escribe la empresa de transporte especial habilitada que presta el servicio',
      );
    }
    return limpiar({
      marca,
      anio,
      transmision,
      modalidad,
      empresaTransporte:
        modalidad === 'CON_CONDUCTOR' ? empresaTransporte : undefined,
    });
  }
  const { duracionHoras, idiomas, incluye, horarios, tarjetaGuia } = datos;
  if (!duracionHoras) {
    throw new BadRequestException('Indica cuántas horas dura la experiencia');
  }
  return limpiar({ duracionHoras, idiomas, incluye, horarios, tarjetaGuia });
}

function limpiar(datos: DetallesOferta): DetallesOferta {
  return Object.fromEntries(
    Object.entries(datos)
      .map(([clave, valor]): [string, unknown] => [
        clave,
        typeof valor === 'string' ? valor.trim() : valor,
      ])
      .filter(([, valor]) => valor !== undefined && valor !== ''),
  );
}

/**
 * Total de una reserva. El precio guardado es por noche, por día o por persona, según el
 * tipo: en una experiencia cuenta cuántos van y no cuántos días.
 */
export function totalDe(
  tipo: TipoOferta,
  precio: number | null,
  dias: number,
  personas: number | null,
): number | null {
  if (!precio) {
    return null;
  }
  return tipo === 'EXPERIENCIA' ? precio * (personas ?? 1) : precio * dias;
}
