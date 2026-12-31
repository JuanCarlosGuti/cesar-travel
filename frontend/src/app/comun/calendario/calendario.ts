import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  DIAS_SEMANA,
  MESES,
  diaSemana,
  diasEntre,
  fechaCorta,
  fechaLarga,
  hoyEnColombia,
  sumarDias,
} from '../../nucleo/fechas';
import { RangoOcupado } from '../../nucleo/modelos';
import { OFERTAS, TipoOferta, cuantos } from '../../nucleo/ofertas';
import {
  MAX_ANTICIPACION_DIAS,
  MAX_NOCHES,
  nocheOcupada,
  problemaDeEntrada,
  problemaDeSalida,
  semanasDe,
  sumarMeses,
} from './reglas';

/** Lo elegido en el calendario; texto vacío = sin elegir. */
export interface Estadia {
  entrada: string;
  salida: string;
}

interface Dia {
  iso: string;
  numero: number;
  estado: 'pasado' | 'ocupado' | 'libre';
  elegible: boolean;
  punta: boolean;
  enEstadia: boolean;
  etiqueta: string;
}

/** Cómo se nombra lo elegido, según lo que se reserve. */
const TEXTOS: Record<TipoOferta, { entrada: string; salida: string; dentro: string; tuyo: string }> =
  {
    ALOJAMIENTO: {
      entrada: 'entrada',
      salida: 'salida',
      dentro: 'en tu estadía',
      tuyo: 'Tu estadía',
    },
    VEHICULO: {
      entrada: 'recogida',
      salida: 'entrega',
      dentro: 'en tu alquiler',
      tuyo: 'Tu alquiler',
    },
    EXPERIENCIA: { entrada: 'fecha', salida: '', dentro: '', tuyo: 'Tu día' },
  };

let siguienteId = 0;

/**
 * Disponibilidad por mes y elección de entrada y salida, o de un solo día en las
 * experiencias (la salida es entonces el día siguiente, como lo guarda el backend).
 *
 * Es una grilla con un solo día en el orden de Tab: las flechas mueven por día y semana,
 * Inicio/Fin a las puntas de la semana y Re Pág/Av Pág por mes. Los días que no se pueden
 * elegir llevan `aria-disabled` y no `disabled`: así se llega a ellos con el teclado y el
 * lector de pantalla dice que están ocupados.
 */
