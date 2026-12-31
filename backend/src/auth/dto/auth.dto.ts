import {
  Equals,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegistroDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  @MaxLength(60)
  nombre: string;

  @IsString()
  @IsNotEmpty({ message: 'El apellido es obligatorio' })
  @MaxLength(60)
  apellido: string;

  @IsEmail({}, { message: 'Ingresa un correo válido' })
  @MaxLength(120)
  email: string;

  // 72: bcrypt ignora lo que pase de 72 bytes; más largo daría una falsa sensación de seguridad.
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La contraseña admite hasta 72 caracteres' })
  password: string;

  /**
   * Autorización previa y expresa para tratar los datos (Ley 1581, art. 9): sin ella no se
   * crea la cuenta. Solo vale `true`; el backend guarda cuándo y qué versión se aceptó.
   */
  @IsBoolean()
  @Equals(true, {
    message: 'Debes aceptar la Política de tratamiento de datos',
  })
  aceptaPolitica: boolean;

  // Sin teléfono a propósito: el registro dejó de pedirlo el 30/09/2026 (no se usaba, el
  // contacto va por el chat) y la política de datos no lo declara. Si alguien lo manda,
  // forbidNonWhitelisted lo rechaza.
}

export class LoginDto {
  @IsEmail({}, { message: 'Ingresa un correo válido' })
  email: string;

  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  password: string;
}

/** Vista pública de un usuario: nunca incluye la contraseña. */
export interface UsuarioResponse {
  id: number;
  nombre: string;
  apellido: string;
  email: string;
  rol: string;
  /** Cuenta de prueba, de las que se borran solas: sin contraseña ni datos reales. */
  prueba: boolean;
}

export interface SesionResponse extends UsuarioResponse {
  token: string;
}

/** Eliminar la propia cuenta pide la contraseña: una sesión olvidada abierta no basta. */
export class EliminarCuentaDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu contraseña para confirmar' })
  password: string;
}

export class CambiarPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu contraseña actual' })
  actual: string;

  @IsString()
  @MinLength(8, {
    message: 'La contraseña nueva debe tener al menos 8 caracteres',
  })
  @MaxLength(72, { message: 'La contraseña admite hasta 72 caracteres' })
  nueva: string;
}

export class PerfilDto {
  @IsOptional()
  @IsString()
  @MaxLength(600, { message: 'La presentación admite hasta 600 caracteres' })
  presentacion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120, { message: 'Los idiomas admiten hasta 120 caracteres' })
  idiomas?: string;
}
