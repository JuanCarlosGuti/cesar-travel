import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { Location } from '@angular/common';
import { ApiService } from '../../nucleo/api';
import { SesionService } from '../../nucleo/sesion';
import { Ocupante, PropiedadDetalle, RangoOcupado, Resena } from '../../nucleo/modelos';
import { BarraReservaComponent } from '../../comun/barra-reserva/barra-reserva';
import { CompletaViajeComponent } from '../../comun/completa-viaje/completa-viaje';
import { QuienOfreceComponent } from '../../comun/quien-ofrece/quien-ofrece';
import { OFERTAS, cuantos, datosDe } from '../../nucleo/ofertas';
import { CalendarioComponent, Estadia } from '../../comun/calendario/calendario';
import { problemaDeEstadia } from '../../comun/calendario/reglas';
import { EstrellasComponent } from '../../comun/estrellas/estrellas';
import { AnaliticaService } from '../../nucleo/analitica';
import { diasEntre, esFecha, fechaCorta, fechaLarga, hoyEnColombia, sumarDias } from '../../nucleo/fechas';
import { enteroPositivo } from '../../nucleo/filtros';
import { FotoPipe } from '../../nucleo/foto';
import { MARCA } from '../../nucleo/titulo';
import { PesosPipe } from '../../nucleo/precio';
import { direccionSinMunicipio } from '../../nucleo/ubicacion';

