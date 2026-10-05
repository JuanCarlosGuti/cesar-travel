import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Páginas legales: texto fijo en su plantilla para que se pueda revisar y editar sin
 * tocar código. Las dos comparten estilos.
 */
@Component({
  selector: 'app-politica-datos',
  imports: [RouterLink],
  templateUrl: './politica-datos.html',
  styleUrl: './legales.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PoliticaDatosComponent {}

@Component({
  selector: 'app-terminos',
  imports: [RouterLink],
  templateUrl: './terminos.html',
  styleUrl: './legales.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TerminosComponent {}
