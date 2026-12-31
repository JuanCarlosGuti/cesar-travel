import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { diasEntre } from '../../comun/fechas';
import { imagenesOrdenadas } from '../../propiedades/dto/propiedad.dto';
import { totalDe } from '../../propiedades/ofertas';
import { Reserva } from '../entidades/reserva.entity';

// Solo la fecha, sin hora: las reglas comparan yyyy-MM-dd como texto, y un
// "2027-01-01T10:00" pasaría IsISO8601 y rompería esas comparaciones.
const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class ReservaDto {
  @Type(() => Number)
  @IsInt()
  propiedadId: number;

  @IsISO8601(
    {},
    { message: 'La fecha de entrada debe ser una fecha válida (yyyy-MM-dd)' },
  )
  @Matches(SOLO_FECHA, {
    message: 'La fecha de entrada debe tener el formato yyyy-MM-dd',
  })
  entrada: string;

  @IsISO8601(
    {},
    { message: 'La fecha de salida debe ser una fecha válida (yyyy-MM-dd)' },
  )
  @Matches(SOLO_FECHA, {
    message: 'La fecha de salida debe tener el formato yyyy-MM-dd',
  })
  salida: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  horaLlegada?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El número de personas debe ser un entero' })
  @Min(1, { message: 'La reserva es para al menos 1 persona' })
  @Max(50, { message: 'La reserva es para máximo 50 personas' })
  personas?: number;
}

/** Vista de una reserva para el huésped ("mis reservas"). */
export function aReservaResponse(reserva: Reserva) {
  const noches = diasEntre(reserva.entrada, reserva.salida);
  return {
    id: reserva.id,
    entrada: reserva.entrada,
    salida: reserva.salida,
    horaLlegada: reserva.horaLlegada,
    personas: reserva.personas ?? null,
    noches,
    total: totalDe(
      reserva.propiedad.tipo,
      reserva.precioPorNoche,
      noches,
      reserva.personas,
    ),
    propiedad: {
      id: reserva.propiedad.id,
      tipo: reserva.propiedad.tipo,
      titulo: reserva.propiedad.titulo,
      direccion: reserva.propiedad.direccion,
      categoria: reserva.propiedad.categoria?.titulo ?? '',
      municipio: {
        id: reserva.propiedad.municipio.id,
        nombre: reserva.propiedad.municipio.nombre,
        departamento: reserva.propiedad.municipio.departamento?.nombre ?? '',
      },
      imagenPortada:
        imagenesOrdenadas(reserva.propiedad)[0]?.url ??
        reserva.propiedad.categoria?.imagenUrl ??
        null,
    },
  };
}

/** Vista para el dueño: quién reservó y cuándo. */
export function aOcupanteResponse(reserva: Reserva) {
  return {
    id: reserva.id,
    entrada: reserva.entrada,
    salida: reserva.salida,
    horaLlegada: reserva.horaLlegada,
    personas: reserva.personas ?? null,
    huesped: {
      id: reserva.huesped.id,
      nombre: reserva.huesped.nombre,
      apellido: reserva.huesped.apellido,
    },
  };
}
