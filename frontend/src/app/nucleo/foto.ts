import { Pipe, PipeTransform } from '@angular/core';

/**
 * Pide las fotos de Pexels al ancho en que se van a ver. Las del catálogo vienen a 1200 px,
 * que en una tarjeta de 350 es descargar varias veces lo necesario. Las subidas por los
 * anfitriones se sirven desde la API en un solo tamaño y pasan igual.
 */
export function fotoDeAncho(url: string, ancho: number): string {
  return url.startsWith('https://images.pexels.com/')
    ? url.replace(/([?&]w=)\d+/, `$1${ancho}`)
    : url;
}

@Pipe({ name: 'foto' })
export class FotoPipe implements PipeTransform {
  transform(url: string, ancho: number): string {
    return fotoDeAncho(url, ancho);
  }
}
