import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../nucleo/api';
import { SesionService } from '../../nucleo/sesion';

/** El backend (NestJS) devuelve `message` como string o como array de strings. */
function mensajeDeError(respuesta: HttpErrorResponse): string {
  const mensaje = respuesta?.error?.message;
  if (Array.isArray(mensaje)) {
    return mensaje.join('. ');
  }
  if (typeof mensaje === 'string' && mensaje.trim() !== '') {
    return mensaje;
  }
  return 'Ocurrió un error inesperado. Intenta de nuevo.';
}

/**
 * Datos de la cuenta y el derecho de supresión (Ley 1581): eliminarla desde aquí, sin
 * tener que escribirle a nadie. Pide la contraseña para que una sesión olvidada abierta
 * en otro equipo no baste.
 */
@Component({
  selector: 'app-mi-cuenta',
  imports: [FormsModule, RouterLink],
  templateUrl: './mi-cuenta.html',
  styleUrl: './mi-cuenta.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MiCuentaComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly sesion = inject(SesionService);

  protected readonly presentacion = signal('');
  protected readonly idiomas = signal('');
  protected readonly guardandoPerfil = signal(false);
  protected readonly mensajePerfil = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly actual = signal('');
  protected readonly nueva = signal('');
  protected readonly confirmacion = signal('');
  protected readonly cambiando = signal(false);
  protected readonly mensajeCambio = signal<{ ok: boolean; texto: string } | null>(null);

  protected readonly password = signal('');
  protected readonly eliminando = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.perfil().subscribe({
      next: ({ presentacion, idiomas }) => {
        this.presentacion.set(presentacion ?? '');
        this.idiomas.set(idiomas ?? '');
      },
      error: () => undefined,
    });
  }

  protected guardarPerfil(): void {
    this.guardandoPerfil.set(true);
    this.mensajePerfil.set(null);
    this.api
      .guardarPerfil({ presentacion: this.presentacion(), idiomas: this.idiomas() })
      .subscribe({
        next: () => {
          this.guardandoPerfil.set(false);
          this.mensajePerfil.set({ ok: true, texto: 'Listo: tu presentación quedó guardada.' });
        },
        error: (respuesta: HttpErrorResponse) => {
          this.guardandoPerfil.set(false);
          this.mensajePerfil.set({ ok: false, texto: mensajeDeError(respuesta) });
        },
      });
  }

  protected cambiarPassword(): void {
    if (this.nueva().length < 8) {
      this.mensajeCambio.set({ ok: false, texto: 'La contraseña nueva debe tener al menos 8 caracteres.' });
      return;
    }
    if (this.nueva() !== this.confirmacion()) {
      this.mensajeCambio.set({ ok: false, texto: 'La contraseña nueva y su confirmación no coinciden.' });
      return;
    }
    this.cambiando.set(true);
    this.mensajeCambio.set(null);
    this.api.cambiarPassword(this.actual(), this.nueva()).subscribe({
      next: () => {
        this.cambiando.set(false);
        this.actual.set('');
        this.nueva.set('');
        this.confirmacion.set('');
        this.mensajeCambio.set({ ok: true, texto: 'Listo: tu contraseña quedó cambiada.' });
      },
      error: (respuesta: HttpErrorResponse) => {
        this.cambiando.set(false);
        this.mensajeCambio.set({ ok: false, texto: mensajeDeError(respuesta) });
      },
    });
  }

  protected eliminar(): void {
    if (!this.password()) {
      this.error.set('Escribe tu contraseña para confirmar.');
      return;
    }
    const confirmado = confirm(
      '¿Eliminar tu cuenta para siempre? Se borran tus reservas, reseñas, mensajes y todo lo que hayas publicado. No se puede deshacer.',
    );
    if (!confirmado) {
      return;
    }
    this.eliminando.set(true);
    this.error.set(null);
    this.api.eliminarCuenta(this.password()).subscribe({
      next: () => {
        this.sesion.cerrar();
        void this.router.navigate(['/']);
      },
      error: (respuesta: HttpErrorResponse) => {
        this.eliminando.set(false);
        this.error.set(mensajeDeError(respuesta));
      },
    });
  }
}
