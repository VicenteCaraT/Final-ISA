# Final ISA — Proyectos y tareas

Monolito generado con **JHipster 9.4.0**, Spring Boot, Angular y PostgreSQL. Incluye autenticación JWT, CRUD de proyectos y tareas, tests unitarios e integración, Cypress, Playwright, PWA, ELK, GitHub Actions, JaCoCo y Dev Containers. SonarQube es opcional.

El modelo está en [app.jdl](app.jdl). Una tarea pertenece a un proyecto y tiene estado `PENDIENTE`, `EN_CURSO` o `HECHA`. **Un proyecto con tareas no puede eliminarse**: la API devuelve HTTP 400 y la interfaz muestra un mensaje.

## Arranque con Docker

Requisitos: Docker Engine con Compose v2. Para aplicación y base, reservar unos 2 GB de RAM; ELK agrega varios GB y una descarga considerable la primera vez.

```bash
cp .env.example .env
docker compose up -d --build --wait app
```

Abrir <http://localhost:8080>. Cuentas locales generadas: `admin / admin` y `user / user`. La base se publica en `localhost:5433` para evitar conflictos con otras instalaciones. Los datos persisten en el volumen `postgres-data`.

```bash
docker compose logs -f app
docker compose down
```

El Dockerfile compila frontend y backend en etapas separadas y ejecuta el JAR con un usuario sin privilegios. `.env` está ignorado por Git; sus valores de ejemplo y las cuentas iniciales son para la demostración local. Para un servidor público, cambiar credenciales, generar un JWT_SECRET aleatorio y configurar HTTPS.

## Desarrollo en Dev Containers

1. Instalar Docker, VS Code y la extensión Dev Containers.
2. Abrir el repositorio y ejecutar **Dev Containers: Reopen in Container**.
3. El entorno prepara Java 21, Node 24.18.0, Docker CLI, dependencias npm y Chromium.
4. La inicialización crea `.env` si no existe y levanta PostgreSQL automáticamente.
5. En una terminal, ejecutar `npm run backend:start`. En otra, `npm start -- --host 0.0.0.0 --open=false`.
6. Abrir <http://localhost:4200>.

El contenedor de desarrollo utiliza Docker del host y se une a la red de Compose para conectarse a `postgresql:5432`. Testcontainers accede a sus puertos publicados mediante `host.docker.internal`. La ruta del workspace se conserva para que los bind mounts de Compose funcionen también dentro del Dev Container.

Para desarrollo directamente en el host: Java 21, Node según `.nvmrc`, `npm ci`, PostgreSQL con el mismo Compose y los dos comandos de desarrollo anteriores. Si hay varias instalaciones Java, seleccionar Java 21 antes de ejecutar Maven. No es necesario instalar Maven globalmente: se incluye `mvnw`.

Regeneración del modelo, cuando sea necesario:

```bash
npx jhipster jdl app.jdl --skip-git --skip-install
```

Revisar los cambios antes de aceptar sobrescrituras: las reglas de negocio y las configuraciones agregadas son código propio sobre la base generada.

## Pruebas y cobertura

```bash
npm run lint
npm run test:unit
npm run test:backend
npm run test:integration
```

Las pruebas de integración requieren Docker: Testcontainers crea una base PostgreSQL independiente, sin usar los datos de demostración. JaCoCo produce `target/site/jacoco/index.html` y `target/site/jacoco/jacoco.xml`; la cobertura de integración se encuentra en `target/site/jacoco-it/`. La cobertura frontend se genera en `target/test-results/`.

Con la aplicación de producción ejecutándose en el puerto 8080:

```bash
npx playwright install --with-deps chromium
npm run e2e:cypress:demo
npm run e2e:playwright
```

Cypress y Playwright inician sesión desde la interfaz, crean un proyecto y una tarea y cambian su estado a `HECHA`. Usan nombres únicos y eliminan sus datos al finalizar. Playwright también verifica el rechazo de eliminación de un proyecto con tareas y la recarga offline de la PWA. Cypress usa Electron incluido para que no sea necesario instalar Chrome por separado.

Reportes y evidencias: `target/cypress/`, `target/playwright/`, `target/surefire-reports/` y `target/failsafe-reports/`. Para abrir el reporte Playwright: `npx playwright show-report target/playwright/report`.

El flujo E2E principal usa las cuentas locales generadas. Playwright permite sobrescribir `E2E_BASE_URL`, `E2E_USERNAME` y `E2E_PASSWORD` mediante variables de entorno.

