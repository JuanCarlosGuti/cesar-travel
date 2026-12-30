import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Siluetas de tarjetas mientras carga el catálogo: ocupan su lugar y la página no salta. */
@Component({
  selector: 'app-esqueleto-tarjetas',
  template: `
    <p class="solo-lector" role="status">Cargando alojamientos…</p>
    @for (i of [1, 2, 3, 4]; track i) {
      <div class="tarjeta" aria-hidden="true">
        <div class="foto"></div>
        <div class="cuerpo"><i></i><i></i><i></i></div>
      </div>
    }
  `,
  styles: `
    @use 'tokens' as *;

    :host {
      display: grid;
      gap: 22px;
      grid-template-columns: repeat(2, 1fr);
    }

    .tarjeta {
      animation: latir 1.4s ease-in-out infinite alternate;
      background: $light;
      border-radius: 14px;
      display: flex;
      height: 270px;
      overflow: hidden;
    }

    .foto {
      background: rgba($Dark, 0.12);
      flex: 0 0 42%;
    }

    .cuerpo {
      flex: 1;
      padding: 22px 20px;
    }

    i {
      background: rgba($Dark, 0.1);
      border-radius: 6px;
      display: block;
      height: 16px;
      margin-bottom: 14px;
      width: 45%;

      &:nth-child(2) {
        height: 24px;
        width: 85%;
      }
    }

    @keyframes latir {
      to {
        opacity: 0.55;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .tarjeta {
        animation: none;
      }
    }

    @include breakpoint-down('medium') {
      :host {
        grid-template-columns: 1fr;
      }

      .tarjeta {
        flex-direction: column;
        height: 440px;
      }

      .foto {
        flex-basis: 190px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EsqueletoTarjetasComponent {}
