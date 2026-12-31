import {
  Column,
  Entity,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Caracteristica } from '../../catalogo/entidades/caracteristica.entity';
import { Categoria } from '../../catalogo/entidades/categoria.entity';
import { Municipio } from '../../catalogo/entidades/municipio.entity';
import { Usuario } from '../../auth/entidades/usuario.entity';
import type { DetallesOferta, TipoOferta } from '../ofertas';
import { Imagen } from './imagen.entity';

/**
 * Lo que alguien ofrece: un alojamiento, un vehículo o una experiencia (`tipo`). Se llama
 * Propiedad porque el sitio empezó solo con alojamientos; los tres comparten fotos,
 * reservas, reseñas y chat, y lo propio de los nuevos va en `detalles` (ver ofertas.ts).
 */

@Entity('propiedades')
export class Propiedad {
  @PrimaryGeneratedColumn()
  id: number;

  /** No cambia después de publicar: las reservas ya hechas dependen de él. */
  @Column({ type: 'varchar', length: 12, default: 'ALOJAMIENTO' })
  tipo: TipoOferta;

  @Column()
  titulo: string;

  @Column({ type: 'varchar', length: 1000 })
  descripcion: string;

  @Column()
  direccion: string;

  /** Solo en alojamientos, igual que los baños. */
  @Column({ type: 'int', nullable: true })
  habitaciones: number | null;

  @Column({ type: 'int', nullable: true })
  banos: number | null;

  /**
   * En pesos colombianos, sin decimales: por noche en un alojamiento, por día en un
   * vehículo y por persona en una experiencia. Null en lo publicado antes de que existiera
   * la columna: las vistas dicen "Precio por confirmar".
   */
  @Column({ type: 'int', nullable: true })
  precioPorNoche: number | null;

  /**
   * Cuántas personas recibe, cuántos puestos tiene o cuántos cupos hay por día. Null en lo
   * publicado antes de que se preguntara.
   */
  @Column({ type: 'int', nullable: true })
  capacidad: number | null;

  /** Datos propios de un vehículo o una experiencia; null en los alojamientos. */
  @Column({ type: 'simple-json', nullable: true })
  detalles: DetallesOferta | null;

  /** Registro Nacional de Turismo. Lo declara el anfitrión: el sitio no lo verifica. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  rnt: string | null;

  /** Políticas: normas de la casa, salud y seguridad, cancelación. */
  @Column({ type: 'varchar', nullable: true })
  normas: string | null;

  @Column({ type: 'varchar', nullable: true })
  saludYSeguridad: string | null;

  @Column({ type: 'varchar', nullable: true })
  politicaCancelacion: string | null;

  /** Dueño del inmueble: quien la publicó (se toma del JWT, nunca del body). */
  @ManyToOne(() => Usuario, {
    eager: true,
    nullable: true,
    onDelete: 'SET NULL',
  })
  duenio: Usuario | null;

  @ManyToOne(() => Categoria, { eager: true })
  categoria: Categoria;

  @ManyToOne(() => Municipio, { eager: true })
  municipio: Municipio;

  @OneToMany(() => Imagen, (imagen) => imagen.propiedad, {
    eager: true,
    cascade: true,
  })
  imagenes: Imagen[];

  @ManyToMany(() => Caracteristica, { eager: true })
  @JoinTable({ name: 'propiedad_caracteristicas' })
  caracteristicas: Caracteristica[];
}
