import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { TitleStrategy, provideRouter, withInMemoryScrolling } from '@angular/router';
import { authInterceptor } from './nucleo/auth.interceptor';
import { TituloConMarca } from './nucleo/titulo';
import { rutas } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideRouter(
      rutas,
      // Volver arriba al navegar lo hace App: aquí también subía al cambiar un filtro.
      withInMemoryScrolling({ anchorScrolling: 'enabled' }),
    ),
    { provide: TitleStrategy, useClass: TituloConMarca },
  ],
};
