import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type RolUsuario = 'USER' | 'ADMIN';

@Entity('usuarios')
export class Usuario {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  nombre: string;

  @Column()
  apellido: string;

  @Column({ unique: true })
  email: string;

  /** Hash bcrypt — nunca se expone en las respuestas (ver UsuarioResponse). */
  @Column()
  password: string;

  @Column({ default: 'USER' })
  rol: RolUsuario;

  /**
   * Una cuenta bloqueada no puede iniciar sesión, y las sesiones que ya tenía dejan de
   * valer en la siguiente petición (JwtGuard lee la base, no solo el token). Se bloquea
   * en vez de borrar: borrar se llevaría sus reservas y reseñas, y dejaría sin dueño sus
   * alojamientos.
   */
  @Column({ default: false })
  bloqueado: boolean;

  /**
   * Prueba de la autorización para tratar sus datos (Ley 1581): cuándo aceptó la política
   * y qué versión. Null en las cuentas creadas antes de que existiera la casilla.
   */
  @Column({ type: Date, nullable: true })
  politicaAceptadaEn: Date | null;

  @Column({ type: 'varchar', nullable: true })
  politicaVersion: string | null;

  /**
   * Solo en las cuentas de prueba (botones "Probar como…"): cuándo se borra sola. Null en
   * las de verdad. Ver DemoService.
   */
  @Column({ type: Date, nullable: true })
  pruebaVence: Date | null;

  /** Lo que cuenta de sí quien ofrece algo; se ve en su página pública. */
  @Column({ type: 'varchar', length: 600, nullable: true })
  presentacion: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  idiomas: string | null;

  get nombreCompleto(): string {
    return `${this.nombre} ${this.apellido}`.trim();
  }
}
