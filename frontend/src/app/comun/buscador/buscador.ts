import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { ApiService } from '../../nucleo/api';
import { hoyEnColombia, sumarDias } from '../../nucleo/fechas';
import { Municipio } from '../../nucleo/modelos';
import { OFERTAS, TIPOS_OFERTA, TipoOferta } from '../../nucleo/ofertas';
import { IconoOfertaComponent } from '../pestanas-oferta/icono-oferta';

/** Alcanza para el alojamiento más grande del catálogo. */
const MAX_PERSONAS = 14;

/**
 * Buscador de la marca: qué se busca, municipio, rango de fechas y personas, todo opcional.
 * Se usa en el hero del inicio y arriba de los resultados, por eso acepta valores iniciales
 * y al buscar conserva los demás filtros de la URL (categoría, precio, servicios, orden).
 */
@Component({
  selector: 'app-buscador',
  imports: [IconoOfertaComponent],
  templateUrl: './buscador.html',
  styleUrl: './buscador.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuscadorComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Valores iniciales (los resultados los toman de la URL). */
  readonly tipoInicial = input<TipoOferta>('ALOJAMIENTO');
  readonly municipioInicial = input<number | null>(null);
  readonly desdeInicial = input<string | null>(null);
  readonly hastaInicial = input<string | null>(null);
  readonly personasInicial = input<number | null>(null);
  /** Variante compacta para la cabecera de resultados. */
  readonly compacto = input(false);

  protected readonly tipos = TIPOS_OFERTA;
  protected readonly ofertas = OFERTAS;
  protected readonly tipo = signal<TipoOferta>('ALOJAMIENTO');
  protected readonly textos = computed(() => OFERTAS[this.tipo()]);
  /** Una experiencia es de un día, pero se busca entre los días que uno va a estar. */
  protected readonly etiquetaDesde = computed(() =>
    this.tipo() === 'EXPERIENCIA' ? 'Desde' : this.textos().entrada,
  );

  protected readonly municipios = signal<Municipio[]>([]);
  /** Mientras llega la lista, la lista vacía no significa "no hay destinos". */
  protected readonly cargandoMunicipios = signal(true);
  protected readonly municipioId = signal<number | null>(null);
  protected readonly desde = signal<string | null>(null);
  protected readonly hasta = signal<string | null>(null);
  protected readonly personas = signal<number | null>(null);

  protected readonly opcionesPersonas = Array.from({ length: MAX_PERSONAS }, (_, i) => i + 1);

  protected readonly hoy = hoyEnColombia();
  protected readonly minSalida = computed(() => sumarDias(this.desde() ?? this.hoy, 1));

  /** Con la lista vacía no hay "todos" que ofrecer: se dice qué pasa. */
  protected readonly opcionTodos = computed(() => {
    if (this.municipios().length > 0) {
      return 'Cualquier lugar';
    }
    return this.cargandoMunicipios() ? 'Cargando destinos…' : 'Todavía no hay destinos publicados';
  });

  constructor() {
    // Los inputs pueden llegar después (queryParams asíncronos): se sincronizan.
    effect(() => this.tipo.set(this.tipoInicial()));
    effect(() => this.municipioId.set(this.municipioInicial()));
    effect(() => this.desde.set(this.desdeInicial()));
    effect(() => this.hasta.set(this.hastaInicial()));
    effect(() => this.personas.set(this.personasInicial()));

    // Solo destinos con algo publicado de ese tipo: ofrecer los 1.122 municipios del país
    // llevaría a búsquedas vacías en casi todos.
    toObservable(this.tipo)
      .pipe(
        switchMap((tipo) =>
          this.api.municipios({ conPropiedades: true, tipo }).pipe(catchError(() => of([]))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lista) => {
        this.municipios.set(lista);
        this.cargandoMunicipios.set(false);
        // El destino elegido puede no tener nada del tipo nuevo.
        if (!lista.some(({ id }) => id === this.municipioId())) {
          this.municipioId.set(null);
        }
      });
  }

  /** En los resultados, cambiar de pestaña ya es buscar. */
  protected elegirTipo(tipo: TipoOferta): void {
    if (tipo === this.tipo()) {
      return;
    }
    this.tipo.set(tipo);
    if (this.compacto()) {
      this.buscar();
    }
  }

  protected elegirMunicipio(valor: string): void {
    this.municipioId.set(valor ? Number(valor) : null);
  }

  protected elegirDesde(valor: string): void {
    this.desde.set(valor || null);
    // Una salida anterior a la nueva entrada deja de tener sentido.
    if (this.hasta() && valor && this.hasta()! <= valor) {
      this.hasta.set(null);
    }
  }

  protected elegirHasta(valor: string): void {
    this.hasta.set(valor || null);
  }

  protected elegirPersonas(valor: string): void {
    this.personas.set(Number(valor) || null);
  }

  protected buscar(): void {
    // El rango solo viaja completo: con una sola fecha no hay disponibilidad que calcular.
    const conRango = !!this.desde() && !!this.hasta();
    this.router.navigate([this.textos().ruta], {
      // null quita el parámetro de la URL.
      queryParams: {
        municipioId: this.municipioId(),
        desde: conRango ? this.desde() : null,
        hasta: conRango ? this.hasta() : null,
        personas: this.personas(),
      },
      // La categoría y los servicios son de cada tipo: al cambiarlo no se arrastran.
      queryParamsHandling: this.tipo() === this.tipoInicial() ? 'merge' : 'replace',
    });
  }
}
