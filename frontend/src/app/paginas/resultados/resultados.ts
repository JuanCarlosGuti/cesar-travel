import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, map, of, switchMap, tap } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BuscadorComponent } from '../../comun/buscador/buscador';
import { EsqueletoTarjetasComponent } from '../../comun/esqueleto-tarjetas/esqueleto-tarjetas';
import { FiltrosComponent } from '../../comun/filtros/filtros';
import { PaginadorComponent } from '../../comun/paginador/paginador';
import { TarjetaPropiedadComponent } from '../../comun/tarjeta-propiedad/tarjeta-propiedad';
import { ApiService } from '../../nucleo/api';
import { fechaCorta } from '../../nucleo/fechas';
import { OFERTAS, TipoOferta } from '../../nucleo/ofertas';
import { Filtros, SIN_FILTROS, leerFiltros } from '../../nucleo/filtros';
import {
  Caracteristica,
  Categoria,
  Municipio,
  PropiedadResumen,
  ResumenResenas,
} from '../../nucleo/modelos';

const POR_PAGINA = 8;

@Component({
  selector: 'app-resultados',
  imports: [
    BuscadorComponent,
    EsqueletoTarjetasComponent,
    FiltrosComponent,
    PaginadorComponent,
    TarjetaPropiedadComponent,
  ],
  templateUrl: './resultados.html',
  styleUrl: './resultados.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultadosComponent {
  private readonly api = inject(ApiService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Viene de la ruta: /alojamientos, /vehiculos o /experiencias. */
  protected readonly tipo: TipoOferta = this.ruta.snapshot.data['tipo'] ?? 'ALOJAMIENTO';
  protected readonly textos = OFERTAS[this.tipo];

  protected readonly filtros = signal<Filtros>(SIN_FILTROS);
  protected readonly propiedades = signal<PropiedadResumen[]>([]);
  protected readonly resumenes = signal<Record<number, ResumenResenas>>({});
  protected readonly municipios = signal<Municipio[]>([]);
  protected readonly categorias = signal<Categoria[]>([]);
  protected readonly servicios = signal<Caracteristica[]>([]);
  /** Solo la primera vez: al cambiar un filtro, los resultados de antes se quedan. */
  protected readonly cargando = signal(true);
  protected readonly actualizando = signal(false);
  protected readonly error = signal(false);
  protected readonly pagina = signal(1);

  protected readonly porPagina = POR_PAGINA;
  protected readonly total = computed(() => this.propiedades().length);

  protected readonly visibles = computed(() => {
    const inicio = (this.pagina() - 1) * POR_PAGINA;
    return this.propiedades().slice(inicio, inicio + POR_PAGINA);
  });

  /** "Experiencias en Palomino, La Guajira" / "Cabañas" / "Alojamientos". */
  protected readonly titulo = computed(() => {
    const { municipioId, categoriaId } = this.filtros();
    const municipio = this.municipios().find((item) => item.id === municipioId);
    if (municipio) {
      // Con 1.122 municipios hay nombres repetidos entre departamentos: se aclara cuál es.
      return `${this.textos.titulo} en ${municipio.nombre}, ${municipio.departamento}`;
    }
    const categoria = this.categorias().find((item) => item.id === categoriaId);
    if (categoria) {
      return categoria.titulo;
    }
    return this.hayFiltros() ? `${this.textos.titulo} según tus filtros` : this.textos.titulo;
  });

  protected readonly hayFiltros = computed(() => {
    const { municipioId, categoriaId, desde, personas, precioMax, servicios } = this.filtros();
    return !!(municipioId || categoriaId || desde || personas || precioMax || servicios.length);
  });

  /** Sufijo con el rango de fechas, solo cuando la búsqueda es por disponibilidad. */
  protected readonly rango = computed(() => {
    const { desde, hasta } = this.filtros();
    return desde && hasta ? `disponibles del ${fechaCorta(desde)} al ${fechaCorta(hasta)}` : '';
  });

  /** Lo buscado viaja a la ficha y a la reserva, para no volver a elegirlo. */
  protected readonly estadia = computed(() => {
    const { desde, hasta, personas } = this.filtros();
    return { entrada: desde, salida: hasta, personas };
  });

  constructor() {
    // Alcanza con los destinos que tienen algo publicado: es de donde puede venir el filtro.
    this.api
      .municipios({ conPropiedades: true, tipo: this.tipo })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (lista) => this.municipios.set(lista), error: () => undefined });

    this.api
      .categorias(this.tipo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (lista) => this.categorias.set(lista), error: () => undefined });

    this.api
      .caracteristicas(this.tipo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (lista) => this.servicios.set(lista), error: () => undefined });

    // Las búsquedas encadenadas (cambiar municipio estando ya en la lista) llegan como
    // un nuevo valor de queryParams sin recrear el componente: por eso se escucha el flujo.
    this.ruta.queryParamMap
      .pipe(
        map(leerFiltros),
        tap((filtros) => {
          this.filtros.set(filtros);
          this.actualizando.set(true);
          this.error.set(false);
        }),
        switchMap((filtros) =>
          forkJoin({
            propiedades: this.api.propiedades(filtros, this.tipo).pipe(catchError(() => of(null))),
            ocupadas:
              filtros.desde && filtros.hasta
                ? this.api
                    .ocupadasEntre(filtros.desde, filtros.hasta)
                    .pipe(catchError(() => of<number[]>([])))
                : of<number[]>([]),
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ propiedades, ocupadas }) => {
        this.cargando.set(false);
        this.actualizando.set(false);
        this.pagina.set(1);
        if (!propiedades) {
          this.error.set(true);
          this.propiedades.set([]);
          return;
        }
        // Búsqueda por disponibilidad: fuera las que ya están reservadas en el rango.
        const bloqueadas = new Set(ocupadas);
        const disponibles = propiedades.filter(
          (propiedad) => !bloqueadas.has(propiedad.id),
        );
        this.propiedades.set(disponibles);
        this.cargarResumenes(disponibles.map((propiedad) => propiedad.id));
      });
  }

  protected promedioDe(id: number): number {
    return this.resumenes()[id]?.promedio ?? 0;
  }

  protected cantidadDe(id: number): number {
    return this.resumenes()[id]?.cantidad ?? 0;
  }

  protected cambiarPagina(destino: number): void {
    this.pagina.set(destino);
    document.getElementById('listado')?.scrollIntoView({ behavior: 'smooth' });
  }

  /** Solo toca lo que cambió; el resto de la búsqueda sigue en la URL. */
  protected filtrar(cambio: Partial<Filtros>): void {
    const { servicios, ...resto } = cambio;
    this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { ...resto, ...(servicios ? { servicios: servicios.join(',') || null } : {}) },
      queryParamsHandling: 'merge',
    });
  }

  protected verTodos(): void {
    this.router.navigate([], { relativeTo: this.ruta, queryParams: {} });
  }

  private cargarResumenes(ids: number[]): void {
    if (!ids.length) {
      return;
    }
    this.api
      .resumenResenas(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          const indice: Record<number, ResumenResenas> = {};
          lista.forEach((resumen) => (indice[resumen.propiedadId] = resumen));
          this.resumenes.set(indice);
        },
        error: () => undefined,
      });
  }
}
