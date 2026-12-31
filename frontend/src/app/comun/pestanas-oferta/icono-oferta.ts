import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TipoOferta } from '../../nucleo/ofertas';

/** Casa, carro o sol: el mismo ícono en las pestañas, la portada y al publicar. */
@Component({
  selector: 'app-icono-oferta',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      @switch (tipo()) {
        @case ('ALOJAMIENTO') {
          <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
        }
        @case ('VEHICULO') {
          <path d="M3 16v-4l2-5h11l3 5h1a1 1 0 0 1 1 1v3h-2M9 16h6M4 12h15M11 7v5" />
          <circle cx="7" cy="16.5" r="2" />
          <circle cx="17" cy="16.5" r="2" />
        }
        @case ('EXPERIENCIA') {
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"
          />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    svg {
      fill: none;
      height: 1.4em;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.8;
      width: 1.4em;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconoOfertaComponent {
  readonly tipo = input.required<TipoOferta>();
}
