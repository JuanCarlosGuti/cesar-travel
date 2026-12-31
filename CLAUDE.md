# Del Valle al Mar — contexto para sesiones de IA

Alojamientos, vehículos y experiencias del Cesar y La Guajira. Monolito **NestJS + Angular** en un
monorepo con npm workspaces. Usuario: desarrollador con experiencia en TypeScript/Angular.

**Marca visible: "Del Valle al Mar"** (así, con mayúsculas en Del, Valle y Mar), dominio
`delvallealmar.com`. Se llamó "Cesar Travel" hasta el 30/09/2026 y ese mismo día, por unas
horas, "Cañaguate Travel" (canaguatetravel.com): se descartó porque ya existe un operador
turístico con ese nombre en Valledupar (RNT 177460). **No volver a usar "Cañaguate" como
nombre**; el árbol del logo sí se quedó, como símbolo regional. canaguatetravel.com (ya
comprado) solo redirige con 301 a delvallealmar.com (`main.ts`, `DOMINIOS_ANTERIORES`). El repo, los paquetes, el
servicio de Kamal, la imagen, la base y las rutas siguen llamándose `cesar-travel` a
propósito: se renombró solo lo que ve el usuario. No "completar" el renombre en los
identificadores.

## Por qué existe esta versión

Es la reescritura como monolito de un proyecto que también existe **en microservicios**
(Java 25 / Spring Boot 4: 6 servicios + MySQL + React, repo `digital_booking`). Aquella
versión se conserva intacta como pieza de arquitectura para un despliegue con infraestructura
propia; esta se hizo para poder publicarla en hosting gratuito (Render), donde 6 servicios
Java + MySQL no entran. **Misma funcionalidad, mismo catálogo, misma identidad visual.**
Hoy ya no corre en Render sino en un servidor propio (ver "Despliegue").

## Stack y decisiones

- Backend NestJS 11 + TypeORM. **Una configuración, dos motores**: `DATABASE_URL` definida →
  Postgres (producción); sin ella → SQLite en archivo (desarrollo sin instalar nada).
- `synchronize: true` a propósito (app de demostración, sin migraciones). Con datos reales:
  apagarlo y migrar.
- **Las imágenes subidas se guardan en la base como base64**, no en disco: el filesystem de
  los planes gratuitos es efímero y se perderían en cada despliegue. Texto base64 y no
  binario porque `bytea` (Postgres) y `blob` (SQLite) no son intercambiables.
- **Se optimizan antes de guardarlas** (`optimizar()` en `propiedades.service.ts`, con
  sharp): máximo 1600 px de ancho y conversión a WebP con calidad 82. Medido: una foto de
  4032×3024 y 7,9 MB queda en 0,58 MB — 14× menos. Importa porque el Postgres gratuito da
  0,5 GB y porque la página carga más rápido. `rotate()` sin argumentos aplica la
  orientación EXIF (sin eso, las fotos verticales de celular se guardan acostadas).
- El seed corre al arrancar **solo si la base está vacía** (`SeedService`), así que es seguro
  en cada despliegue. Los datos de demo viven en `src/database/datos-demo.ts`.
- El catálogo de demo es de **6 anfitriones ficticios** (`ANFITRIONES_DEMO`, cuentas USER,
  uno por zona), no del ADMIN: así la demo se muestra entrando como anfitrión sin prestar
  una cuenta ADMIN. `repartirCatalogoDemo()` pasó a cada uno lo suyo en producción
  (05/10/2026) y después no hace nada; no le da alojamientos a un correo que ya existía
  (los correos están en este repo público y alguien pudo registrarse antes).
- **Precio por noche** (`precioPorNoche`, pesos enteros, null en lo viejo): los del catálogo
  de demo son de ejemplo y viven en `datos-demo.ts`; `ponerPreciosDemo()` se los puso a lo ya
  sembrado en producción. La reserva guarda el precio que había al reservar.
- **Capacidad** (`capacidad`, personas; null en lo viejo): igual que el precio, con
  `ponerCapacidadDemo()`. Un dato nuevo del catálogo de demo se suma a `completarDemo()`. La
  reserva guarda `personas` (opcional) y pasar de la capacidad responde 400.
