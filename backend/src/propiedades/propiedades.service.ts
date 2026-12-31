import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FindOptionsWhere,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import sharp from 'sharp';
import { UsuarioAutenticado } from '../comun/jwt.guard';
import { Usuario } from '../auth/entidades/usuario.entity';
import { Caracteristica } from '../catalogo/entidades/caracteristica.entity';
import { Resena } from '../resenas/entidades/resena.entity';
import { Categoria } from '../catalogo/entidades/categoria.entity';
import { Municipio } from '../catalogo/entidades/municipio.entity';
import { PropiedadDto } from './dto/propiedad.dto';
import { Imagen } from './entidades/imagen.entity';
import { Propiedad } from './entidades/propiedad.entity';
import { detallesDe, TEXTOS, TipoOferta } from './ofertas';

const TIPOS_IMAGEN_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];
export const TAMANIO_MAXIMO_BYTES = 8 * 1024 * 1024;

/**
 * Optimización de las imágenes que se suben. Una foto de celular ronda los 4-6 MB y no
 * aporta nada a esa resolución en una web: se reduce a 1600px de ancho y se recomprime
 * a WebP, con lo que queda en cientos de kilobytes. Importa por dos razones:
 * las imágenes viven en la base (ver Imagen) y el plan gratuito de Postgres da 0,5 GB,
 * y además la página carga mucho más rápido para quien la visita.
 */
const ANCHO_MAXIMO_PX = 1600;
const CALIDAD_WEBP = 82;

export type OrdenCatalogo = 'precio_asc' | 'precio_desc';

/** Hasta dónde se sugiere algo para completar el viaje, y cuántas cosas de cada tipo. */
const CERCA_KM = 130;
const SUGERENCIAS_POR_TIPO = 2;

export interface FiltrosCatalogo {
  tipo?: TipoOferta;
  categoriaId?: number;
  municipioId?: number;
  /** Alojamientos donde caben al menos estas personas. */
  personas?: number;
  precioMax?: number;
  /** Ids de servicios: tiene que ofrecerlos todos. */
  servicios?: number[];
  orden?: OrdenCatalogo;
}

@Injectable()
export class PropiedadesService {
  constructor(
    @InjectRepository(Propiedad)
    private readonly propiedades: Repository<Propiedad>,
    @InjectRepository(Imagen) private readonly imagenes: Repository<Imagen>,
    @InjectRepository(Categoria)
    private readonly categorias: Repository<Categoria>,
    @InjectRepository(Municipio)
    private readonly municipios: Repository<Municipio>,
    @InjectRepository(Caracteristica)
    private readonly caracteristicas: Repository<Caracteristica>,
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
  ) {}

  async buscar(filtros: FiltrosCatalogo): Promise<Propiedad[]> {
    const where: FindOptionsWhere<Propiedad> = {};
    if (filtros.tipo) {
      where.tipo = filtros.tipo;
    }
    if (filtros.categoriaId) {
      where.categoria = { id: filtros.categoriaId };
    }
    if (filtros.municipioId) {
      where.municipio = { id: filtros.municipioId };
    }
    // Sin precio o sin capacidad (null) no salen al filtrar por eso: no se sabe si cumplen.
    if (filtros.personas) {
      where.capacidad = MoreThanOrEqual(filtros.personas);
    }
    if (filtros.precioMax) {
      where.precioPorNoche = LessThanOrEqual(filtros.precioMax);
    }
    const encontradas = await this.propiedades.find({
      where,
      order: { id: 'ASC' },
    });
    // Lo que publica una cuenta de prueba solo lo ve ella (ver DemoService).
    const publicas = encontradas.filter((p) => !p.duenio?.pruebaVence);

    const servicios = filtros.servicios ?? [];
    const conServicios = publicas.filter((p) =>
      servicios.every((id) => p.caracteristicas.some((c) => c.id === id)),
    );
    return filtros.orden
      ? ordenarPorPrecio(conServicios, filtros.orden)
      : this.ordenarPorCalificacion(conServicios);
  }

