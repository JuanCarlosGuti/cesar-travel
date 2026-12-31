import {
  Injectable,
  OnApplicationBootstrap,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, EntityManager, In, LessThan, MoreThan } from 'typeorm';
import { AuthService } from '../auth/auth.service';
import { SesionResponse } from '../auth/dto/auth.dto';
import { Usuario } from '../auth/entidades/usuario.entity';
import { Conversacion } from '../chat/entidades/conversacion.entity';
import { Mensaje } from '../chat/entidades/mensaje.entity';
import { hoyEnColombia, sumarDias } from '../comun/fechas';
import { ADMIN_INICIAL, ANFITRIONES_DEMO } from '../database/datos-demo';
import { Imagen } from '../propiedades/entidades/imagen.entity';
import { Propiedad } from '../propiedades/entidades/propiedad.entity';
import { Reserva } from '../reservas/entidades/reserva.entity';

export type PapelDePrueba = 'huesped' | 'anfitrion';

const DURACION_MS = 24 * 60 * 60_000;
/** Tope de cuentas de prueba vivas a la vez, por si alguien abusa desde muchas IP. */
const MAX_VIVAS = 500;

/** El alojamiento de demostración que se le copia a quien entra como anfitrión. */
export const TITULO_DE_MUESTRA = 'Cabaña frente al mar en Palomino';

/**
 * Entrar a probar sin registrarse. Cada visitante recibe una cuenta propia y desechable, no
 * una compartida: en una compartida, lo que escribe uno en el chat lo lee el siguiente, y
 * cualquiera puede dejar algo impropio a la vista de los demás.
 *
 * Reglas:
 *  - No tiene contraseña que alguien pueda usar, así que tampoco puede cambiarla.
 *  - Lo que publica solo lo ve ella: no sale en el catálogo, la ficha ni el sitemap.
 *  - Se borra a las 24 h con todo lo suyo (el token dura 8 h: nadie la pierde a mitad de uso).
 */
@Injectable()
export class DemoService implements OnApplicationBootstrap {
  constructor(
    @InjectDataSource() private readonly base: DataSource,
    private readonly auth: AuthService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.borrarVencidas();
  }

  async entrar(papel: PapelDePrueba): Promise<SesionResponse> {
    // La limpieza va aquí y no en un cron: solo hace falta cuando entran cuentas nuevas.
    await this.borrarVencidas();
    const vivas = await this.base.manager.countBy(Usuario, {
      pruebaVence: MoreThan(new Date()),
    });
    if (vivas >= MAX_VIVAS) {
      throw new ServiceUnavailableException(
        'Hay muchas personas probando el sitio. Intenta más tarde o crea una cuenta.',
      );
    }

    const usuario = await this.base.transaction(async (m) => {
      const creado = await this.crearCuenta(m, 'Visitante', 'de prueba');
      if (papel === 'anfitrion') {
        await this.prepararAnfitrion(m, creado);
      }
      return creado;
    });
    return this.auth.aSesion(usuario);
  }

  /** Borra las cuentas de prueba vencidas y lo que cuelga de ellas. */
  async borrarVencidas(): Promise<void> {
    await this.base.transaction(async (m) => {
      const vencidas = await m.find(Usuario, {
        where: { pruebaVence: LessThan(new Date()) },
        select: { id: true },
      });
      if (vencidas.length === 0) {
        return;
      }
      const ids = vencidas.map((u) => u.id);
      // Los alojamientos a mano: su relación es SET NULL y quedarían publicados sin dueño.
      const propias = await m.find(Propiedad, {
        where: { duenio: { id: In(ids) } },
        select: { id: true },
      });
      if (propias.length) {
        await m.delete(
          Propiedad,
          propias.map((p) => p.id),
        );
      }
      await m.delete(Usuario, ids);
    });
  }

  private crearCuenta(
    m: EntityManager,
    nombre: string,
    apellido: string,
  ): Promise<Usuario> {
    return m.save(
      m.create(Usuario, {
        nombre,
        apellido,
        // .invalid no existe ni existirá (RFC 2606): nunca es el correo de alguien.
        email: `prueba-${randomBytes(8).toString('hex')}@demo.invalid`,
        // No es un hash: bcrypt.compare da falso con cualquier contraseña.
        password: 'sin-contrasena',
        rol: 'USER',
        pruebaVence: new Date(Date.now() + DURACION_MS),
      }),
    );
  }

  /**
   * Un panel vacío no muestra nada: el anfitrión de prueba encuentra un alojamiento, una
   * reserva por venir y un mensaje sin leer de una huésped ficticia.
   */
  private async prepararAnfitrion(
    m: EntityManager,
    anfitrion: Usuario,
  ): Promise<void> {
    // Solo del catálogo de demostración: nunca se copia lo que publicó una persona.
    const muestra = await m.findOneBy(Propiedad, {
      titulo: TITULO_DE_MUESTRA,
      duenio: {
        email: In([
          ADMIN_INICIAL.email,
          ...ANFITRIONES_DEMO.map((a) => a.email),
        ]),
      },
    });
    if (!muestra) {
      return;
    }

    const propiedad = await m.save(
      m.create(Propiedad, {
        titulo: muestra.titulo,
        descripcion: muestra.descripcion,
        direccion: muestra.direccion,
        habitaciones: muestra.habitaciones,
        banos: muestra.banos,
        precioPorNoche: muestra.precioPorNoche,
        capacidad: muestra.capacidad,
        normas: muestra.normas,
        saludYSeguridad: muestra.saludYSeguridad,
        politicaCancelacion: muestra.politicaCancelacion,
        categoria: muestra.categoria,
        municipio: muestra.municipio,
        caracteristicas: muestra.caracteristicas,
        duenio: anfitrion,
        imagenes: [...muestra.imagenes]
          .sort((a, b) => a.id - b.id)
          .filter((imagen) => imagen.urlExterna)
          .map(({ titulo, urlExterna }) =>
            Object.assign(new Imagen(), { titulo, urlExterna }),
          ),
      }),
    );

    const huesped = await this.crearCuenta(m, 'Camila', 'Rojas');
    const hoy = hoyEnColombia();
    await m.save(
      m.create(Reserva, {
        propiedad,
        huesped,
        entrada: sumarDias(hoy, 7),
        salida: sumarDias(hoy, 10),
        horaLlegada: '15:00 - 16:00',
        personas: 2,
        precioPorNoche: propiedad.precioPorNoche,
      }),
    );
    const conversacion = await m.save(
      m.create(Conversacion, { propiedad, huesped, duenio: anfitrion }),
    );
    await m.save(
      m.create(Mensaje, {
        conversacion,
        autor: huesped,
        cuerpo:
          'Hola, acabo de reservar la cabaña. ¿Hay dónde dejar el carro? Llegamos como a las 3 de la tarde.',
      }),
    );
  }
}