- **Filtros del catálogo**: `GET /api/propiedades` acepta `personas`, `precioMax`, `servicios`
  (ids separados por coma, los tiene que ofrecer todos) y `orden` (`precio_asc` |
  `precio_desc`). En el frontend la búsqueda completa vive en la URL (`nucleo/filtros.ts`), y
  fechas y personas pasan de ahí a la ficha y a la reserva como `entrada`, `salida` y
  `personas`.
- **Calendario** (`comun/calendario`): hecho a mano, sin librería. `reglas.ts` repite los
  límites de `reservas.service.ts` (30 noches, un año, rango semiabierto): si cambian allá,
  cambian aquí. Las fechas son texto `yyyy-MM-dd` (`nucleo/fechas.ts`) y "hoy" es el de Colombia.
- **Portada**: foto de Pexels del catálogo (32643806) recortada y guardada en
  `frontend/public/portada` (69 KB en celular, 135 KB en escritorio). `SpaController` la
  precarga: el nombre y el corte de ancho están en `inicio.html` y en `PRECARGA_PORTADA`. Se
  cachea un mes, así que una foto nueva lleva nombre nuevo.
- **Probar sin registrarse** (`src/demo`, `POST /api/demo/entrar`): cada visitante recibe una
  cuenta propia y desechable (`Usuario.pruebaVence`), sin contraseña utilizable, que se borra
  a las 24 h con todo lo suyo. Nunca una cuenta compartida: unos leerían lo que escriben
  otros. Lo que publica no sale en catálogo, ficha ajena, buscador ni sitemap: una consulta
  pública nueva de alojamientos tiene que excluirlo también.
- **Tres ofertas, una tabla** (`propiedades/ofertas.ts` en el backend, `nucleo/ofertas.ts` en el
  frontend): `Propiedad.tipo` es `ALOJAMIENTO`, `VEHICULO` o `EXPERIENCIA` y no cambia después de
  publicar. Comparten fotos, reservas, reseñas y chat; lo propio va en `detalles` (JSON) y lo
  valida `detallesDe()`. Categorías y servicios también tienen `tipo` y no se mezclan.
  `precioPorNoche` es por noche, por día o **por persona**, según el tipo.
- **Reservar una experiencia** es distinto: un solo día (la salida es el día siguiente) que
  comparten varios grupos hasta llenar `capacidad`. `disponibilidad` devuelve solo los días
  llenos y `ocupadas` la excluye solo si no le queda ni un día con cupo en el rango.
- **Cualquiera con vehículo puede ofrecerlo**, también como conductor, sin pedirle empresa ni
  registros: decisión del usuario (31/12/2026). La confianza la dan las **calificaciones**: solo
  reseña quien terminó su reserva, el catálogo sale por defecto con lo mejor calificado primero
  (`ordenarPorCalificacion`) y cada persona muestra el promedio de todo lo que ofrece.
- **Página del anfitrión** (`/anfitriones/:id`): solo existe para quien tiene algo publicado, no
  es de prueba ni está bloqueado, y nunca muestra el correo.
- `sembrarOfertas()` puso los vehículos y experiencias de demo una sola vez (31/12/2026): la
  señal es que ya haya categorías de esos tipos.
- Frontend Angular 20 **standalone + signals**, rutas con `loadComponent` (lazy), `@if`/`@for`
  (nunca `*ngIf`/`*ngFor`), `input()`/`output()` como funciones, OnPush.
- El backend sirve el build de Angular (un proceso, un puerto): `useStaticAssets` los
  archivos y `SpaController` (`src/spa`) el `index.html`. No `ServeStaticModule`, que
  respondía 200 con la home a cualquier ruta: `SpaController` responde 404 a lo que no está
  en `RUTAS_SPA` (mantenerla en sync con `app.routes.ts`), sirve `robots.txt` y
  `sitemap.xml`, y pone título, descripción e imagen de cada alojamiento en el HTML para las
  vistas previas de WhatsApp. `SpaModule` va **último** en AppModule: su ruta comodín no
  puede registrarse antes que las de la API. En desarrollo, `ng serve` usa
  `frontend/proxy.conf.json` para llegar al backend.
- Seguridad HTTP en `main.ts`: helmet con CSP en producción. **Un origen externo nuevo**
  (CDN, analítica, otro iframe) **hay que sumarlo a la CSP** o el navegador lo bloquea solo
  en producción. Swagger (`/api/docs`) existe solo fuera de producción. Login y registro
  tienen límite de intentos por IP (`@nestjs/throttler`).