  /**
   * Sin otro orden, primero lo mejor calificado. La nota se promedia con tres de 4 puntos:
   * así una sola reseña de 5 no le gana a veinte de 4,9, y lo nuevo, que parte de 4, no
   * queda por debajo de lo mal calificado.
   */
  private async ordenarPorCalificacion(
    propiedades: Propiedad[],
  ): Promise<Propiedad[]> {
    const filas = await this.propiedades.manager
      .createQueryBuilder(Resena, 'resena')
      .select('resena.propiedadId', 'id')
      .addSelect('SUM(resena.puntaje)', 'suma')
      .addSelect('COUNT(resena.id)', 'cantidad')
      .groupBy('resena.propiedadId')
      .getRawMany<{ id: number; suma: string; cantidad: string }>();
    const notas = new Map(
      filas.map((f) => [
        Number(f.id),
        (Number(f.suma) + 3 * 4) / (Number(f.cantidad) + 3),
      ]),
    );
    const nota = (p: Propiedad) => notas.get(p.id) ?? 4;
    return [...propiedades].sort((a, b) => nota(b) - nota(a));
  }

  async buscarPorId(id: number): Promise<Propiedad> {
    const propiedad = await this.propiedades.findOneBy({ id });
    if (!propiedad) {
      throw new NotFoundException(`No existe el alojamiento ${id}`);
    }
    return propiedad;
  }

  /** La ficha pública: la de una cuenta de prueba no existe para los demás. */
  async buscarVisible(
    id: number,
    solicitante?: UsuarioAutenticado,
  ): Promise<Propiedad> {
    const propiedad = await this.buscarPorId(id);
    const ajenaDePrueba =
      propiedad.duenio?.pruebaVence &&
      propiedad.duenio.id !== solicitante?.id &&
      solicitante?.rol !== 'ADMIN';
    if (ajenaDePrueba) {
      throw new NotFoundException(`No existe el alojamiento ${id}`);
    }
    return propiedad;
  }

  /**
   * Con qué completar el viaje desde una ficha: lo más cercano de los otros tipos. A quien
   * mira un alojamiento le salen vehículos y experiencias de la zona, y al revés.
   */
  async cercaDe(
    id: number,
    solicitante?: UsuarioAutenticado,
  ): Promise<Propiedad[]> {
    const base = await this.buscarVisible(id, solicitante);
    const otras = await this.propiedades.find({
      where: { tipo: Not(base.tipo) },
      order: { id: 'ASC' },
    });
    const cercanas = otras
      .filter((p) => !p.duenio?.pruebaVence)
      .map((p) => ({ p, km: distanciaKm(base.municipio, p.municipio) }))
      .filter(({ km }) => km <= CERCA_KM)
      .sort((a, b) => a.km - b.km);
    const cuantas = new Map<TipoOferta, number>();
    return cercanas
      .filter(({ p }) => {
        const van = cuantas.get(p.tipo) ?? 0;
        cuantas.set(p.tipo, van + 1);
        return van < SUGERENCIAS_POR_TIPO;
      })
      .map(({ p }) => p);
  }

  /** Página pública de un anfitrión: no existe si no ofrece nada (ver AnfitrionesController). */
  async perfilDe(
    id: number,
  ): Promise<{ anfitrion: Usuario; ofertas: Propiedad[] }> {
    const anfitrion = await this.usuarios.findOneBy({ id });
    const ofertas =
      anfitrion && !anfitrion.pruebaVence && !anfitrion.bloqueado
        ? await this.propiedades.find({
            where: { duenio: { id } },
            order: { id: 'ASC' },
          })
        : [];
    if (!anfitrion || ofertas.length === 0) {
      throw new NotFoundException(`No existe el anfitrión ${id}`);
    }
    return { anfitrion, ofertas };
  }

  async buscarPorDuenio(
    duenioId: number,
    solicitante: UsuarioAutenticado,
  ): Promise<Propiedad[]> {
    if (duenioId !== solicitante.id && solicitante.rol !== 'ADMIN') {
      throw new ForbiddenException('Solo puedes ver tus propios alojamientos');
    }
    return this.propiedades.find({
      where: { duenio: { id: duenioId } },
      order: { id: 'ASC' },
    });
  }

  async crear(
    datos: PropiedadDto,
    duenio: UsuarioAutenticado,
  ): Promise<Propiedad> {
    const propiedad = this.propiedades.create();
    propiedad.tipo = datos.tipo ?? 'ALOJAMIENTO';
    await this.aplicar(propiedad, datos);
    // El dueño sale del token, nunca del body: nadie puede publicar a nombre de otro.
    propiedad.duenio = await this.usuarios.findOneByOrFail({ id: duenio.id });
    return this.propiedades.save(propiedad);
  }

