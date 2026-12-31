import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { aResumen } from './dto/propiedad.dto';
import { PropiedadesService } from './propiedades.service';

/**
 * Página pública de quien ofrece algo: en una experiencia, lo que se elige es a la persona.
 * Solo existe para quien tiene algo publicado; así no sirve para listar usuarios.
 */
@ApiTags('anfitriones')
@Controller('api/anfitriones')
export class AnfitrionesController {
  constructor(private readonly propiedades: PropiedadesService) {}

  @Get(':id')
  async perfil(@Param('id', ParseIntPipe) id: number) {
    const { anfitrion, ofertas } = await this.propiedades.perfilDe(id);
    return {
      id: anfitrion.id,
      nombre: anfitrion.nombre,
      apellido: anfitrion.apellido,
      presentacion: anfitrion.presentacion,
      idiomas: anfitrion.idiomas,
      ofertas: ofertas.map(aResumen),
    };
  }
}