@Component({
  selector: 'app-calendario',
  templateUrl: './calendario.html',
  styleUrl: './calendario.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarioComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly tipo = input<TipoOferta>('ALOJAMIENTO');
  readonly ocupados = input<RangoOcupado[]>([]);
  readonly entrada = input('');
  readonly salida = input('');
  /** En false solo informa: el anfitrión no reserva lo suyo. */
  readonly seleccionable = input(true);
  readonly cambio = output<Estadia>();

  protected readonly id = `calendario-${++siguienteId}`;
  protected readonly textos = computed(() => TEXTOS[this.tipo()]);
  protected readonly unDia = computed(() => this.tipo() === 'EXPERIENCIA');
  protected readonly diasSemana = DIAS_SEMANA;
  protected readonly hoy = hoyEnColombia();
  /** Último día que puede llegar a servir: la salida más larga de la última entrada. */
  private readonly ultimoDia = sumarDias(this.hoy, MAX_ANTICIPACION_DIAS + MAX_NOCHES);

  /** Primer mes a la vista (`yyyy-MM`). */
  private readonly mes = signal(this.hoy.slice(0, 7));
  /** Dos meses solo cuando caben con días de tamaño cómodo. */
  private readonly dosMeses = signal(false);
  private readonly foco = signal(this.hoy);
  /** Por qué no sirvió el último día pulsado. */
  private readonly rechazo = signal('');

  private readonly mesesVisibles = computed(() =>
    this.dosMeses() ? [this.mes(), sumarMeses(this.mes(), 1)] : [this.mes()],
  );
  protected readonly hayAnterior = computed(() => this.mes() > this.hoy.slice(0, 7));
  protected readonly haySiguiente = computed(
    () => this.mesesVisibles()[this.mesesVisibles().length - 1] < this.ultimoDia.slice(0, 7),
  );

  /** El único día al que llega Tab: el del foco, o el primero útil si quedó fuera de la vista. */
  protected readonly diaConTab = computed(() => {
    const visibles = this.mesesVisibles();
    if (visibles.includes(this.foco().slice(0, 7))) {
      return this.foco();
    }
    const primero = `${visibles[0]}-01`;
    return primero < this.hoy ? this.hoy : primero;
  });

  protected readonly meses = computed(() =>
    this.mesesVisibles().map((mes) => ({
      clave: mes,
      titulo: `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`,
      semanas: semanasDe(mes).map((semana) => semana.map((dia) => (dia ? this.pintar(dia) : null))),
    })),
  );

  /** Qué hay elegido y qué sigue; es también lo que anuncia el lector de pantalla. */
  protected readonly mensaje = computed(() => {
    const entrada = this.entrada();
    const salida = this.salida();
    if (!this.seleccionable()) {
      return '';
    }
    if (this.unDia()) {
      return entrada ? `Vas el ${fechaLarga(entrada)}.` : 'Elige el día.';
    }
    const textos = this.textos();
    if (!entrada) {
      return `Elige el día de ${textos.entrada}.`;
    }
    if (!salida || salida <= entrada) {
      const nombre = OFERTAS[this.tipo()].entrada;
      return `${nombre}: ${fechaCorta(entrada)}. Ahora elige el día de ${textos.salida}.`;
    }
    const cantidad = cuantos(diasEntre(entrada, salida), OFERTAS[this.tipo()].unidad);
    return `Del ${fechaLarga(entrada)} al ${fechaLarga(salida)}: ${cantidad}.`;
  });
  protected readonly aviso = this.rechazo.asReadonly();

  constructor() {
    const ancho = window.matchMedia('(min-width: 62rem)');
    const ajustar = () => this.dosMeses.set(ancho.matches);
    ajustar();
    ancho.addEventListener('change', ajustar);
    inject(DestroyRef).onDestroy(() => ancho.removeEventListener('change', ajustar));

    // La entrada también llega de afuera (la URL o el campo de fecha): se muestra su mes.
    effect(() => {
      const entrada = this.entrada();
      if (entrada >= this.hoy && entrada <= this.ultimoDia) {
        untracked(() => {
          this.foco.set(entrada);
          this.mostrar(entrada);
        });
      }
    });
  }

  protected cambiarMes(cantidad: number): void {
    this.mes.update((mes) => sumarMeses(mes, cantidad));
  }

  protected elegir(dia: string): void {
    if (!this.seleccionable()) {
      return;
    }
    this.foco.set(dia);
    const problema = this.problemaDe(dia);
    this.rechazo.set(problema ?? '');
    if (problema) {
      return;
    }
    const entrada = this.entrada();
    if (this.unDia()) {
      this.cambio.emit(
        dia === entrada
          ? { entrada: '', salida: '' }
          : { entrada: dia, salida: sumarDias(dia, 1) },
      );
    } else if (!this.eligiendoSalida() || dia < entrada) {
      this.cambio.emit({ entrada: dia, salida: '' });
    } else {
      // Pulsar otra vez la entrada la quita.
      this.cambio.emit(dia === entrada ? { entrada: '', salida: '' } : { entrada, salida: dia });
    }
  }

  protected borrar(): void {
    this.rechazo.set('');
    this.cambio.emit({ entrada: '', salida: '' });
    // El botón desaparece al borrar: sin esto el foco se pierde al inicio de la página.
    this.enfocar(this.diaConTab());
  }

  protected mover(evento: KeyboardEvent, dia: string): void {
    const destino = this.destinoDe(evento.key, dia);
    if (!destino) {
      return;
    }
    evento.preventDefault();
    const acotado =
      destino < this.hoy ? this.hoy : destino > this.ultimoDia ? this.ultimoDia : destino;
    this.foco.set(acotado);
    this.mostrar(acotado);
    this.enfocar(acotado);
  }

  private destinoDe(tecla: string, dia: string): string | null {
    switch (tecla) {
      case 'ArrowLeft':
        return sumarDias(dia, -1);
      case 'ArrowRight':
        return sumarDias(dia, 1);
      case 'ArrowUp':
        return sumarDias(dia, -7);
      case 'ArrowDown':
        return sumarDias(dia, 7);
      case 'Home':
        return sumarDias(dia, -diaSemana(dia));
      case 'End':
        return sumarDias(dia, 6 - diaSemana(dia));
      case 'PageUp':
        return this.mismoDiaEn(dia, -1);
      case 'PageDown':
        return this.mismoDiaEn(dia, 1);
      default:
        return null;
    }
  }

  /** El 31 pasa al último día del mes cuando el otro es más corto. */
  private mismoDiaEn(dia: string, meses: number): string {
    const mes = sumarMeses(dia.slice(0, 7), meses);
    const ultimo = sumarDias(`${sumarMeses(mes, 1)}-01`, -1);
    const buscado = `${mes}-${dia.slice(8)}`;
    return buscado > ultimo ? ultimo : buscado;
  }

  private mostrar(dia: string): void {
    const mes = dia.slice(0, 7);
    const visibles = this.mesesVisibles();
    if (mes < visibles[0]) {
      this.mes.set(mes);
    } else if (mes > visibles[visibles.length - 1]) {
      this.mes.set(sumarMeses(mes, 1 - visibles.length));
    }
  }

  private enfocar(dia: string): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(`[data-dia="${dia}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  private eligiendoSalida(): boolean {
    return !this.unDia() && !!this.entrada() && !this.salida();
  }

  private problemaDe(dia: string): string | null {
    const entrada = this.entrada();
    if (!this.eligiendoSalida() || dia < entrada) {
      return problemaDeEntrada(dia, this.hoy, this.ocupados());
    }
    return dia === entrada ? null : problemaDeSalida(dia, entrada, this.ocupados(), this.tipo());
  }

  private pintar(iso: string): Dia {
    const entrada = this.entrada();
    // En una experiencia la salida (el día siguiente) es un detalle interno: no se pinta.
    const salida = this.unDia() ? '' : this.salida();
    const textos = this.textos();
    const ocupado = nocheOcupada(iso, this.ocupados());
    const estado = iso < this.hoy ? 'pasado' : ocupado ? 'ocupado' : 'libre';
    const elegible = this.seleccionable() && !this.problemaDe(iso);

    let detalle: string = estado;
    if (iso === entrada) {
      detalle = `tu ${textos.entrada}`;
    } else if (iso === salida) {
      detalle = `tu ${textos.salida}`;
    } else if (salida && iso > entrada && iso < salida) {
      detalle = textos.dentro;
    } else if (estado === 'ocupado' && elegible) {
      detalle = `ocupado, pero sirve como día de ${textos.salida}`;
    } else if (estado === 'libre' && !elegible && this.seleccionable()) {
      detalle = 'no disponible';
    }

    return {
      iso,
      numero: Number(iso.slice(8)),
      estado,
      elegible,
      punta: !!iso && (iso === entrada || iso === salida),
      enEstadia: !!salida && iso > entrada && iso < salida,
      etiqueta: `${DIAS_SEMANA[diaSemana(iso)]} ${fechaLarga(iso)}, ${detalle}`,
    };
  }
}
