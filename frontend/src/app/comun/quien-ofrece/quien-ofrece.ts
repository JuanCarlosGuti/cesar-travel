import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PropiedadDetalle } from '../../nucleo/modelos';

/** Lo propio de un vehículo o una experiencia, y quién está detrás de la publicación. */
@Component({
  selector: 'app-quien-ofrece',
  imports: [RouterLink],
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

  protected readonly titulo = computed(
    () =>
      ({ ALOJAMIENTO: 'Te recibe', VEHICULO: 'Lo ofrece', EXPERIENCIA: 'Te acompaña' })[
        this.propiedad().tipo
      ],
  );

  protected readonly datos = computed(() => {
    const { detalles: d, rnt, tipo } = this.propiedad();
    return [
      { nombre: 'Qué incluye', valor: d?.incluye },
      { nombre: 'Horarios', valor: d?.horarios?.split(',').join(' · ') },
      { nombre: 'Servicio prestado por', valor: d?.empresaTransporte },
      {
        nombre: 'Para manejarlo',
        valor:
          tipo === 'VEHICULO' && d?.modalidad === 'SIN_CONDUCTOR'
            ? 'Licencia de conducción vigente, si el vehículo la exige.'
            : null,
      },
      { nombre: 'Tarjeta de guía de turismo', valor: d?.tarjetaGuia },
      { nombre: 'Registro Nacional de Turismo', valor: rnt },
    ].filter((dato) => !!dato.valor);
  });
}
