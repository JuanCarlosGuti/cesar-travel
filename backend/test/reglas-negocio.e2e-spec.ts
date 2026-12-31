import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { Repository } from 'typeorm';
import { AdminModule } from '../src/admin/admin.module';
import { AuthModule } from '../src/auth/auth.module';
import { Usuario } from '../src/auth/entidades/usuario.entity';
import { CatalogoModule } from '../src/catalogo/catalogo.module';
import { Caracteristica } from '../src/catalogo/entidades/caracteristica.entity';
import { Categoria } from '../src/catalogo/entidades/categoria.entity';
import { Departamento } from '../src/catalogo/entidades/departamento.entity';
import { Municipio } from '../src/catalogo/entidades/municipio.entity';
import { ChatModule } from '../src/chat/chat.module';
import { DemoModule } from '../src/demo/demo.module';
import { DemoService, TITULO_DE_MUESTRA } from '../src/demo/demo.service';
import { entidades } from '../src/database/entidades';
import { ANFITRIONES_DEMO, PROPIEDADES } from '../src/database/datos-demo';
import { SeedService } from '../src/database/seed.service';
import { Propiedad } from '../src/propiedades/entidades/propiedad.entity';
import { Resena } from '../src/resenas/entidades/resena.entity';
import { PropiedadesModule } from '../src/propiedades/propiedades.module';
import { ResenasModule } from '../src/resenas/resenas.module';
import { Reserva } from '../src/reservas/entidades/reserva.entity';
import { ReservasModule } from '../src/reservas/reservas.module';

/**
 * Verifica las reglas de negocio contra la API real con una base SQLite en memoria.
 * Son las reglas que más caro cuesta romper sin darse cuenta: solapamiento de reservas,
 * quién puede reseñar, quién puede ver la identidad de los huéspedes y los límites que
 * impiden bloquear calendarios o fabricar reseñas.
 */
