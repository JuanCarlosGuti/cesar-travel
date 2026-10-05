import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FooterComponent } from './comun/footer/footer';
import { HeaderComponent } from './comun/header/header';
import { AnaliticaService } from './nucleo/analitica';

/** Armazón de la app: barras fijas arriba/abajo y las páginas en el medio. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, FooterComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly analitica = inject(AnaliticaService);
}
