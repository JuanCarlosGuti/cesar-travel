import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { EstrellasComponent } from '../estrellas/estrellas';
import { PropiedadResumen } from '../../nucleo/modelos';
import { FotoPipe } from '../../nucleo/foto';
import { OFERTAS, datosDe } from '../../nucleo/ofertas';
import { PesosPipe } from '../../nucleo/precio';
import { ubicacionCompleta } from '../../nucleo/ubicacion';

@Component({
  selector: 'app-tarjeta-propiedad',
  imports: [RouterLink, EstrellasComponent, FotoPipe, PesosPipe],
  templateUrl: './tarjeta-propiedad.html',
  styleUrl: './tarjeta-propiedad.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TarjetaPropiedadComponent {
  readonly propiedad = input.required<PropiedadResumen>();
  readonly promedio = input(0);
  readonly cantidadResenas = input(0);
  /** Fechas y personas de la búsqueda, para que la ficha se abra con ellas puestas. */
  readonly estadia = input<Params>({});

  /** Si la propiedad no tiene portada se usa la imagen genérica de su categoría. */
  protected readonly imagen = computed(
    () => this.propiedad().imagenPortada ?? this.propiedad().categoria.imagenUrl,
  );

  protected readonly por = computed(() => OFERTAS[this.propiedad().tipo].por);
  protected readonly datos = computed(() => datosDe(this.propiedad()).join(' · '));

  protected readonly ubicacion = computed(() => ubicacionCompleta(this.propiedad()));
}
