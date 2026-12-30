import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnaliticaService } from '../../nucleo/analitica';
import { WHATSAPP_CREAR_CODE } from '../../nucleo/contacto';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FooterComponent {
  protected readonly analitica = inject(AnaliticaService);
  protected readonly whatsapp = WHATSAPP_CREAR_CODE;
}