  async actualizar(
    id: number,
    datos: PropiedadDto,
    solicitante: UsuarioAutenticado,
  ): Promise<Propiedad> {
    const propiedad = await this.buscarPorId(id);
    this.exigirDuenioOAdmin(propiedad, solicitante);
    await this.aplicar(propiedad, datos);
    // Ojo: no se tocan las imágenes — se administran por su propio endpoint, así que
    // editar una propiedad nunca borra su galería.
    return this.propiedades.save(propiedad);
  }

  async eliminar(id: number, solicitante: UsuarioAutenticado): Promise<void> {
    const propiedad = await this.buscarPorId(id);
    this.exigirDuenioOAdmin(propiedad, solicitante);
    await this.propiedades.remove(propiedad);
  }

  async agregarImagenes(
    id: number,
    archivos: Express.Multer.File[],
    solicitante: UsuarioAutenticado,
  ): Promise<Propiedad> {
    const propiedad = await this.buscarPorId(id);
    this.exigirDuenioOAdmin(propiedad, solicitante);

    if (!archivos?.length) {
      throw new BadRequestException('No se recibió ninguna imagen');
    }

    for (const archivo of archivos) {
      if (!TIPOS_IMAGEN_PERMITIDOS.includes(archivo.mimetype)) {
        throw new BadRequestException(
          `Formato no soportado (${archivo.mimetype}): solo JPEG, PNG o WEBP`,
        );
      }
      if (archivo.size > TAMANIO_MAXIMO_BYTES) {
        throw new BadRequestException('Cada imagen debe pesar menos de 8 MB');
      }
    }

    const optimizadas = await Promise.all(
      archivos.map((archivo) => this.optimizar(archivo)),
    );

    await this.imagenes.save(
      optimizadas.map((imagen) =>
        this.imagenes.create({
          titulo: propiedad.titulo,
          tipoMime: imagen.tipoMime,
          datosBase64: imagen.datos.toString('base64'),
          propiedad,
        }),
      ),
    );

    return this.buscarPorId(id);
  }

  async eliminarImagen(
    propiedadId: number,
    imagenId: number,
    solicitante: UsuarioAutenticado,
  ): Promise<void> {
    const propiedad = await this.buscarPorId(propiedadId);
    this.exigirDuenioOAdmin(propiedad, solicitante);

    const imagen = propiedad.imagenes.find((item) => item.id === imagenId);
    if (!imagen) {
      throw new NotFoundException(
        `La propiedad ${propiedadId} no tiene la imagen ${imagenId}`,
      );
    }
    await this.imagenes.remove(imagen);
  }

  /** Devuelve el archivo de una imagen subida (las externas no pasan por acá). */
  async archivoDeImagen(
    imagenId: number,
  ): Promise<{ buffer: Buffer; tipoMime: string }> {
    const imagen = await this.imagenes.findOne({
      where: { id: imagenId },
      select: { id: true, datosBase64: true, tipoMime: true },
    });
    if (!imagen?.datosBase64) {
      throw new NotFoundException(`No existe la imagen ${imagenId}`);
    }
    return {
      buffer: Buffer.from(imagen.datosBase64, 'base64'),
      tipoMime: imagen.tipoMime ?? 'application/octet-stream',
    };
  }

  /**
   * Reduce la imagen a un tamaño razonable para web y la convierte a WebP.
   * `withoutEnlargement` evita agrandar (y empeorar) una foto que ya sea pequeña, y
   * `rotate()` sin argumentos aplica la orientación EXIF: sin eso, las fotos tomadas
   * en vertical con el celular se guardarían acostadas.
   *
   * Si el archivo resulta ilegible para sharp, se rechaza con 400 en vez de guardar
   * algo que después no se va a poder mostrar.
   */
  private async optimizar(
    archivo: Express.Multer.File,
  ): Promise<{ datos: Buffer; tipoMime: string }> {
    try {
      const datos = await sharp(archivo.buffer)
        .rotate()
        .resize({ width: ANCHO_MAXIMO_PX, withoutEnlargement: true })
        .webp({ quality: CALIDAD_WEBP })
        .toBuffer();
      return { datos, tipoMime: 'image/webp' };
    } catch {
      throw new BadRequestException(
        `No se pudo procesar la imagen "${archivo.originalname}": puede estar dañada`,
      );
    }
  }

