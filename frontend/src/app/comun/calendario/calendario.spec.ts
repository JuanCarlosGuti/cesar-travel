import { ComponentFixture, TestBed } from '@angular/core/testing';
import { hoyEnColombia, sumarDias } from '../../nucleo/fechas';
import { CalendarioComponent, Estadia } from './calendario';
import { problemaDeEntrada, problemaDeSalida, semanasDe, sumarMeses } from './reglas';

describe('reglas del calendario', () => {
  const hoy = '2027-01-10';
  const ocupados = [{ entrada: '2027-01-20', salida: '2027-01-23' }];

  it('deja entrar el día que otro sale y salir el día que otro entra', () => {
    expect(problemaDeEntrada('2027-01-23', hoy, ocupados)).toBeNull();
    expect(problemaDeSalida('2027-01-20', '2027-01-18', ocupados)).toBeNull();
  });

  it('no deja entrar en una noche ocupada ni pasar por encima de una reserva', () => {
    expect(problemaDeEntrada('2027-01-20', hoy, ocupados)).toContain('ocupado');
    expect(problemaDeEntrada('2027-01-22', hoy, ocupados)).toContain('ocupado');
    expect(problemaDeSalida('2027-01-21', '2027-01-18', ocupados)).toContain('se cruzan');
    expect(problemaDeSalida('2027-01-25', '2027-01-18', ocupados)).toContain('se cruzan');
  });

  it('conserva los límites: ni ayer, ni a más de un año, ni más de 30 noches', () => {
    expect(problemaDeEntrada('2027-01-09', hoy, [])).toContain('pasado');
    expect(problemaDeEntrada('2028-01-10', hoy, [])).toBeNull();
    expect(problemaDeEntrada('2028-01-11', hoy, [])).toContain('un año');
    expect(problemaDeSalida('2027-03-03', '2027-02-01', [])).toBeNull();
    expect(problemaDeSalida('2027-03-04', '2027-02-01', [])).toContain('30 noches');
  });

  it('arma semanas de domingo a sábado', () => {
    const enero = semanasDe('2027-01');
    expect(enero[0]).toEqual([null, null, null, null, null, '2027-01-01', '2027-01-02']);
    expect(enero.flat().filter(Boolean).length).toBe(31);
    expect(enero.every((semana) => semana.length === 7)).toBeTrue();
    expect(sumarMeses('2027-01', -1)).toBe('2026-12');
  });
});

describe('CalendarioComponent', () => {
  const hoy = hoyEnColombia();
  let fixture: ComponentFixture<CalendarioComponent>;
  let elegido: Estadia | null;

  const boton = (dia: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-dia="${dia}"]`,
    );
  /** Pulsa y devuelve lo elegido a la entrada del componente, como hace la página. */
  const pulsar = (dia: string) => {
    boton(dia)!.click();
    if (elegido) {
      fixture.componentRef.setInput('entrada', elegido.entrada);
      fixture.componentRef.setInput('salida', elegido.salida);
    }
    fixture.detectChanges();
  };
  const tecla = async (dia: string, key: string) => {
    boton(dia)!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(() => {
    elegido = null;
    fixture = TestBed.createComponent(CalendarioComponent);
    fixture.componentInstance.cambio.subscribe((estadia) => (elegido = estadia));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => fixture.nativeElement.remove());

  it('tiene un solo día en el orden de Tab y las flechas mueven el foco, también de mes', async () => {
    const conTab = () =>
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-dia][tabindex="0"]');
    expect(conTab().length).toBe(1);

    let dia = hoy;
    boton(dia)!.focus();
    for (let i = 0; i < 9; i++) {
      await tecla(dia, 'ArrowDown');
      dia = sumarDias(dia, 7);
    }
    expect(document.activeElement).toBe(boton(dia));
    expect(conTab().length).toBe(1);

    // No se devuelve más allá de hoy.
    for (let i = 0; i < 12 && dia !== hoy; i++) {
      await tecla(dia, 'ArrowUp');
      dia = document.activeElement!.getAttribute('data-dia')!;
    }
    expect(dia).toBe(hoy);
  });

  it('en una experiencia un solo clic elige el día, y otro clic lo quita', () => {
    fixture.componentRef.setInput('tipo', 'EXPERIENCIA');
    fixture.detectChanges();

    pulsar(hoy);
    expect(elegido!).toEqual({ entrada: hoy, salida: sumarDias(hoy, 1) });
    expect(boton(hoy)!.classList).toContain('punta');
    expect(boton(sumarDias(hoy, 1))?.classList ?? []).not.toContain('punta');
    pulsar(hoy);
    expect(elegido!).toEqual({ entrada: '', salida: '' });
  });

  it('elige entrada y salida, y no acepta un día ocupado', () => {
    fixture.componentRef.setInput('ocupados', [
      { entrada: sumarDias(hoy, 1), salida: sumarDias(hoy, 2) },
    ]);
    fixture.detectChanges();

    const ocupado = boton(sumarDias(hoy, 1));
    if (ocupado) {
      // El último día del mes, el siguiente queda en otra página.
      expect(ocupado.getAttribute('aria-disabled')).toBe('true');
      expect(ocupado.getAttribute('aria-label')).toContain('ocupado');
      ocupado.click();
      expect(elegido).toBeNull();
    }

    pulsar(hoy);
    expect(elegido!).toEqual({ entrada: hoy, salida: '' });
    if (ocupado) {
      // Con la entrada puesta, ese mismo día sí sirve para salir.
      expect(boton(sumarDias(hoy, 1))!.getAttribute('aria-disabled')).toBeNull();
      pulsar(sumarDias(hoy, 1));
      expect(elegido!).toEqual({ entrada: hoy, salida: sumarDias(hoy, 1) });
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('1 noche');
    }
  });
});
