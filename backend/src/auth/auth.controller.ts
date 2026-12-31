import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtGuard } from '../comun/jwt.guard';
import { UsuarioActual } from '../comun/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../comun/jwt.guard';
import { AuthService } from './auth.service';
import {
  CambiarPasswordDto,
  EliminarCuentaDto,
  LoginDto,
  PerfilDto,
  RegistroDto,
} from './dto/auth.dto';

const MINUTO = 60_000;

/**
 * Login y registro llevan límite de intentos por IP: sin él, la contraseña de cualquier
 * cuenta —incluida la ADMIN— queda expuesta a fuerza bruta. La IP es la real del
 * visitante porque main.ts confía en kamal-proxy (`trust proxy`).
 *
 * No hay endpoint para consultar otros usuarios: `GET /api/auth/usuarios/:id` existía,
 * no lo usaba el frontend y con ids secuenciales permitía listar el correo de todos.
 */
@ApiTags('auth')
@Controller('api/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('registro')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60 * MINUTO } })
  registrar(@Body() datos: RegistroDto) {
    return this.auth.registrar(datos);
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: MINUTO } })
  iniciarSesion(@Body() datos: LoginDto) {
    return this.auth.iniciarSesion(datos);
  }

  /**
   * Eliminar la propia cuenta. POST y no DELETE porque lleva cuerpo (la contraseña), y
   * con límite de intentos: valida una contraseña, así que también se podría forzar.
   */
  @Post('eliminar-cuenta')
  @HttpCode(204)
  @UseGuards(JwtGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: MINUTO } })
  async eliminarCuenta(
    @Body() datos: EliminarCuentaDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    await this.auth.eliminarCuenta(usuario, datos.password);
  }

  @Post('cambiar-password')
  @HttpCode(204)
  @UseGuards(JwtGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: MINUTO } })
  async cambiarPassword(
    @Body() datos: CambiarPasswordDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    await this.auth.cambiarPassword(usuario, datos.actual, datos.nueva);
  }

  /** La presentación pública de quien ofrece algo (GET /api/anfitriones/:id). */
  @Get('perfil')
  @UseGuards(JwtGuard)
  perfil(@UsuarioActual() usuario: UsuarioAutenticado) {
    return this.auth.perfil(usuario);
  }

  @Put('perfil')
  @UseGuards(JwtGuard)
  guardarPerfil(
    @Body() datos: PerfilDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    return this.auth.guardarPerfil(usuario, datos);
  }

  /** La sesión actual, para que el frontend valide el token guardado al arrancar. */
  @Get('yo')
  @UseGuards(JwtGuard)
  yo(@UsuarioActual() usuario: UsuarioAutenticado) {
    return usuario;
  }
}
