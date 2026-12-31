import type { DetallesOferta, TipoOferta } from '../propiedades/ofertas';
import { pexels } from './datos-demo';

/*
 * Vehículos y experiencias de ejemplo. Llegaron después que los alojamientos (31/12/2026),
 * así que el seed los siembra aparte y una sola vez: ver SeedService.sembrarOfertas.
 * Fotos de Pexels, como el resto del catálogo.
 */
export const CATEGORIAS_OFERTAS: {
  tipo: TipoOferta;
  titulo: string;
  imagenUrl: string;
}[] = [
  { tipo: 'VEHICULO', titulo: 'Camionetas 4x4', imagenUrl: pexels(33576899) },
  { tipo: 'VEHICULO', titulo: 'Carros', imagenUrl: pexels(18990120) },
  { tipo: 'VEHICULO', titulo: 'Vans para grupos', imagenUrl: pexels(13381011) },
  { tipo: 'VEHICULO', titulo: 'Motos', imagenUrl: pexels(9970964) },
  { tipo: 'VEHICULO', titulo: 'Bicicletas', imagenUrl: pexels(17614237) },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Música y tradición',
    imagenUrl: pexels(16656094),
  },
  { tipo: 'EXPERIENCIA', titulo: 'Naturaleza', imagenUrl: pexels(584498) },
  { tipo: 'EXPERIENCIA', titulo: 'Mar y playa', imagenUrl: pexels(15164605) },
  { tipo: 'EXPERIENCIA', titulo: 'Campo y café', imagenUrl: pexels(36040333) },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Arte y oficios',
    imagenUrl: pexels(20660894),
  },
];

export const CARACTERISTICAS_OFERTAS: {
  tipo: TipoOferta;
  nombre: string;
  icono: string;
}[] = [
  { tipo: 'VEHICULO', nombre: 'Aire acondicionado', icono: 'aire' },
  { tipo: 'VEHICULO', nombre: 'Kilometraje libre', icono: 'kilometraje' },
  { tipo: 'VEHICULO', nombre: 'Seguro todo riesgo', icono: 'seguro' },
  { tipo: 'VEHICULO', nombre: 'Entrega a domicilio', icono: 'entrega' },
  { tipo: 'VEHICULO', nombre: 'Silla para niños', icono: 'silla' },
  { tipo: 'VEHICULO', nombre: 'Portaequipajes', icono: 'equipaje' },
  { tipo: 'VEHICULO', nombre: 'Casco incluido', icono: 'casco' },
  { tipo: 'EXPERIENCIA', nombre: 'Comida incluida', icono: 'comida' },
  { tipo: 'EXPERIENCIA', nombre: 'Equipo incluido', icono: 'equipo' },
  { tipo: 'EXPERIENCIA', nombre: 'Apta para niños', icono: 'ninos' },
  { tipo: 'EXPERIENCIA', nombre: 'Grupo privado', icono: 'grupo' },
  { tipo: 'EXPERIENCIA', nombre: 'Poca caminata', icono: 'caminata' },
  { tipo: 'EXPERIENCIA', nombre: 'Fotos del recorrido', icono: 'fotos' },
];

export interface OfertaDemo {
  tipo: TipoOferta;
  titulo: string;
  descripcion: string;
  direccion: string;
  /** Por día (vehículo) o por persona (experiencia); de ejemplo. */
  precio: number;
  /** Puestos o cupo por salida. */
  capacidad: number;
  categoria: string;
  caracteristicas: string[];
  municipio: string;
  departamento: string;
  /** Correo del anfitrión de demostración que la ofrece. */
  anfitrion: string;
  detalles: DetallesOferta;
  fotos: number[];
}

const MARTA = 'marta.brito@delvallealmar.com';
const CAMILO = 'camilo.zuniga@delvallealmar.com';
const LUZ = 'luzmarina.epieyu@delvallealmar.com';
const DIANA = 'diana.maestre@delvallealmar.com';
const LUIS = 'luis.torres@delvallealmar.com';
const PATRICIA = 'patricia.fragozo@delvallealmar.com';

