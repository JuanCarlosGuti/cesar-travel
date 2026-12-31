import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { ApiService } from '../../nucleo/api';
import { PropiedadDetalle } from '../../nucleo/modelos';
import { EstrellasComponent } from '../estrellas/estrellas';

/** Lo propio de un vehículo o una experiencia, y quién está detrás de la publicación. */
@Component({
  selector: 'app-quien-ofrece',
  imports: [EstrellasComponent, RouterLink],
  template: `
    @if (datos().length) {
      <dl>
        @for (dato of datos(); track dato.nombre) {
          <div>
            <dt>{{ dato.nombre }}</dt>
            <dd>{{ dato.valor }}</dd>
          </div>
        }
      </dl>
    }

    @if (propiedad().duenio; as d) {
      <div class="persona">
        <span class="avatar" aria-hidden="true">{{ d.nombre.charAt(0) }}{{ d.apellido.charAt(0) }}</span>
        <div>
          <h2>{{ titulo() }} {{ d.nombre }}</h2>
          @if (nota.value(); as nota) {
          <p class="nota">
            @if (nota.cantidad) {
              <app-estrellas [valor]="nota.promedio" [cantidad]="nota.cantidad" />
              <strong>{{ nota.promedio.toFixed(1).replace('.', ',') }}</strong>
            } @else {
              Nuevo en Del Valle al Mar: todavía sin calificaciones
            }
          </p>
          }
          @if (d.presentacion) {
            <p>{{ d.presentacion }}</p>
          }
          @if (d.idiomas) {
            <p class="idiomas">Habla {{ d.idiomas }}</p>
          }
          <a [routerLink]="['/anfitriones', d.id]">Ver todo lo que ofrece {{ d.nombre }}</a>
        </div>
      </div>
    }
  `,
  styleUrl: './quien-ofrece.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuienOfreceComponent {
  readonly propiedad = input.required<PropiedadDetalle>();

  private readonly api = inject(ApiService);
  protected readonly nota = rxResource({
    params: () => this.propiedad().duenio?.id,
    stream: ({ params }) =>
      this.api.resumenAnfitrion(params).pipe(catchError(() => of(undefined))),
  });

  protected readonly titulo = computed(
    () =>
      ({ ALOJAMIENTO: 'Te recibe', VEHICULO: 'Lo ofrece', EXPERIENCIA: 'Te acompaña' })[
        this.propiedad().tipo
      ],
  );

  protected readonly datos = computed(() => {
    const d = this.propiedad().detalles;
    return [
      { nombre: 'Qué incluye', valor: d?.incluye },
      { nombre: 'Horarios', valor: d?.horarios?.split(',').join(' · ') },
    ].filter((dato) => !!dato.valor);
  });
}