- El sitio es una **demo de portafolio**: lo que publica el seed es ficticio y un aviso
  fijo bajo el header lo dice (`app.html`). No quitarlo mientras el catálogo no sea real.
  La publicidad de Crear Code va **discreta**, en el pie ("¿Quieres una así?" → WhatsApp) y al
  final del menú del celular, no en el aviso: el usuario no quiere nada invasivo.
- **Datos personales (Ley 1581)**: `/legales/politica-de-datos` y `/legales/terminos` (texto
  en sus plantillas, marcado REVISAR CON ABOGADO). El registro exige `aceptaPolitica: true` y
  guarda `politicaAceptadaEn` y `politicaVersion` (`auth/politica.ts`): si la política
  cambia, se sube esa versión. El servidor está en **EE. UU.** (transferencia internacional,
  declarada en la política). `/mi-cuenta`: cambiar la contraseña y eliminar la cuenta
  (borra sus alojamientos a mano, porque la relación es SET NULL, y lo demás cae por
  CASCADE). Un ADMIN no se elimina a sí mismo.
- **Analítica**: Plausible, sin cookies. Solo se carga si existe `PLAUSIBLE_DOMINIO`
  (deploy.yml); los eventos (`nucleo/analitica.ts`) son `ver_ficha`, `reserva_demo`,
  `probar_demo` y `clic_crear_code`, y en Plausible hay que crearlos como goals para verlos.
- **Datos estructurados** (schema.org) por ficha y en la home, desde `SpaController`. Sin
  `aggregateRating` ni `offers` (sin reseñas reales y con precios de ejemplo), y la descripción dice que
  el alojamiento es de demostración.
- **Lint en CI**: backend (`lint:revisar`, sin --fix) y frontend (angular-eslint, `lint`)
  corren antes de las pruebas; un error frena el despliegue.
- **Pruebas**: la suite que importa es `backend/test/reglas-negocio.e2e-spec.ts`
  (`npm run test:e2e -w backend`): levanta la API con SQLite en memoria y cubre reservas,
  reseñas, ocupantes, chat, eliminación de cuenta y el panel admin. Una regla de negocio nueva
  lleva su caso ahí. `npm test` (raíz o backend) no sirve: busca `.spec.ts` en
  `backend/src` y no hay ninguno. El frontend prueba con Karma el
  armazón, los precios, la lectura de filtros y el calendario.
- Estilos: variables de marca en `frontend/src/styles/_tokens.scss`, se importan con
  `@use 'tokens' as *;` (hay `stylePreprocessorOptions.includePaths` configurado, así que
  funciona desde cualquier profundidad). Nunca `@import` de Sass (deprecado).

## Identidad visual (aprobada, no rediseñar)

Paleta Cesar/Guajira: Cañaguate `#f0a600` (dorado, primario), Caribe `#0e7b78` (teal),
Guajira `#c1502e` (terracota, acentos), Noche `#16283f` (navbar/footer/texto), Arena
`#fbf2de` (fondo), Sierra `#2e6b4f`. Tipografía: Poppins para interfaz, stack serif
(`$fontSerif`) para el nombre de la marca y los títulos. **Sobre el dorado, texto Noche**
(`$buttonsText`), nunca blanco: blanco sobre #f0a600 mide 2,1:1 y no cumple WCAG. Logo: árbol de cañaguate
(`comun/canaguate-mark`); los favicons (`frontend/public/favicon.svg`, `.ico` y
`apple-touch-icon.png`) son ese mismo árbol: si cambia el logo, se regeneran.

Fotos del catálogo de demostración: **solo Pexels o propias**, nunca de anuncios reales
(las de Airbnb se quitaron por derechos de autor). Cada alojamiento del seed lleva `fotos`
(5: la ficha muestra una grande y cuatro pequeñas; la primera es la portada). El orden de
la galería es el del id (`imagenesOrdenadas`): la relación se carga sin ORDER BY. Cambiar el
seed no toca producción, que necesita su propio UPDATE o INSERT.

## Ubicaciones

- Las ubicaciones seleccionables son **los 1.122 municipios de Colombia** (DIVIPOLA del
  DANE, en `backend/src/database/datos/divipola.json`, 112 KB) **más destinos turísticos
  que no son municipios**: Palomino y Cabo de la Vela son corregimientos de Dibulla y
  Uribia, pero son los nombres por los que se busca alojamiento en La Guajira. Un buscador
  de hospedaje se organiza por destino, no por división política — de ahí el campo `tipo`
  ('Municipio', 'Isla', 'Área no municipalizada', 'Destino').