export const OFERTAS_DEMO: OfertaDemo[] = [
  // Experiencias -------------------------------------------------------------
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Parranda vallenata en un patio de Valledupar',
    descripcion:
      'Una tarde de acordeón, caja y guacharaca bajo el palo de mango, como se hace en familia. Entre canción y canción te cuento de dónde salió cada una y cómo distinguir un paseo, un merengue, una puya y un son.',
    direccion: 'Barrio Novalito, Valledupar',
    precio: 95_000,
    capacidad: 12,
    categoria: 'Música y tradición',
    caracteristicas: ['Comida incluida', 'Poca caminata', 'Apta para niños'],
    municipio: 'Valledupar',
    departamento: 'Cesar',
    anfitrion: DIANA,
    detalles: {
      duracionHoras: 3,
      idiomas: 'Español',
      incluye: 'Música en vivo, sancocho y limonada de panela.',
      horarios: '16:00',
    },
    fotos: [16656094, 228842],
  },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Amanecer con flamencos en Camarones',
    descripcion:
      'Salimos en lancha a remo antes de que caliente el sol, que es cuando los flamencos están tranquilos. Crecí en Camarones y sé dónde se paran según el viento y la época. Llevo binoculares.',
    direccion: 'Entrada al santuario, Camarones',
    precio: 80_000,
    capacidad: 6,
    categoria: 'Naturaleza',
    caracteristicas: [
      'Equipo incluido',
      'Apta para niños',
      'Fotos del recorrido',
    ],
    municipio: 'Riohacha',
    departamento: 'La Guajira',
    anfitrion: MARTA,
    detalles: {
      duracionHoras: 3,
      idiomas: 'Español, inglés básico',
      incluye: 'Lancha, chaleco, binoculares y café.',
      horarios: '05:30',
    },
    fotos: [20255307, 584498, 36017241],
  },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Tu primera clase de kitesurf en el Cabo',
    descripcion:
      'El Cabo de la Vela tiene viento casi todo el año y agua plana: es de los mejores sitios del Caribe para empezar. Primero la cometa en tierra, después el agua. Sales sabiendo controlarla.',
    direccion: 'Playa principal, Cabo de la Vela',
    precio: 220_000,
    capacidad: 3,
    categoria: 'Mar y playa',
    caracteristicas: ['Equipo incluido', 'Fotos del recorrido'],
    municipio: 'Cabo de la Vela',
    departamento: 'La Guajira',
    anfitrion: LUZ,
    detalles: {
      duracionHoras: 2,
      idiomas: 'Español, inglés',
      incluye: 'Cometa, tabla, arnés, casco e instructor.',
      horarios: '09:00, 14:00',
    },
    fotos: [15164605, 1604869, 2907878],
  },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Café de la Sierra: del grano a la taza',
    descripcion:
      'Recorremos el cafetal de mi familia en Pueblo Bello, recoges tu propio café y lo tostamos en la cocina. Terminas tomándolo con vista a la Sierra Nevada.',
    direccion: 'Vereda Las Mercedes, Pueblo Bello',
    precio: 70_000,
    capacidad: 10,
    categoria: 'Campo y café',
    caracteristicas: ['Comida incluida', 'Equipo incluido', 'Apta para niños'],
    municipio: 'Pueblo Bello',
    departamento: 'Cesar',
    anfitrion: LUIS,
    detalles: {
      duracionHoras: 4,
      idiomas: 'Español',
      incluye: 'Canasto y botas, almuerzo campesino y una bolsa de café.',
      horarios: '08:00',
    },
    fotos: [13802102, 36040333, 36040319, 7125545],
  },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Taller de tejido: empieza tu mochila',
    descripcion:
      'Aprendes las primeras vueltas de una mochila wayuu y qué cuenta cada dibujo. En una mañana no se termina una —toma semanas—, pero te llevas la tuya empezada y sabes seguirla.',
    direccion: 'Centro, Uribia',
    precio: 60_000,
    capacidad: 6,
    categoria: 'Arte y oficios',
    caracteristicas: ['Equipo incluido', 'Poca caminata', 'Grupo privado'],
    municipio: 'Uribia',
    departamento: 'La Guajira',
    anfitrion: LUZ,
    detalles: {
      duracionHoras: 3,
      idiomas: 'Español, wayuunaiki',
      incluye: 'Hilos, aguja y chicha de maíz.',
      horarios: '09:00, 15:00',
    },
    fotos: [20660894, 5177714],
  },
  {
    tipo: 'EXPERIENCIA',
    titulo: 'Atardecer en canoa por la ciénaga de Zapatosa',
    descripcion:
      'Con un pescador de Chimichagua, por la ciénaga más grande del país: garzas, historias de «La Piragua» y el sol cayendo en el agua. Vamos despacio y sin motor.',
    direccion: 'Malecón, Chimichagua',
    precio: 55_000,
    capacidad: 4,
    categoria: 'Naturaleza',
    caracteristicas: ['Equipo incluido', 'Poca caminata'],
    municipio: 'Chimichagua',
    departamento: 'Cesar',
    anfitrion: PATRICIA,
    detalles: {
      duracionHoras: 2,
      idiomas: 'Español',
      incluye: 'Canoa, chaleco y agua.',
      horarios: '16:30',
    },
    fotos: [2420289, 6761001],
  },
  // Vehículos ----------------------------------------------------------------
  {
    tipo: 'VEHICULO',
    titulo: 'Campero 4x4 para subir a la Sierra',
    descripcion:
      'Pequeño, alto y con doble tracción: sube sin sufrir a Pueblo Bello y a las veredas. Se entrega con el tanque lleno y con un mapa de los caminos que se ponen malos cuando llueve.',
    direccion: 'Casco urbano, Pueblo Bello',
    precio: 260_000,
    capacidad: 4,
    categoria: 'Camionetas 4x4',
    caracteristicas: [
      'Aire acondicionado',
      'Seguro todo riesgo',
      'Portaequipajes',
    ],
    municipio: 'Pueblo Bello',
    departamento: 'Cesar',
    anfitrion: LUIS,
    detalles: {
      marca: 'Suzuki Jimny',
      anio: 2022,
      transmision: 'MECANICA',
      modalidad: 'SIN_CONDUCTOR',
    },
    fotos: [33576899, 33576904],
  },
  {
    tipo: 'VEHICULO',
    titulo: 'Camioneta familiar automática',
    descripcion:
      'Cómoda para carretera, con buen baúl y sillas para niños si las necesitas. La recoges en Valledupar o te la llevo al aeropuerto.',
    direccion: 'Barrio Los Campanos, Valledupar',
    precio: 230_000,
    capacidad: 5,
    categoria: 'Carros',
    caracteristicas: [
      'Aire acondicionado',
      'Kilometraje libre',
      'Seguro todo riesgo',
      'Entrega a domicilio',
      'Silla para niños',
    ],
    municipio: 'Valledupar',
    departamento: 'Cesar',
    anfitrion: DIANA,
    detalles: {
      marca: 'Volkswagen Taos',
      anio: 2023,
      transmision: 'AUTOMATICA',
      modalidad: 'SIN_CONDUCTOR',
    },
    fotos: [18990120, 35472124],
  },
  {
    tipo: 'VEHICULO',
    titulo: '4x4 con conductor para la Alta Guajira',
    descripcion:
      'Al norte de Uribia no hay carretera sino trochas que cambian con la lluvia: ahí se va con alguien que las conoce. El precio es por el vehículo completo, con conductor y gasolina.',
    direccion: 'Centro, Uribia',
    precio: 650_000,
    capacidad: 7,
    categoria: 'Camionetas 4x4',
    caracteristicas: ['Seguro todo riesgo', 'Portaequipajes'],
    municipio: 'Uribia',
    departamento: 'La Guajira',
    anfitrion: LUZ,
    detalles: {
      marca: 'Toyota Land Cruiser',
      anio: 2018,
      transmision: 'MECANICA',
      modalidad: 'CON_CONDUCTOR',
      empresaTransporte: 'Transportes de Ejemplo S.A.S. (ficticia)',
    },
    fotos: [18725441, 24613550],
  },
  {
    tipo: 'VEHICULO',
    titulo: 'Van con conductor para grupos',
    descripcion:
      'Para familias grandes, bodas y grupos de trabajo. Te recoge en Riohacha y te lleva a Palomino, Manaure o Valledupar.',
    direccion: 'Malecón, Riohacha',
    precio: 580_000,
    capacidad: 14,
    categoria: 'Vans para grupos',
    caracteristicas: [
      'Aire acondicionado',
      'Seguro todo riesgo',
      'Entrega a domicilio',
      'Portaequipajes',
    ],
    municipio: 'Riohacha',
    departamento: 'La Guajira',
    anfitrion: MARTA,
    detalles: {
      marca: 'Mercedes-Benz Sprinter',
      anio: 2020,
      transmision: 'MECANICA',
      modalidad: 'CON_CONDUCTOR',
      empresaTransporte: 'Transportes de Ejemplo S.A.S. (ficticia)',
    },
    fotos: [13381011, 3387161],
  },
  {
    tipo: 'VEHICULO',
    titulo: 'Moto para recorrer Palomino y Dibulla',
    descripcion:
      'Para ir del río a la playa sin esperar transporte. Se entrega con dos cascos. Necesitas licencia A2 vigente.',
    direccion: 'Calle principal, Palomino',
    precio: 90_000,
    capacidad: 2,
    categoria: 'Motos',
    caracteristicas: ['Casco incluido', 'Kilometraje libre'],
    municipio: 'Palomino',
    departamento: 'La Guajira',
    anfitrion: CAMILO,
    detalles: {
      marca: 'Bajaj Avenger 220',
      anio: 2021,
      transmision: 'MECANICA',
      modalidad: 'SIN_CONDUCTOR',
    },
    fotos: [11120937, 9970964],
  },
  {
    tipo: 'VEHICULO',
    titulo: 'Bicicleta para la playa y el pueblo',
    descripcion:
      'Bicicleta de llanta ancha, buena para la arena firme y los caminos entre palmeras. Con candado y bolsa para llevar tus cosas.',
    direccion: 'Calle principal, Palomino',
    precio: 35_000,
    capacidad: 1,
    categoria: 'Bicicletas',
    caracteristicas: ['Casco incluido', 'Entrega a domicilio'],
    municipio: 'Palomino',
    departamento: 'La Guajira',
    anfitrion: CAMILO,
    detalles: { marca: 'Todoterreno rin 26', modalidad: 'SIN_CONDUCTOR' },
    fotos: [17614237, 12318708, 5152640],
  },
];

