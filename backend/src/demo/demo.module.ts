import { Module } from '@nestjs/common';
import { DemoController } from './demo.controller';
import { DemoService } from './demo.service';

/** Entrar a probar sin registrarse. Quitar este módulo basta si el sitio deja de ser demo. */
@Module({ controllers: [DemoController], providers: [DemoService] })
export class DemoModule {}
