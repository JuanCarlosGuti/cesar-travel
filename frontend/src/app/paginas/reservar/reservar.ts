import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CalendarioComponent, Estadia } from '../../comun/calendario/calendario';
import {
  MAX_ANTICIPACION_DIAS,
  MAX_NOCHES,
  problemaDeEstadia,
} from '../../comun/calendario/reglas';
import { CompletaViajeComponent } from '../../comun/completa-viaje/completa-viaje';
import { OFERTAS, cuantos, datosDe, totalDe } from '../../nucleo/ofertas';
import { AnaliticaService } from '../../nucleo/analitica';
import { ApiService } from '../../nucleo/api';
import { diasEntre, esFecha, fechaLarga, hoyEnColombia, sumarDias } from '../../nucleo/fechas';
import { enteroPositivo } from '../../nucleo/filtros';
import { FotoPipe } from '../../nucleo/foto';
import { SesionService } from '../../nucleo/sesion';
import { PesosPipe } from '../../nucleo/precio';
import { PropiedadDetalle, RangoOcupado, Reserva } from '../../nucleo/modelos';

/** El backend (NestJS) manda `message` como texto o como lista de textos. */
function mensajeDelServidor(err: HttpErrorResponse): string | null {
  const mensaje = (err.error as { message?: string | string[] } | null)?.message;
  return Array.isArray(mensaje) ? mensaje.join(' ') : (mensaje ?? null);
}