/** Presentación pública de cada anfitrión de demostración. */
export const PRESENTACIONES: Record<
  string,
  { presentacion: string; idiomas: string }
> = {
  [MARTA]: {
    presentacion:
      'Nací en Camarones y llevo media vida mostrando el santuario. Me gusta salir temprano y sin afán.',
    idiomas: 'Español, inglés básico',
  },
  [CAMILO]: {
    presentacion:
      'Vivo entre el río y la playa de Palomino. Te digo dónde comer bien y a qué hora está mejor el agua.',
    idiomas: 'Español, inglés',
  },
  [LUZ]: {
    presentacion:
      'Soy wayuu, de la Alta Guajira. Recibo visitantes en mi casa y enseño a tejer como me enseñó mi abuela.',
    idiomas: 'Wayuunaiki, español',
  },
  [DIANA]: {
    presentacion:
      'Vallenata de Valledupar. En mi casa siempre ha habido un acordeón y espacio para uno más.',
    idiomas: 'Español',
  },
  [LUIS]: {
    presentacion:
      'Caficultor en Pueblo Bello, tercera generación. Conozco los caminos de la Sierra en verano y en invierno.',
    idiomas: 'Español',
  },
  [PATRICIA]: {
    presentacion:
      'De Chimichagua, hija de pescador. La ciénaga hay que conocerla despacio y desde el agua.',
    idiomas: 'Español',
  },
};