- **El dataset vive en el repositorio, no se consulta una API externa en tiempo real**: son
  datos que cambian cada varios años, y depender de un servicio ajeno significaría que
  nadie puede publicar si ese servicio está caído. (Se evaluó api-colombia.com: funciona
  pero no trae coordenadas, que el mapa necesita.)
- El seed de ubicaciones es **independiente** del de propiedades y ambos son idempotentes:
  se puede agregar un destino nuevo sin tocar las propiedades ya publicadas.
- La API **aplana** el municipio en las respuestas (`departamento` como texto, no objeto
  anidado) para que las vistas no cambien. `GET /api/municipios` acepta `departamentoId`
  (cascada al publicar) y `conPropiedades=true` (buscador: ofrecer los 1.122 municipios
  cuando en casi todos no hay nada sería inútil).

## Reglas de negocio (portadas de la versión original)

- **Reservas**: rango semiabierto `[entrada, salida)` — dos reservas se solapan si cada una
  empieza antes de que termine la otra; se puede entrar el mismo día que otro se va. Solapar
  responde 409. La validación no es a prueba de concurrencia (aceptable a este volumen).
- **Límites de reserva** (contra el abuso: bloquear calendarios o fabricar reseñas con
  estadías inventadas): entrada desde hoy y hasta un año adelante, máximo 30 noches (400);
  el dueño no reserva lo suyo (403); máximo 2 reservas por venir de un huésped en la misma
  propiedad (409). Solo se cancela lo que no ha empezado (409), salvo un admin. "Hoy" es
  el de Colombia (`comun/fechas.ts`), no el UTC del servidor.
- **Reseñas**: solo quien tuvo una reserva con `salida <= hoy` en esa propiedad (403 si no), y
  una sola por usuario y propiedad (409). El promedio de las tarjetas se pide en lote
  (`/api/resenas/resumen?propiedadIds=1,2,3`) para no hacer N+1.
- **Ocupantes** (`/api/reservas/propiedad/:id`): identifica a los huéspedes, así que es solo
  para el dueño de la propiedad o un admin (403 al resto). La disponibilidad
  (`/api/reservas/disponibilidad/:id`) es pública pero solo devuelve fechas, sin identidad.
- **Propiedades**: el dueño sale siempre del JWT, nunca del body. Editar una propiedad **no**
  toca su galería (las imágenes tienen sus propios endpoints).
- **Administración** (`/admin`, solo ADMIN; `src/admin`): ver todos los alojamientos,
  reservas, usuarios y reseñas; bloquear o desbloquear cuentas, cambiar el rol y borrar
  reseñas. Editar o borrar un alojamiento y cancelar una reserva **reutilizan** los
  endpoints de siempre, que ya dejan pasar a un ADMIN. Nadie cambia su propio rol ni se
  bloquea, y siempre queda al menos un ADMIN activo (409). Un ADMIN puede asignarle
  contraseña a otra cuenta (el sitio no envía correos de recuperación); la propia se cambia
  en Mi cuenta. Los usuarios **no se borran**,
  se bloquean: borrar se llevaría reservas y reseñas y dejaría alojamientos sin dueño.
  `JwtGuard` lee al usuario de la base en cada petición (no solo el token): un bloqueo o un
  cambio de rol surte efecto de inmediato. Subir la primera cuenta a ADMIN se hace en la
  base; las siguientes, desde el panel.
- **Chat**: una conversación por (propiedad, huésped); el dueño se resuelve desde la
  propiedad. Todos los endpoints validan participación (403 a terceros). La conversación
  **nace con el primer mensaje** (`POST /api/chats` con `propiedadId` y `cuerpo`); la ficha
  pregunta antes con `GET /api/chats/propiedad/:id` si ya existe. Antes se creaba al abrir
  la pantalla y dejaba hilos vacíos; la bandeja omite los que quedaron. El frontend
  actualiza por sondeo (hilo ~4 s, contador del header ~20 s), no WebSocket.

## Secretos

