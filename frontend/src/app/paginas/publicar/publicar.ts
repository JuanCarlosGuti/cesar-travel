import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { ApiService } from '../../nucleo/api';
import {
  Caracteristica,
  Categoria,
  Departamento,
  Imagen,
  Municipio,
  PropiedadDetalle,
} from '../../nucleo/modelos';

/** Archivo elegido en el input + su URL de vista previa (hay que revocarla al soltarlo). */
interface ArchivoElegido {
  archivo: File;
  previa: string;
}

const TIPOS_ACEPTADOS = ['image/jpeg', 'image/png', 'image/webp'];
// Los mismos límites que aplica el backend (propiedades.controller.ts): se validan
// aquí también para avisar en español antes de subir nada.
const TAMANIO_MAXIMO_BYTES = 8 * 1024 * 1024;
const MAX_ARCHIVOS_POR_ENVIO = 10;

/** El backend (NestJS) devuelve `message` como string o como array de strings. */
function mensajeDeError(respuesta: HttpErrorResponse): string {
  const mensaje = respuesta?.error?.message;
  if (Array.isArray(mensaje)) {
    return mensaje.join('. ');
  }
  if (typeof mensaje === 'string' && mensaje.trim() !== '') {
    return mensaje;
  }
  if (respuesta?.status === 0) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';
  }
  return 'Ocurrió un error inesperado. Intenta de nuevo.';
}

/** Al menos un servicio tildado (el backend rechaza el array vacío). */
function alMenosUna(control: AbstractControl): ValidationErrors | null {
  const valor = control.value as number[] | null;
  return Array.isArray(valor) && valor.length > 0 ? null : { alMenosUna: true };
}

/** Sin tildes ni mayúsculas: la propiedad trae el departamento como texto plano. */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

