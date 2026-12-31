# Del Valle al Mar

Alojamientos, vehículos y experiencias del **Cesar y La Guajira**: catálogo por municipio,
búsqueda por fechas disponibles, reservas, reseñas y chat interno entre viajero y anfitrión.

En producción: **https://delvallealmar.com**. El repositorio, los paquetes y la base
conservan el nombre original del proyecto, `cesar-travel`; la marca visible es Del Valle
al Mar. El árbol de cañaguate del logo se quedó como símbolo regional.

Monolito en **NestJS + Angular** (monorepo con npm workspaces): un solo proceso sirve la API
y el frontend compilado, así que se despliega en cualquier plataforma que corra Node.

> Existe una **versión en microservicios** de esta misma aplicación (Java 25 / Spring Boot 4,
> 6 servicios + MySQL + React), pensada para un despliegue con infraestructura propia:
> [digital_booking](https://github.com/JuanCarlosGuti/digital_booking). Esta versión monolito
> nació para caber en un hosting gratuito y tener un solo repositorio fácil de ejecutar; hoy
> corre en un servidor propio (ver [Despliegue](#despliegue)).

## Puesta en marcha

Requisitos: Node.js 24.15.0 o superior (la CLI de Angular rechaza versiones menores).
Instalar y construir siempre desde la raíz: con workspaces, instalar por subcarpeta rompe
la resolución de módulos.

```bash
npm install     # instala backend y frontend (workspaces)
npm run build   # compila Angular hacia backend/public y luego el backend
npm start       # backend en modo desarrollo, sirve también la web
```

Abrir **http://localhost:3000** — documentación de la API en `/api/docs` (Swagger; solo
fuera de producción).

La primera vez, la base se crea sola y se siembra: los 1.122 municipios de Colombia más 2
destinos turísticos, 4 categorías, 28 alojamientos, 6 vehículos y 6 experiencias de demostración en el Cesar
y La Guajira repartidos entre 6 anfitriones ficticios (uno por zona, cuentas de usuario
normal) y una cuenta ADMIN (`anfitrion@delvallealmar.com`), que no es dueña de ningún
alojamiento. El seed solo corre si la base está vacía, así que es seguro en cada arranque.

La contraseña del ADMIN sale de `SEED_ADMIN_PASSWORD` (copia `backend/.env.example` a
`backend/.env` y defínela). En producción es **obligatoria**: si falta, el seed falla en
vez de inventar una. Esa cuenta puede editar cualquier propiedad y ver la identidad de los
huéspedes, así que nunca debe tener una contraseña escrita en el repositorio ni aparecer
en los logs.

Los anfitriones (`ANFITRIONES_DEMO` en `backend/src/database/datos-demo.ts`) entran en
local con `desarrollo-local`. En producción se crean con una contraseña aleatoria que nadie
conoce, y un ADMIN les asigna una desde `/admin` → Usuarios.

El sitio es una **demostración**: lo publicado en el catálogo es ficticio y un aviso
visible en todas las páginas lo dice.

Para desarrollar el frontend con recarga automática: `npm run front`
(Angular en http://localhost:4200, con proxy hacia el backend en :3000).

## Base de datos

Una sola configuración sirve dos motores (ver `backend/src/database/database.module.ts`):

| Entorno | Motor | Cómo |
|---|---|---|
| Desarrollo | SQLite (archivo `backend/cesar-travel.db`) | Por defecto, sin instalar nada |
| Producción | PostgreSQL | Definiendo `DATABASE_URL` |

El esquema se sincroniza desde las entidades (`synchronize: true`) — decisión deliberada para
una aplicación de demostración; con datos reales habría que apagarlo y usar migraciones.

Para empezar de cero en local: borrar `backend/cesar-travel.db` y arrancar de nuevo.

## Pruebas y lint

```bash
npm run test:e2e -w backend       # reglas de negocio contra la API levantada (SQLite en memoria)
npm run test:front                # pruebas del frontend (Karma)
npm run lint:revisar -w backend   # ESLint sin --fix, como en CI
npm run lint -w frontend          # angular-eslint
```

La suite que importa es `backend/test/reglas-negocio.e2e-spec.ts`: solapamiento y límites
de reservas, quién puede reseñar, quién ve la identidad de los huéspedes, eliminación de
cuenta y panel de administración. `npm test` (en la raíz o en `backend`) no sirve: busca
archivos `.spec.ts` dentro de `backend/src` y ahí no hay ninguno.

## Variables de entorno

Ver [`backend/.env.example`](backend/.env.example).

| Variable | Para qué | Por defecto |
|---|---|---|
| `DATABASE_URL` | Postgres de producción | sin definir → SQLite local |
| `DATABASE_SSL` | `false` para conectar a Postgres sin TLS | con TLS |
| `SQLITE_FILE` | Archivo de SQLite en desarrollo | `cesar-travel.db` |
| `JWT_SECRET` | Firma de los tokens | valor de desarrollo; **en producción es obligatoria** y sin ella la app no arranca |
| `JWT_EXPIRACION` | Vigencia del token | `8h` |
| `SEED_ADMIN_PASSWORD` | Contraseña de la cuenta ADMIN que crea el seed | en desarrollo, una fija local; **en producción es obligatoria** si la base está vacía |
| `NODE_ENV` | `production` activa la CSP, apaga Swagger y exige `JWT_SECRET` | desarrollo |
| `PORT` | Puerto del servidor | `3000` |
| `CORS_ORIGENES` | Orígenes permitidos, separados por coma | sin CORS (mismo origen) |
| `PLAUSIBLE_DOMINIO` | Activa la analítica de Plausible para ese dominio | sin analítica |

## Despliegue

Producción vive en **https://delvallealmar.com**, en un servidor propio compartido con
otros proyectos, y se despliega con [Kamal 2](https://kamal-deploy.org) según
[`config/deploy.yml`](config/deploy.yml).

- **Cada push a `main` despliega.** El workflow de CI corre el lint, las pruebas de reglas
  de negocio, las del frontend, el build de Angular y el de la imagen
  ([`Dockerfile`](Dockerfile)); si todo pasa, `kamal deploy` sube la imagen a GHCR y
  reemplaza el contenedor.
- **kamal-proxy** enruta por dominio, emite el certificado de Let's Encrypt y redirige
  http → https. `www.delvallealmar.com` y `canaguatetravel.com` (el dominio de la marca
  anterior, con su `www`) responden con un 301 a `https://delvallealmar.com`; eso lo hace
  la app (`backend/src/main.ts`), no el proxy. Por la IP sola el sitio no responde: solo
  por los nombres declarados en `hosts:`.
- **DNS** en Cloudflare: registros A hacia el servidor, **solo DNS (nube gris)**. Con el
  proxy de Cloudflare activado, el desafío de Let's Encrypt no llega y el certificado no
  se emite.
- **Postgres** es el del servidor, con rol y base propios (`cesartravel`). No sale de la
  red interna de Docker, por eso `DATABASE_SSL=false`.
- **Secretos** del repositorio en GitHub: `SSH_PRIVATE_KEY`, `DATABASE_URL`, `JWT_SECRET`
  y `SEED_ADMIN_PASSWORD`. `.kamal/secrets` se versiona porque solo tiene referencias.

`render.yaml` quedó de la etapa en Render + Neon (plan gratuito, hasta el 21/08/2026) y ya
no es el despliegue de producción.

## Funcionalidades

- **Catálogo** por municipio y categoría, con paginación de a 8 y promedio de reseñas.
- **Ubicaciones de todo el país**: al publicar se elige departamento y luego municipio
  (los 1.122 de Colombia según el DANE), más destinos turísticos que no son municipios
  —Palomino, Cabo de la Vela— porque son los nombres por los que la gente busca. El
  buscador, en cambio, solo ofrece los lugares donde ya hay alojamientos publicados.
- **Búsqueda por fechas**: excluye las propiedades con reservas solapadas en el rango.
- **Filtros**: número de personas, tipo, precio máximo y servicios, con orden por precio. Van en
  la URL, así que una búsqueda se puede compartir.
- **Calendario de disponibilidad** por mes en la ficha y al reservar, manejable con teclado
  (flechas, Inicio/Fin, Re Pág/Av Pág) y lector de pantalla.
- **Detalle**: galería con visor, servicios, políticas, mapa del municipio (OpenStreetMap),
  reseñas y — para el anfitrión — la lista de quién reservó y cuándo.
- **Reservas** con validación de solapamiento (rango semiabierto: se puede entrar el mismo
  día que otro huésped se va), límites contra el abuso (desde hoy, hasta un año adelante,
  máximo 30 noches, sin pasar de la capacidad, el dueño no reserva lo suyo) y cancelación antes de la entrada.
- **Reseñas**: solo quien se hospedó y ya terminó su estadía, una por propiedad.
- **Chat interno** huésped↔anfitrión por alojamiento, con no leídos y actualización por
  sondeo. La conversación se crea con el primer mensaje, que se escribe en la misma ficha.
  Reemplaza al contacto por WhatsApp: no se expone ningún dato de contacto personal.
- **Panel de administración** (`/admin`, solo ADMIN): todos los alojamientos, reservas,
  usuarios y reseñas; bloquear cuentas, cambiar roles y contraseñas, moderar reseñas.
- **Mi cuenta**: cambiar la contraseña y eliminar la cuenta. El registro pide aceptar la
  [política de datos](https://delvallealmar.com/legales/politica-de-datos).
- **Publicar y administrar** propiedades, con carga real de imágenes: se optimizan al subirlas
  (máximo 1600 px de ancho, convertidas a WebP — una foto de celular de 8 MB queda en ~0,6 MB)
  y se guardan en la base para sobrevivir a los despliegues en plataformas de filesystem
  efímero.
- **Vistas previas y buscadores**: cada ficha sale con su título, descripción e imagen en
  el HTML (para WhatsApp y redes) y con datos estructurados de schema.org; hay
  `robots.txt` y `sitemap.xml`, y las rutas que no existen responden 404.
- **Analítica** con Plausible, sin cookies: visitas y los eventos `ver_ficha`,
  `reserva_demo`, `probar_demo` y `clic_crear_code`.
- **Probar sin registrarse**: desde «Iniciar sesión» se entra con un clic como huésped o como
  anfitrión, con una cuenta desechable que se borra a las 24 horas.

## Estructura

```
backend/    NestJS 11 — API REST + sirve el build de Angular
  src/auth         registro, login, JWT, política de datos aceptada, Mi cuenta
  src/admin        panel de administración (solo ADMIN)
  src/catalogo     municipios, categorías, características
  src/propiedades  CRUD, imágenes
  src/reservas     reservas, disponibilidad
  src/resenas      reseñas y promedios
  src/chat         conversaciones y mensajes
  src/spa          index.html, 404, robots.txt, sitemap.xml y metadatos por ficha
  src/comun        salud (/api/salud), "hoy" de Colombia, JwtGuard
  src/database     configuración, seed y datos de demostración
  test/            suite e2e de reglas de negocio
frontend/   Angular 20 standalone + signals
  src/app/paginas  una carpeta por ruta (inicio, detalle, reservar, admin, legales…)
  src/app/comun    header, footer, buscador, filtros, calendario, tarjeta, paginador, logo
  src/app/nucleo   cliente de la API, sesión, guards, interceptor del JWT, analítica
  src/styles       variables de marca (_tokens.scss)
config/deploy.yml  despliegue con Kamal 2
```
