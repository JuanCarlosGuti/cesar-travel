import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { TipoOferta } from '../../propiedades/ofertas';

@Entity('categorias')
export class Categoria {
  @PrimaryGeneratedColumn()
  id: number;

  /** A qué clase de oferta pertenece (ver propiedades/ofertas.ts). */
  @Column({ type: 'varchar', length: 12, default: 'ALOJAMIENTO' })
  tipo: TipoOferta;

  @Column()
  titulo: string;

  @Column({ type: 'varchar', nullable: true })
  descripcion: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  imagenUrl: string | null;
}
