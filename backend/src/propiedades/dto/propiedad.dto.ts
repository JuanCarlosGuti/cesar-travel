import { Type } from 'class-transformer';
import type { DetallesOferta, TipoOferta } from '../ofertas';
import { MODALIDADES, TIPOS_OFERTA, TRANSMISIONES } from '../ofertas';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Imagen } from '../entidades/imagen.entity';
import { Propiedad } from '../entidades/propiedad.entity';

export class DetallesDto implements DetallesOferta {
  @IsOptional()
  @IsString()
  @MaxLength(80, { message: 'La marca admite hasta 80 caracteres' })
  marca?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El modelo es el año del vehículo' })
  @Min(1950, { message: 'El modelo es el año del vehículo' })
  @Max(2100, { message: 'El modelo es el año del vehículo' })
  anio?: number;

  @IsOptional()
  @IsIn(TRANSMISIONES)
  transmision?: DetallesOferta['transmision'];

  @IsOptional()
  @IsIn(MODALIDADES)
  modalidad?: DetallesOferta['modalidad'];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  empresaTransporte?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La duración va en horas completas' })
  @Min(1, { message: 'La duración es de mínimo 1 hora' })
  @Max(24, { message: 'La duración es de máximo 24 horas' })
  duracionHoras?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  idiomas?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Lo que incluye admite hasta 500 caracteres' })
  incluye?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  horarios?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  tarjetaGuia?: string;
}

/** Un alojamiento es lo que se publica si no se dice otra cosa. */
const esAlojamiento = (datos: PropiedadDto) =>
  (datos.tipo ?? 'ALOJAMIENTO') === 'ALOJAMIENTO';

// Los largos máximos siguen al formulario (título) o a la columna (descripción,
// varchar(1000)): sin ellos, un texto más largo llegaba a la base y respondía 500.
export class PropiedadDto {
  @IsOptional()
  @IsIn(TIPOS_OFERTA, { message: 'No existe ese tipo de publicación' })
  tipo?: TipoOferta;

  @IsString()
  @IsNotEmpty({ message: 'El título es obligatorio' })
  @MaxLength(120, { message: 'El título admite hasta 120 caracteres' })
  titulo: string;

  @IsString()
  @IsNotEmpty({ message: 'La descripción es obligatoria' })
  @MaxLength(1000, { message: 'La descripción admite hasta 1000 caracteres' })
  descripcion: string;

  @IsString()
  @IsNotEmpty({ message: 'La dirección es obligatoria' })
  @MaxLength(200, { message: 'La dirección admite hasta 200 caracteres' })
  direccion: string;

  @ValidateIf(esAlojamiento)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  habitaciones?: number;

  @ValidateIf(esAlojamiento)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  banos?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => DetallesDto)
  detalles?: DetallesDto;

  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'El RNT admite hasta 20 caracteres' })
  rnt?: string;

  /** En pesos. Opcional en la API para no romper a quien edita algo publicado sin precio. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El precio va en pesos, sin decimales' })
  @Min(10_000, { message: 'El precio es de mínimo $10.000' })
  @Max(10_000_000, { message: 'El precio es de máximo $10.000.000' })
  precioPorNoche?: number;

  /** Personas que recibe. Opcional por lo mismo que el precio. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La capacidad va en número de personas' })
  @Min(1, { message: 'La capacidad es de mínimo 1 persona' })
  @Max(50, { message: 'La capacidad es de máximo 50 personas' })
  capacidad?: number;

  @Type(() => Number)
  @IsInt()
  categoriaId: number;

  @Type(() => Number)
  @IsInt()
  municipioId: number;

  @IsArray()
  @ArrayNotEmpty({ message: 'Elige al menos un servicio' })
  @ArrayMaxSize(50)
  @Type(() => Number)
  @IsInt({ each: true })
  caracteristicaIds: number[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  normas?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  saludYSeguridad?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  politicaCancelacion?: string;
}

/**
 * El municipio se aplana: el departamento viaja como texto y no como objeto anidado,
 * que es lo único que muestran las vistas ("Palomino, La Guajira").
 */
function aUbicacion(municipio: Propiedad['municipio']) {
  return {
    id: municipio.id,
    nombre: municipio.nombre,
    departamento: municipio.departamento?.nombre ?? '',
    tipo: municipio.tipo,
    latitud: municipio.latitud,
    longitud: municipio.longitud,
  };
}

/** Tarjeta del catálogo: lo mínimo para listar sin arrastrar la galería completa. */
export function aResumen(propiedad: Propiedad) {
  return {
    id: propiedad.id,
    tipo: propiedad.tipo,
    titulo: propiedad.titulo,
    direccion: propiedad.direccion,
    habitaciones: propiedad.habitaciones ?? null,
    banos: propiedad.banos ?? null,
    detalles: propiedad.detalles ?? null,
    precioPorNoche: propiedad.precioPorNoche ?? null,
    capacidad: propiedad.capacidad ?? null,
    categoria: propiedad.categoria,
    municipio: aUbicacion(propiedad.municipio),
    imagenPortada:
      imagenesOrdenadas(propiedad)[0]?.url ??
      propiedad.categoria?.imagenUrl ??
      null,
    duenioId: propiedad.duenio?.id ?? null,
  };
}

/**
 * Las imágenes de la galería en el orden en que se cargaron (por id). La relación se
 * trae sin ORDER BY y Postgres no garantiza el orden de las filas: sin esto, la portada
 * (la primera) podía cambiar sola entre una consulta y otra.
 */
export function imagenesOrdenadas(propiedad: Propiedad): Imagen[] {
  return [...(propiedad.imagenes ?? [])].sort((a, b) => a.id - b.id);
}

export function aDetalle(propiedad: Propiedad) {
  return {
    ...aResumen(propiedad),
    rnt: propiedad.rnt ?? null,
    descripcion: propiedad.descripcion,
    normas: propiedad.normas,
    saludYSeguridad: propiedad.saludYSeguridad,
    politicaCancelacion: propiedad.politicaCancelacion,
    imagenes: imagenesOrdenadas(propiedad).map((imagen) => ({
      id: imagen.id,
      titulo: imagen.titulo,
      url: imagen.url,
    })),
    caracteristicas: propiedad.caracteristicas ?? [],
    duenio: propiedad.duenio
      ? {
          id: propiedad.duenio.id,
          nombre: propiedad.duenio.nombre,
          apellido: propiedad.duenio.apellido,
          presentacion: propiedad.duenio.presentacion ?? null,
          idiomas: propiedad.duenio.idiomas ?? null,
        }
      : null,
  };
}
