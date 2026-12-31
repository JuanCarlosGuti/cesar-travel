import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { UsuarioAutenticado } from '../comun/jwt.guard';
import { Propiedad } from '../propiedades/entidades/propiedad.entity';
import { Usuario } from './entidades/usuario.entity';
import { POLITICA_VERSION } from './politica';
import {
  LoginDto,
  PerfilDto,
  RegistroDto,
  SesionResponse,
  UsuarioResponse,
} from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
    private readonly jwt: JwtService,
  ) {}

  async registrar(datos: RegistroDto): Promise<SesionResponse> {
    const email = datos.email.trim().toLowerCase();
    if (await this.usuarios.findOneBy({ email })) {
      throw new ConflictException('Ya existe una cuenta con ese correo');
    }

    const usuario = await this.usuarios.save(
      this.usuarios.create({
        nombre: datos.nombre.trim(),
        apellido: datos.apellido.trim(),
        email,
        password: await bcrypt.hash(datos.password, 10),
        rol: 'USER',
        politicaAceptadaEn: new Date(),
        politicaVersion: POLITICA_VERSION,
      }),
    );

    return this.aSesion(usuario);
  }

  async iniciarSesion(datos: LoginDto): Promise<SesionResponse> {
    const usuario = await this.usuarios.findOneBy({
      email: datos.email.trim().toLowerCase(),
    });
    // Mismo mensaje para email inexistente y contraseña incorrecta: no se le confirma
    // a un atacante qué emails están registrados.
    if (!usuario || !(await bcrypt.compare(datos.password, usuario.password))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    // Después de validar la contraseña: a quien no la sabe no se le confirma que la cuenta existe.
    if (usuario.bloqueado) {
      throw new ForbiddenException('Esta cuenta está bloqueada');
    }
    return this.aSesion(usuario);
  }

  /**
   * Derecho de supresión (Ley 1581): borra la cuenta y todo lo que cuelga de ella. Sus
   * reservas, reseñas, chats y mensajes caen por ON DELETE CASCADE; sus alojamientos se
   * borran a mano antes, porque la relación es SET NULL y quedarían publicados sin dueño
   * (con ellos se van sus fotos y las reservas que otros tenían ahí).
   *
   * Una cuenta ADMIN no se elimina desde aquí: la del anfitrión de demostración es dueña
   * de todo el catálogo, y el sitio tampoco puede quedarse sin administradores. Primero
   * otro ADMIN le quita el rol desde el panel.
   */
  async eliminarCuenta(
    solicitante: UsuarioAutenticado,
    password: string,
  ): Promise<void> {
    const usuario = await this.usuarios.findOneByOrFail({ id: solicitante.id });
    if (!(await bcrypt.compare(password, usuario.password))) {
      throw new UnauthorizedException('La contraseña no es correcta');
    }
    if (usuario.rol === 'ADMIN') {
      throw new ConflictException(
        'Una cuenta de administrador no se elimina desde aquí: primero otro administrador debe quitarte el rol',
      );
    }
    await this.usuarios.manager.transaction(async (m) => {
      const propias = await m.find(Propiedad, {
        where: { duenio: { id: usuario.id } },
        select: { id: true },
      });
      if (propias.length) {
        await m.delete(
          Propiedad,
          propias.map((p) => p.id),
        );
      }
      await m.delete(Usuario, usuario.id);
    });
  }

  /** Cambia la propia contraseña; pide la actual para que una sesión ajena abierta no baste. */
  async cambiarPassword(
    solicitante: UsuarioAutenticado,
    actual: string,
    nueva: string,
  ): Promise<void> {
    const usuario = await this.usuarios.findOneByOrFail({ id: solicitante.id });
    if (!(await bcrypt.compare(actual, usuario.password))) {
      throw new UnauthorizedException('La contraseña actual no es correcta');
    }
    usuario.password = await bcrypt.hash(nueva, 10);
    await this.usuarios.save(usuario);
  }

  async perfil(solicitante: UsuarioAutenticado) {
    const { presentacion, idiomas } = await this.usuarios.findOneByOrFail({
      id: solicitante.id,
    });
    return { presentacion, idiomas };
  }

  async guardarPerfil(solicitante: UsuarioAutenticado, datos: PerfilDto) {
    await this.usuarios.update(solicitante.id, {
      presentacion: datos.presentacion?.trim() || null,
      idiomas: datos.idiomas?.trim() || null,
    });
    return this.perfil(solicitante);
  }

  /** Pública porque DemoService abre así la sesión de una cuenta de prueba. */
  aSesion(usuario: Usuario): SesionResponse {
    const token = this.jwt.sign({
      sub: usuario.email,
      id: usuario.id,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      rol: usuario.rol,
    });
    return { ...this.aVistaPublica(usuario), token };
  }

  private aVistaPublica(usuario: Usuario): UsuarioResponse {
    return {
      id: usuario.id,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      email: usuario.email,
      rol: usuario.rol,
      prueba: !!usuario.pruebaVence,
    };
  }
}
