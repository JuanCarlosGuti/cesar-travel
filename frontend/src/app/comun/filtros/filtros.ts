import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Filtros, Orden } from '../../nucleo/filtros';
import { Caracteristica, Categoria } from '../../nucleo/modelos';
import { OFERTAS, TipoOferta } from '../../nucleo/ofertas';
import { PesosPipe } from '../../nucleo/precio';

const TOPES_DE_PRECIO: Record<TipoOferta, number[]> = {
  ALOJAMIENTO: [150_000, 200_000, 250_000, 300_000, 400_000, 500_000],
  VEHICULO: [50_000, 100_000, 200_000, 300_000, 400_000],
  EXPERIENCIA: [50_000, 80_000, 100_000, 150_000, 200_000],
};

/** Filtros de los resultados. No guarda nada: muestra los de la URL y avisa qué cambió. */
@Component({
  selector: 'app-filtros',
  imports: [PesosPipe],
  templateUrl: './filtros.html',
  styleUrl: './filtros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiltrosComponent {
  readonly tipo = input<TipoOferta>('ALOJAMIENTO');
  readonly filtros = input.required<Filtros>();
  readonly categorias = input<Categoria[]>([]);
  readonly servicios = input<Caracteristica[]>([]);
  readonly cambio = output<Partial<Filtros>>();

  protected readonly por = computed(() => OFERTAS[this.tipo()].por);
  protected readonly abiertos = signal(false);

  /** El tope de un enlace compartido puede no ser uno de los de la lista: se agrega. */
  protected readonly topes = computed(() => {
    const actual = this.filtros().precioMax;
    const topes = TOPES_DE_PRECIO[this.tipo()];
    return actual && !topes.includes(actual) ? [...topes, actual].sort((a, b) => a - b) : topes;
  });

  protected readonly hayFiltros = computed(() => {
    const { categoriaId, precioMax, servicios, personas } = this.filtros();
    return !!(categoriaId || precioMax || servicios.length || personas);
  });

  protected elegirCategoria(valor: string): void {
    this.cambio.emit({ categoriaId: Number(valor) || null });
  }

  protected elegirPrecio(valor: string): void {
    this.cambio.emit({ precioMax: Number(valor) || null });
  }

  protected elegirOrden(valor: string): void {
    this.cambio.emit({ orden: (valor as Orden) || null });
  }

  protected alternarServicio(id: number): void {
    const actuales = this.filtros().servicios;
    this.cambio.emit({
      servicios: actuales.includes(id) ? actuales.filter((s) => s !== id) : [...actuales, id],
    });
  }

  protected quitar(): void {
    this.cambio.emit({ categoriaId: null, precioMax: null, servicios: [], personas: null });
  }
}
