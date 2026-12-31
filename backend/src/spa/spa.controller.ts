import { Controller, Get, NotFoundException, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request, Response } from 'express';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { IsNull, Repository } from 'typeorm';
import { aDetalle, imagenesOrdenadas } from '../propiedades/dto/propiedad.dto';
import { Propiedad } from '../propiedades/entidades/propiedad.entity';

/** El build de Angular (`npm run build` lo deja en backend/public). */
export const CARPETA_PUBLICA = join(__dirname, '..', '..', 'public');

const MARCA = 'Del Valle al Mar';

/** Vista previa de la portada y las páginas sin foto propia (frontend/public, 1200×630). */
const IMAGEN_PORTADA = '/compartir.jpg';

/*
 * La foto de la portada la pone Angular, así que el navegador no la descubre hasta haber
 * bajado y ejecutado el JavaScript. Anunciarla en el HTML la trae en paralelo. Los nombres
 * y el corte de ancho son los de inicio.html.
 */
const PRECARGA_PORTADA = [
  '<link rel="preload" as="image" type="image/webp" href="/portada/costa-800.webp" media="(max-width: 47.8125rem)" fetchpriority="high">',
  '<link rel="preload" as="image" type="image/webp" href="/portada/costa-1600.webp" media="(min-width: 47.8126rem)" fetchpriority="high">',
];

/*
 * Rutas que existen en la SPA (frontend/src/app/app.routes.ts; si se agrega una allá,
 * va también aquí). Cualquier otra responde 404 de verdad: antes todo respondía 200 con
 * la home, y para Google eso son miles de páginas duplicadas ("soft 404").
 */
const RUTAS_SPA = [
  /^\/$/,
  /^\/buscar$/,
  /^\/login$/,
  /^\/registro$/,
  /^\/propiedades\/\d+\/reservar$/,
  /^\/mis-reservas$/,
  /^\/mis-propiedades$/,
  /^\/publicar(\/\d+)?$/,
  /^\/mensajes(\/\d+)?$/,
  /^\/admin$/,
  /^\/mi-cuenta$/,
  /^\/legales\/(politica-de-datos|terminos)$/,
];
const RUTA_ANFITRION = /^\/anfitriones\/(\d+)$/;

/** Los tres catálogos: cada uno con su título y descripción para buscadores. */
const CATALOGOS: Record<string, { titulo: string; descripcion: string }> = {
  '/alojamientos': {
    titulo: `Alojamientos en el Cesar y La Guajira · ${MARCA}`,
    descripcion:
      'Fincas, cabañas, casas y apartamentos en Valledupar, Palomino, el Cabo de la Vela y la Sierra Nevada.',
  },
  '/vehiculos': {
    titulo: `Vehículos para recorrer el Cesar y La Guajira · ${MARCA}`,
    descripcion:
      'Camionetas 4x4, carros, vans para grupos, motos y bicicletas, con o sin conductor.',
  },
  '/experiencias': {
    titulo: `Experiencias con gente de la región · ${MARCA}`,
    descripcion:
      'Parranda vallenata, flamencos en Camarones, kitesurf en el Cabo, café de la Sierra y tejido wayuu, con quien lo vive.',
  },
};

const RUTA_DETALLE = /^\/propiedades\/(\d+)$/;

interface Metadatos {
  /** Sin título se conserva el de index.html (la home). */
  titulo?: string;
  descripcion?: string;
  imagen?: string | null;
  datosEstructurados?: Record<string, unknown>;
  /** Etiquetas <link> propias de la página. */
  precarga?: string[];
  /** Para los 404: que los buscadores no la indexen, y sin canonical. */
  noindex?: boolean;
}

/** Sin esto, el HTML de un 404 salía con el título de la home (el navegador lo cambiaba
 * después, pero buscadores y vistas previas leen el del servidor). */
const NO_ENCONTRADA: Metadatos = {
  titulo: `Página no encontrada · ${MARCA}`,
  noindex: true,
};

