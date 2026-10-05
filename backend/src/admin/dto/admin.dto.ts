import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CambioUsuarioDto {
  @IsOptional()
  @IsIn(['USER', 'ADMIN'], { message: 'El rol debe ser USER o ADMIN' })
  rol?: 'USER' | 'ADMIN';

  @IsOptional()
  @IsBoolean()
  bloqueado?: boolean;
}

/** Contraseña que un ADMIN le asigna a otra cuenta (p. ej. una que nadie recuerda). */
export class PasswordAdminDto {
  @IsString()
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La contraseña admite hasta 72 caracteres' })
  password: string;
}