describe('Reglas de negocio (e2e)', () => {
  let app: App;
  let servidor: request.Agent;
  let tokenAnfitrion: string;
  let tokenHuesped: string;
  let tokenOtro: string;
  let propiedadId: number;
  let reservas: Repository<Reserva>;
  let usuarios: Repository<Usuario>;
  let demo: DemoService;
  let seed: SeedService;

  const fecha = (diasDesdeHoy: number): string => {
    const dia = new Date();
    dia.setDate(dia.getDate() + diasDesdeHoy);
    return dia.toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: entidades,
          synchronize: true,
          dropSchema: true,
        }),
        // El seed no corre acá: cada prueba crea exactamente los datos que necesita.
        AuthModule,
        CatalogoModule,
        PropiedadesModule,
        ReservasModule,
        ResenasModule,
        ChatModule,
        AdminModule,
        DemoModule,
      ],
    }).compile();

    const nest = modulo.createNestApplication();
    nest.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await nest.init();
    app = nest.getHttpServer() as App;
    servidor = request(app);

    const anfitrion = await servidor.post('/api/auth/registro').send({
      nombre: 'Ana',
      apellido: 'Anfitriona',
      email: 'ana@test.co',
      password: 'password123',
      aceptaPolitica: true,
    });
    const huesped = await servidor.post('/api/auth/registro').send({
      nombre: 'Beto',
      apellido: 'Huésped',
      email: 'beto@test.co',
      password: 'password123',
      aceptaPolitica: true,
    });
    const otro = await servidor.post('/api/auth/registro').send({
      nombre: 'Caro',
      apellido: 'Curiosa',
      email: 'caro@test.co',
      password: 'password123',
      aceptaPolitica: true,
    });
    tokenAnfitrion = anfitrion.body.token;
    tokenHuesped = huesped.body.token;
    tokenOtro = otro.body.token;
    reservas = nest.get<Repository<Reserva>>(getRepositoryToken(Reserva));
    usuarios = nest.get<Repository<Usuario>>(getRepositoryToken(Usuario));
    demo = nest.get(DemoService);
    // Fuera de los módulos a propósito: así no siembra al arrancar.
    const repo = <T extends object>(entidad: new () => T) =>
      nest.get<Repository<T>>(getRepositoryToken(entidad));
    seed = new SeedService(
      usuarios,
      repo(Departamento),
      repo(Municipio),
      repo(Categoria),
      repo(Caracteristica),
      repo(Propiedad),
    );

    // Catálogo mínimo, creado a mano: el seed de demostración no participa de las pruebas.
    const departamentos = nest.get<Repository<Departamento>>(
      getRepositoryToken(Departamento),
    );
    const municipios = nest.get<Repository<Municipio>>(
      getRepositoryToken(Municipio),
    );
    const categorias = nest.get<Repository<Categoria>>(
      getRepositoryToken(Categoria),
    );
    const caracteristicas = nest.get<Repository<Caracteristica>>(
      getRepositoryToken(Caracteristica),
    );
    const departamento = await departamentos.save(
      departamentos.create({ codigoDane: '44', nombre: 'La Guajira' }),
    );
    const municipio = await municipios.save(
      municipios.create({ nombre: 'Palomino', tipo: 'Destino', departamento }),
    );
    const categoria = await categorias.save(
      categorias.create({ titulo: 'Casas' }),
    );
    const caracteristica = await caracteristicas.save(
      caracteristicas.create({ nombre: 'Wifi', icono: 'wifi' }),
    );

    const nuevaPropiedad = await servidor
      .post('/api/propiedades')
      .set('Authorization', `Bearer ${tokenAnfitrion}`)
      .send({
        titulo: 'Casa de prueba en Palomino',
        descripcion: 'Frente al mar',
        direccion: 'Playa',
        habitaciones: 2,
        banos: 1,
        categoriaId: categoria.id,
        municipioId: municipio.id,
        caracteristicaIds: [caracteristica.id],
      });
    propiedadId = nuevaPropiedad.body.id;
  });

  it('rechaza una reserva que se solapa con otra', async () => {
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, entrada: fecha(10), salida: fecha(15) })
      .expect(201);

    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenOtro}`)
      .send({ propiedadId, entrada: fecha(12), salida: fecha(18) })
      .expect(409);
  });

  it('permite entrar el mismo día que otro huésped se va', async () => {
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenOtro}`)
      .send({ propiedadId, entrada: fecha(15), salida: fecha(20) })
      .expect(201);
  });

  it('no deja reseñar una propiedad donde la estadía todavía no terminó', async () => {
    await servidor
      .post('/api/resenas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, puntaje: 5, comentario: 'Excelente' })
      .expect(403);
  });

  it('solo el dueño ve la identidad de quienes reservaron', async () => {
    await servidor
      .get(`/api/reservas/propiedad/${propiedadId}`)
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .expect(403);
  });

  it('la disponibilidad es pública pero no expone al huésped', async () => {
    const respuesta = await servidor
      .get(`/api/reservas/disponibilidad/${propiedadId}`)
      .expect(200);

    expect(respuesta.body.length).toBeGreaterThan(0);
    expect(JSON.stringify(respuesta.body)).not.toContain('Beto');
  });
  /**
   * Reservas que la API ya no deja crear (fechas pasadas): se insertan directo en la
   * base para probar lo que pasa con estadías empezadas o terminadas.
   */
  async function reservaDirecta(
    email: string,
    entrada: string,
    salida: string,
  ) {
    return reservas.save(
      reservas.create({
        propiedad: { id: propiedadId },
        huesped: await usuarios.findOneByOrFail({ email }),
        entrada,
        salida,
      }),
    );
  }

  it('rechaza reservas con entrada en el pasado', async () => {
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, entrada: fecha(-3), salida: fecha(-1) })
      .expect(400);
  });

  it('rechaza estadías de más de 30 noches', async () => {
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, entrada: fecha(100), salida: fecha(131) })
      .expect(400);
  });

  it('rechaza reservas con más de un año de anticipación', async () => {
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, entrada: fecha(400), salida: fecha(402) })
      .expect(400);
  });

  it('el dueño no puede reservar su propia propiedad', async () => {
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenAnfitrion}`)
      .send({ propiedadId, entrada: fecha(60), salida: fecha(62) })
      .expect(403);
  });

  it('limita a dos las reservas por venir de un huésped en la misma propiedad', async () => {
    // Beto ya tiene una (días 10 a 15).
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, entrada: fecha(40), salida: fecha(42) })
      .expect(201);
    await servidor
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .send({ propiedadId, entrada: fecha(50), salida: fecha(52) })
      .expect(409);
  });

  it('no deja cancelar una estadía que ya empezó', async () => {
    const empezada = await reservaDirecta('beto@test.co', fecha(-2), fecha(1));
    await servidor
      .delete(`/api/reservas/${empezada.id}`)
      .set('Authorization', `Bearer ${tokenHuesped}`)
      .expect(409);
  });

  it('deja reseñar a quien terminó su estadía, una sola vez', async () => {
    await reservaDirecta('caro@test.co', fecha(-6), fecha(-2));
    await servidor
      .post('/api/resenas')
      .set('Authorization', `Bearer ${tokenOtro}`)
      .send({ propiedadId, puntaje: 5, comentario: 'Excelente' })
      .expect(201);
    await servidor
      .post('/api/resenas')
      .set('Authorization', `Bearer ${tokenOtro}`)
      .send({ propiedadId, puntaje: 4, comentario: 'Otra vez' })
      .expect(409);
  });

  it('no expone datos de otros usuarios por id', async () => {
    await servidor
      .get('/api/auth/usuarios/1')
      .set('Authorization', `Bearer ${tokenOtro}`)
      .expect(404);
  });

  it('la conversación nace con el primer mensaje, no al abrir la ficha', async () => {
    const comoOtro = `Bearer ${tokenOtro}`;
    const comoAnfitrion = `Bearer ${tokenAnfitrion}`;

    const antes = await servidor
      .get(`/api/chats/propiedad/${propiedadId}`)
      .set('Authorization', comoOtro)
      .expect(200);
    expect((antes.body as { id?: number } | null)?.id).toBeUndefined();

    // Un mensaje solo de espacios no crea la conversación.
    await servidor
      .post('/api/chats')
      .set('Authorization', comoOtro)
      .send({ propiedadId, cuerpo: '   ' })
      .expect(400);
    const vacia = await servidor
      .get('/api/chats')
      .set('Authorization', comoAnfitrion)
      .expect(200);
    expect(vacia.body).toHaveLength(0);

    const primero = await servidor
      .post('/api/chats')
      .set('Authorization', comoOtro)
      .send({ propiedadId, cuerpo: 'Hola, ¿hay parqueadero?' })
      .expect(201);
    const despues = await servidor
      .get(`/api/chats/propiedad/${propiedadId}`)
      .set('Authorization', comoOtro)
      .expect(200);
    expect(despues.body.id).toBe(primero.body.id);

    // Escribir otra vez desde la ficha sigue en la misma conversación.
    const segundo = await servidor
      .post('/api/chats')
      .set('Authorization', comoOtro)
      .send({ propiedadId, cuerpo: 'Y ¿se admiten mascotas?' })
      .expect(201);
    expect(segundo.body.id).toBe(primero.body.id);
    const hilo = await servidor
      .get(`/api/chats/${primero.body.id}/mensajes`)
      .set('Authorization', comoAnfitrion)
      .expect(200);
    expect(hilo.body).toHaveLength(2);

    // El anfitrión no se escribe a sí mismo.
    await servidor
      .post('/api/chats')
      .set('Authorization', comoAnfitrion)
      .send({ propiedadId, cuerpo: 'Hola' })
      .expect(400);
  });

  describe('autorización de datos y eliminación de cuenta', () => {
    it('no crea la cuenta sin aceptar la política de datos', async () => {
      const datos = {
        nombre: 'Eva',
        apellido: 'Sincasilla',
        email: 'eva@test.co',
        password: 'password123',
      };
      await servidor.post('/api/auth/registro').send(datos).expect(400);
      await servidor
        .post('/api/auth/registro')
        .send({ ...datos, aceptaPolitica: false })
        .expect(400);
    });

    it('guarda cuándo y qué versión de la política se aceptó', async () => {
      const beto = await usuarios.findOneByOrFail({ email: 'beto@test.co' });
      expect(beto.politicaAceptadaEn).toBeTruthy();
      expect(beto.politicaVersion).toBeTruthy();
    });

    it('elimina la cuenta con la contraseña, y con ella sus alojamientos y reservas', async () => {
      const dani = await servidor.post('/api/auth/registro').send({
        nombre: 'Dani',
        apellido: 'Despide',
        email: 'dani@test.co',
        password: 'password123',
        aceptaPolitica: true,
      });
      const tokenDani = dani.body.token;
      const base = (await servidor.get(`/api/propiedades/${propiedadId}`)).body;
      const idSuya = (
        await servidor
          .post('/api/propiedades')
          .set('Authorization', `Bearer ${tokenDani}`)
          .send({
            titulo: 'Cabaña de Dani',
            descripcion: 'Se va con la cuenta',
            direccion: 'Vereda',
            habitaciones: 1,
            banos: 1,
            categoriaId: base.categoria.id,
            municipioId: base.municipio.id,
            caracteristicaIds: base.caracteristicas.map(
              (c: { id: number }) => c.id,
            ),
          })
          .expect(201)
      ).body.id;
      await servidor
        .post('/api/reservas')
        .set('Authorization', `Bearer ${tokenDani}`)
        .send({ propiedadId, entrada: fecha(70), salida: fecha(72) })
        .expect(201);

      await servidor
        .post('/api/auth/eliminar-cuenta')
        .set('Authorization', `Bearer ${tokenDani}`)
        .send({ password: 'otra-cualquiera' })
        .expect(401);
      await servidor
        .post('/api/auth/eliminar-cuenta')
        .set('Authorization', `Bearer ${tokenDani}`)
        .send({ password: 'password123' })
        .expect(204);

      expect(await usuarios.findOneBy({ email: 'dani@test.co' })).toBeNull();
      await servidor.get(`/api/propiedades/${idSuya}`).expect(404);
      const ocupadas = await servidor
        .get(`/api/reservas/disponibilidad/${propiedadId}`)
        .expect(200);
      expect(
        ocupadas.body.some((r: { entrada: string }) => r.entrada === fecha(70)),
      ).toBe(false);
      // La sesión que tenía abierta ya no vale.
      await servidor
        .get('/api/auth/yo')
        .set('Authorization', `Bearer ${tokenDani}`)
        .expect(401);
    });
  });

  describe('panel de administración', () => {
    let tokenAdmin: string;

    beforeAll(async () => {
      // Ana pasa a ADMIN directo en la base: JwtGuard lee el rol de ahí, así que su
      // token de siempre ya vale como ADMIN sin volver a iniciar sesión.
      await usuarios.update({ email: 'ana@test.co' }, { rol: 'ADMIN' });
      tokenAdmin = tokenAnfitrion;
    });

    it('rechaza a quien no es ADMIN', async () => {
      await servidor
        .get('/api/admin/usuarios')
        .set('Authorization', `Bearer ${tokenHuesped}`)
        .expect(403);
    });

    it('le muestra al ADMIN el resumen y los usuarios, sin contraseñas', async () => {
      const resumen = await servidor
        .get('/api/admin/resumen')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .expect(200);
      expect(resumen.body.usuarios).toBe(3);

      const lista = await servidor
        .get('/api/admin/usuarios')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .expect(200);
      expect(lista.body).toHaveLength(3);
      expect(JSON.stringify(lista.body)).not.toContain('password');
    });

    it('no deja que el ADMIN se quite el rol ni se bloquee', async () => {
      const ana = await usuarios.findOneByOrFail({ email: 'ana@test.co' });
      await servidor
        .patch(`/api/admin/usuarios/${ana.id}`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ bloqueado: true })
        .expect(409);
    });

    it('bloquear corta la sesión abierta y el login', async () => {
      const caro = await usuarios.findOneByOrFail({ email: 'caro@test.co' });
      await servidor
        .patch(`/api/admin/usuarios/${caro.id}`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ bloqueado: true })
        .expect(200);

      await servidor
        .get('/api/auth/yo')
        .set('Authorization', `Bearer ${tokenOtro}`)
        .expect(401);
      await servidor
        .post('/api/auth/login')
        .send({ email: 'caro@test.co', password: 'password123' })
        .expect(403);
    });

    it('deja al ADMIN borrar una reseña ajena', async () => {
      const lista = await servidor
        .get('/api/admin/resenas')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .expect(200);
      expect(lista.body.length).toBeGreaterThan(0);

      await servidor
        .delete(`/api/admin/resenas/${lista.body[0].id}`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .expect(204);
    });

    it('el ADMIN le asigna contraseña a otra cuenta, pero no a la suya', async () => {
      const beto = await usuarios.findOneByOrFail({ email: 'beto@test.co' });
      await servidor
        .patch(`/api/admin/usuarios/${beto.id}/password`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ password: 'nueva-de-beto-1' })
        .expect(204);
      const ana = await usuarios.findOneByOrFail({ email: 'ana@test.co' });
      await servidor
        .patch(`/api/admin/usuarios/${ana.id}/password`)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ password: 'cualquiera-123' })
        .expect(409);
      // Beto cambia la suya desde Mi cuenta: la actual equivocada no sirve.
      await servidor
        .post('/api/auth/cambiar-password')
        .set('Authorization', `Bearer ${tokenHuesped}`)
        .send({ actual: 'password123', nueva: 'otra-de-beto-2' })
        .expect(401);
      await servidor
        .post('/api/auth/cambiar-password')
        .set('Authorization', `Bearer ${tokenHuesped}`)
        .send({ actual: 'nueva-de-beto-1', nueva: 'otra-de-beto-2' })
        .expect(204);
    });

    it('un ADMIN no puede eliminar su propia cuenta', async () => {
      await servidor
        .post('/api/auth/eliminar-cuenta')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({ password: 'password123' })
        .expect(409);
    });
  });

  describe('precio por noche', () => {
    const datos = async () => {
      const { body } = await servidor.get(`/api/propiedades/${propiedadId}`);
      return {
        titulo: body.titulo,
        descripcion: body.descripcion,
        direccion: body.direccion,
        habitaciones: body.habitaciones,
        banos: body.banos,
        categoriaId: body.categoria.id,
        municipioId: body.municipio.id,
        caracteristicaIds: body.caracteristicas.map(
          (c: { id: number }) => c.id,
        ),
      };
    };
    const editar = async (cambio: object) =>
      servidor
        .put(`/api/propiedades/${propiedadId}`)
        .set('Authorization', `Bearer ${tokenAnfitrion}`)
        .send({ ...(await datos()), ...cambio });

    it('lo guarda, lo muestra y lo conserva si una edición no lo manda', async () => {
      expect((await editar({ precioPorNoche: 200_000 })).status).toBe(200);
      expect((await editar({})).body.precioPorNoche).toBe(200_000);
      const { body } = await servidor.get('/api/propiedades').expect(200);
      expect(body[0].precioPorNoche).toBe(200_000);
    });

    it('rechaza precios absurdos', async () => {
      expect((await editar({ precioPorNoche: 500 })).status).toBe(400);
      expect((await editar({ precioPorNoche: 200_000.5 })).status).toBe(400);
    });

    it('la reserva guarda el total y no cambia si el precio sube después', async () => {
      const visitante = await servidor
        .post('/api/demo/entrar')
        .send({ papel: 'huesped' })
        .expect(201);
      const reserva = await servidor
        .post('/api/reservas')
        .set('Authorization', `Bearer ${visitante.body.token}`)
        .send({ propiedadId, entrada: fecha(200), salida: fecha(203) })
        .expect(201);
      expect(reserva.body).toMatchObject({ noches: 3, total: 600_000 });

      await editar({ precioPorNoche: 300_000 });
      const mias = await servidor
        .get('/api/reservas/mias')
        .set('Authorization', `Bearer ${visitante.body.token}`)
        .expect(200);
      expect(mias.body[0].total).toBe(600_000);
    });
  });

  describe('capacidad y filtros del catálogo', () => {
    let base: {
      categoria: { id: number };
      municipio: { id: number };
    };
    let wifi: number;
    let piscina: number;
    const ids: Record<string, number> = {};

    const publicar = async (titulo: string, extra: object) => {
      const { body } = await servidor
        .post('/api/propiedades')
        .set('Authorization', `Bearer ${tokenAnfitrion}`)
        .send({
          titulo,
          descripcion: 'x',
          direccion: 'x',
          habitaciones: 1,
          banos: 1,
          categoriaId: base.categoria.id,
          municipioId: base.municipio.id,
          caracteristicaIds: [wifi],
          ...extra,
        })
        .expect(201);
      ids[titulo] = body.id;
    };
    /** Los títulos que devuelve la búsqueda, solo de los alojamientos de estas pruebas. */
    const buscar = async (consulta: string): Promise<string[]> => {
      const { body } = await servidor
        .get(`/api/propiedades?${consulta}`)
        .expect(200);
      return (body as { titulo: string }[])
        .map((p) => p.titulo)
        .filter((titulo) => titulo in ids);
    };

    beforeAll(async () => {
      base = (await servidor.get(`/api/propiedades/${propiedadId}`)).body;
      const servicios = usuarios.manager.getRepository(Caracteristica);
      wifi = (await servicios.findOneByOrFail({ nombre: 'Wifi' })).id;
      piscina = (
        await servicios.save(
          servicios.create({ nombre: 'Piscina', icono: 'piscina' }),
        )
      ).id;
      await publicar('Grande', {
        capacidad: 8,
        precioPorNoche: 400_000,
        caracteristicaIds: [wifi, piscina],
      });
      await publicar('Chica', { capacidad: 2, precioPorNoche: 90_000 });
      await publicar('Sin datos', {});
    });

    it('guarda la capacidad y la conserva si una edición no la manda', async () => {
      const { body } = await servidor
        .put(`/api/propiedades/${ids['Chica']}`)
        .set('Authorization', `Bearer ${tokenAnfitrion}`)
        .send({
          titulo: 'Chica',
          descripcion: 'x',
          direccion: 'x',
          habitaciones: 1,
          banos: 1,
          categoriaId: base.categoria.id,
          municipioId: base.municipio.id,
          caracteristicaIds: [wifi],
        })
        .expect(200);
      expect(body.capacidad).toBe(2);
      const sinDatos = await servidor.get(
        `/api/propiedades/${ids['Sin datos']}`,
      );
      expect(sinDatos.body.capacidad).toBeNull();
    });

    it('rechaza capacidades absurdas', async () => {
      for (const capacidad of [0, 51, 2.5]) {
        await servidor
          .post('/api/propiedades')
          .set('Authorization', `Bearer ${tokenAnfitrion}`)
          .send({
            titulo: 'Mal',
            descripcion: 'x',
            direccion: 'x',
            habitaciones: 1,
            banos: 1,
            capacidad,
            categoriaId: base.categoria.id,
            municipioId: base.municipio.id,
            caracteristicaIds: [wifi],
          })
          .expect(400);
      }
    });

    it('filtra por personas, precio máximo y servicios, y los combina', async () => {
      expect(await buscar('personas=2')).toEqual(['Grande', 'Chica']);
      expect(await buscar('personas=3')).toEqual(['Grande']);
      expect(await buscar('precioMax=100000')).toEqual(['Chica']);
      expect(await buscar(`servicios=${wifi},${piscina}`)).toEqual(['Grande']);
      expect(await buscar(`personas=3&precioMax=100000`)).toEqual([]);
    });

    it('ordena por precio, con lo que no tiene al final', async () => {
      expect(await buscar('orden=precio_asc')).toEqual([
        'Chica',
        'Grande',
        'Sin datos',
      ]);
      expect(await buscar('orden=precio_desc')).toEqual([
        'Grande',
        'Chica',
        'Sin datos',
      ]);
    });

    it('ignora filtros con basura en vez de fallar', async () => {
      expect(
        await buscar('personas=abc&precioMax=-5&servicios=x,,&orden=raro'),
      ).toHaveLength(3);
      expect(await buscar('precioMax=99999999999999')).toHaveLength(3);
    });

    it('un filtro nunca muestra lo que publicó una cuenta de prueba', async () => {
      const visitante = await servidor
        .post('/api/demo/entrar')
        .send({ papel: 'anfitrion' })
        .expect(201);
      await servidor
        .post('/api/propiedades')
        .set('Authorization', `Bearer ${visitante.body.token}`)
        .send({
          titulo: 'De prueba',
          descripcion: 'x',
          direccion: 'x',
          habitaciones: 1,
          banos: 1,
          capacidad: 20,
          precioPorNoche: 50_000,
          categoriaId: base.categoria.id,
          municipioId: base.municipio.id,
          caracteristicaIds: [wifi],
        })
        .expect(201);
      const { body } = await servidor
        .get('/api/propiedades?personas=2&precioMax=60000&orden=precio_asc')
        .expect(200);
      expect(body).toHaveLength(0);
    });

    it('la reserva guarda las personas y no pasa de la capacidad', async () => {
      const visitante = await servidor
        .post('/api/demo/entrar')
        .send({ papel: 'huesped' })
        .expect(201);
      const reservar = (personas: number, dia: number) =>
        servidor
          .post('/api/reservas')
          .set('Authorization', `Bearer ${visitante.body.token}`)
          .send({
            propiedadId: ids['Chica'],
            entrada: fecha(dia),
            salida: fecha(dia + 2),
            personas,
          });
      const rechazo = await reservar(3, 30);
      expect(rechazo.status).toBe(400);
      expect(rechazo.body.message).toContain('hasta 2 personas');
      const reserva = await reservar(2, 30);
      expect(reserva.status).toBe(201);
      expect(reserva.body.personas).toBe(2);
      const ocupantes = await servidor
        .get(`/api/reservas/propiedad/${ids['Chica']}`)
        .set('Authorization', `Bearer ${tokenAnfitrion}`)
        .expect(200);
      expect(ocupantes.body[0].personas).toBe(2);
    });

    it('completa la capacidad de lo ya sembrado una sola vez y sin pisar nada', async () => {
      const propiedades = usuarios.manager.getRepository(Propiedad);
      const muestra = PROPIEDADES[0];
      // Mismo título, pero no es de un anfitrión de demostración: no se toca.
      await publicar(muestra.titulo, {});
      await seed.ponerCapacidadDemo();
      const capacidad = async () =>
        (await propiedades.findOneByOrFail({ id: ids[muestra.titulo] }))
          .capacidad;
      expect(await capacidad()).toBeNull();

      const duenio = await usuarios.save(
        usuarios.create({
          nombre: 'Camilo',
          apellido: 'Demo',
          email: ANFITRIONES_DEMO[1].email,
          password: 'x',
        }),
      );
      await propiedades.update(ids[muestra.titulo], { duenio });
      await seed.ponerCapacidadDemo();
      expect(await capacidad()).toBe(muestra.capacidad);

      // El anfitrión la cambia: el siguiente arranque la respeta.
      await propiedades.update(ids[muestra.titulo], { capacidad: 1 });
      await seed.ponerCapacidadDemo();
      expect(await capacidad()).toBe(1);
    });

    afterAll(async () => {
      await usuarios.manager
        .getRepository(Propiedad)
        .delete(Object.values(ids));
    });
  });

  describe('vehículos y experiencias', () => {
    let municipioId: number;
    let alojamiento: { categoria: number; servicio: number };
    const cat: Record<string, number> = {};
    const car: Record<string, number> = {};
    const ids: Record<string, number> = {};
    const comoAnfitrion = () => `Bearer ${tokenAnfitrion}`;

    const publicar = (tipo: string, extra: object = {}) =>
      servidor
        .post('/api/propiedades')
        .set('Authorization', comoAnfitrion())
        .send({
          tipo,
          titulo: `Prueba ${tipo}`,
          descripcion: 'x',
          direccion: 'x',
          precioPorNoche: 50_000,
          capacidad: 4,
          categoriaId: cat[tipo],
          municipioId,
          caracteristicaIds: [car[tipo]],
          detalles:
            tipo === 'VEHICULO'
              ? { marca: 'Jimny', modalidad: 'SIN_CONDUCTOR' }
              : { duracionHoras: 3 },
          ...extra,
        });
    const visitante = async () =>
      (await servidor.post('/api/demo/entrar').send({ papel: 'huesped' })).body
        .token as string;
    const reservar = (
      token: string,
      id: number,
      dia: number,
      dias: number,
      personas?: number,
    ) =>
      servidor
        .post('/api/reservas')
        .set('Authorization', `Bearer ${token}`)
        .send({
          propiedadId: id,
          entrada: fecha(dia),
          salida: fecha(dia + dias),
          ...(personas ? { personas } : {}),
        });

    beforeAll(async () => {
      const m = usuarios.manager;
      const base = (await servidor.get(`/api/propiedades/${propiedadId}`)).body;
      municipioId = base.municipio.id;
      alojamiento = {
        categoria: base.categoria.id,
        servicio: base.caracteristicas[0].id,
      };
      for (const tipo of ['VEHICULO', 'EXPERIENCIA'] as const) {
        cat[tipo] = (await m.save(Categoria, { tipo, titulo: tipo })).id;
        car[tipo] = (
          await m.save(Caracteristica, { tipo, nombre: tipo, icono: 'x' })
        ).id;
        const { body } = await publicar(tipo).expect(201);
        ids[tipo] = body.id;
      }
    });

    it('lo de antes sigue siendo un alojamiento, y cada catálogo trae solo lo suyo', async () => {
      const { body } = await servidor.get(`/api/propiedades/${propiedadId}`);
      expect(body.tipo).toBe('ALOJAMIENTO');
      const de = async (tipo: string) =>
        (await servidor.get(`/api/propiedades?tipo=${tipo}`)).body.map(
          (p: { tipo: string }) => p.tipo,
        ) as string[];
      expect(await de('VEHICULO')).toEqual(['VEHICULO']);
      expect(new Set(await de('ALOJAMIENTO'))).toEqual(
        new Set(['ALOJAMIENTO']),
      );
      const categorias = await servidor.get('/api/categorias?tipo=EXPERIENCIA');
      expect(categorias.body).toHaveLength(1);
      const conVehiculos = await servidor.get(
        '/api/municipios?conPropiedades=true&tipo=VEHICULO',
      );
      expect(conVehiculos.body).toHaveLength(1);
    });

    it('una persona ofrece su vehículo con conductor sin más requisitos', async () => {
      const { body } = await publicar('VEHICULO', {
        detalles: { marca: 'Van', modalidad: 'CON_CONDUCTOR' },
      }).expect(201);
      expect(body.detalles.modalidad).toBe('CON_CONDUCTOR');
      await usuarios.manager.delete(Propiedad, body.id);
    });

    it('la calificación ordena el catálogo y se suma en la de quien ofrece', async () => {
      const m = usuarios.manager;
      const { body } = await publicar('VEHICULO', {
        titulo: 'Segundo',
      }).expect(201);
      const orden = async () =>
        (await servidor.get('/api/propiedades?tipo=VEHICULO')).body.map(
          (p: { id: number }) => p.id,
        ) as number[];
      expect(await orden()).toEqual([ids['VEHICULO'], body.id]);

      const autor = await usuarios.findOneByOrFail({ email: 'beto@test.co' });
      await m.save(Resena, {
        propiedad: { id: body.id },
        autor,
        puntaje: 5,
        comentario: null,
      });
      expect(await orden()).toEqual([body.id, ids['VEHICULO']]);
      const ana = await usuarios.findOneByOrFail({ email: 'ana@test.co' });
      const nota = await servidor.get(`/api/resenas/anfitrion/${ana.id}`);
      expect(nota.body.cantidad).toBeGreaterThan(0);
      expect(nota.body.promedio).toBeGreaterThan(0);
      await m.delete(Propiedad, body.id);
    });

    it('no mezcla tipos: ni categorías ni servicios ajenos, ni cambiar de tipo', async () => {
      await publicar('VEHICULO', {
        categoriaId: alojamiento.categoria,
      }).expect(400);
      await publicar('VEHICULO', {
        caracteristicaIds: [alojamiento.servicio],
      }).expect(400);
      await publicar('EXPERIENCIA', { detalles: {} }).expect(400);
      await servidor
        .put(`/api/propiedades/${ids['VEHICULO']}`)
        .set('Authorization', comoAnfitrion())
        .send({
          tipo: 'EXPERIENCIA',
          titulo: 'x',
          descripcion: 'x',
          direccion: 'x',
          categoriaId: cat['EXPERIENCIA'],
          municipioId,
          caracteristicaIds: [car['EXPERIENCIA']],
          detalles: { duracionHoras: 1 },
        })
        .expect(400);
    });

    it('un vehículo se cobra por día y no se presta dos veces', async () => {
      const token = await visitante();
      const { body } = await reservar(token, ids['VEHICULO'], 20, 3, 2);
      expect(body).toMatchObject({ noches: 3, total: 150_000 });
      expect(body.propiedad.tipo).toBe('VEHICULO');
      await reservar(await visitante(), ids['VEHICULO'], 21, 1).expect(409);
    });

    it('una experiencia se cobra por persona y la comparten varios hasta llenar los cupos', async () => {
      const id = ids['EXPERIENCIA'];
      const uno = await reservar(await visitante(), id, 20, 1, 3).expect(201);
      expect(uno.body.total).toBe(150_000);

      const ocupados = async () =>
        (await servidor.get(`/api/reservas/disponibilidad/${id}`))
          .body as object[];
      const enElRango = async (dias: number) =>
        (
          await servidor.get(
            `/api/reservas/ocupadas?desde=${fecha(20)}&hasta=${fecha(20 + dias)}`,
          )
        ).body as number[];
      expect(await ocupados()).toHaveLength(0);
      expect(await enElRango(1)).not.toContain(id);

      const sinCupo = await reservar(await visitante(), id, 20, 1, 2);
      expect(sinCupo.status).toBe(409);
      expect(sinCupo.body.message).toContain('solo quedan 1 cupo');

      await reservar(await visitante(), id, 20, 1, 1).expect(201);
      expect(await ocupados()).toEqual([
        { entrada: fecha(20), salida: fecha(21) },
      ]);
      expect(await enElRango(1)).toContain(id);
      // Al día siguiente todavía hay cupo: sigue sirviendo para quien viene dos días.
      expect(await enElRango(2)).not.toContain(id);
    });

    it('una experiencia es de un solo día', async () => {
      await reservar(await visitante(), ids['EXPERIENCIA'], 40, 2, 1).expect(
        400,
      );
    });

    it('sugiere lo de los otros tipos en la misma zona', async () => {
      const { body } = await servidor
        .get(`/api/propiedades/${propiedadId}/cerca`)
        .expect(200);
      expect(body.map((p: { tipo: string }) => p.tipo).sort()).toEqual([
        'EXPERIENCIA',
        'VEHICULO',
      ]);
    });

    it('la página del anfitrión existe solo si ofrece algo, y no muestra su correo', async () => {
      await servidor
        .put('/api/auth/perfil')
        .set('Authorization', comoAnfitrion())
        .send({ presentacion: 'Conozco Palomino', idiomas: 'Español' })
        .expect(200);
      const ana = await usuarios.findOneByOrFail({ email: 'ana@test.co' });
      const beto = await usuarios.findOneByOrFail({ email: 'beto@test.co' });
      const { body } = await servidor
        .get(`/api/anfitriones/${ana.id}`)
        .expect(200);
      expect(body.presentacion).toBe('Conozco Palomino');
      expect(body.ofertas.length).toBeGreaterThan(2);
      expect(JSON.stringify(body)).not.toContain('ana@test.co');
      await servidor.get(`/api/anfitriones/${beto.id}`).expect(404);
    });

    it('siembra las ofertas de demostración una sola vez', async () => {
      const antes = await usuarios.manager.count(Propiedad);
      // Ya hay categorías de estos tipos: no vuelve a sembrar.
      await seed.sembrarOfertas();
      expect(await usuarios.manager.count(Propiedad)).toBe(antes);
    });

    afterAll(async () => {
      await usuarios.manager.delete(Propiedad, Object.values(ids));
    });
  });

  describe('entrar a probar sin registrarse', () => {
    const entrar = async (papel: string) =>
      (await servidor.post('/api/demo/entrar').send({ papel }).expect(201))
        .body as { id: number; token: string; email: string; prueba: boolean };

    it('solo acepta huésped o anfitrión', async () => {
      await servidor
        .post('/api/demo/entrar')
        .send({ papel: 'ADMIN' })
        .expect(400);
    });

    it('cada visitante recibe su propia cuenta, sin permisos de más', async () => {
      const uno = await entrar('huesped');
      const dos = await entrar('huesped');
      expect(uno.id).not.toBe(dos.id);
      expect(uno.prueba).toBe(true);
      await servidor
        .get('/api/admin/resumen')
        .set('Authorization', `Bearer ${uno.token}`)
        .expect(403);
      expect((await usuarios.findOneByOrFail({ id: uno.id })).rol).toBe('USER');
    });

    it('nadie entra a esa cuenta con contraseña', async () => {
      const visitante = await entrar('huesped');
      await servidor
        .post('/api/auth/login')
        .send({ email: visitante.email, password: 'sin-contrasena' })
        .expect(401);
    });

    it('el anfitrión encuentra su panel con datos que nadie más ve, y a las 24 h se borra', async () => {
      // El catálogo de demostración, con su dueña ficticia.
      const duenia = await usuarios.save(
        usuarios.create({
          nombre: 'Marta',
          apellido: 'Demo',
          email: ANFITRIONES_DEMO[0].email,
          password: 'x',
        }),
      );
      const { body: base } = await servidor.get(
        `/api/propiedades/${propiedadId}`,
      );
      const muestra = await servidor
        .post('/api/propiedades')
        .set('Authorization', `Bearer ${tokenAnfitrion}`)
        .send({
          titulo: TITULO_DE_MUESTRA,
          descripcion: 'x',
          direccion: 'x',
          habitaciones: 1,
          banos: 1,
          precioPorNoche: 100_000,
          categoriaId: base.categoria.id,
          municipioId: base.municipio.id,
          caracteristicaIds: base.caracteristicas.map(
            (c: { id: number }) => c.id,
          ),
        })
        .expect(201);
      const propiedades = usuarios.manager.getRepository(Propiedad);
      await propiedades.update(muestra.body.id as number, { duenio: duenia });

      const publicas = async () => {
        const { body } = await servidor.get('/api/propiedades').expect(200);
        return (body as unknown[]).length;
      };
      const antes = await publicas();
      const visitante = await entrar('anfitrion');
      const conSesion = (ruta: string) =>
        servidor
          .get(ruta)
          .set('Authorization', `Bearer ${visitante.token}`)
          .expect(200);

      const mias = await conSesion(`/api/propiedades/duenio/${visitante.id}`);
      expect(mias.body).toHaveLength(1);
      const id = mias.body[0].id as number;
      expect(
        (await conSesion(`/api/reservas/propiedad/${id}`)).body,
      ).toHaveLength(1);
      expect((await conSesion('/api/chats/sin-leer')).body.sinLeer).toBe(1);

      // Ella la ve; el resto, no.
      await conSesion(`/api/propiedades/${id}`);
      await servidor.get(`/api/propiedades/${id}`).expect(404);
      expect(await publicas()).toBe(antes);

      await usuarios.update(visitante.id, { pruebaVence: new Date(0) });
      await demo.borrarVencidas();
      expect(await usuarios.existsBy({ id: visitante.id })).toBe(false);
      expect(await propiedades.existsBy({ id })).toBe(false);
      // Las cuentas de verdad siguen ahí.
      expect(await usuarios.existsBy({ email: 'ana@test.co' })).toBe(true);
    });
  });

  // La última: agota el cupo de intentos de login desde esta IP. Las pruebas de arriba
  // ya gastaron alguno en el mismo minuto, así que se cuenta hasta el primer 429.
  it('limita los intentos de login', async () => {
    let rechazosPorClave = 0;
    let estado = 401;
    while (estado === 401 && rechazosPorClave <= 10) {
      const respuesta = await servidor
        .post('/api/auth/login')
        .send({ email: 'ana@test.co', password: 'incorrecta' });
      estado = respuesta.status;
      if (estado === 401) {
        rechazosPorClave++;
      }
    }
    expect(estado).toBe(429);
    expect(rechazosPorClave).toBeLessThanOrEqual(10);
  });
});