/**
 * Sirve la SPA desde el servidor en vez de ServeStaticModule, que devolvía index.html
 * con 200 para cualquier ruta. Hacerlo aquí permite tres cosas que una SPA sola no puede:
 * responder 404 cuando la ruta no existe, dar robots.txt y sitemap.xml reales, y poner
 * título, descripción e imagen de cada alojamiento en el HTML inicial. Esto último es lo
 * que leen WhatsApp, Facebook y compañía al armar la vista previa de un enlace, porque
 * no ejecutan JavaScript: sin esto, toda ficha compartida se veía igual que la home.
 *
 * Los archivos estáticos (JS, CSS, íconos) los sirve `useStaticAssets` en main.ts antes
 * de llegar aquí. Este módulo tiene que importarse el último en AppModule: su ruta
 * comodín se registra después de las de la API y no les hace sombra.
 */
@ApiExcludeController()
@Controller()
export class SpaController {
  private plantilla: string | null = null;

  constructor(
    @InjectRepository(Propiedad)
    private readonly propiedades: Repository<Propiedad>,
  ) {}

  @Get('robots.txt')
  robots(@Req() req: Request, @Res() res: Response): void {
    const origen = origenDe(req);
    res.type('text/plain').send(
      [
        'User-agent: *',
        // Las fotos subidas se sirven desde /api: sin esta excepción, las vistas previas
        // y Google Imágenes no podrían leerlas.
        'Allow: /api/imagenes/',
        'Disallow: /api/',
        'Disallow: /login',
        'Disallow: /registro',
        'Disallow: /mis-reservas',
        'Disallow: /mis-propiedades',
        'Disallow: /publicar',
        'Disallow: /mensajes',
        'Disallow: /admin',
        'Disallow: /mi-cuenta',
        '',
        `Sitemap: ${origen}/sitemap.xml`,
        '',
      ].join('\n'),
    );
  }

  @Get('sitemap.xml')
  async sitemap(@Req() req: Request, @Res() res: Response): Promise<void> {
    const origen = origenDe(req);
    const propiedades = await this.propiedades.find({
      select: { id: true },
      // Las de cuentas de prueba no son públicas (ver DemoService).
      where: { duenio: { pruebaVence: IsNull() } },
      order: { id: 'ASC' },
    });
    const urls = [
      '/',
      ...Object.keys(CATALOGOS),
      '/legales/politica-de-datos',
      '/legales/terminos',
      ...propiedades.map((p) => `/propiedades/${p.id}`),
    ];
    res
      .type('application/xml')
      .send(
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          urls
            .map((ruta) => `  <url><loc>${escapar(origen + ruta)}</loc></url>`)
            .join('\n') +
          '\n</urlset>\n',
      );
  }

  @Get('{*ruta}')
  async pagina(@Req() req: Request, @Res() res: Response): Promise<void> {
    // Una ruta de la API que ningún controlador atendió es un 404 de API (JSON), no
    // una página.
    if (req.path.startsWith('/api/') || req.path === '/api') {
      throw new NotFoundException(`No existe ${req.method} ${req.path}`);
    }

    const detalle = RUTA_DETALLE.exec(req.path);
    if (detalle) {
      const propiedad = await this.propiedades.findOneBy({
        id: Number(detalle[1]),
      });
      if (propiedad && !propiedad.duenio?.pruebaVence) {
        this.enviar(req, res, 200, {
          titulo: `${propiedad.titulo} · ${MARCA}`,
          descripcion: resumir(propiedad.descripcion),
          imagen:
            imagenesOrdenadas(propiedad)[0]?.url ??
            propiedad.categoria?.imagenUrl ??
            null,
          datosEstructurados: alojamientoEnSchema(propiedad, origenDe(req)),
        });
        return;
      }
      this.enviar(req, res, 404, NO_ENCONTRADA);
      return;
    }

    if (req.path === '/') {
      this.enviar(req, res, 200, {
        datosEstructurados: sitioEnSchema(origenDe(req)),
        precarga: PRECARGA_PORTADA,
      });
      return;
    }
    if (CATALOGOS[req.path]) {
      this.enviar(req, res, 200, CATALOGOS[req.path]);
      return;
    }
    const anfitrion = RUTA_ANFITRION.exec(req.path);
    if (anfitrion) {
      const oferta = await this.propiedades.findOne({
        where: {
          duenio: {
            id: Number(anfitrion[1]),
            pruebaVence: IsNull(),
            bloqueado: false,
          },
        },
      });
      const duenio = oferta?.duenio;
      this.enviar(
        req,
        res,
        duenio ? 200 : 404,
        duenio
          ? {
              titulo: `${duenio.nombreCompleto} · ${MARCA}`,
              descripcion: resumir(
                duenio.presentacion ??
                  `Lo que ofrece ${duenio.nombre} en ${MARCA}.`,
              ),
            }
          : NO_ENCONTRADA,
      );
      return;
    }
    if (RUTAS_SPA.some((ruta) => ruta.test(req.path))) {
      this.enviar(req, res, 200);
    } else {
      this.enviar(req, res, 404, NO_ENCONTRADA);
    }
  }

