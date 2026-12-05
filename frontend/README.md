# Frontend — Del Valle al Mar

Angular 20 standalone con signals. El build se escribe en `../backend/public`, desde donde
lo sirve el backend.

La documentación del proyecto está en el [README de la raíz](../README.md). Instalar y
construir siempre desde la raíz del monorepo.

## Comandos (desde la raíz)

```bash
npm run front                # ng serve en http://localhost:4200, con proxy hacia :3000
npm run test:front           # Karma
npm run lint -w frontend     # angular-eslint
npm run build                # Angular → backend/public, y luego el backend
```

`npm run front` necesita el backend corriendo (`npm start`) para llegar a la API; el
proxy está en `proxy.conf.json`.

## Convenciones

- Componentes standalone, `OnPush`, `input()`/`output()` como funciones y control de flujo
  `@if`/`@for` (nunca `*ngIf`/`*ngFor`).
- Rutas lazy con `loadComponent` en `src/app/app.routes.ts`. Una ruta nueva también va en
  `RUTAS_SPA` del backend (`src/spa`), o en producción responde 404.
- Archivos sin sufijo `.component`; clases con sufijo `Component`.
- Estilos: `@use 'tokens' as *;` para las variables de marca
  (`src/styles/_tokens.scss`). Nunca `@import` de Sass.
- Sobre el dorado de la marca, texto Noche (`$buttonsText`), nunca blanco: no cumple el
  contraste mínimo.
