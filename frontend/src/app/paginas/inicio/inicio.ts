import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BuscadorComponent } from '../../comun/buscador/buscador';
import { EsqueletoTarjetasComponent } from '../../comun/esqueleto-tarjetas/esqueleto-tarjetas';
import { IconoOfertaComponent } from '../../comun/pestanas-oferta/icono-oferta';
import { TarjetaPropiedadComponent } from '../../comun/tarjeta-propiedad/tarjeta-propiedad';
import { ApiService } from '../../nucleo/api';
import { FotoPipe } from '../../nucleo/foto';
import { Categoria, PropiedadResumen, ResumenResenas } from '../../nucleo/modelos';
import { OFERTAS, TIPOS_OFERTA, TipoOferta } from '../../nucleo/ofertas';
import { SesionService } from '../../nucleo/sesion';

/** Una muestra de cada cosa; el resto está en su página. */
const POR_SECCION = 4;

const SECCIONES: { tipo: TipoOferta; titulo: string; bajada: string }[] = [
  {
    tipo: 'EXPERIENCIA',
    titulo: '¿Qué quieres vivir?',
    bajada: 'Planes con gente que conoce la región y la cuenta de primera mano.',
  },
  {
    tipo: 'ALOJAMIENTO',
    titulo: '¿Dónde quieres dormir?',
    bajada: 'Del patio en Valledupar a la hamaca frente al mar.',
  },
  {
    tipo: 'VEHICULO',
    titulo: '¿En qué te vas a mover?',
    bajada: 'Para la ciudad, la sierra o el desierto, con conductor o sin él.',
  },
];

/** Fisher-Yates: mezcla estable en memoria, sin mutar el arreglo original. */
function mezclar<T>(elementos: T[]): T[] {
  const copia = [...elementos];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

@Component({
  selector: 'app-inicio',
  imports: [
    RouterLink,
    BuscadorComponent,
    EsqueletoTarjetasComponent,
    FotoPipe,
    IconoOfertaComponent,
    TarjetaPropiedadComponent,
  ],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InicioComponent {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly sesion = inject(SesionService);

  protected readonly ofertas = OFERTAS;
  protected readonly tipos = TIPOS_OFERTA;

  private readonly categorias = signal<Categoria[]>([]);
  /** Ya vienen mezcladas: el orden se fija una sola vez, al cargar. */
  private readonly propiedades = signal<PropiedadResumen[]>([]);
  protected readonly resumenes = signal<Partial<Record<number, ResumenResenas>>>({});
  protected readonly cargando = signal(true);
  protected readonly error = signal(false);

  protected readonly secciones = computed(() =>
    SECCIONES.map((seccion) => ({
      ...seccion,
      ruta: OFERTAS[seccion.tipo].ruta,
      plural: OFERTAS[seccion.tipo].plural,
      categorias: this.categorias().filter(({ tipo }) => tipo === seccion.tipo),
      muestra: this.propiedades()
        .filter(({ tipo }) => tipo === seccion.tipo)
        .slice(0, POR_SECCION),
    })),
  );

  constructor() {
    this.api
      .categorias()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (lista) => this.categorias.set(lista), error: () => undefined });

    this.api
      .propiedades()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.propiedades.set(mezclar(lista));
          this.cargando.set(false);
          this.cargarResumenes(
            this.secciones().flatMap(({ muestra }) => muestra.map(({ id }) => id)),
          );
        },
        error: () => {
          this.cargando.set(false);
          this.error.set(true);
        },
      });
  }

  /** Una sola llamada en lote para todas las tarjetas. */
  private cargarResumenes(ids: number[]): void {
    if (!ids.length) {
      return;
    }
    this.api
      .resumenResenas(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) =>
          this.resumenes.set(
            Object.fromEntries(lista.map((resumen) => [resumen.propiedadId, resumen])),
          ),
        // Sin reseñas la tarjeta igual se ve bien: no vale la pena molestar al usuario.
        error: () => undefined,
      });
  }
}