  private enviar(
    req: Request,
    res: Response,
    estado: number,
    meta?: Metadatos,
  ): void {
    const plantilla = this.leerPlantilla();
    if (!plantilla) {
      res
        .status(503)
        .type('text/plain')
        .send('El frontend no está compilado: `npm run build`.');
      return;
    }
    // index.html no se cachea: es la puerta a los archivos con hash de cada despliegue.
    res.setHeader('Cache-Control', 'no-cache');
    res
      .status(estado)
      .type('html')
      .send(conMetadatos(plantilla, origenDe(req), req.path, meta));
  }

  private leerPlantilla(): string | null {
    if (this.plantilla === null) {
      const archivo = join(CARPETA_PUBLICA, 'index.html');
      if (!existsSync(archivo)) {
        return null;
      }
      this.plantilla = readFileSync(archivo, 'utf8');
    }
    return this.plantilla;
  }
}

/** https://<dominio> — con `trust proxy`, protocolo y host son los del visitante. */
function origenDe(req: Request): string {
  return `${req.protocol}://${req.get('host') ?? req.hostname}`;
}

/*
 * Datos estructurados (schema.org) para buscadores. Sin `aggregateRating` ni `offers`:
 * no hay reseñas reales y el precio es de ejemplo; declararlos sería ofrecer algo que no
 * se vende. La descripción dice
 * que el alojamiento es de demostración, para que nadie lo tome por un anuncio real si
 * un buscador la muestra.
 */
const TIPO_POR_CATEGORIA: Record<string, string> = {
  Apartamentos: 'Apartment',
  Casas: 'House',
  Fincas: 'House',
};

function alojamientoEnSchema(
  propiedad: Propiedad,
  origen: string,
): Record<string, unknown> {
  const p = aDetalle(propiedad);
  const municipio = propiedad.municipio;
  if (p.tipo !== 'ALOJAMIENTO') {
    const esVehiculo = p.tipo === 'VEHICULO';
    return {
      '@context': 'https://schema.org',
      '@type': esVehiculo ? 'Vehicle' : 'TouristTrip',
      name: p.titulo,
      description: `${esVehiculo ? 'Vehículo' : 'Experiencia'} de demostración (no es real). ${resumir(p.descripcion, 300)}`,
      url: `${origen}/propiedades/${p.id}`,
      image: p.imagenes.map((imagen) => absoluta(imagen.url, origen)),
    };
  }
  return {
    '@context': 'https://schema.org',
    '@type': TIPO_POR_CATEGORIA[p.categoria?.titulo ?? ''] ?? 'Accommodation',
    name: p.titulo,
    description: `Alojamiento de demostración (ficticio). ${resumir(p.descripcion, 300)}`,
    url: `${origen}/propiedades/${p.id}`,
    image: p.imagenes.map((imagen) => absoluta(imagen.url, origen)),
    numberOfRooms: p.habitaciones,
    numberOfBathroomsTotal: p.banos,
    ...(p.capacidad
      ? { occupancy: { '@type': 'QuantitativeValue', maxValue: p.capacidad } }
      : {}),
    address: {
      '@type': 'PostalAddress',
      addressLocality: p.municipio.nombre,
      addressRegion: p.municipio.departamento,
      addressCountry: 'CO',
    },
    ...(municipio?.latitud != null && municipio?.longitud != null
      ? {
          geo: {
            '@type': 'GeoCoordinates',
            latitude: municipio.latitud,
            longitude: municipio.longitud,
          },
        }
      : {}),
  };
}

