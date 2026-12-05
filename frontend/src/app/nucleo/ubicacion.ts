import { Pipe, PipeTransform } from '@angular/core';

interface ConUbicacion {
  direccion: string;
  municipio: { nombre: string; departamento: string };
}

function comparable(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

/**
 * La dirección sin el municipio al final: "Centro, Valledupar" en Valledupar queda
 * "Centro". Las vistas la muestran junto al municipio y al departamento, y sin esto se
 * leía "Centro, Valledupar, Valledupar, Cesar". Si la dirección era solo el municipio
 * ("Cabo de la Vela"), queda vacía.
 */
export function direccionSinMunicipio(direccion: string, municipio: string): string {
  const partes = direccion
    .split(',')
    .map((parte) => parte.trim())
    .filter(Boolean);
  while (partes.length && comparable(partes[partes.length - 1]) === comparable(municipio)) {
    partes.pop();
  }
  return partes.join(', ');
}

/** "Centro, Valledupar, Cesar": dirección (sin repetir el municipio), municipio y departamento. */
export function ubicacionCompleta({ direccion, municipio }: ConUbicacion): string {
  return [direccionSinMunicipio(direccion, municipio.nombre), municipio.nombre, municipio.departamento]
    .filter(Boolean)
    .join(', ');
}

@Pipe({ name: 'ubicacion' })
export class UbicacionPipe implements PipeTransform {
  transform(propiedad: ConUbicacion): string {
    return ubicacionCompleta(propiedad);
  }
}
