import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Usuario } from '../auth/entidades/usuario.entity';
import { Caracteristica } from '../catalogo/entidades/caracteristica.entity';
import { Categoria } from '../catalogo/entidades/categoria.entity';
import { Departamento } from '../catalogo/entidades/departamento.entity';
import { Municipio } from '../catalogo/entidades/municipio.entity';
import { Imagen } from '../propiedades/entidades/imagen.entity';
import { Propiedad } from '../propiedades/entidades/propiedad.entity';
import {
  ADMIN_INICIAL,
  ANFITRIONES_DEMO,
  anfitrionDe,
  CARACTERISTICAS,
  CATEGORIAS,
  DESTINOS_TURISTICOS,
  NORMAS_POR_DEFECTO,
  PROPIEDADES,
  serviciosDe,
} from './datos-demo';
import {
  CARACTERISTICAS_OFERTAS,
  CATEGORIAS_OFERTAS,
  OFERTAS_DEMO,
  PRESENTACIONES,
} from './ofertas-demo';
import { pexels } from './datos-demo';
import divipola from './datos/divipola.json';

interface MunicipioDivipola {
  codigo: string;
  nombre: string;
  tipo: string;
  latitud: number | null;
  longitud: number | null;
}

interface DepartamentoDivipola {
  codigo: string;
  nombre: string;
  municipios: MunicipioDivipola[];
}

/**
 * Nombre que quedó mal en bases ya sembradas → nombre correcto (el de divipola.json).
 * Se puede dejar para siempre: en una base sana no encuentra nada.
 */
const CORRECCIONES_UBICACIONES: [anterior: string, correcto: string][] = [
  // Corregido en divipola.json el 05/12/2026: venía con doble punto.
  ['Bogotá, D.C..', 'Bogotá, D.C.'],
];

