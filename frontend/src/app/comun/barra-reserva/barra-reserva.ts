import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PesosPipe } from '../../nucleo/precio';

/**
 * Precio y «Reservar» siempre a la vista en el celular, donde el botón de la ficha queda
 * a varias pantallas de distancia. Es `sticky` y no `fixed`: al llegar al final de la
 * ficha se queda en su sitio y no tapa el pie. Tiene que ser el último hijo de la página.
 */
@Component({
  selector: 'app-barra-reserva',
  imports: [PesosPipe],
  template: `
    <p class="precio">
      @if (precio(); as valor) {
        @if (noches(); as n) {
          <strong>{{ valor * n | pesos }}</strong>
          <span>por {{ n }} {{ n === 1 ? 'noche' : 'noches' }}</span>
        } @else {
          <strong>{{ valor | pesos }}</strong> <span>por noche</span>
        }
      } @else {
        <span>Precio por confirmar</span>
      }
    </p>
    <button type="button" (click)="reservar.emit()">Reservar</button>
  `,
  styleUrl: './barra-reserva.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarraReservaComponent {
  readonly precio = input<number | null>(null);
  readonly noches = input(0);
  readonly reservar = output<void>();
}