Nada de credenciales en el código: el repositorio es público y GitGuardian ya avisó una
vez por la contraseña del anfitrión de demostración, que estaba escrita en
`datos-demo.ts` (se corrigió y se rotó la de la base). Reglas:

- En desarrollo, `backend/.env` (ignorado por git; hay un `.env.example` versionado con
  los nombres y valores de ejemplo). Lo carga `import 'dotenv/config'` como primera línea
  de `main.ts`, antes de que cualquier módulo lea `process.env`.
- En producción las inyecta Kamal desde los secretos del repositorio en GitHub:
  `DATABASE_URL`, `JWT_SECRET` y `SEED_ADMIN_PASSWORD`. Sin `JWT_SECRET` la app no arranca (caería al secreto de
  desarrollo, que es público); sin `SEED_ADMIN_PASSWORD`, el seed de una base vacía falla
  en vez de inventar una contraseña de ADMIN y escribirla en los logs.
- La cuenta sembrada `anfitrion@delvallealmar.com` (`ADMIN_INICIAL`) nace **ADMIN** para
  que una base vacía tenga quien entre al panel; ya no es dueña de ningún alojamiento. Su
  contraseña nunca puede quedar en el repositorio ni ser adivinable.
- Los anfitriones de demo **no tienen contraseña en el código**: en producción se crean con
  una aleatoria que nadie conoce y un ADMIN les asigna una desde /admin → Usuarios (en
  desarrollo, `desarrollo-local`). Las asignadas se guardan fuera del repositorio.

## Convenciones

- Código y comentarios en español; comentar el porqué, no el qué.
- En los textos que ve el usuario (interfaz y mensajes de la API): **"alojamiento"**, no
  "propiedad", y **"anfitrión"**, no "dueño". En el código siguen `propiedad` y `duenio`.
  Los textos legales se dejan como están hasta la revisión del abogado.
- Listas alfabéticas (departamentos, municipios, categorías, servicios) se ordenan en Node
  con `Intl.Collator('es')` (`catalogo.controller.ts`), no con ORDER BY: el Postgres de
  producción ordena por bytes y ponía "Córdoba" después de "Cundinamarca".
- Nombres de archivo sin sufijo `.component`; clases con sufijo `Component`.
- Validación de entrada con class-validator en DTOs; el `ValidationPipe` global rechaza
  campos no declarados (`forbidNonWhitelisted`), así que el cliente no debe mandar extras.

## Despliegue

Servidor propio (159.195.235.225) con **Kamal 2** según `config/deploy.yml`. **Cada push a
`main` despliega** desde CI (pruebas → imagen → `kamal deploy`), así que un commit a `main` ya
es un despliegue a producción.

- Dominio **https://delvallealmar.com**, más `www`, que la app redirige con 301 al raíz
  (`main.ts`; `--canonical-host` no es clave de deploy.yml). kamal-proxy emite el
  certificado de Let's Encrypt. `canaguatetravel.com` y su `www` también están en `hosts:`,
  solo para tener certificado y redirigir. Como el servicio declara `hosts:`, ya no es el
  destino por omisión de kamal-proxy: la IP sola responde 404.
- Pendiente: el contenedor no tiene límite de memoria (`options: memory`); medir antes el
  arranque, que con `synchronize` y el seed pide más que el reposo. `deploy_timeout: 300`
  tampoco se ha ajustado: la idea es unas tres veces el arranque real.
- DNS en Cloudflare con la nube **gris** (solo DNS): con la naranja el certificado no se
  emite. Un nombre nuevo en `hosts:` se despliega solo después de que resuelva a la IP.
- `forward_headers: false` va siempre explícito (su valor por omisión cambia con `ssl`), y
  la app confía solo en proxies de red privada (`trust proxy` en `main.ts`).
- El servidor es de **producción compartida** con otras apps: no reiniciar kamal-proxy ni
  tocar la configuración de las demás.
- Secretos en GitHub: `SSH_PRIVATE_KEY`, `DATABASE_URL`, `JWT_SECRET`, `SEED_ADMIN_PASSWORD`.

`render.yaml` es de la etapa anterior (Render + Neon, hasta el 21/08/2026); se borra cuando
se confirme que el servicio de Render y la base de Neon están dados de baja. Build y start
siempre desde la raíz del monorepo (workspaces: instalar por subcarpeta rompe la resolución
de módulos). Node >= 24.15.0 (la CLI de Angular rechaza versiones menores).