function sitioEnSchema(origen: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: MARCA,
    url: `${origen}/`,
    inLanguage: 'es-CO',
    publisher: {
      '@type': 'Organization',
      name: 'Crear Code Cesar S.A.S.',
      url: 'https://crearcodecesar.com',
    },
  };
}

/**
 * JSON dentro de <script>: un "</script>" en un título cerraría la etiqueta antes de
 * tiempo, así que se escapa "<" (y & por si acaso) como secuencia unicode, que el JSON
 * sigue leyendo igual.
 */
function jsonEnHtml(datos: Record<string, unknown>): string {
  return JSON.stringify(datos)
    .replace(/</g, '\\u003c')
    .replace(/&/g, '\\u0026');
}

/**
 * Analítica con Plausible: sin cookies ni datos personales, así que no necesita aviso de
 * consentimiento. Solo se carga si PLAUSIBLE_DOMINIO está definida (producción, en
 * deploy.yml): en desarrollo no ensucia las estadísticas. Su origen está en la CSP de
 * main.ts.
 */
function scriptAnalitica(): string | null {
  const dominio = process.env.PLAUSIBLE_DOMINIO?.trim();
  return dominio
    ? `<script defer data-domain="${escapar(dominio)}" src="https://plausible.io/js/script.js"></script>`
    : null;
}

function conMetadatos(
  html: string,
  origen: string,
  ruta: string,
  meta?: Metadatos,
): string {
  let salida = html;
  if (meta?.titulo) {
    salida = salida.replace(
      /<title>[\s\S]*?<\/title>/,
      `<title>${escapar(meta.titulo)}</title>`,
    );
    if (meta.descripcion) {
      salida = salida.replace(
        /<meta\s+name="description"[\s\S]*?>/,
        `<meta name="description" content="${escapar(meta.descripcion)}">`,
      );
    }
  }
  const titulo =
    meta?.titulo ??
    /<title>([\s\S]*?)<\/title>/.exec(html)?.[1]?.trim() ??
    MARCA;
  const descripcion =
    meta?.descripcion ??
    /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ??
    '';
  const url = origen + ruta;
  // Un 404 no se comparte: va sin imagen.
  const rutaImagen = meta?.imagen ?? (meta?.noindex ? null : IMAGEN_PORTADA);
  const imagen = rutaImagen ? absoluta(rutaImagen, origen) : null;

  const etiquetas = [
    ...(meta?.precarga ?? []),
    meta?.noindex
      ? `<meta name="robots" content="noindex">`
      : `<link rel="canonical" href="${escapar(url)}">`,
    `<meta property="og:site_name" content="${MARCA}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:locale" content="es_CO">`,
    `<meta property="og:url" content="${escapar(url)}">`,
    `<meta property="og:title" content="${escapar(titulo)}">`,
    `<meta property="og:description" content="${escapar(descripcion)}">`,
    ...(imagen
      ? [
          `<meta property="og:image" content="${escapar(imagen)}">`,
          `<meta name="twitter:card" content="summary_large_image">`,
        ]
      : [`<meta name="twitter:card" content="summary">`]),
    ...(meta?.datosEstructurados
      ? [
          `<script type="application/ld+json">${jsonEnHtml(meta.datosEstructurados)}</script>`,
        ]
      : []),
    ...(scriptAnalitica() ? [scriptAnalitica()!] : []),
  ];
  return salida.replace('</head>', `  ${etiquetas.join('\n  ')}\n</head>`);
}

function absoluta(url: string, origen: string): string {
  return /^https?:\/\//.test(url) ? url : origen + url;
}

/** Las vistas previas muestran unos 150 caracteres: se corta en una palabra completa. */
function resumir(texto: string, largo = 155): string {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (limpio.length <= largo) {
    return limpio;
  }
  return (
    limpio.slice(0, limpio.lastIndexOf(' ', largo)).replace(/[,.;:—-]+$/, '') +
    '…'
  );
}

function escapar(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
