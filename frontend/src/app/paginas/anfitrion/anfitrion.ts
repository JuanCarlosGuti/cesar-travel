import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { EstrellasComponent } from '../../comun/estrellas/estrellas';
import { EsqueletoTarjetasComponent } from '../../comun/esqueleto-tarjetas/esqueleto-tarjetas';
import { TarjetaPropiedadComponent } from '../../comun/tarjeta-propiedad/tarjeta-propiedad';
import { ApiService } from '../../nucleo/api';
import { PerfilAnfitrion } from '../../nucleo/modelos';
import { OFERTAS, TipoOferta } from '../../nucleo/ofertas';
import { MARCA } from '../../nucleo/titulo';

/** Lo que uno elige en una experiencia es a la persona: va primero. */
const ORDEN: TipoOferta[] = ['EXPERIENCIA', 'ALOJAMIENTO', 'VEHICULO'];

@Component({
  selector: 'app-anfitrion',
  imports: [EstrellasComponent, EsqueletoTarjetasComponent, RouterLink, TarjetaPropiedadComponent],
  templateUrl: './anfitrion.html',
  styleUrl: './anfitrion.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnfitrionComponent {
  private readonly api = inject(ApiService);
  private readonly titulo = inject(Title);

  protected readonly perfil = signal<PerfilAnfitrion | null>(null);
  protected readonly nota = signal<{ promedio: number; cantidad: number } | null>(null);
  protected readonly cargando = signal(true);

  protected readonly iniciales = computed(() => {
    const a = this.perfil();
    return a ? `${a.nombre.charAt(0)}${a.apellido.charAt(0)}`.toUpperCase() : '';
  });

  protected readonly grupos = computed(() =>
    ORDEN.map((tipo) => ({
      tipo,
      titulo: OFERTAS[tipo].titulo,
      ofertas: this.perfil()?.ofertas.filter((o) => o.tipo === tipo) ?? [],
    })).filter((grupo) => grupo.ofertas.length),
  );

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(
        switchMap((p) => this.api.anfitrion(Number(p.get('id'))).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((perfil) => {
        this.perfil.set(perfil);
        this.nota.set(null);
        if (perfil) {
          this.api
            .resumenAnfitrion(perfil.id)
            .subscribe({ next: (nota) => this.nota.set(nota), error: () => undefined });
        }
        this.cargando.set(false);
        if (perfil) {
          this.titulo.setTitle(`${perfil.nombre} ${perfil.apellido} · ${MARCA}`);
        }
      });
  }
}
