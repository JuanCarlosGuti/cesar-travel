import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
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

  constructor() {
    // Al cambiar de página se vuelve arriba (si no, se entra a un detalle a media página).
    // Si solo cambian los parámetros —los filtros de /buscar— la vista se queda donde está.
    history.scrollRestoration = 'manual';
    let anterior = '';
    inject(Router)
      .events.pipe(
        filter((evento) => evento instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(({ urlAfterRedirects }) => {
        const [ruta] = urlAfterRedirects.split(/[?#]/);
        if (ruta !== anterior) {
          anterior = ruta;
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        }
      });
  }
}