@Component({
  selector: 'app-reservar',
  standalone: true,
  imports: [RouterLink, CalendarioComponent, CompletaViajeComponent, FotoPipe, PesosPipe],
  templateUrl: './reservar.html',
  styleUrl: './reservar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReservarComponent {
  private readonly api = inject(ApiService);
  private readonly analitica = inject(AnaliticaService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sesion = inject(SesionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly propiedad = signal<PropiedadDetalle | null>(null);
  readonly ocupados = signal<RangoOcupado[]>([]);
  readonly cargando = signal(true);
  readonly errorCarga = signal<string | null>(null);

  readonly entrada = signal('');
  readonly salida = signal('');
  readonly horaLlegada = signal('');
  readonly personas = signal(1);

  readonly enviando = signal(false);
  readonly errorEnvio = signal<string | null>(null);
  readonly confirmada = signal<Reserva | null>(null);

  readonly hoy = hoyEnColombia();
  readonly maxEntrada = sumarDias(this.hoy, MAX_ANTICIPACION_DIAS);

  protected readonly textos = computed(() => OFERTAS[this.propiedad()?.tipo ?? 'ALOJAMIENTO']);
  protected readonly datos = computed(() => {
    const p = this.propiedad();
    return p ? datosDe(p).join(' · ') : '';
  });
  protected readonly esExperiencia = computed(() => this.propiedad()?.tipo === 'EXPERIENCIA');

  /** Las horas en que sale la experiencia, o las franjas de llegada en lo demás. */
  readonly horas = computed(() => {
    const horarios = this.propiedad()?.detalles?.horarios;
    if (horarios) {
      return horarios
        .split(',')
        .map((hora) => hora.trim())
        .filter(Boolean);
    }
    return Array.from({ length: 14 }, (_, i) => {
      const desde = `${`${i + 8}`.padStart(2, '0')}:00`;
      const hasta = `${`${i + 9}`.padStart(2, '0')}:00`;
      return `${desde} - ${hasta}`;
    });
  });

  /** "$95.000 × 2 personas" y su total. */
  protected readonly cuenta = computed(() => {
    const p = this.propiedad();
    if (!p?.precioPorNoche || !this.noches() || this.errorFechas()) {
      return null;
    }
    const cantidad = this.esExperiencia() ? this.personas() : this.noches();
    return {
      precio: p.precioPorNoche,
      cantidad: cuantos(cantidad, this.textos().unidad),
      total: totalDe(p.tipo, p.precioPorNoche, this.noches(), this.personas()),
    };
  });

  /** La salida nunca puede ser anterior o igual a la entrada. */
  readonly minSalida = computed(() => {
    const e = this.entrada();
    return e ? sumarDias(e, 1) : this.hoy;
  });

  readonly maxSalida = computed(() => {
    const e = this.entrada();
    return sumarDias(e || this.maxEntrada, MAX_NOCHES);
  });

  readonly noches = computed(() => {
    const e = this.entrada();
    const s = this.salida();
    return e && s && s > e ? diasEntre(e, s) : 0;
  });

  /** Aviso temprano en el cliente; la verdad la tiene el backend (400 y 409). */
  readonly errorFechas = computed(() => {
    const e = this.entrada();
    const s = this.salida();
    return e && s ? problemaDeEstadia(e, s, this.hoy, this.ocupados(), this.propiedad()?.tipo) : null;
  });

  readonly formularioValido = computed(
    () => !!this.entrada() && !!this.salida() && !this.errorFechas(),
  );

  readonly opcionesPersonas = computed(() =>
    Array.from({ length: this.propiedad()?.capacidad ?? 0 }, (_, i) => i + 1),
  );

  constructor() {
    this.ruta.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = Number(params.get('id'));
      if (Number.isFinite(id) && id > 0) {
        this.cargar(id);
      } else {
        this.cargando.set(false);
        this.errorCarga.set('Lo que buscas no existe.');
      }
    });
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.api
      .propiedad(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          // El dueño no puede reservar lo suyo (el backend responde 403). Si llega por la
          // URL directa, vuelve a la ficha en vez de llenar un formulario que va a fallar.
          if (this.sesion.usuario()?.id === p.duenioId) {
            this.router.navigate(['/propiedades', p.id], { replaceUrl: true });
            return;
          }
          this.propiedad.set(p);
          this.tomarBusqueda(p);
          this.cargando.set(false);
        },
        error: () => {
          this.cargando.set(false);
          this.errorCarga.set('No pudimos cargar esta página.');
        },
      });

    this.api
      .disponibilidad(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (r) => this.ocupados.set(r), error: () => this.ocupados.set([]) });
  }

  /** Lo que ya se eligió en la búsqueda o en la ficha viene en la URL. */
  private tomarBusqueda(p: PropiedadDetalle): void {
    const parametros = this.ruta.snapshot.queryParamMap;
    const entrada = parametros.get('entrada');
    const salida = parametros.get('salida');
    this.entrada.set(esFecha(entrada) ? entrada : '');
    this.salida.set(esFecha(salida) ? salida : '');
    if (p.tipo === 'EXPERIENCIA') {
      this.salida.set(this.entrada() && sumarDias(this.entrada(), 1));
      // Con una sola salida al día no hay nada que elegir.
      this.horaLlegada.set(this.horas().length === 1 ? this.horas()[0] : '');
    }
    const personas = enteroPositivo(parametros.get('personas')) ?? 1;
    this.personas.set(Math.min(personas, p.capacidad ?? 1));
  }

  // Formulario -------------------------------------------------------------

  elegirFechas({ entrada, salida }: Estadia): void {
    this.entrada.set(entrada);
    this.salida.set(salida);
    this.errorEnvio.set(null);
  }

  cambiarEntrada(valor: string): void {
    this.entrada.set(valor);
    if (this.esExperiencia()) {
      this.salida.set(valor && sumarDias(valor, 1));
    }
    // Si la salida quedó inválida al mover la entrada, se limpia.
    if (this.salida() && this.salida() <= valor) {
      this.salida.set('');
    }
    this.errorEnvio.set(null);
  }

  cambiarSalida(valor: string): void {
    this.salida.set(valor);
    this.errorEnvio.set(null);
  }

  cambiarHora(valor: string): void {
    this.horaLlegada.set(valor);
  }

  enviar(evento: Event): void {
    evento.preventDefault();
    const p = this.propiedad();
    if (!p || !this.formularioValido() || this.enviando()) {
      return;
    }

    this.enviando.set(true);
    this.errorEnvio.set(null);

    this.api
      .crearReserva({
        propiedadId: p.id,
        entrada: this.entrada(),
        salida: this.salida(),
        ...(this.horaLlegada() ? { horaLlegada: this.horaLlegada() } : {}),
        ...(p.capacidad ? { personas: this.personas() } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reserva) => {
          this.enviando.set(false);
          this.confirmada.set(reserva);
          // En celular el botón queda abajo: sin subir, "Reserva registrada" no se veía.
          window.scrollTo(0, 0);
          this.analitica.evento('reserva_demo', { tipo: this.textos().plural, municipio: reserva.propiedad.municipio.nombre });
        },
        error: (err: HttpErrorResponse) => {
          this.enviando.set(false);
          // 400, 403 y 409 traen el motivo exacto (fechas, estadía máxima, reservar lo
          // propio, fechas ocupadas): se muestra el del servidor.
          const motivo = [400, 403, 409].includes(err.status) ? mensajeDelServidor(err) : null;
          this.errorEnvio.set(motivo ?? 'No pudimos registrar la reserva. Intenta de nuevo.');
        },
      });
  }

  // Formato ----------------------------------------------------------------

  protected readonly fecha = fechaLarga;
}