@Component({
  selector: 'app-detalle',
  standalone: true,
  imports: [
    RouterLink,
    BarraReservaComponent,
    CalendarioComponent,
    CompletaViajeComponent,
    QuienOfreceComponent,
    EstrellasComponent,
    FotoPipe,
    PesosPipe,
  ],
  templateUrl: './detalle.html',
  styleUrl: './detalle.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetalleComponent {
  private readonly api = inject(ApiService);
  private readonly analitica = inject(AnaliticaService);
  private readonly titulo = inject(Title);
  private readonly sesion = inject(SesionService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ubicacion = inject(Location);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  readonly propiedad = signal<PropiedadDetalle | null>(null);
  readonly ocupados = signal<RangoOcupado[]>([]);
  readonly resenas = signal<Resena[]>([]);
  readonly promedio = signal(0);
  readonly cantidadResenas = signal(0);
  readonly ocupantes = signal<Ocupante[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

  /** Fechas elegidas en el calendario (o traídas de la búsqueda); pasan a la reserva. */
  readonly entrada = signal('');
  readonly salida = signal('');
  readonly noches = computed(() =>
    this.entrada() && this.salida() ? diasEntre(this.entrada(), this.salida()) : 0,
  );

  protected readonly textos = computed(() => OFERTAS[this.propiedad()?.tipo ?? 'ALOJAMIENTO']);
  protected readonly datos = computed(() => {
    const p = this.propiedad();
    return p ? datosDe(p) : [];
  });

  /** Con fechas elegidas, el total; en una experiencia el precio es por persona. */
  protected readonly precio = computed(() => {
    const p = this.propiedad();
    const n = this.noches();
    if (!p?.precioPorNoche || p.tipo === 'EXPERIENCIA' || !n) {
      return { valor: p?.precioPorNoche ?? null, detalle: this.textos().por };
    }
    return {
      valor: p.precioPorNoche * n,
      detalle: `por ${cuantos(n, this.textos().unidad)}`,
    };
  });

  /** Fechas y personas para lo que se reserve además de esto. */
  protected readonly viaje = computed(() => ({
    entrada: this.entrada() || null,
    salida: this.salida() || null,
    personas: enteroPositivo(this.ruta.snapshot.queryParamMap.get('personas')),
  }));

  /** Las fechas de la URL se revisan cuando ya se sabe qué es y qué días están tomados. */
  private disponibilidadLista = false;

  readonly copiado = signal(false);
  readonly abriendoChat = signal(false);

  /** Cuadro del primer mensaje al anfitrión, cuando todavía no hay conversación. */
  readonly redactando = signal(false);
  readonly primerMensaje = signal('');
  readonly enviandoMensaje = signal(false);
  readonly errorMensaje = signal<string | null>(null);

  /** El mapa no recibe la rueda ni el dedo hasta que se hace clic en él. */
  readonly mapaActivo = signal(false);

  /** Índice de la imagen abierta en el visor; `null` = visor cerrado. */
  readonly visor = signal<number | null>(null);

  readonly autenticado = this.sesion.autenticado;

  readonly esDuenio = computed(() => {
    const p = this.propiedad();
    const u = this.sesion.usuario();
    return !!p && !!u && u.id === p.duenioId;
  });

  readonly imagenPrincipal = computed(() => this.propiedad()?.imagenes?.[0] ?? null);

  /** El municipio ya va al lado: "Centro, Valledupar" se muestra como "Centro". */
  readonly direccion = computed(() => {
    const p = this.propiedad();
    return p ? direccionSinMunicipio(p.direccion, p.municipio.nombre) : '';
  });
  readonly imagenesSecundarias = computed(() => this.propiedad()?.imagenes?.slice(1, 5) ?? []);
  readonly imagenes = computed(() => this.propiedad()?.imagenes ?? []);

  readonly tienePoliticas = computed(() => {
    const p = this.propiedad();
    return !!p && !!(p.normas || p.saludYSeguridad || p.politicaCancelacion);
  });

  /** El iframe de OSM necesita una URL saneada: Angular bloquea `[src]` crudo. */
  readonly mapaUrl = computed<SafeResourceUrl | null>(() => {
    const m = this.propiedad()?.municipio;
    if (!m || m.latitud == null || m.longitud == null) {
      return null;
    }
    const { latitud: lat, longitud: lon } = m;
    const bbox = `${lon - 0.05},${lat - 0.04},${lon + 0.05},${lat + 0.04}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`,
    );
  });

  readonly mapaEnlace = computed(() => {
    const m = this.propiedad()?.municipio;
    if (!m || m.latitud == null || m.longitud == null) {
      return null;
    }
    return `https://www.openstreetmap.org/?mlat=${m.latitud}&mlon=${m.longitud}#map=12/${m.latitud}/${m.longitud}`;
  });

  constructor() {
    this.ruta.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = Number(params.get('id'));
      if (Number.isFinite(id) && id > 0) {
        this.cargar(id);
      } else {
        this.cargando.set(false);
        this.error.set('Lo que buscas no existe.');
      }
    });
  }

  private cargar(id: number): void {
    this.cargando.set(true);
    this.error.set(null);
    this.ocupantes.set([]);
    this.propiedad.set(null);
    this.disponibilidadLista = false;

    this.api
      .propiedad(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.propiedad.set(p);
          this.titulo.setTitle(`${p.titulo} · ${MARCA}`);
          this.analitica.evento('ver_ficha', {
            tipo: this.textos().plural,
            categoria: p.categoria.titulo,
            municipio: p.municipio.nombre,
          });
          this.cargando.set(false);
          this.tomarFechasDeLaUrl();
          this.cargarOcupantesSiEsDuenio(p);
        },
        error: () => {
          this.cargando.set(false);
          this.error.set('No pudimos cargar esta página. Intenta de nuevo en un momento.');
        },
      });

    this.api
      .disponibilidad(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.ocupados.set(r);
          this.disponibilidadLista = true;
          this.tomarFechasDeLaUrl();
        },
        error: () => this.ocupados.set([]),
      });

    this.api
      .resenasDe(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (r) => this.resenas.set(r), error: () => this.resenas.set([]) });

    this.api
      .resumenResenas([id])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([resumen]) => {
          this.promedio.set(resumen?.promedio ?? 0);
          this.cantidadResenas.set(resumen?.cantidad ?? 0);
        },
        error: () => {
          this.promedio.set(0);
          this.cantidadResenas.set(0);
        },
      });
  }

  /** Las de la búsqueda, si sirven aquí: un enlace viejo puede traer fechas ya tomadas. */
  private tomarFechasDeLaUrl(): void {
    const p = this.propiedad();
    if (!p || !this.disponibilidadLista) {
      return;
    }
    const parametros = this.ruta.snapshot.queryParamMap;
    const entrada = parametros.get('entrada');
    // De un viaje de varios días, una experiencia toma el primero.
    const salida =
      p.tipo === 'EXPERIENCIA' && esFecha(entrada)
        ? sumarDias(entrada, 1)
        : parametros.get('salida');
    const sirven =
      esFecha(entrada) &&
      esFecha(salida) &&
      !problemaDeEstadia(entrada, salida, hoyEnColombia(), this.ocupados(), p.tipo);
    this.elegirFechas(sirven ? { entrada, salida } : { entrada: '', salida: '' });
  }

  /** Los ocupantes son privados: si la API responde 403 la sección simplemente no aparece. */
  private cargarOcupantesSiEsDuenio(p: PropiedadDetalle): void {
    const u = this.sesion.usuario();
    if (!u || u.id !== p.duenioId) {
      return;
    }
    this.api
      .ocupantesDe(p.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (o) => this.ocupantes.set(o), error: () => this.ocupantes.set([]) });
  }

  // Acciones ---------------------------------------------------------------

  volver(): void {
    this.ubicacion.back();
  }

  compartir(): void {
    const url = window.location.href;
    const titulo = this.propiedad()?.titulo ?? MARCA;

    if (navigator.share) {
      navigator.share({ title: titulo, url }).catch(() => {
        /* el usuario canceló el diálogo: no es un error */
      });
      return;
    }

    navigator.clipboard?.writeText(url).then(() => {
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2000);
    });
  }

  /**
   * Si ya hay conversación con el anfitrión, lleva a ella. Si no, abre aquí mismo el
   * cuadro del primer mensaje: la conversación se crea al enviarlo, no antes, para no
   * dejar hilos vacíos en la bandeja del anfitrión.
   */
  escribirAlDuenio(): void {
    const p = this.propiedad();
    if (!p || this.abriendoChat()) {
      return;
    }
    this.abriendoChat.set(true);
    this.api
      .chatDePropiedad(p.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conversacion) => {
          this.abriendoChat.set(false);
          if (conversacion) {
            this.router.navigate(['/mensajes', conversacion.id]);
          } else {
            this.redactando.set(true);
          }
        },
        error: () => this.abriendoChat.set(false),
      });
  }

  enviarPrimerMensaje(): void {
    const p = this.propiedad();
    const cuerpo = this.primerMensaje().trim();
    if (!p || !cuerpo || this.enviandoMensaje()) {
      return;
    }
    this.enviandoMensaje.set(true);
    this.errorMensaje.set(null);
    this.api
      .iniciarChat(p.id, cuerpo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (conversacion) => this.router.navigate(['/mensajes', conversacion.id]),
        error: () => {
          this.enviandoMensaje.set(false);
          this.errorMensaje.set('No pudimos enviar el mensaje. Intenta de nuevo.');
        },
      });
  }

  cancelarMensaje(): void {
    this.redactando.set(false);
    this.primerMensaje.set('');
    this.errorMensaje.set(null);
  }

  elegirFechas({ entrada, salida }: Estadia): void {
    this.entrada.set(entrada);
    this.salida.set(salida);
  }

  reservar(): void {
    const p = this.propiedad();
    if (p) {
      this.router.navigate(['/propiedades', p.id, 'reservar'], {
        queryParams: this.viaje(),
      });
    }
  }

  // Visor de imágenes ------------------------------------------------------

  abrirVisor(indice: number): void {
    this.visor.set(indice);
  }

  cerrarVisor(): void {
    this.visor.set(null);
  }

  anterior(evento?: Event): void {
    evento?.stopPropagation();
    const i = this.visor();
    if (i === null) {
      return;
    }
    const total = this.imagenes().length;
    this.visor.set((i - 1 + total) % total);
  }

  siguiente(evento?: Event): void {
    evento?.stopPropagation();
    const i = this.visor();
    if (i === null) {
      return;
    }
    this.visor.set((i + 1) % this.imagenes().length);
  }

  /** Cierra solo si el clic cayó en el fondo oscuro, no en la foto ni en los botones. */
  cerrarSiEsElFondo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) {
      this.cerrarVisor();
    }
  }

  @HostListener('document:keydown', ['$event'])
  manejarTecla(evento: KeyboardEvent): void {
    if (this.visor() === null) {
      return;
    }
    if (evento.key === 'Escape') {
      this.cerrarVisor();
    } else if (evento.key === 'ArrowLeft') {
      this.anterior();
    } else if (evento.key === 'ArrowRight') {
      this.siguiente();
    }
  }

  // Formato ----------------------------------------------------------------

  protected readonly fecha = fechaLarga;
  protected readonly fechaCorta = fechaCorta;

  promedioTexto(): string {
    return this.promedio().toFixed(1).replace('.', ',');
  }
}
