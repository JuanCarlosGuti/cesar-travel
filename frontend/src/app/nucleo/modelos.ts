// Tipos que devuelve la API (ver los dto de backend/src).

export interface Departamento {
  id: number;
  codigoDane: string;
  nombre: string;
}

export interface Municipio {
  id: number;
  nombre: string;
  /** Nombre del departamento; la API lo aplana para las vistas. */
  departamento: string;
  departamentoId?: number;
  /** 'Municipio', 'Isla', 'Área no municipalizada' (DANE) o 'Destino' (corregimiento). */
  tipo?: string;
  latitud: number | null;
  longitud: number | null;
}

export interface Categoria {
  id: number;
  titulo: string;
  descripcion: string | null;
  imagenUrl: string | null;
}

export interface Caracteristica {
  id: number;
  nombre: string;
  icono: string;
}

export interface Imagen {
  id: number;
  titulo: string | null;
  url: string;
}

export interface PropiedadResumen {
  id: number;
  titulo: string;
  direccion: string;
  habitaciones: number;
  banos: number;
  /** En pesos; null en lo publicado antes de que se pidiera el precio. */
  precioPorNoche: number | null;
  /** Personas que recibe; null en lo publicado antes de que se preguntara. */
  capacidad: number | null;
  categoria: Categoria;
  municipio: Municipio;
  imagenPortada: string | null;
  duenioId: number | null;
}

export interface PropiedadDetalle extends PropiedadResumen {
  descripcion: string;
  normas: string | null;
  saludYSeguridad: string | null;
  politicaCancelacion: string | null;
  imagenes: Imagen[];
  caracteristicas: Caracteristica[];
  duenio: { id: number; nombre: string; apellido: string } | null;
}

export interface Sesion {
  id: number;
  nombre: string;
  apellido: string;
  email: string;
  rol: 'USER' | 'ADMIN';
  /** Cuenta de prueba, sin contraseña, que se borra sola a las 24 h. */
  prueba?: boolean;
  token: string;
}

export interface Reserva {
  id: number;
  entrada: string;
  salida: string;
  horaLlegada: string | null;
  personas: number | null;
  noches: number;
  /** Con el precio que había al reservar; null si el alojamiento no tenía. */
  total: number | null;
  propiedad: {
    id: number;
    titulo: string;
    direccion: string;
    categoria: string;
    municipio: Municipio;
    imagenPortada: string | null;
  };
}

export interface Ocupante {
  id: number;
  entrada: string;
  salida: string;
  personas: number | null;
  huesped: { id: number; nombre: string; apellido: string };
}

export interface Resena {
  id: number;
  puntaje: number;
  comentario: string | null;
  autor: string;
  creadaEn: string;
}

export interface ResumenResenas {
  propiedadId: number;
  promedio: number;
  cantidad: number;
}

export interface Conversacion {
  id: number;
  propiedadId: number;
  propiedadTitulo: string;
  otroUsuario: string;
  ultimoMensaje?: string | null;
  sinLeer?: number;
}

export interface Mensaje {
  id: number;
  autorId: number;
  cuerpo: string;
  creadoEn: string;
}

export interface RangoOcupado {
  entrada: string;
  salida: string;
}

// Panel de administración ---------------------------------------------------

export interface Persona {
  id: number;
  nombre: string;
  apellido: string;
  email: string;
}

export interface AdminResumen {
  usuarios: number;
  admins: number;
  bloqueados: number;
  propiedades: number;
  reservas: number;
  reservasPorVenir: number;
  resenas: number;
}

export interface AdminUsuario extends Persona {
  rol: 'USER' | 'ADMIN';
  bloqueado: boolean;
  propiedades: number;
  reservas: number;
}

export interface AdminPropiedad extends PropiedadResumen {
  duenio: Persona | null;
  reservas: number;
}

export interface AdminReserva {
  id: number;
  entrada: string;
  salida: string;
  propiedad: { id: number; titulo: string };
  huesped: Persona | null;
}

export interface AdminResena {
  id: number;
  puntaje: number;
  comentario: string | null;
  creadaEn: string;
  propiedad: { id: number; titulo: string };
  autor: Persona | null;
}
