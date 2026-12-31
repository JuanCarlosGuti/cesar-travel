import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AnaliticaService } from '../../nucleo/analitica';
import { ApiService } from '../../nucleo/api';
import { WHATSAPP_CREAR_CODE } from '../../nucleo/contacto';
import { OFERTAS, TIPOS_OFERTA } from '../../nucleo/ofertas';
import { SesionService } from '../../nucleo/sesion';
import { CanaguateMarkComponent } from '../canaguate-mark/canaguate-mark';

/** Cada cuánto se vuelve a pedir el contador de mensajes sin leer. */
const REFRESCO_MS = 20_000;

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, CanaguateMarkComponent],
  templateUrl: './header.html',
  styleUrl: './header.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly sesion = inject(SesionService);
  protected readonly analitica = inject(AnaliticaService);
  protected readonly whatsapp = WHATSAPP_CREAR_CODE;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly ofertas = TIPOS_OFERTA.map((tipo) => OFERTAS[tipo]);

  readonly menuAbierto = signal(false);
  /** Solo en escritorio: en el menú desplegable del celular la cuenta va siempre abierta. */
  protected readonly cuentaAbierta = signal(false);
  readonly sinLeer = signal(0);

  /** Iniciales para el avatar; si falta el apellido alcanza con la del nombre. */
  readonly iniciales = computed(() => {
    const usuario = this.sesion.usuario();
    if (!usuario) {
      return '';
    }
    return `${usuario.nombre.charAt(0)}${usuario.apellido.charAt(0)}`.toUpperCase();
  });

  private temporizador?: ReturnType<typeof setInterval>;
  private navegacion?: Subscription;

  ngOnInit(): void {
    this.refrescarSinLeer();
    this.temporizador = setInterval(() => this.refrescarSinLeer(), REFRESCO_MS);

    // Al navegar se cierra el menú móvil y se re-pide el contador: salir de
    // /mensajes debe actualizar el badge sin esperar los 20 s del intervalo.
    this.navegacion = this.router.events
      .pipe(filter((evento) => evento instanceof NavigationEnd))
      .subscribe(() => {
        this.menuAbierto.set(false);
        this.cuentaAbierta.set(false);
        this.refrescarSinLeer();
      });
  }

  ngOnDestroy(): void {
    clearInterval(this.temporizador);
    this.navegacion?.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  protected cerrarConEscape(): void {
    if (this.cuentaAbierta()) {
      this.cuentaAbierta.set(false);
      this.host.nativeElement.querySelector<HTMLElement>('.usuario__avatar')?.focus();
    }
  }

  @HostListener('document:click', ['$event'])
  protected cerrarAlSalir({ target }: Event): void {
    const usuario = this.host.nativeElement.querySelector('.usuario');
    if (!usuario?.contains(target as Node)) {
      this.cuentaAbierta.set(false);
    }
  }

  alternarMenu(): void {
    this.menuAbierto.update((abierto) => !abierto);
  }

  cerrarSesion(): void {
    this.sesion.cerrar();
    this.sinLeer.set(0);
    this.menuAbierto.set(false);
    this.router.navigateByUrl('/');
  }

  private refrescarSinLeer(): void {
    if (!this.sesion.autenticado()) {
      this.sinLeer.set(0);
      return;
    }
    // Un fallo acá no debe molestar al usuario: el badge simplemente no cambia.
    this.api.mensajesSinLeer().subscribe({
      next: ({ sinLeer }) => this.sinLeer.set(sinLeer),
      error: () => undefined,
    });
  }
}
