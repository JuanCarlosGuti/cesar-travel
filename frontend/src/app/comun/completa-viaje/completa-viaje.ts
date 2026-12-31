import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Params, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { ApiService } from '../../nucleo/api';
import { FotoPipe } from '../../nucleo/foto';
import { OFERTAS } from '../../nucleo/ofertas';
import { PesosPipe } from '../../nucleo/precio';
import { UbicacionPipe } from '../../nucleo/ubicacion';

/**
 * Lo de los otros tipos en la misma zona: a quien reserva una cabaña, en qué llegar y qué
 * hacer. Si no hay nada cerca o la consulta falla, no se muestra.
 */
@Component({
  selector: 'app-completa-viaje',
  imports: [FotoPipe, PesosPipe, RouterLink, UbicacionPipe],
  template: `
    @if (cerca.value(); as lista) {
      @if (lista.length) {
        <section>
          <h2>Completa tu viaje</h2>
          <ul>
            @for (p of lista; track p.id) {
              <li>
                <a [routerLink]="['/propiedades', p.id]" [queryParams]="viaje()">
                  @if (p.imagenPortada ?? p.categoria.imagenUrl; as url) {
                    <img [src]="url | foto: 400" alt="" loading="lazy" />
                  }
                  <span class="texto">
                    <small class="tipo">{{ p.categoria.titulo }}</small>
                    <strong>{{ p.titulo }}</strong>
                    <small>{{ p | ubicacion }}</small>
                    @if (p.precioPorNoche; as precio) {
                      <span>{{ precio | pesos }} {{ ofertas[p.tipo].por }}</span>
                    }
                  </span>
                </a>
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  styleUrl: './completa-viaje.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompletaViajeComponent {
  private readonly api = inject(ApiService);

  readonly propiedadId = input.required<number>();
  /** Fechas y personas ya elegidas, para no volver a ponerlas. */
  readonly viaje = input<Params>({});

  protected readonly ofertas = OFERTAS;
  protected readonly cerca = rxResource({
    params: () => this.propiedadId(),
    stream: ({ params }) => this.api.cercaDe(params).pipe(catchError(() => of([]))),
  });
}
