import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { TipoOferta } from '../../propiedades/ofertas';

/** Servicios del inmueble (wifi, piscina…). `icono` es la clave del ícono en el frontend. */
@Entity('caracteristicas')
export class Caracteristica {
  @PrimaryGeneratedColumn()
  id: number;

  /** A qué clase de oferta pertenece (ver propiedades/ofertas.ts). */
  @Column({ type: 'varchar', length: 12, default: 'ALOJAMIENTO' })
  tipo: TipoOferta;

  @Column()
  nombre: string;

  @Column()
  icono: string;
}
