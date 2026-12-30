import { Injectable } from '@angular/core';

type Propiedades = Record<string, string | number | boolean>;

declare global {
  interface Window {
    /** Lo define el script de Plausible, que el servidor inserta solo en producción. */
    plausible?: (evento: string, opciones?: { props?: Propiedades }) => void;
  }
}

/**
 * Eventos de analítica (Plausible). Las visitas a cada página las cuenta el script solo,
 * también al navegar dentro de la SPA; aquí van las acciones que interesan medir. Si el
 * script no cargó (desarrollo, bloqueador de anuncios) no pasa nada: no hay evento.
 * Para verlos en el panel de Plausible hay que crearlos allá como "goals" con este nombre.
 */
@Injectable({ providedIn: 'root' })
export class AnaliticaService {
  evento(
    nombre: 'ver_ficha' | 'reserva_demo' | 'probar_demo' | 'clic_crear_code',
    props?: Propiedades,
  ): void {
    window.plausible?.(nombre, props ? { props } : undefined);
  }
}
