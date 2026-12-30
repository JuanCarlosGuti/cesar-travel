import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AnaliticaService } from '../../nucleo/analitica';
import { ApiService } from '../../nucleo/api';
import { SesionService } from '../../nucleo/sesion';

/** Entrar a probar sin registrarse, como huésped o como anfitrión. */
@Component({
  selector: 'app-acceso-prueba',
  templateUrl: './acceso-prueba.html',
  styleUrl: './acceso-prueba.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccesoPruebaComponent {
  private readonly api = inject(ApiService);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);
  private readonly analitica = inject(AnaliticaService);

  /** A dónde iba el visitante cuando se le pidió entrar (reservar, por ejemplo). */
  readonly volverA = input<string | null>(null);

  protected readonly entrando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected entrar(papel: 'huesped' | 'anfitrion'): void {
    this.entrando.set(true);
    this.error.set(null);
    this.api.entrarAProbar(papel).subscribe({
      next: (sesion) => {
        this.sesion.iniciar(sesion);
        this.analitica.evento('probar_demo', { papel });
        // El anfitrión va a su panel, que ya trae un alojamiento, una reserva y un mensaje.
        this.router.navigateByUrl(
          papel === 'anfitrion' ? '/mis-propiedades' : (this.volverA() ?? '/'),
        );
      },
      error: (respuesta: HttpErrorResponse) => {
        this.entrando.set(false);
        this.error.set(
          respuesta.status === 429 || respuesta.status === 503
            ? 'Hay muchas pruebas en este momento. Intenta en un rato o crea una cuenta.'
            : 'No pudimos entrar. Intenta de nuevo.',
        );
      },
    });
  }
}
