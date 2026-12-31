import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Caracteristica } from './entidades/caracteristica.entity';
import { Categoria } from './entidades/categoria.entity';
import { Departamento } from './entidades/departamento.entity';
import { Municipio } from './entidades/municipio.entity';
import { esTipoOferta } from '../propiedades/ofertas';

/*
 * Orden alfabético en español, en Node y no en la base: el Postgres de producción ordena
 * por bytes (collation C), y así "Córdoba" quedaba después de "Cundinamarca" y "Ábrego"
 * al final de su departamento. SQLite hace lo mismo. Las listas son cortas (la más larga,
 * 1.122 municipios), así que ordenar aquí no cuesta nada.
 */
const alfabetico = new Intl.Collator('es', { sensitivity: 'base' });

function porNombre<T>(campo: (item: T) => string) {
  return (a: T, b: T) => alfabetico.compare(campo(a), campo(b));
}

/** Catálogos de referencia: públicos y de solo lectura (alimentan buscador y formularios). */
@ApiTags('catálogo')
@Controller('api')
export class CatalogoController {
  constructor(
    @InjectRepository(Categoria)
    private readonly categorias: Repository<Categoria>,
    @InjectRepository(Departamento)
    private readonly departamentos: Repository<Departamento>,
    @InjectRepository(Municipio)
    private readonly municipios: Repository<Municipio>,
    @InjectRepository(Caracteristica)
    private readonly caracteristicas: Repository<Caracteristica>,
  ) {}

  @Get('categorias')
  async listarCategorias(@Query('tipo') tipo?: string) {
    const where = esTipoOferta(tipo) ? { tipo } : {};
    return (await this.categorias.find({ where })).sort(
      porNombre((c) => c.titulo),
    );
  }

  @Get('departamentos')
  async listarDepartamentos() {
    return (await this.departamentos.find()).sort(porNombre((d) => d.nombre));
  }

  /**
   * Municipios y destinos. Dos usos distintos y por eso dos filtros:
   *  - `departamentoId`: al publicar, la lista completa del departamento elegido.
   *  - `conPropiedades`: en el buscador, solo los lugares donde realmente hay
   *    alojamientos — ofrecer los 1.122 municipios del país en un buscador sería
   *    inútil, porque en la enorme mayoría no habría nada que mostrar.
   */
  @Get('municipios')
  async listarMunicipios(
    @Query('departamentoId') departamentoId?: string,
    @Query('conPropiedades') conPropiedades?: string,
    @Query('tipo') tipo?: string,
  ) {
    const consulta = this.municipios
      .createQueryBuilder('municipio')
      .innerJoinAndSelect('municipio.departamento', 'departamento');

    if (departamentoId) {
      consulta.where('departamento.id = :departamentoId', {
        departamentoId: Number(departamentoId),
      });
    }

    if (conPropiedades === 'true') {
      consulta.andWhere(
        // Sin las de cuentas de prueba, que el buscador tampoco muestra (DemoService).
        'EXISTS (SELECT 1 FROM propiedades p LEFT JOIN usuarios u ON u.id = p."duenioId" ' +
          'WHERE p."municipioId" = municipio.id AND u."pruebaVence" IS NULL' +
          (esTipoOferta(tipo) ? ' AND p."tipo" = :tipo)' : ')'),
        { tipo },
      );
    }

    const encontrados = (await consulta.getMany()).sort(
      porNombre((m) => m.nombre),
    );
    return encontrados.map((municipio) => ({
      id: municipio.id,
      nombre: municipio.nombre,
      // Se devuelve el nombre del departamento y no el objeto: es lo único que muestran
      // las vistas, y así el resto de la aplicación no cambia.
      departamento: municipio.departamento.nombre,
      departamentoId: municipio.departamento.id,
      tipo: municipio.tipo,
      latitud: municipio.latitud,
      longitud: municipio.longitud,
    }));
  }

  @Get('caracteristicas')
  async listarCaracteristicas(@Query('tipo') tipo?: string) {
    const where = esTipoOferta(tipo) ? { tipo } : {};
    return (await this.caracteristicas.find({ where })).sort(
      porNombre((c) => c.nombre),
    );
  }
}
