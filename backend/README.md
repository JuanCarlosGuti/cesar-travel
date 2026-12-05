# Backend — Del Valle al Mar

API REST en NestJS 11 + TypeORM. En producción también sirve el build de Angular
(`public/`), así que la aplicación entera es un solo proceso.

La documentación del proyecto está en el [README de la raíz](../README.md). Instalar y
correr siempre desde la raíz del monorepo: con workspaces, instalar aquí rompe la
resolución de módulos.

## Comandos (desde la raíz)

```bash
npm start                          # nest start --watch, con SQLite en backend/cesar-travel.db
npm run test:e2e -w backend        # suite de reglas de negocio (test/reglas-negocio.e2e-spec.ts)
npm run lint:revisar -w backend    # ESLint sin --fix, como en CI
npm run build -w backend           # compila a dist/
```

`npm test` no sirve: busca `.spec.ts` dentro de `src/` y no hay ninguno.

Variables de entorno: copiar [`.env.example`](.env.example) a `.env`. Swagger queda en
http://localhost:3000/api/docs (solo fuera de producción).

## Módulos

| Carpeta | Qué hace |
|---|---|
| `src/auth` | Registro (exige aceptar la política de datos), login, JWT, Mi cuenta |
| `src/admin` | Panel de administración, solo ADMIN |
| `src/catalogo` | Municipios (DIVIPOLA + destinos turísticos), categorías, características |
| `src/propiedades` | Alojamientos e imágenes (optimizadas a WebP y guardadas en la base) |
| `src/reservas` | Reservas, disponibilidad y ocupantes |
| `src/resenas` | Reseñas y promedios en lote |
| `src/chat` | Conversaciones huésped↔anfitrión |
| `src/spa` | `index.html`, 404, `robots.txt`, `sitemap.xml` y metadatos por ficha |
| `src/comun` | `/api/salud`, "hoy" de Colombia, `JwtGuard` |
| `src/database` | Conexión (SQLite o Postgres), seed y datos de demostración |