## PWA

El service worker se genera y registra **en producción**. `npm start` usa desarrollo y no es la forma de verificar la PWA.

1. Arrancar la aplicación con Docker y abrirla en Chrome o Chromium desde `localhost:8080`.
2. Esperar a que termine la descarga inicial; comprobar Manifest y Service Workers en DevTools → Application.
3. Instalar desde el menú del navegador, cuando esté disponible.
4. Iniciar sesión y visitar los listados de proyectos y tareas con conexión.
5. Activar Offline en DevTools y recargar: la interfaz y las listas previamente cargadas permanecen disponibles. Se muestra un aviso offline. Crear, editar o eliminar agrega operaciones a una cola persistente; al reconectar se envían al servidor.

El service worker almacena los archivos de la interfaz. Los datos y una cola de creaciones, ediciones y eliminaciones se guardan en **IndexedDB**, separados por usuario. Con una sesión previamente iniciada y un token vigente se puede trabajar offline; al volver la conexión la aplicación envía los cambios en orden, reasigna los IDs temporales y retira cada operación confirmada. Si detecta un conflicto o un rechazo del servidor, conserva los pendientes y muestra el problema. Ver [la explicación y demostración de sincronización](docs/offline-sync.md).

La cola persiste al recargar o cerrar sesión y se recupera al volver a entrar con el mismo usuario. La sincronización requiere la aplicación abierta y una sesión válida; no utiliza Workbox ni Background Sync. Los datos locales no están cifrados y limpiar los datos del navegador elimina pendientes no enviados.

## Logs con ELK

La aplicación emite logs por stdout y, al habilitar ELK, los envía también a Logstash por TCP con JSON. Logstash los indexa en Elasticsearch y Kibana permite consultarlos.

```bash
LOGSTASH_ENABLED=true docker compose --profile elk up -d --wait app elasticsearch logstash kibana
```

Ejecutar `npm run logs:setup` para crear la vista automáticamente, o crearla a mano:

Abrir <http://localhost:5601>. En **Stack Management → Data Views**, crear `final-isa-*` usando `@timestamp` como campo temporal. En **Discover**, seleccionar esa vista y buscar `message : "project_created*"` o `message : "task_updated*"`. Crear un proyecto y actualizar una tarea desde la aplicación para generar eventos.

Los eventos incluyen `app_name`, fecha, nivel, logger e identificadores técnicos. Los eventos de negocio no incluyen títulos, descripciones, contraseñas ni tokens.

```bash
curl 'http://localhost:9200/final-isa-*/_count'
docker compose logs --tail 50 logstash
LOGSTASH_ENABLED=false docker compose up -d app
docker compose --profile elk stop kibana logstash elasticsearch
```

Elasticsearch y Kibana se publican únicamente en localhost; la configuración sin autenticación está destinada a esta demostración local. ELK no es necesario para desarrollar ni para ejecutar los E2E.

## Integración continua

[.github/workflows/ci.yml](.github/workflows/ci.yml) se ejecuta en pushes a `main`/`master`, pull requests y manualmente. Instala dependencias, ejecuta lint, tests frontend y backend con integración y JaCoCo, construye la PWA y el JAR, levanta la aplicación, corre Cypress y Playwright y construye la imagen Docker. Publica reportes y logs incluso si una etapa falla.

La ejecución en GitHub requiere que los archivos estén subidos al repositorio; una configuración local no equivale a una ejecución remota exitosa.

## SonarQube opcional

```bash
docker compose --profile quality up -d sonarqube
```

Abrir <http://localhost:9000>, completar la configuración inicial y crear un token. Con los tests y la cobertura ya generados:

```bash
export SONAR_TOKEN='token-creado-en-sonarqube'
./mvnw -B -ntp -Dskip.installnodenpm -Dskip.npm sonar:sonar -Dsonar.host.url=http://localhost:9000
```

El análisis utiliza `sonar-project.properties` y los XML de JaCoCo. El token no se guarda en el repositorio. SonarQube no bloquea el desarrollo ni CI.

## Entrega y demostración

Para estudiar y defender el código, ver la **[guía completa del final](docs/guia-final.md)**: arquitectura, Angular, JWT, PWA, tests, ELK, Docker, CI y preguntas frecuentes.

Ver [docs/12-factores.md](docs/12-factores.md), [docs/demo.md](docs/demo.md) y [docs/verificacion.md](docs/verificacion.md).
