import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsIn } from 'class-validator';
import { DemoService } from './demo.service';
import type { PapelDePrueba } from './demo.service';

const HORA = 60 * 60_000;

export class EntrarAProbarDto {
  @IsIn(['huesped', 'anfitrion'], {
    message: 'Elige entrar como huésped o como anfitrión',
  })
  papel: PapelDePrueba;
}

@ApiTags('demo')
@Controller('api/demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  // Cada llamada crea una cuenta: el límite por IP evita que un script llene la base.
  @Post('entrar')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: HORA } })
  entrar(@Body() datos: EntrarAProbarDto) {
    return this.demo.entrar(datos.papel);
  }
}