/**
 * Prepara la base al arrancar. Son pasos independientes y todos idempotentes:
 *
 *  1. Ubicaciones: los 33 departamentos y 1.122 municipios de Colombia (DIVIPOLA del
 *     DANE) más los destinos turísticos que no son municipios. Se cargan desde un
 *     archivo del repositorio y no desde una API externa: son datos que cambian cada
 *     varios años, y depender de un servicio ajeno significaría que nadie puede publicar
 *     una propiedad si ese servicio está caído.
 *     Si el archivo se corrige después, las bases ya sembradas no lo vuelven a leer:
 *     `CORRECCIONES_UBICACIONES` les aplica el cambio.
 *  2. Catálogo de demostración: categorías, servicios, ADMIN inicial, anfitriones y 28
 *     propiedades.
 *  3. Reparto: en bases sembradas cuando todo el catálogo era del ADMIN inicial, pasa
 *     cada alojamiento al anfitrión de su zona.
 *  4. Vehículos y experiencias de demostración, una sola vez.
 *  5. Precios y capacidad: a los alojamientos de demostración sembrados antes de que
 *     existieran esos datos les pone los de ejemplo.
 *
 * Que sean independientes importa: si mañana se agrega un destino nuevo, se puede
 * recargar solo el paso 1 sin tocar las propiedades ya publicadas por usuarios reales.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
    @InjectRepository(Departamento)
    private readonly departamentos: Repository<Departamento>,
    @InjectRepository(Municipio)
    private readonly municipios: Repository<Municipio>,
    @InjectRepository(Categoria)
    private readonly categorias: Repository<Categoria>,
    @InjectRepository(Caracteristica)
    private readonly caracteristicas: Repository<Caracteristica>,
    @InjectRepository(Propiedad)
    private readonly propiedades: Repository<Propiedad>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sembrarUbicaciones();
    await this.corregirUbicaciones();
    await this.sembrarCatalogo();
    await this.repartirCatalogoDemo();
    await this.sembrarOfertas();
    await this.ponerPreciosDemo();
    await this.ponerCapacidadDemo();
  }

  /** Departamentos y municipios de Colombia + destinos turísticos. */
  async sembrarUbicaciones(): Promise<void> {
    if ((await this.departamentos.count()) > 0) {
      return;
    }
    this.logger.log('Cargando la división territorial de Colombia...');

    const fuente = divipola as DepartamentoDivipola[];
    const departamentos = await this.departamentos.save(
      fuente.map((d) =>
        this.departamentos.create({ codigoDane: d.codigo, nombre: d.nombre }),
      ),
    );
    const porNombre = new Map(departamentos.map((d) => [d.nombre, d]));

    const municipios = fuente.flatMap((d) =>
      d.municipios.map((m) =>
        this.municipios.create({
          codigoDane: m.codigo,
          nombre: m.nombre,
          tipo: m.tipo,
          latitud: m.latitud,
          longitud: m.longitud,
          departamento: porNombre.get(d.nombre),
        }),
      ),
    );

    // Destinos turísticos (corregimientos): no están en DIVIPOLA pero son los nombres
    // por los que la gente busca alojamiento.
    municipios.push(
      ...DESTINOS_TURISTICOS.map((destino) =>
        this.municipios.create({
          codigoDane: null,
          nombre: destino.nombre,
          tipo: 'Destino',
          latitud: destino.latitud,
          longitud: destino.longitud,
          departamento: porNombre.get(destino.departamento),
        }),
      ),
    );

    await this.municipios.save(municipios, { chunk: 200 });
    this.logger.log(
      `Ubicaciones listas: ${departamentos.length} departamentos, ` +
        `${municipios.length} municipios y destinos.`,
    );
  }

  /**
   * Lleva a las bases ya sembradas las correcciones hechas después a divipola.json.
   * Busca el nombre viejo exacto, así que después de la primera vez no encuentra nada y
   * no hace nada. Los ids no cambian: los alojamientos publicados siguen apuntando al
   * mismo municipio.
   */
  async corregirUbicaciones(): Promise<void> {
    for (const [anterior, correcto] of CORRECCIONES_UBICACIONES) {
      const departamentos = await this.departamentos.update(
        { nombre: anterior },
        { nombre: correcto },
      );
      const municipios = await this.municipios.update(
        { nombre: anterior },
        { nombre: correcto },
      );
      const total = (departamentos.affected ?? 0) + (municipios.affected ?? 0);
      if (total > 0) {
        this.logger.log(
          `Ubicación corregida: "${anterior}" → "${correcto}" (${total} registros).`,
        );
      }
    }
  }

  /** Catálogo de demostración: solo si todavía no hay propiedades publicadas. */
  async sembrarCatalogo(): Promise<void> {
    if ((await this.propiedades.count()) > 0) {
      this.logger.log(
        'Ya hay propiedades publicadas: se omite el catálogo de demostración.',
      );
      return;
    }

    this.logger.log('Sembrando el catálogo de demostración...');

    const categorias = await this.categorias.save(
      CATEGORIAS.map((c) => this.categorias.create(c)),
    );
    const caracteristicas = await this.caracteristicas.save(
      CARACTERISTICAS.map((c) => this.caracteristicas.create(c)),
    );

    await this.usuarios.save(
      this.usuarios.create({
        ...ADMIN_INICIAL,
        password: await bcrypt.hash(this.passwordDelAdmin(), 10),
      }),
    );
    const anfitriones = await this.crearAnfitriones(this.usuarios.manager);

    const buscarCategoria = (titulo: string): Categoria => {
      const encontrada = categorias.find((c) => c.titulo === titulo);
      if (!encontrada) {
        throw new Error(
          `Dato de demo inconsistente: no existe la categoría "${titulo}"`,
        );
      }
      return encontrada;
    };

    const buscarCaracteristica = (nombre: string): Caracteristica => {
      const encontrada = caracteristicas.find((c) => c.nombre === nombre);
      if (!encontrada) {
        throw new Error(
          `Dato de demo inconsistente: no existe el servicio "${nombre}"`,
        );
      }
      return encontrada;
    };

    const propiedades: Propiedad[] = [];
    for (const datos of PROPIEDADES) {
      // El nombre solo es único dentro de su departamento (hay varios "San Diego" o
      // "Manaure" en el país), por eso la búsqueda usa los dos campos.
      const municipio = await this.municipios.findOne({
        where: {
          nombre: datos.municipio,
          departamento: { nombre: datos.departamento },
        },
      });
      if (!municipio) {
        throw new Error(
          `Dato de demo inconsistente: no existe "${datos.municipio}, ${datos.departamento}"`,
        );
      }

      const propiedad = this.propiedades.create({
        titulo: datos.titulo,
        descripcion: datos.descripcion,
        direccion: datos.direccion,
        habitaciones: datos.habitaciones,
        banos: datos.banos,
        precioPorNoche: datos.precioPorNoche,
        capacidad: datos.capacidad,
        ...NORMAS_POR_DEFECTO,
        duenio: anfitriones.get(anfitrionDe(datos).email),
        categoria: buscarCategoria(datos.categoria),
        municipio,
        caracteristicas: serviciosDe(datos.categoria).map(buscarCaracteristica),
      });
      // En orden: la primera es la portada (el id más bajo; ver imagenesOrdenadas).
      propiedad.imagenes = datos.fotos.map((url) =>
        Object.assign(new Imagen(), { titulo: datos.titulo, urlExterna: url }),
      );
      propiedades.push(propiedad);
    }

    await this.propiedades.save(propiedades);

    this.logger.log(
      `Catálogo listo: ${categorias.length} categorías y ${propiedades.length} ` +
        `propiedades de ${anfitriones.size} anfitriones (ADMIN: ${ADMIN_INICIAL.email}).`,
    );
  }

  /**
   * Las bases sembradas antes del 05/10/2026 (producción) tienen todo el catálogo a
   * nombre del ADMIN inicial. Pasa cada alojamiento de demostración que siga siendo suyo
   * al anfitrión de su zona. Se reconoce por título y dueño, así que no toca lo publicado
   * por otros usuarios; después de la primera vez no encuentra nada y no hace nada.
   */
  async repartirCatalogoDemo(): Promise<void> {
    const admin = await this.usuarios.findOneBy({ email: ADMIN_INICIAL.email });
    if (!admin) {
      return;
    }
    const pendientes = await this.propiedades.find({
      where: {
        duenio: { id: admin.id },
        titulo: In(PROPIEDADES.map((p) => p.titulo)),
      },
    });
    if (pendientes.length === 0) {
      return;
    }

    // En una transacción: si algo falla, no quedan cuentas creadas sin sus alojamientos,
    // que harían que el siguiente arranque las encontrara "ya existentes" (ver abajo).
    const destino = new Map(
      pendientes.map((propiedad) => {
        const datos = PROPIEDADES.find((p) => p.titulo === propiedad.titulo);
        return [propiedad.id, datos ? anfitrionDe(datos).email : null];
      }),
    );
    const repartidos = await this.usuarios.manager.transaction(async (m) => {
      const anfitriones = await this.crearAnfitriones(
        m,
        new Set(destino.values()),
      );
      let total = 0;
      for (const [propiedadId, email] of destino) {
        const anfitrion = email && anfitriones.get(email);
        if (anfitrion) {
          await m.update(Propiedad, propiedadId, { duenio: anfitrion });
          total++;
        }
      }
      return total;
    });
    if (repartidos === 0) {
      return;
    }

    this.logger.log(
      `Catálogo de demostración repartido: ${repartidos} alojamientos pasaron del ADMIN ` +
        `inicial a sus anfitriones. Asígnales contraseña desde /admin → Usuarios.`,
    );
  }

  /**
   * Vehículos y experiencias de demostración: llegaron el 31/12/2026, con el catálogo de
   * alojamientos ya sembrado en producción. La señal de que ya se hizo son sus categorías:
   * si después un ADMIN borra una oferta, el siguiente arranque no la revive.
   */
  async sembrarOfertas(): Promise<void> {
    if (await this.categorias.existsBy({ tipo: Not('ALOJAMIENTO') })) {
      return;
    }
    const total = await this.categorias.manager.transaction(async (m) => {
      const categorias = await m.save(
        CATEGORIAS_OFERTAS.map((c) =>
          m.create(Categoria, { ...c, descripcion: c.titulo }),
        ),
      );
      const caracteristicas = await m.save(
        CARACTERISTICAS_OFERTAS.map((c) => m.create(Caracteristica, c)),
      );

      // Solo cuentas que de verdad son de demostración: las que ya tienen un alojamiento del
      // catálogo. Los correos son públicos y alguien pudo registrarse con uno.
      const anfitriones = new Map<string, Usuario>();
      for (const { email } of ANFITRIONES_DEMO) {
        const muestra = await m.findOne(Propiedad, {
          where: {
            titulo: In(PROPIEDADES.map((p) => p.titulo)),
            duenio: { email },
          },
        });
        if (muestra?.duenio) {
          anfitriones.set(email, muestra.duenio);
          await m.update(
            Usuario,
            { id: muestra.duenio.id, presentacion: IsNull() },
            PRESENTACIONES[email],
          );
        }
      }

      let sembradas = 0;
      for (const oferta of OFERTAS_DEMO) {
        const duenio = anfitriones.get(oferta.anfitrion);
        const municipio = await m.findOneBy(Municipio, {
          nombre: oferta.municipio,
          departamento: { nombre: oferta.departamento },
        });
        const categoria = categorias.find(
          (c) => c.tipo === oferta.tipo && c.titulo === oferta.categoria,
        );
        if (!duenio || !municipio || !categoria) {
          this.logger.warn(`No se sembró "${oferta.titulo}".`);
          continue;
        }
        await m.save(
          m.create(Propiedad, {
            tipo: oferta.tipo,
            titulo: oferta.titulo,
            descripcion: oferta.descripcion,
            direccion: oferta.direccion,
            precioPorNoche: oferta.precio,
            capacidad: oferta.capacidad,
            detalles: oferta.detalles,
            politicaCancelacion:
              'Cancelación gratuita hasta 2 días antes de la fecha.',
            duenio,
            categoria,
            municipio,
            caracteristicas: caracteristicas.filter(
              (c) =>
                c.tipo === oferta.tipo &&
                oferta.caracteristicas.includes(c.nombre),
            ),
            imagenes: oferta.fotos.map((id) =>
              Object.assign(new Imagen(), {
                titulo: oferta.titulo,
                urlExterna: pexels(id),
              }),
            ),
          }),
        );
        sembradas++;
      }
      return sembradas;
    });
    this.logger.log(`Vehículos y experiencias de demostración: ${total}.`);
  }

  /** Las bases sembradas antes de que existiera el precio (producción) lo tienen en null. */
  async ponerPreciosDemo(): Promise<void> {
    const puestos = await this.completarDemo('precioPorNoche');
    if (puestos > 0) {
      this.logger.log(
        `Precio de ejemplo puesto a ${puestos} alojamientos de demostración.`,
      );
    }
  }

  /** Lo mismo con el número de personas, que llegó después del precio. */
  async ponerCapacidadDemo(): Promise<void> {
    const puestas = await this.completarDemo('capacidad');
    if (puestas > 0) {
      this.logger.log(
        `Capacidad de ejemplo puesta a ${puestas} alojamientos de demostración.`,
      );
    }
  }

  /**
   * Pone el dato de ejemplo solo a los alojamientos de demostración —por título y dueño,
   * como el reparto— y solo si no lo tienen: no pisa el que haya puesto un anfitrión, y
   * después de la primera vez no encuentra nada. Devuelve cuántos completó.
   */
  private async completarDemo(
    campo: 'precioPorNoche' | 'capacidad',
  ): Promise<number> {
    const correos = [
      ADMIN_INICIAL.email,
      ...ANFITRIONES_DEMO.map((anfitrion) => anfitrion.email),
    ];
    const pendientes = await this.propiedades.find({
      where: {
        titulo: In(PROPIEDADES.map((p) => p.titulo)),
        [campo]: IsNull(),
        duenio: { email: In(correos) },
      },
    });
    for (const propiedad of pendientes) {
      const datos = PROPIEDADES.find((p) => p.titulo === propiedad.titulo);
      if (datos) {
        await this.propiedades.update(propiedad.id, { [campo]: datos[campo] });
      }
    }
    return pendientes.length;
  }

  /**
   * Crea las cuentas de ANFITRIONES_DEMO que no existan (solo las de `correos`, si se
   * indica) y devuelve solo esas, por correo.
   *
   * Una que ya exista NO se devuelve, así que no recibe alojamientos: los correos están en
   * un repositorio público y cualquiera pudo registrarse con uno antes del despliegue para
   * quedarse con el catálogo de esa zona.
   */
  private async crearAnfitriones(
    m: EntityManager,
    correos?: Set<string | null>,
  ): Promise<Map<string, Usuario>> {
    const creados = new Map<string, Usuario>();
    for (const { nombre, apellido, email } of ANFITRIONES_DEMO) {
      if (correos && !correos.has(email)) {
        continue;
      }
      if (await m.existsBy(Usuario, { email })) {
        this.logger.warn(
          `${email} ya existía: no se le asigna ningún alojamiento de demostración.`,
        );
        continue;
      }
      const usuario = await m.save(
        m.create(Usuario, {
          nombre,
          apellido,
          email,
          rol: 'USER',
          password: await bcrypt.hash(this.passwordDeAnfitrion(), 10),
        }),
      );
      creados.set(usuario.email, usuario);
    }
    return creados;
  }

  /**
   * Contraseña del ADMIN inicial, nunca escrita en el código:
   *  - SEED_ADMIN_PASSWORD definida → esa (obligatoria en producción).
   *  - Producción sin definirla     → el arranque falla. Antes se generaba una al azar
   *                                   y se escribía en el log, pero la cuenta es ADMIN y
   *                                   los logs de un servidor compartido los lee más
   *                                   gente y quedan guardados.
   *  - Desarrollo local             → una fija y cómoda, sin valor fuera de tu máquina.
   */
  private passwordDelAdmin(): string {
    const definida = process.env.SEED_ADMIN_PASSWORD?.trim();
    if (definida) {
      return definida;
    }
    if (process.env.DATABASE_URL) {
      throw new Error(
        `SEED_ADMIN_PASSWORD no está definida: no se crea la cuenta ADMIN ` +
          `${ADMIN_INICIAL.email} sin una contraseña elegida por quien administra.`,
      );
    }
    return 'desarrollo-local';
  }

  /**
   * Contraseña inicial de un anfitrión de demostración. En producción, una aleatoria que
   * no se guarda ni se muestra: la cuenta no se puede usar hasta que un ADMIN le asigne
   * una desde el panel. Así ninguna contraseña pasa por el código, los logs ni el CI.
   */
  private passwordDeAnfitrion(): string {
    if (process.env.DATABASE_URL) {
      return randomBytes(32).toString('hex');
    }
    return 'desarrollo-local';
  }
}