@Component({
  selector: 'app-publicar',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './publicar.html',
  styleUrl: './publicar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicarComponent {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly categorias = signal<Categoria[]>([]);
  protected readonly caracteristicas = signal<Caracteristica[]>([]);

  /** Ubicación en cascada: el municipio solo se elige dentro de un departamento. */
  protected readonly departamentos = signal<Departamento[]>([]);
  protected readonly departamentoId = signal<number | null>(null);
  protected readonly municipios = signal<Municipio[]>([]);
  protected readonly cargandoMunicipios = signal(false);

  /** Id de la propiedad en edición; null mientras se está creando una nueva. */
  protected readonly propiedadId = signal<number | null>(null);
  protected readonly imagenesExistentes = signal<Imagen[]>([]);
  protected readonly nuevosArchivos = signal<ArchivoElegido[]>([]);

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly eliminandoImagen = signal<number | null>(null);

  protected readonly edicion = computed(() => this.propiedadId() !== null);

  /** Texto de la opción vacía del select de municipio, según en qué paso esté. */
  protected readonly avisoMunicipio = computed(() => {
    if (this.departamentoId() === null) {
      return 'Elige primero un departamento';
    }
    return this.cargandoMunicipios() ? 'Cargando municipios…' : 'Elige un municipio';
  });

  protected readonly formulario = this.fb.group({
    titulo: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(120)]),
    categoriaId: this.fb.control<number | null>(null, [Validators.required]),
    habitaciones: this.fb.nonNullable.control(1, [Validators.required, Validators.min(1)]),
    banos: this.fb.nonNullable.control(1, [Validators.required, Validators.min(1)]),
    // Los mismos límites que valida el backend (propiedad.dto.ts).
    capacidad: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(50),
      Validators.pattern(/^\d+$/),
    ]),
    precioPorNoche: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(10_000),
      Validators.max(10_000_000),
      Validators.pattern(/^\d+$/),
    ]),
    direccion: this.fb.nonNullable.control('', [Validators.required]),
    municipioId: this.fb.control<number | null>(null, [Validators.required]),
    descripcion: this.fb.nonNullable.control('', [Validators.required]),
    caracteristicaIds: this.fb.nonNullable.control<number[]>([], [alMenosUna]),
    normas: this.fb.nonNullable.control(''),
    saludYSeguridad: this.fb.nonNullable.control(''),
    politicaCancelacion: this.fb.nonNullable.control(''),
  });

  constructor() {
    // Las vistas previas son object URLs: si no se revocan, quedan reteniendo memoria.
    this.destroyRef.onDestroy(() => {
      this.nuevosArchivos().forEach((item) => URL.revokeObjectURL(item.previa));
    });

    this.cargar();
  }

  private cargar(): void {
    const parametro = this.ruta.snapshot.paramMap.get('id');
    const id = parametro ? Number(parametro) : null;

    forkJoin({
      categorias: this.api.categorias(),
      departamentos: this.api.departamentos(),
      caracteristicas: this.api.caracteristicas(),
    })
      .pipe(
        switchMap((catalogos) =>
          forkJoin({
            catalogos: of(catalogos),
            propiedad: id ? this.api.propiedad(id) : of(null),
          }),
        ),
        // En edición hay que resolver el departamento y traer sus municipios ANTES de
        // mostrar el formulario: si el <option> todavía no existe, el select queda vacío.
        switchMap(({ catalogos, propiedad }) => {
          this.categorias.set(catalogos.categorias);
          this.departamentos.set(catalogos.departamentos);
          this.caracteristicas.set(catalogos.caracteristicas);

          if (!propiedad) {
            return of(null);
          }

          this.propiedadId.set(propiedad.id);
          this.precargar(propiedad);

          const departamentoId = this.departamentoDe(propiedad, catalogos.departamentos);
          if (departamentoId === null) {
            return of(propiedad);
          }

          this.departamentoId.set(departamentoId);
          return this.pedirMunicipios(departamentoId).pipe(
            tap(() =>
              this.formulario.controls.municipioId.setValue(propiedad.municipio?.id ?? null),
            ),
            map(() => propiedad),
          );
        }),
      )
      .subscribe({
        next: () => this.cargando.set(false),
        error: (respuesta: HttpErrorResponse) => {
          this.error.set(mensajeDeError(respuesta));
          this.cargando.set(false);
        },
      });
  }

  /**
   * La propiedad trae el departamento solo como nombre (`municipio.departamento`), así que
   * se resuelve contra el catálogo; si algún día viniera el id, se usa directamente.
   */
  private departamentoDe(
    propiedad: PropiedadDetalle,
    departamentos: Departamento[],
  ): number | null {
    const municipio = propiedad.municipio;
    if (!municipio) {
      return null;
    }
    if (municipio.departamentoId) {
      return municipio.departamentoId;
    }
    const buscado = normalizar(municipio.departamento ?? '');
    return departamentos.find((item) => normalizar(item.nombre) === buscado)?.id ?? null;
  }

  /** Trae las ubicaciones de un departamento; un fallo deja la lista vacía, no rompe la página. */
  private pedirMunicipios(departamentoId: number) {
    this.cargandoMunicipios.set(true);
    return this.api.municipios({ departamentoId }).pipe(
      tap((lista) => {
        this.municipios.set(lista);
        this.cargandoMunicipios.set(false);
      }),
      catchError(() => {
        this.municipios.set([]);
        this.cargandoMunicipios.set(false);
        return of<Municipio[]>([]);
      }),
    );
  }

  /** Cambiar de departamento invalida el municipio elegido: hay que volver a elegirlo. */
  protected elegirDepartamento(valor: string): void {
    const id = valor ? Number(valor) : null;
    this.departamentoId.set(id);
    this.municipios.set([]);
    this.formulario.controls.municipioId.setValue(null);

    if (id === null) {
      return;
    }
    this.pedirMunicipios(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  /** Los corregimientos turísticos se marcan para que no se lean como municipios oficiales. */
  protected etiquetaMunicipio(municipio: Municipio): string {
    return municipio.tipo === 'Destino'
      ? `${municipio.nombre} (destino turístico)`
      : municipio.nombre;
  }

  private precargar(propiedad: PropiedadDetalle): void {
    this.formulario.patchValue({
      titulo: propiedad.titulo,
      categoriaId: propiedad.categoria?.id ?? null,
      habitaciones: propiedad.habitaciones,
      banos: propiedad.banos,
      precioPorNoche: propiedad.precioPorNoche,
      capacidad: propiedad.capacidad,
      direccion: propiedad.direccion,
      // `municipioId` no va acá: se asigna recién cuando llega la lista del departamento.
      descripcion: propiedad.descripcion,
      caracteristicaIds: (propiedad.caracteristicas ?? []).map((item) => item.id),
      normas: propiedad.normas ?? '',
      saludYSeguridad: propiedad.saludYSeguridad ?? '',
      politicaCancelacion: propiedad.politicaCancelacion ?? '',
    });
    this.imagenesExistentes.set(propiedad.imagenes ?? []);
  }

  // Características ----------------------------------------------------------

  protected tildada(id: number): boolean {
    return this.formulario.controls.caracteristicaIds.value.includes(id);
  }

  protected alternar(id: number): void {
    const control = this.formulario.controls.caracteristicaIds;
    const actuales = control.value;
    control.setValue(
      actuales.includes(id) ? actuales.filter((item) => item !== id) : [...actuales, id],
    );
    control.markAsTouched();
  }

  // Imágenes -----------------------------------------------------------------

  protected elegirArchivos(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const validos = Array.from(input.files ?? []).filter((archivo) =>
      TIPOS_ACEPTADOS.includes(archivo.type),
    );
    const livianos = validos.filter((archivo) => archivo.size <= TAMANIO_MAXIMO_BYTES);
    const cupo = MAX_ARCHIVOS_POR_ENVIO - this.nuevosArchivos().length;
    const elegidos = livianos.slice(0, Math.max(cupo, 0));

    const avisos: string[] = [];
    if (livianos.length < validos.length) {
      avisos.push('Las fotos de más de 8 MB no se agregaron.');
    }
    if (elegidos.length < livianos.length) {
      avisos.push(`Puedes subir hasta ${MAX_ARCHIVOS_POR_ENVIO} fotos a la vez.`);
    }
    this.error.set(avisos.length ? avisos.join(' ') : null);

    this.nuevosArchivos.update((lista) => [
      ...lista,
      ...elegidos.map((archivo) => ({ archivo, previa: URL.createObjectURL(archivo) })),
    ]);

    // Se limpia el input para poder volver a elegir el mismo archivo si se quitó.
    input.value = '';
  }

  protected quitarArchivo(indice: number): void {
    const item = this.nuevosArchivos()[indice];
    if (item) {
      URL.revokeObjectURL(item.previa);
    }
    this.nuevosArchivos.update((lista) => lista.filter((_, i) => i !== indice));
  }

  protected eliminarImagen(imagen: Imagen): void {
    const id = this.propiedadId();
    if (id === null) {
      return;
    }

    this.eliminandoImagen.set(imagen.id);
    this.api.eliminarImagen(id, imagen.id).subscribe({
      next: () => {
        this.eliminandoImagen.set(null);
        this.imagenesExistentes.update((lista) =>
          lista.filter((item) => item.id !== imagen.id),
        );
      },
      error: (respuesta: HttpErrorResponse) => {
        this.eliminandoImagen.set(null);
        this.error.set(mensajeDeError(respuesta));
      },
    });
  }

  // Guardado -----------------------------------------------------------------

  /** Lleva la vista al primer error y el foco a su campo (o al primero de su grupo). */
  private irAlPrimerError(): void {
    const error = this.host.nativeElement.querySelector('.error-campo');
    if (!error) {
      return;
    }
    error
      .closest('label, fieldset')
      ?.querySelector<HTMLElement>('input, select, textarea')
      ?.focus({ preventScroll: true });
    error.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  protected guardar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      this.error.set('Revisa los campos marcados antes de guardar.');
      // Los mensajes aparecen en el próximo render; sin esto, uno como "Elige al menos
      // un servicio" quedaba fuera de la vista y el botón parecía no hacer nada.
      afterNextRender(() => this.irAlPrimerError(), { injector: this.injector });
      return;
    }

    const valores = this.formulario.getRawValue();
    // Solo los campos que el backend conoce: rechaza cualquier propiedad extra.
    const cuerpo = {
      titulo: valores.titulo.trim(),
      descripcion: valores.descripcion.trim(),
      direccion: valores.direccion.trim(),
      habitaciones: Number(valores.habitaciones),
      banos: Number(valores.banos),
      precioPorNoche: Number(valores.precioPorNoche),
      capacidad: Number(valores.capacidad),
      categoriaId: Number(valores.categoriaId),
      municipioId: Number(valores.municipioId),
      caracteristicaIds: valores.caracteristicaIds,
      normas: valores.normas.trim() || undefined,
      saludYSeguridad: valores.saludYSeguridad.trim() || undefined,
      politicaCancelacion: valores.politicaCancelacion.trim() || undefined,
    };

    this.guardando.set(true);
    this.error.set(null);
    this.aviso.set(null);

    const id = this.propiedadId();
    const peticion = id
      ? this.api.actualizarPropiedad(id, cuerpo)
      : this.api.crearPropiedad(cuerpo);

    peticion.subscribe({
      next: (guardada) => this.subirPendientes(guardada),
      error: (respuesta: HttpErrorResponse) => {
        this.guardando.set(false);
        this.error.set(mensajeDeError(respuesta));
      },
    });
  }

  /**
   * La propiedad ya quedó guardada: si la subida de imágenes falla no se pierde el
   * trabajo, se avisa y se deja el formulario en modo edición para reintentar.
   */
  private subirPendientes(guardada: PropiedadDetalle): void {
    const archivos = this.nuevosArchivos().map((item) => item.archivo);

    if (archivos.length === 0) {
      this.guardando.set(false);
      this.router.navigateByUrl('/mis-propiedades');
      return;
    }

    this.api.subirImagenes(guardada.id, archivos).subscribe({
      next: () => {
        this.guardando.set(false);
        this.nuevosArchivos().forEach((item) => URL.revokeObjectURL(item.previa));
        this.nuevosArchivos.set([]);
        this.router.navigateByUrl('/mis-propiedades');
      },
      error: (respuesta: HttpErrorResponse) => {
        this.guardando.set(false);
        this.propiedadId.set(guardada.id);
        this.imagenesExistentes.set(guardada.imagenes ?? []);
        this.aviso.set(
          `La propiedad se guardó correctamente, pero no pudimos subir las imágenes (${mensajeDeError(
            respuesta,
          )}). Puedes reintentar desde aquí sin volver a cargar los datos.`,
        );
      },
    });
  }
}