  private async aplicar(
    propiedad: Propiedad,
    datos: PropiedadDto,
  ): Promise<void> {
    if (datos.tipo && datos.tipo !== propiedad.tipo) {
      throw new BadRequestException(
        'El tipo no se cambia después de publicar: publica uno nuevo',
      );
    }
    const detalles = detallesDe(propiedad.tipo, datos.detalles);
    const categoria = await this.categorias.findOneBy({
      id: datos.categoriaId,
    });
    if (!categoria) {
      throw new NotFoundException(
        `No existe la categoría ${datos.categoriaId}`,
      );
    }
    if (categoria.tipo !== propiedad.tipo) {
      throw new BadRequestException(
        'Esa categoría es de otro tipo de publicación',
      );
    }
    const municipio = await this.municipios.findOneBy({
      id: datos.municipioId,
    });
    if (!municipio) {
      throw new NotFoundException(
        `No existe el municipio ${datos.municipioId}`,
      );
    }
    const caracteristicas = await this.caracteristicas.findBy({
      id: In(datos.caracteristicaIds),
    });
    if (caracteristicas.length !== datos.caracteristicaIds.length) {
      throw new NotFoundException('Alguno de los servicios elegidos no existe');
    }

    if (caracteristicas.some((c) => c.tipo !== propiedad.tipo)) {
      throw new BadRequestException(
        'Alguno de los servicios es de otro tipo de publicación',
      );
    }

    propiedad.titulo = datos.titulo.trim();
    propiedad.descripcion = datos.descripcion.trim();
    propiedad.direccion = datos.direccion.trim();
    const conHabitaciones = propiedad.tipo === 'ALOJAMIENTO';
    propiedad.habitaciones = conHabitaciones
      ? (datos.habitaciones ?? null)
      : null;
    propiedad.banos = conHabitaciones ? (datos.banos ?? null) : null;
    propiedad.detalles = detalles;
    // Si no viene, se conserva el que había: no mandarlo no es pedir que se borre.
    propiedad.precioPorNoche =
      datos.precioPorNoche ?? propiedad.precioPorNoche ?? null;
    propiedad.capacidad = datos.capacidad ?? propiedad.capacidad ?? null;
    propiedad.normas = datos.normas?.trim() || null;
    propiedad.saludYSeguridad = datos.saludYSeguridad?.trim() || null;
    propiedad.politicaCancelacion = datos.politicaCancelacion?.trim() || null;
    propiedad.categoria = categoria;
    propiedad.municipio = municipio;
    propiedad.caracteristicas = caracteristicas;
  }

  private exigirDuenioOAdmin(
    propiedad: Propiedad,
    solicitante: UsuarioAutenticado,
  ): void {
    const esDuenio = propiedad.duenio?.id === solicitante.id;
    if (!esDuenio && solicitante.rol !== 'ADMIN') {
      throw new ForbiddenException(
        `No eres el anfitrión de ${TEXTOS[propiedad.tipo].este}`,
      );
    }
  }
}

/** En línea recta (haversine). Sin coordenadas solo cuenta estar en el mismo municipio. */
function distanciaKm(a: Municipio, b: Municipio): number {
  if (a.id === b.id) {
    return 0;
  }
  if (
    a.latitud == null ||
    a.longitud == null ||
    b.latitud == null ||
    b.longitud == null
  ) {
    return Infinity;
  }
  const rad = Math.PI / 180;
  const dLat = (b.latitud - a.latitud) * rad;
  const dLon = (b.longitud - a.longitud) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitud * rad) *
      Math.cos(b.latitud * rad) *
      Math.sin(dLon / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

/**
 * Lo que no tiene precio va al final en los dos sentidos. En Node y no con ORDER BY
 * porque Postgres y SQLite ponen los null en puntas opuestas.
 */
function ordenarPorPrecio(
  propiedades: Propiedad[],
  orden: OrdenCatalogo,
): Propiedad[] {
  const sentido = orden === 'precio_asc' ? 1 : -1;
  return [...propiedades].sort((a, b) => {
    if (a.precioPorNoche === null || b.precioPorNoche === null) {
      return (
        Number(a.precioPorNoche === null) - Number(b.precioPorNoche === null)
      );
    }
    return (a.precioPorNoche - b.precioPorNoche) * sentido;
  });
}
