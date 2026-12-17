# Guía de estudio y defensa — Final ISA

Esta guía explica la implementación real del repositorio: qué hace, cómo se conectan sus partes, qué archivos mostrar y qué podés responder durante la defensa. Las rutas de este documento son relativas a `docs/`; los comandos se ejecutan desde la raíz del proyecto.

## Índice

1. [Qué hace la aplicación](#1-qué-hace-la-aplicación)
2. [Tecnologías y arquitectura](#2-tecnologías-y-arquitectura)
3. [Mapa del repositorio](#3-mapa-del-repositorio)
4. [JDL, entidades y base de datos](#4-jdl-entidades-y-base-de-datos)
5. [Recorrido de una petición](#5-recorrido-de-una-petición)
6. [Frontend Angular](#6-frontend-angular)
7. [Autenticación y autorización](#7-autenticación-y-autorización)
8. [PWA, manifest, service worker y Workbox](#8-pwa-manifest-service-worker-y-workbox)
9. [Pruebas unitarias e integración](#9-pruebas-unitarias-e-integración)
10. [E2E con Cypress y Playwright](#10-e2e-con-cypress-y-playwright)
11. [Logs y ELK en Docker](#11-logs-y-elk-en-docker)
12. [Docker y Dev Containers](#12-docker-y-dev-containers)
13. [Integración continua y calidad](#13-integración-continua-y-calidad)
14. [12 factores y límites del alcance](#14-12-factores-y-límites-del-alcance)
15. [Preguntas típicas del final](#15-preguntas-típicas-del-final)
16. [Recorrido recomendado para mostrar código](#16-recorrido-recomendado-para-mostrar-código)

## 1. Qué hace la aplicación

Es un gestor de proyectos y tareas. Permite iniciar sesión, crear proyectos, agregar tareas a un proyecto, consultar y editar datos, cambiar el estado de una tarea y eliminar registros.

El modelo funcional es pequeño:

| Elemento     | Datos y comportamiento                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Proyecto     | ID generado, nombre obligatorio de hasta 100 caracteres y descripción opcional de hasta 2000.                                           |
| Tarea        | ID generado, título obligatorio de hasta 150 caracteres, descripción opcional de hasta 2000, estado obligatorio y proyecto obligatorio. |
| Estado       | `PENDIENTE`, `EN_CURSO` o `HECHA`.                                                                                                      |
| Regla propia | No se puede eliminar un proyecto mientras tenga tareas asociadas.                                                                       |

No hay restricciones especiales entre estados: se puede seleccionar cualquiera de los tres. Tampoco hay asignación de tareas a usuarios ni filtrado por propietario. Los usuarios autenticados comparten los proyectos y tareas; la autenticación no implica aislamiento de datos por usuario.

El flujo de demostración es: iniciar sesión → crear proyecto → crear tarea PENDIENTE → editarla a HECHA → intentar borrar el proyecto → recibir el rechazo → borrar la tarea → borrar el proyecto.

**Respuesta breve para presentar el trabajo:**

> Es un monolito JHipster con frontend Angular y backend Spring Boot. Gestiona proyectos y tareas en PostgreSQL, autentica con JWT y agrega una regla de negocio comprobada con tests. Integra una PWA, pruebas E2E con dos herramientas, logs centralizados en ELK mediante Docker y CI con GitHub Actions.

## 2. Tecnologías y arquitectura

| Tecnología                  | Función concreta                                                                   | Dónde se declara                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| JHipster 9.4.0              | Genera la base del proyecto, autenticación, CRUD, configuración y tests iniciales. | [app.jdl](../app.jdl), [.yo-rc.json](../.yo-rc.json), [package.json](../package.json). |
| Angular 22.1.6              | Interfaz SPA que corre en el navegador.                                            | [package.json](../package.json), [angular.json](../angular.json).                      |
| TypeScript, HTML y SCSS     | Lógica, plantillas y estilos del frontend.                                         | [src/main/webapp](../src/main/webapp).                                                 |
| Bootstrap y ng-bootstrap    | Estilos y componentes visuales, incluidos diálogos.                                | `package.json` y componentes Angular.                                                  |
| RxJS y signals              | Operaciones asíncronas y estado reactivo de la interfaz.                           | Servicios y componentes Angular.                                                       |
| Java 21 y Spring Boot 4.1.1 | Backend HTTP y configuración de la aplicación.                                     | [pom.xml](../pom.xml).                                                                 |
| Spring MVC                  | Controladores REST que reciben y responden HTTP/JSON.                              | `src/main/java/ar/edu/um/finalisa/web/rest/`.                                          |
| Spring Security y JWT       | Autenticación y permisos de acceso.                                                | `config/SecurityConfiguration.java` y `config/SecurityJwtConfiguration.java`.          |
| Spring Data JPA e Hibernate | Acceso a datos y mapeo entre objetos y tablas.                                     | Paquetes `repository` y `domain`.                                                      |
| PostgreSQL                  | Persistencia de proyectos, tareas y usuarios.                                      | [compose.yml](../compose.yml).                                                         |
| Liquibase                   | Versiona y aplica cambios del esquema de base de datos.                            | `src/main/resources/config/liquibase/`.                                                |
| Maven y npm                 | Dependencias, compilación y comandos automatizados.                                | `pom.xml`, `package.json`, `package-lock.json`.                                        |

Es un **monolito**, con capas internas. En producción, Angular se compila a archivos estáticos que se incluyen en el mismo JAR que el backend. No hace falta un servidor Node para ejecutar la imagen final: su proceso principal es Java.

```mermaid
flowchart LR
    Browser["Navegador: Angular + PWA"] -->|"HTTP / JSON + JWT"| Security["Spring Security"]
    Security --> REST["Controladores REST"]
    REST --> Service["Servicios y reglas de negocio"]
    Service --> Repo["Repositorios Spring Data JPA"]
    Repo --> DB[(PostgreSQL)]
    Service --> Logger["SLF4J / Logback"]
    Logger --> Stdout["stdout del contenedor"]
    Logger -->|"JSON / TCP"| Logstash["Logstash"]
    Logstash --> ES[(Elasticsearch)]
    ES --> Kibana["Kibana"]
```

La aplicación Java, PostgreSQL, Elasticsearch, Logstash y Kibana son contenedores separados. Eso no convierte al sistema de negocio en microservicios: separar infraestructura en contenedores es distinto de dividir funcionalidades de negocio en servicios desplegables independientes.

## 3. Mapa del repositorio

| Ruta                                                                    | Qué contiene y para qué sirve                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [app.jdl](../app.jdl)                                                   | Modelo declarativo y opciones de generación.                                                      |
| [.jhipster](../.jhipster)                                               | Metadatos JSON de las entidades que utiliza el generador.                                         |
| [.yo-rc.json](../.yo-rc.json)                                           | Opciones de la aplicación generada y versión de JHipster.                                         |
| [src/main/java/ar/edu/um/finalisa](../src/main/java/ar/edu/um/finalisa) | Código Java del backend.                                                                          |
| [src/main/resources](../src/main/resources)                             | Configuración Spring, logging, traducciones del servidor y migraciones.                           |
| [src/main/webapp](../src/main/webapp)                                   | Código fuente del frontend y recursos de la PWA.                                                  |
| [src/test/java](../src/test/java)                                       | Tests Java unitarios, de arquitectura e integración.                                              |
| [src/test/javascript/cypress](../src/test/javascript/cypress)           | E2E Cypress, configuración de soporte y fixtures.                                                 |
| [src/test/javascript/playwright](../src/test/javascript/playwright)     | E2E Playwright y test offline.                                                                    |
| [Dockerfile](../Dockerfile)                                             | Construye la imagen de la aplicación.                                                             |
| [compose.yml](../compose.yml)                                           | Despliegue utilizado en este trabajo: app, PostgreSQL y perfiles opcionales.                      |
| [docker/logstash/pipeline.conf](../docker/logstash/pipeline.conf)       | Entrada y salida del pipeline de logs.                                                            |
| [.devcontainer](../.devcontainer)                                       | Entorno reproducible de desarrollo.                                                               |
| [.github/workflows/ci.yml](../.github/workflows/ci.yml)                 | Pipeline de GitHub Actions.                                                                       |
| [scripts/setup-kibana.mjs](../scripts/setup-kibana.mjs)                 | Crea la vista de datos en Kibana.                                                                 |
| `target/`                                                               | Resultado generado: clases, frontend compilado, JAR, cobertura y reportes. Está ignorado por Git. |
| `node_modules/`                                                         | Dependencias npm instaladas; no es código propio ni se versiona.                                  |

`src/main/docker/` contiene configuraciones adicionales que generó JHipster, como monitoring y Sonar. **Para la demostración del trabajo se usa el `compose.yml` de la raíz**. Algunos scripts originales del generador siguen apuntando a `src/main/docker/`; preferí los comandos documentados aquí y en el README para no levantar otro despliegue con otros puertos.

## 4. JDL, entidades y base de datos

### Qué es JDL

JDL significa JHipster Domain Language. Describe entidades, campos, validaciones, relaciones y opciones de la aplicación. No es el esquema SQL ejecutándose ni el archivo que consulta Spring en cada petición: es una entrada para generar código.

En [app.jdl](../app.jdl) se elige monolito, Angular, JWT, Maven, PostgreSQL y servicios de clase. La relación `Task{project(name) required} to Project` establece que cada tarea requiere un proyecto y usa su nombre para representarlo en la interfaz.

```mermaid
classDiagram
    class Project {
        Long id
        String name
        String description
    }
    class Task {
        Long id
        String title
        String description
        TaskStatus status
        Project project
    }
    Project "1" <-- "0..*" Task : pertenece a
```

La cardinalidad permite varias tareas por proyecto. En Java, la asociación está representada en `Task` con `@ManyToOne(optional = false)`; no hace falta que `Project` tenga una colección `tasks` para que exista esa relación en la base.

### Qué archivos mostrar

- [Project.java](../src/main/java/ar/edu/um/finalisa/domain/Project.java): entidad del proyecto.
- [Task.java](../src/main/java/ar/edu/um/finalisa/domain/Task.java): entidad y relación con el proyecto.
- [TaskStatus.java](../src/main/java/ar/edu/um/finalisa/domain/enumeration/TaskStatus.java): valores del estado.
- [ProjectRepository.java](../src/main/java/ar/edu/um/finalisa/repository/ProjectRepository.java): repositorio del proyecto.
- [TaskRepository.java](../src/main/java/ar/edu/um/finalisa/repository/TaskRepository.java): repositorio de tareas y consulta `existsByProjectId`.
- [master.xml](../src/main/resources/config/liquibase/master.xml): orden de migraciones Liquibase.

Anotaciones que conviene reconocer:

| Anotación                      | Significado                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| `@Entity` / `@Table`           | La clase se persiste mediante JPA en una tabla.                                     |
| `@Id` / `@GeneratedValue`      | Clave primaria y generación automática del identificador.                           |
| `@NotNull` / `@Size`           | Validaciones de valores recibidos.                                                  |
| `@Column(nullable = false)`    | Mapeo de la columna y restricción de nulabilidad.                                   |
| `@Enumerated(EnumType.STRING)` | Persiste el nombre del estado, por ejemplo `HECHA`, en vez de su posición numérica. |
| `@ManyToOne`                   | Varias tareas pueden referenciar el mismo proyecto.                                 |

Liquibase aplica los XML de `config/liquibase/changelog/`, que crean tablas y la clave foránea. Registra qué cambios ya ejecutó, por lo que reiniciar la aplicación no significa recrear toda la base. Los CSV iniciales incluyen los usuarios y autoridades de la demostración.

**JPA** es la API de persistencia; **Hibernate** es su implementación; **Spring Data JPA** facilita implementar repositorios. Un método como `existsByProjectId` permite expresar una consulta por el nombre del método; las consultas `@Query` de `TaskRepository` también muestran carga de relaciones mediante `join fetch`.

## 5. Recorrido de una petición

Ejemplo: el usuario guarda una tarea.

1. El formulario Angular obtiene título, estado y proyecto.
2. Su servicio Angular realiza `POST /api/tasks` para crear o `PUT /api/tasks/{id}` para actualizar.
3. El interceptor agrega `Authorization: Bearer ...`.
4. Spring Security valida el token y el acceso.
5. `TaskResource` recibe el JSON, lo convierte a un objeto y aplica validaciones mediante `@Valid`.
6. `TaskService` ejecuta la operación dentro de una transacción.
7. `TaskRepository` persiste el objeto mediante JPA/Hibernate en PostgreSQL.
8. El backend responde JSON y un estado HTTP; Angular actualiza la pantalla.

| Capa         | Archivo de ejemplo                                                                        | Responsabilidad                                    |
| ------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------- |
| HTTP         | [TaskResource.java](../src/main/java/ar/edu/um/finalisa/web/rest/TaskResource.java)       | Rutas, validación de la petición y respuesta HTTP. |
| Negocio      | [TaskService.java](../src/main/java/ar/edu/um/finalisa/service/TaskService.java)          | Operaciones de aplicación y transacciones.         |
| Persistencia | [TaskRepository.java](../src/main/java/ar/edu/um/finalisa/repository/TaskRepository.java) | Consultas y acceso a datos.                        |
| Modelo       | [Task.java](../src/main/java/ar/edu/um/finalisa/domain/Task.java)                         | Campos y relaciones persistentes.                  |

`@RestController` expone HTTP/JSON, `@RequestMapping` define rutas, `@Service` registra servicios Spring y `@Transactional` delimita transacciones. La inyección por constructor permite recibir repositorios sin crearlos manualmente y reemplazarlos por mocks en una prueba.

Las rutas de proyectos siguen el mismo esquema con `/api/projects`. Crear devuelve 201; consultar o actualizar correctamente, 200; eliminar correctamente, 204. Una consulta individual inexistente puede devolver 404. La validación de IDs en actualizaciones tiene comprobaciones explícitas que pueden devolver 400: no hay que asumir que todos los casos de inexistencia usan el mismo estado.

### Regla de negocio propia

En [ProjectService.java](../src/main/java/ar/edu/um/finalisa/service/ProjectService.java), `delete(id)` consulta `taskRepository.existsByProjectId(id)`. Si existen tareas, lanza [ProjectHasTasksException.java](../src/main/java/ar/edu/um/finalisa/service/ProjectHasTasksException.java). Si no existen, elimina el proyecto.

[ExceptionTranslator.java](../src/main/java/ar/edu/um/finalisa/web/rest/errors/ExceptionTranslator.java) traduce la excepción de negocio a una respuesta HTTP 400 con la clave `error.projecthastasks`. La interfaz la presenta mediante sus componentes de alertas y traducciones, por ejemplo [i18n/es/error.json](../src/main/webapp/i18n/es/error.json).

La regla está en el backend para que también se aplique si alguien llama a la API sin usar la pantalla. La clave foránea en PostgreSQL mantiene además la integridad referencial. La excepción del servicio no depende de la capa HTTP; el traductor es quien conoce cómo representarla para el cliente.

Los CRUD de Project y Task intercambian las entidades directamente; no se configuraron DTOs propios para estas dos entidades. Los DTOs y mappers de usuarios pertenecen a la parte generada de administración/autenticación.

## 6. Frontend Angular

Es una **SPA**: Angular controla la navegación y cambia vistas en el navegador. La dirección `/task` es una ruta de interfaz; `/api/tasks` es un recurso del backend. No son el mismo endpoint.

| Archivo o carpeta                                                                        | Qué explicar                                                           |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [main.ts](../src/main/webapp/main.ts)                                                    | Entrada del frontend y arranque de Angular.                            |
| [app.config.ts](../src/main/webapp/app/app.config.ts)                                    | Providers de router, HTTP, interceptores, traducción y service worker. |
| [app.routes.ts](../src/main/webapp/app/app.routes.ts)                                    | Rutas principales: inicio, login, cuenta, administración y entidades.  |
| [entity.routes.ts](../src/main/webapp/app/entities/entity.routes.ts)                     | Rutas de proyectos y tareas.                                           |
| [task.routes.ts](../src/main/webapp/app/entities/task/task.routes.ts)                    | Listado, detalle, creación y edición; guards y resolución de datos.    |
| [task-update.ts](../src/main/webapp/app/entities/task/update/task-update.ts)             | Lógica del formulario y selección de crear/actualizar.                 |
| [task-update.html](../src/main/webapp/app/entities/task/update/task-update.html)         | Campos y botones visibles.                                             |
| [task-form.service.ts](../src/main/webapp/app/entities/task/update/task-form.service.ts) | Construcción del formulario reactivo y validadores.                    |
| [task.service.ts](../src/main/webapp/app/entities/task/service/task.service.ts)          | Llamadas HTTP, `Observable` y recursos reactivos de listado.           |
| `app/entities/project/`                                                                  | Misma organización para proyectos.                                     |
| `app/core/`                                                                              | Autenticación, interceptores y utilidades centrales.                   |
| `app/shared/`                                                                            | Alertas, traducciones, fechas y componentes reutilizados.              |
| `app/layouts/`                                                                           | Navbar, estructura y páginas de error.                                 |
| `i18n/es/` e `i18n/en/`                                                                  | Traducciones de la interfaz.                                           |

Los componentes declaran sus dependencias mediante `imports`. `signal` guarda estado reactivo y `computed` deriva valores. RxJS aparece en las respuestas HTTP y sus transformaciones; los formularios reactivos reúnen los valores y validadores en un `FormGroup`.

Los guards ayudan a controlar navegación y experiencia de usuario; la protección real de la API está en Spring Security. Ocultar un botón o impedir una ruta en Angular no protege por sí solo un endpoint.

[proxy.config.mjs](../proxy.config.mjs) resuelve el acceso al backend durante desarrollo. [SpaWebFilter.java](../src/main/java/ar/edu/um/finalisa/web/filter/SpaWebFilter.java) permite que una recarga directa de una ruta de interfaz llegue a `index.html`, excluyendo rutas de API y archivos. En producción, [StaticResourcesWebConfiguration.java](../src/main/java/ar/edu/um/finalisa/config/StaticResourcesWebConfiguration.java) configura recursos estáticos y caché HTTP.

## 7. Autenticación y autorización

El login envía credenciales a `POST /api/authenticate`. [AuthenticateController.java](../src/main/java/ar/edu/um/finalisa/web/rest/AuthenticateController.java) delega la autenticación a Spring Security y genera el JWT. La respuesta contiene `id_token`.

| Archivo                                                                                                     | Función                                                                                      |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [SecurityConfiguration.java](../src/main/java/ar/edu/um/finalisa/config/SecurityConfiguration.java)         | Permisos de endpoints, BCrypt, política stateless y validación JWT mediante resource server. |
| [SecurityJwtConfiguration.java](../src/main/java/ar/edu/um/finalisa/config/SecurityJwtConfiguration.java)   | Encoder/decoder y clave de firma obtenida de configuración.                                  |
| [DomainUserDetailsService.java](../src/main/java/ar/edu/um/finalisa/security/DomainUserDetailsService.java) | Carga usuarios y autoridades desde persistencia.                                             |
| [auth-jwt.service.ts](../src/main/webapp/app/core/auth/auth-jwt.service.ts)                                 | Login HTTP y recepción del token.                                                            |
| [state-storage.service.ts](../src/main/webapp/app/core/auth/state-storage.service.ts)                       | Guarda el token en localStorage si hay remember-me o sessionStorage en caso contrario.       |
| [auth.interceptor.ts](../src/main/webapp/app/core/interceptor/auth.interceptor.ts)                          | Agrega el Bearer token a las peticiones correspondientes.                                    |

JWT está firmado: el servidor verifica su integridad y expiración. Su contenido no debe considerarse cifrado. BCrypt guarda hashes de contraseñas; no se necesita recuperar la contraseña original para compararla.

`STATELESS` significa que no se mantiene una sesión HTTP de usuario en el servidor entre peticiones. El token viaja en cada petición. Al cerrar sesión, el cliente borra el token; no hay una lista propia de revocación inmediata de todos los JWT ya emitidos.

Las rutas `/api/admin/**` requieren autoridad de administrador y las rutas de negocio `/api/**` requieren autenticación. Las cuentas `admin/admin` y `user/user` son de demostración. El proyecto no usa un proveedor OAuth externo como Keycloak, aunque internamente Spring emplee su soporte de resource server para validar JWT.

## 8. PWA, manifest, service worker y Workbox

### Qué se implementó

La aplicación utiliza **`@angular/service-worker`**. **No se utilizó Workbox**, ni existe una configuración propia de Workbox: el worker y su manifiesto de recursos se generan con las herramientas de Angular.

Una PWA sigue siendo una aplicación web. El manifest aporta metadatos de instalación y el service worker permite interceptar peticiones y servir recursos de su caché. La interfaz se puede instalar y cargar después de una visita inicial sin conexión; se agregó edición y sincronización mediante IndexedDB y una cola propia, documentada en [offline-sync.md](offline-sync.md).

### Dónde está cada pieza

| Archivo                                                                                  | Qué hace                                                                                                                                                   |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [manifest.webapp](../src/main/webapp/manifest.webapp)                                    | Nombre, nombre corto, iconos, colores, `start_url`, `scope` y modo `standalone`. La extensión es `.webapp`, pero el contenido es un Web App Manifest JSON. |
| [index.html](../src/main/webapp/index.html)                                              | Vincula el manifest con `<link rel="manifest">`, define viewport y metadatos.                                                                              |
| [content/images](../src/main/webapp/content/images)                                      | Iconos PNG referenciados por el manifest, incluidos tamaños 192 y 512.                                                                                     |
| [app.config.ts](../src/main/webapp/app/app.config.ts)                                    | Registra `ngsw-worker.js` mediante `provideServiceWorker`.                                                                                                 |
| [environment.ts](../src/main/webapp/environments/environment.ts)                         | Configuración de producción: `DEBUG_INFO_ENABLED: false`.                                                                                                  |
| [environment.development.ts](../src/main/webapp/environments/environment.development.ts) | Configuración de desarrollo: `DEBUG_INFO_ENABLED: true`.                                                                                                   |
| [angular.json](../angular.json)                                                          | La configuración `production` activa `serviceWorker: "ngsw-config.json"` y genera archivos con hash.                                                       |
| [ngsw-config.json](../ngsw-config.json)                                                  | Define qué recursos cachea Angular y qué navegaciones puede resolver.                                                                                      |
| `target/classes/static/ngsw-worker.js`                                                   | Implementación del worker generada durante el build; no se escribe a mano.                                                                                 |
| `target/classes/static/ngsw.json`                                                        | Inventario generado de URLs y hashes para administrar la versión cacheada. Es distinto del manifest de instalación.                                        |

El registro se habilita con `enabled: !environment.DEBUG_INFO_ENABLED` y usa `registerImmediately`. En desarrollo queda deshabilitado. **`npm start` no es la prueba del comportamiento PWA de producción**.

### Cómo funciona la caché

En `ngsw-config.json`:

- El grupo `app` usa `installMode: prefetch`: descarga el HTML, manifest, CSS y JavaScript indicados para preparar la aplicación.
- El grupo `assets` usa instalación `lazy`: guarda sus recursos cuando se solicitan. Para una versión nueva tiene `updateMode: prefetch` sobre recursos previamente cacheados que corresponda actualizar.
- `navigationUrls` excluye `/api/**`, `/management/**`, `/swagger-ui/**` y rutas con apariencia de archivo.
- No se definieron `dataGroups` para guardar respuestas de la API. Los datos y las operaciones offline se resuelven en Angular mediante IndexedDB y un interceptor, no mediante dataGroups.

La caché HTTP del navegador, configurada por encabezados del servidor, y la caché administrada por el service worker son mecanismos distintos. `StaticResourcesWebConfiguration` participa en la primera; `ngsw-config.json` gobierna la segunda.

Cuando se publica un nuevo build, `ngsw.json` y los hashes permiten detectar una nueva versión. No se agregó una interfaz propia con `SwUpdate` para avisar o forzar una actualización. No se agregaron push notifications ni la API Background Sync. Los datos y operaciones pendientes sí se guardan en IndexedDB, mediante la implementación propia que se explica a continuación.

### Datos y sincronización offline

La implementación actual utiliza **IndexedDB** y una cola persistente por usuario, no localStorage para los datos de dominio. Permite consultar, crear, editar y eliminar; cuando vuelve la conexión envía los cambios al endpoint autenticado `/api/offline-sync`. El servidor guarda acuses por UUID para evitar duplicados y comprueba la copia base del registro para detectar conflictos. Los pendientes se conservan si se pierde la red, expira la sesión o se rechaza una operación. La cola no se borra al cerrar sesión: se recupera al iniciar otra con el mismo usuario.

Los archivos, el modelo de datos, las reglas y la demostración están detallados en [offline-sync.md](offline-sync.md). El service worker conserva los archivos de Angular; IndexedDB conserva datos y operaciones. Esta sincronización no utiliza Workbox ni Background Sync y requiere la aplicación abierta.

### Cómo mostrarlo

```bash
# Si todavía no existe .env, copiar .env.example a .env.
docker compose up -d --build --wait app
```

Abrir `http://localhost:8080` en Chrome/Chromium. En DevTools → **Application**:

1. En Manifest, mostrar nombre, iconos y modo standalone.
2. En Service Workers, mostrar el worker registrado y la página controlada.
3. En Cache Storage, mostrar cachés `ngsw` y recursos descargados.
4. Esperar a que se complete la descarga inicial.
5. Activar modo Offline y recargar: debe aparecer la interfaz.
6. Volver a habilitar la red antes de probar operaciones de negocio.

Para instalar, usar la opción de instalación que muestre el navegador. Fuera de localhost se requiere un contexto seguro, normalmente HTTPS. Instalar no transforma la aplicación en un binario nativo independiente del navegador.

**Detalle importante:** que `navigator.serviceWorker.ready` resuelva no garantiza que todos los recursos iniciales hayan terminado de descargarse. El test offline espera también la caché de recursos antes de desconectar; de lo contrario produciría un fallo por cortar la conexión demasiado pronto.

## 9. Pruebas unitarias e integración

### Ubicación y herramientas

| Tipo               | Ubicación                                                                                                                       | Herramientas y alcance                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Unitarias Java     | `src/test/java/ar/edu/um/finalisa/**/*Test.java` y otros nombres de tests unitarios.                                            | JUnit Jupiter, Mockito y AssertJ; prueban comportamientos acotados. |
| Arquitectura Java  | [TechnicalStructureTest.java](../src/test/java/ar/edu/um/finalisa/TechnicalStructureTest.java)                                  | ArchUnit verifica dependencias permitidas entre capas.              |
| Integración Java   | Archivos `*IT.java`, por ejemplo [ProjectResourceIT.java](../src/test/java/ar/edu/um/finalisa/web/rest/ProjectResourceIT.java). | Spring Boot Test, MockMvc y PostgreSQL real en Testcontainers.      |
| Unitarias frontend | Archivos `*.spec.ts` junto a componentes y servicios en `src/main/webapp/app/`.                                                 | Vitest, Angular TestBed y mocks HTTP. No abren un navegador E2E.    |

[angular.json](../angular.json) configura el runner Vitest; [vitest-base.config.ts](../vitest-base.config.ts) agrega resolución de traducciones y ubicación de cobertura. No se configuró Karma/Jasmine como runner de este proyecto.

### Ejemplo unitario propio

[ProjectServiceTest.java](../src/test/java/ar/edu/um/finalisa/service/ProjectServiceTest.java) construye el servicio con repositorios simulados mediante `@Mock` y `MockitoExtension`.

- Si `existsByProjectId(1L)` devuelve `true`, verifica la excepción y que **nunca** se llame a `deleteById`.
- Si devuelve `false`, verifica que se llame a `deleteById(1L)`.

El test aísla la regla de negocio: no arranca PostgreSQL ni necesita que Docker esté activo. `when(...).thenReturn(...)` configura el doble; `verify(...)` comprueba interacciones y AssertJ comprueba el resultado o excepción.

### Ejemplo de integración propio

En `ProjectResourceIT`, `cannotDeleteProjectWithTasks` persiste proyecto y tarea, realiza un DELETE con MockMvc y verifica HTTP 400, `error.projecthastasks` y que el proyecto siga existiendo.

[IntegrationTest.java](../src/test/java/ar/edu/um/finalisa/IntegrationTest.java) reúne la configuración Spring para las pruebas. [DatabaseTestcontainer.java](../src/test/java/ar/edu/um/finalisa/config/DatabaseTestcontainer.java) crea un PostgreSQL Docker y `@ServiceConnection` conecta Spring a ese contenedor. Es una base independiente de la que usa la demostración.

MockMvc ejercita el procesamiento HTTP de Spring dentro del proceso de prueba; no es un navegador ni implica levantar un servidor externo en el puerto 8080. `@WithMockUser` proporciona un usuario de prueba para seguridad en esos tests; eso no sustituye el login real de los E2E. Los tests transaccionales permiten revertir sus cambios al finalizar.

### Comandos y reportes

```bash
npm run lint
npm run test:unit
npm run test:backend
npm run test:integration
```

- `test:backend` ejecuta Maven `test`: pruebas unitarias.
- `test:integration` ejecuta Maven `verify`: incluye unitarias y la fase de integración. Requiere Docker para Testcontainers.
- Surefire ejecuta las unitarias; Failsafe está configurado en `pom.xml` para los patrones de integración `*IT*` y `*IntTest*`.
- Los reportes están en `target/surefire-reports/`, `target/failsafe-reports/` y `target/test-results/`.

Para mostrar solo la regla unitaria:

```bash
./mvnw -B -ntp -Dskip.installnodenpm -Dskip.npm -Dtest=ProjectServiceTest test
```

Las cifras de la validación inicial están en [verificacion.md](verificacion.md). Si cambian los tests, hay que tomar los números de la ejecución que se esté mostrando y no memorizar un total como si fuera una propiedad permanente del sistema.

## 10. E2E con Cypress y Playwright

E2E significa end-to-end: el navegador interactúa con una aplicación real y se verifica un flujo que atraviesa interfaz, autenticación, API y persistencia. Las herramientas de prueba corren aparte de la aplicación; no son componentes del sistema productivo.

En estos escenarios principales **no se simulan respuestas del backend**. Cypress utiliza `cy.intercept` para observar y esperar peticiones; no les proporciona una respuesta artificial.

### Cypress

Mostrar [project-task.cy.ts](../src/test/javascript/cypress/e2e/demo/project-task.cy.ts) y [cypress.config.ts](../cypress.config.ts).

El escenario:

1. Crea un nombre único con fecha y valor aleatorio.
2. Abre `/login`, escribe `admin/admin` y envía el formulario.
3. Espera el POST de autenticación y obtiene el JWT de su respuesta.
4. Crea un proyecto desde la interfaz y captura su ID.
5. Crea una tarea PENDIENTE seleccionando el proyecto y captura su ID.
6. Edita la tarea a HECHA y verifica el resultado visible.
7. Consulta también la API para verificar que el estado persistido sea HECHA.
8. En `afterEach`, elimina primero la tarea y después el proyecto mediante peticiones autenticadas.

Los selectores `data-cy` dan identificadores estables que no dependen del texto traducido ni de estilos CSS. Las esperas se basan en respuestas y condiciones comprobables, no en una pausa fija para suponer que el servidor terminó.

```bash
# Con la aplicación ya disponible en localhost:8080:
npm run e2e:cypress:demo

# Interfaz interactiva para elegir un spec:
npm run cypress
```

El comando de demostración usa Electron incluido con Cypress. La configuración define dos reintentos, capturas ante fallos y video deshabilitado. Los archivos de soporte y plugins están en `src/test/javascript/cypress/support/` y `plugins/`.

JHipster también generó specs de entidades, cuentas y administración. **El workflow actual ejecuta el spec de demostración**, no todos esos E2E generados. No afirmar que todos pasaron porque pasó el comando `e2e:cypress:demo`.

### Playwright: flujo de negocio

Mostrar [project-task.spec.ts](../src/test/javascript/playwright/project-task.spec.ts) y [playwright.config.ts](../playwright.config.ts).

El flujo es equivalente al de Cypress, pero además intenta eliminar el proyecto cuando todavía tiene una tarea y verifica el mensaje de rechazo del diálogo. Usa `page` para la interfaz y `request` para comprobar persistencia y limpiar datos. La limpieza está en `finally`, para intentarla aunque falle una aserción posterior.

`waitForResponse` se prepara antes de pulsar el botón correspondiente. `getByTestId` utiliza atributos `data-cy` porque `testIdAttribute` así lo establece. El contexto del navegador aísla el estado de cada prueba.

La configuración ejecuta Chromium, un worker, sin paralelismo completo, con un reintento en CI. Conserva trazas, capturas y videos ante fallos. Se puede cambiar `E2E_BASE_URL`; este spec también permite `E2E_USERNAME` y `E2E_PASSWORD`.

### Playwright: PWA offline

Mostrar [pwa.spec.ts](../src/test/javascript/playwright/pwa.spec.ts).

Comprueba el enlace al manifest, espera un service worker que controle la página y la caché inicial definida por `ngsw.json`. Después corta la conexión con `context.setOffline(true)`, recarga y comprueba que reaparezcan el layout y el título. Finalmente reactiva la conexión.

Un test adicional inicia sesión, carga ambas listas, desconecta, recarga y comprueba que la sesión y las listas sigan disponibles. La edición y sincronización se prueban en `offline-sync.spec.ts`. No instala la aplicación mediante el menú del sistema operativo.

```bash
npx playwright install --with-deps chromium
npm run e2e:playwright
npm run e2e:all
npx playwright show-report target/playwright/report
```

El reporte HTML y resultados están en `target/playwright/`; las evidencias Cypress, en `target/cypress/`.

**Por qué usar ambas herramientas:** es parte del alcance académico y permite demostrar dos soluciones de automatización sobre el mismo flujo. No significa que toda aplicación necesite duplicar su suite E2E en dos frameworks.

**Por qué usar nombres únicos y limpiar:** para que una ejecución no dependa de datos manuales ni de la ejecución de la otra herramienta. Los IDs se obtienen de las respuestas y no están fijados a números de una base concreta.

## 11. Logs y ELK en Docker

### Todo el stack ELK se ejecuta en contenedores

[compose.yml](../compose.yml) define `elasticsearch`, `logstash` y `kibana` con el perfil `elk`. No se necesita instalar esos servicios directamente en el sistema operativo. La aplicación también corre en su contenedor y resuelve `logstash` por la red interna de Compose.

```mermaid
flowchart LR
    Code["ProjectService / TaskService"] --> SLF4J["SLF4J + Logback"]
    SLF4J --> Console["stdout: docker compose logs"]
    SLF4J -->|"JSON por TCP: logstash:5000"| LS["Contenedor Logstash"]
    LS -->|"HTTP: elasticsearch:9200"| ES["Contenedor Elasticsearch"]
    KB["Contenedor Kibana"] --> ES
    User["Navegador: localhost:5601"] --> KB
```

| Componente       | Responsabilidad                                                                       |
| ---------------- | ------------------------------------------------------------------------------------- |
| SLF4J            | API Java que usa el código con `LOG.info`, `LOG.debug`, etc.                          |
| Logback          | Implementación de logging que procesa y envía los mensajes a appenders.               |
| Encoder Logstash | Serializa los eventos como JSON; dependencia `logstash-logback-encoder` en `pom.xml`. |
| Logstash         | Recibe eventos y los envía al índice configurado.                                     |
| Elasticsearch    | Almacena e indexa documentos para búsquedas.                                          |
| Kibana           | Interfaz para explorar esos documentos. No es la base de datos de los logs.           |

### Archivos para mostrar

| Archivo                                                                                           | Función                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [LoggingConfiguration.java](../src/main/java/ar/edu/um/finalisa/config/LoggingConfiguration.java) | Configura appenders JSON de consola y TCP a Logstash según propiedades. Agrega `app_name` y `app_port`.                       |
| [logback-spring.xml](../src/main/resources/logback-spring.xml)                                    | Configuración base, niveles y consola Logback.                                                                                |
| [CRLFLogConverter.java](../src/main/java/ar/edu/um/finalisa/config/CRLFLogConverter.java)         | Conversión utilizada para tratar saltos de línea en mensajes.                                                                 |
| [LoggingAspect.java](../src/main/java/ar/edu/um/finalisa/aop/logging/LoggingAspect.java)          | Logging técnico por AOP en las capas configuradas, condicionado por niveles. No equivale a los eventos de negocio explícitos. |
| [ProjectService.java](../src/main/java/ar/edu/um/finalisa/service/ProjectService.java)            | Emite `project_created`, `project_deleted` y `project_deletion_rejected`.                                                     |
| [TaskService.java](../src/main/java/ar/edu/um/finalisa/service/TaskService.java)                  | Emite `task_created` al crear y `task_updated` al actualizar por el método `update`.                                          |
| [application-prod.yml](../src/main/resources/config/application-prod.yml)                         | Valores base de logging para producción.                                                                                      |
| [compose.yml](../compose.yml)                                                                     | Contenedores, puertos, volúmenes y variables que habilitan transporte.                                                        |
| [pipeline.conf](../docker/logstash/pipeline.conf)                                                 | Input TCP en 5000 con `json_lines`; output a Elasticsearch.                                                                   |
| [setup-kibana.mjs](../scripts/setup-kibana.mjs)                                                   | Crea la vista `final-isa-*` con campo temporal `@timestamp` mediante la API de Kibana.                                        |

Un appender es un destino de logs. Aquí hay salida de consola y transporte TCP opcional. No se usa Filebeat ni hace falta leer un archivo de logs de la aplicación para alimentar ELK. El appender TCP envía directamente a Logstash.

Los niveles indican detalle y gravedad: DEBUG para diagnóstico detallado, INFO para eventos operativos, WARN para situaciones que merecen atención y ERROR para fallos. El nivel configurado decide qué mensajes se emiten.

### Cómo levantarlo

```bash
# Crear .env solo si todavía no existe:
cp .env.example .env

# Primera construcción de la aplicación:
docker compose up -d --build --wait app

# Activar stack ELK y recrear la app con el envío habilitado:
LOGSTASH_ENABLED=true docker compose --profile elk up -d --wait app elasticsearch logstash kibana

docker compose ps
docker compose logs --tail 50 app
docker compose logs --tail 50 logstash
```

No volver a copiar `.env.example` encima de un `.env` ya personalizado. Elasticsearch tiene healthcheck; Kibana y Logstash pueden necesitar tiempo adicional para terminar su inicialización aunque sus contenedores ya aparezcan en ejecución. Esperar a que Kibana responda antes del siguiente comando:

```bash
npm run logs:setup
```

Abrir `http://localhost:5601/app/discover`, seleccionar **Final ISA** y un rango temporal que incluya los eventos. Si se prefiere crear la vista manualmente: Stack Management → Data Views → patrón `final-isa-*`, campo temporal `@timestamp`.

El pipeline crea índices diarios `final-isa-AAAA.MM.dd`. El volumen `elastic-data` conserva los índices y los objetos de Kibana almacenados en Elasticsearch. La configuración está preparada para una demostración local sin autenticación de ELK y con puertos publicados en localhost.

### Cómo mandar eventos reales

La forma más sencilla es operar la aplicación con la interfaz:

| Acción                                              | Evento INFO esperado                                       |
| --------------------------------------------------- | ---------------------------------------------------------- |
| Crear un proyecto                                   | `project_created projectId=...`                            |
| Crear una tarea                                     | `task_created taskId=... status=PENDIENTE`                 |
| Editar y guardar la tarea con HECHA                 | `task_updated taskId=... status=HECHA`                     |
| Intentar eliminar un proyecto con tareas            | `project_deletion_rejected projectId=... reason=has_tasks` |
| Eliminar el proyecto después de eliminar sus tareas | `project_deleted projectId=...`                            |

También podés generar un evento mediante la API, sin inventar un endpoint especial de logs. Este ejemplo necesita `curl` y Node instalados:

```bash
TOKEN=$(curl -fsS http://localhost:8080/api/authenticate \
  -H 'Content-Type: application/json' \
  --data '{"username":"admin","password":"admin","rememberMe":false}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).id_token')

curl -fsS http://localhost:8080/api/projects \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"name":"Proyecto demo logs","description":"Creado durante la defensa"}'
```

La respuesta muestra el proyecto creado y su ID; su creación debe producir `project_created`. Este ejemplo deja un proyecto real, que podés borrar después desde la interfaz. Un acceso GET de lectura no necesariamente genera un evento INFO de negocio.

En Discover, buscar por ejemplo:

```text
app_name : "finalIsa"
```

O limitar a los eventos de creación:

```text
message : "project_created*"
```

Para comprobar recepción sin abrir Kibana:

```bash
curl 'http://localhost:9200/final-isa-*/_count'
curl 'http://localhost:9200/final-isa-*/_search?size=5&pretty'
```

La captura [evidencias/kibana.png](evidencias/kibana.png) documenta eventos reales visibles en Discover. No hay Kafka ni un bus de eventos: son mensajes de log enviados por TCP. Estos logs son observabilidad operativa, no una auditoría transaccional garantizada; algunos se emiten antes de que finalice el commit de la transacción.

### Variables y diagnóstico

`LOGSTASH_ENABLED=true` se interpola en `JHIPSTER_LOGGING_LOGSTASH_ENABLED`. La aplicación recibe además `JHIPSTER_LOGGING_LOGSTASH_HOST=logstash` y puerto 5000. Son nombres internos de la red Docker; `localhost` dentro del contenedor de la aplicación apuntaría a ese mismo contenedor.

Si no aparecen eventos, revisar: que el perfil `elk` esté levantado; que la app se haya recreado con envío habilitado; que Logstash tenga su pipeline iniciado; que se haya realizado una operación que emita INFO; y que la vista y el rango temporal de Kibana sean correctos. Ver un evento con `docker compose logs app` confirma stdout, pero por sí solo no confirma indexación en Elasticsearch.

Para desactivar el transporte y detener ELK sin eliminar los datos:

```bash
LOGSTASH_ENABLED=false docker compose up -d app
docker compose --profile elk stop kibana logstash elasticsearch
```

## 12. Docker y Dev Containers

### Dockerfile de producción

[Dockerfile](../Dockerfile) tiene tres etapas:

1. `frontend`: Node instala con `npm ci` y compila Angular/PWA. `CYPRESS_INSTALL_BINARY=0` evita descargar un navegador de pruebas durante esta construcción.
2. `build`: JDK 21 compila y empaqueta Java con Maven, incorporando los archivos estáticos de la etapa anterior. Las pruebas se omiten en la imagen porque CI las ejecuta antes.
3. `runtime`: JRE 21 y el JAR ejecutable. Corre como usuario `app`, sin privilegios de root; inicia con `java -jar`.

Una imagen es el artefacto construido; un contenedor es una instancia en ejecución. `.dockerignore` evita incorporar dependencias locales, resultados previos y `.env` al contexto de construcción.

### Compose

```bash
docker compose up -d --build --wait app
docker compose ps
docker compose logs -f app
docker compose down
```

| Servicio           | Dirección desde el host                 | Dirección dentro de la red Docker |
| ------------------ | --------------------------------------- | --------------------------------- |
| Aplicación         | `localhost:8080`                        | `app:8080`                        |
| PostgreSQL         | `localhost:5433`                        | `postgresql:5432`                 |
| Elasticsearch      | `localhost:9200`                        | `elasticsearch:9200`              |
| Kibana             | `localhost:5601`                        | `kibana:5601`                     |
| Logstash TCP       | Sin publicación al host en este Compose | `logstash:5000`                   |
| SonarQube opcional | `localhost:9000`                        | `sonarqube:9000`                  |

`APP_PORT` y `DB_PORT` permiten cambiar puertos publicados. No cambian por sí solos el puerto interno en que escucha cada proceso. PostgreSQL usa `postgres-data`; bajar contenedores con `down` no elimina automáticamente los volúmenes. `down -v` sí elimina datos y no es el comando habitual para una demostración con datos que se quieren conservar.

El healthcheck consulta `/management/health`; PostgreSQL usa `pg_isready`. `depends_on` con `service_healthy` hace esperar a la base antes de iniciar la app. Spring está configurado con apagado graceful.

### Dev Container

Es el entorno donde desarrollás, distinto del contenedor que ejecuta la aplicación empaquetada.

| Archivo                                                                         | Función                                                                           |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [.devcontainer/devcontainer.json](../.devcontainer/devcontainer.json)           | Features Node/Docker, usuario, puertos, red, variables y comandos de preparación. |
| [.devcontainer/Dockerfile](../.devcontainer/Dockerfile)                         | Base Java y bibliotecas del sistema para navegadores de pruebas.                  |
| [.devcontainer/devcontainer-lock.json](../.devcontainer/devcontainer-lock.json) | Versiones y digests resueltos de las features.                                    |

`initializeCommand` se ejecuta del lado host y prepara `.env` si falta y PostgreSQL. `postCreateCommand` instala dependencias con `npm ci` y Chromium. El contenedor se une a la red `final-isa_default` y accede a `postgresql:5432`.

La feature es **Docker outside of Docker**: utiliza el daemon del host mediante su socket, no levanta otro daemon independiente dentro del Dev Container. La ruta del workspace se mantiene para que los bind mounts de Compose sean válidos desde el host. `TESTCONTAINERS_HOST_OVERRIDE` ayuda a las pruebas a llegar a los puertos que Testcontainers publica en el host.

Dentro del entorno de desarrollo:

```bash
# Terminal 1
npm run backend:start

# Terminal 2
npm start -- --host 0.0.0.0 --open=false
```

La interfaz de desarrollo queda en 4200. Si ya está corriendo la aplicación de producción en 8080, detener solo su servicio (`docker compose stop app`) antes de iniciar otro backend en el mismo puerto.

## 13. Integración continua y calidad

### Archivo y recorrido del workflow

Mostrar [.github/workflows/ci.yml](../.github/workflows/ci.yml). GitHub detecta ese archivo al estar bajo `.github/workflows/`; no hay un servidor Jenkins instalado en el proyecto.

Se ejecuta con pushes a `main`/`master`, eventos de pull request y ejecución manual. El job `verify` usa un runner `ubuntu-latest`, Java 21, Node según `.nvmrc` y un servicio PostgreSQL Docker. Ese servicio del runner es distinto de la base independiente que crean las pruebas con Testcontainers.

Las etapas son:

1. Descargar el repositorio con `actions/checkout`.
2. Preparar Java y Node con `actions/setup-java` y `actions/setup-node`, con cachés de dependencias.
3. Instalar dependencias reproduciblemente mediante `npm ci` y navegadores/bibliotecas para pruebas.
4. Ejecutar ESLint y unitarios frontend.
5. Ejecutar Maven `verify`, incluidos unitarios, integración, JaCoCo y comprobaciones configuradas.
6. Compilar Angular/PWA y empaquetar el JAR de producción.
7. Iniciar el JAR y esperar `/management/health` con `wait-on`.
8. Ejecutar Cypress con un display virtual `xvfb-run` y Playwright, incluida la prueba offline.
9. Construir la imagen Docker desde su Dockerfile.
10. Subir reportes y logs con `actions/upload-artifact`, incluso si hubo un fallo previo gracias a `if: always()`.

Los artifacts se conservan siete días. No deben confundirse con la caché de dependencias: los primeros son resultados consultables de una ejecución; la segunda acelera próximas ejecuciones. `permissions: contents: read` limita permisos del token del job y `concurrency` cancela una ejecución anterior del mismo grupo cuando corresponde.

**CI y CD:** este pipeline es integración continua con validación de empaquetado. No publica la imagen en un registry ni despliega automáticamente a un servidor. El deploy demostrado es local con Docker Compose. Construir una imagen en CI no equivale a hacer continuous deployment.

La ejecución inicialmente verificada está [en GitHub Actions](https://github.com/VicenteCaraT/Final-ISA/actions/runs/49893393668). Para defender cambios posteriores, abrir siempre la ejecución que corresponda al commit que se esté mostrando.

### Dónde están las herramientas

| Herramienta                   | Archivo o lugar                                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| Maven Wrapper                 | `mvnw` y `.mvn/wrapper/`: permite usar Maven sin instalación global.                                 |
| Dependencias/plugins Java     | [pom.xml](../pom.xml).                                                                               |
| Dependencias/scripts frontend | [package.json](../package.json).                                                                     |
| Resolución reproducible npm   | [package-lock.json](../package-lock.json).                                                           |
| Compilación Angular           | [angular.json](../angular.json), `tsconfig*.json` y `build-plugins/`.                                |
| ESLint                        | [eslint.config.ts](../eslint.config.ts): reglas TypeScript/Angular/Cypress.                          |
| Prettier                      | `.prettierrc`, `.prettierignore`: formato de código.                                                 |
| Checkstyle                    | [checkstyle.xml](../checkstyle.xml) y plugin Maven: comprobaciones Java configuradas.                |
| Husky/lint-staged             | `.husky/pre-commit` y `.lintstagedrc.cjs`: formatean archivos staged antes de commits locales.       |
| JaCoCo                        | Plugin y ejecuciones en `pom.xml`; mide cobertura Java durante las pruebas.                          |
| SonarQube                     | [sonar-project.properties](../sonar-project.properties), plugin Maven y perfil `quality` de Compose. |

Los hooks locales ayudan durante desarrollo, pero CI es la validación compartida que corre en GitHub. Prettier comprueba formato, ESLint/Checkstyle aplican reglas estáticas y los tests verifican comportamientos: sus objetivos son distintos.

### JaCoCo y SonarQube

JaCoCo instrumenta la ejecución Java y genera:

- `target/site/jacoco/index.html` y `jacoco.xml`: cobertura unitaria.
- `target/site/jacoco-it/`: cobertura de integración.

Cobertura significa qué código se ejecutó durante las pruebas; no garantiza que las aserciones detecten todos los errores. Los porcentajes de ambos reportes no se suman. La cobertura frontend la produce Vitest/V8 en `target/test-results/`, no JaCoCo.

SonarQube está **configurado como opcional**; no forma parte de las etapas activas de CI ni se afirmó que su análisis haya pasado. Para usarlo:

```bash
docker compose --profile quality up -d sonarqube
# Abrir localhost:9000, completar la configuración y crear un token.
export SONAR_TOKEN='token-creado-en-sonarqube'
./mvnw -B -ntp -Dskip.installnodenpm -Dskip.npm sonar:sonar -Dsonar.host.url=http://localhost:9000
```

Generar primero los reportes con las pruebas. Sonar analiza código y puede importar cobertura y resultados; no reemplaza ejecutar la suite. El token va en configuración externa y no se agrega al repositorio.

## 14. 12 factores y límites del alcance

La explicación completa está en [12-factores.md](12-factores.md). Para la defensa, conviene mostrar evidencia y reconocer sus límites:

| Factor                   | Evidencia para abrir                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Código base              | Repositorio Git único con código e infraestructura versionados.                                                                            |
| Dependencias             | `pom.xml`, Maven Wrapper, `package.json` y lockfile npm.                                                                                   |
| Configuración            | `.env.example` y variables de `compose.yml`; `.env` está ignorado por Git.                                                                 |
| Servicios de apoyo       | PostgreSQL y ELK como servicios independientes conectados por host/puerto.                                                                 |
| Build, release y run     | Etapas del Dockerfile; imagen y variables de ejecución separadas.                                                                          |
| Procesos                 | JWT stateless y datos persistidos en PostgreSQL, no en memoria del proceso web.                                                            |
| Port binding             | Servidor Spring Boot con puerto HTTP propio y publicación mediante Compose.                                                                |
| Concurrencia             | Diseño compatible con más de una instancia si se adaptan puertos, proxy y configuración; no hay una demostración de escalado implementada. |
| Desechabilidad           | Apagado graceful y healthchecks; proceso Java principal del contenedor.                                                                    |
| Paridad de entornos      | PostgreSQL en desarrollo, integración y despliegue; herramientas declaradas en Dev Containers y CI.                                        |
| Logs                     | Salida stdout y envío opcional a ELK sin depender de archivos locales de negocio.                                                          |
| Procesos administrativos | Migraciones Liquibase y comandos puntuales de prueba, análisis o mantenimiento.                                                            |

No se agregó un sistema propio de releases, balanceador, Kubernetes ni despliegue en nube. La sincronización offline es propia y requiere la aplicación abierta. No hay notificaciones push, auditoría transaccional garantizada ni aislamiento de proyectos por propietario. Es preferible explicar este alcance con precisión a atribuirle funcionalidades que no están en el código.

## 15. Preguntas típicas del final

### ¿Qué hizo JHipster y qué agregaron ustedes?

JHipster generó el esqueleto Spring/Angular, autenticación, CRUD, entidades, migraciones y tests base a partir del JDL. Sobre esa base se agregaron la regla de eliminación y sus pruebas, los escenarios E2E de demostración, la activación/configuración PWA, eventos de negocio y transporte ELK, el Compose utilizado, ajustes de Dev Containers, CI y documentación. Playwright se incorporó por separado; no aparece como framework generado en el JDL.

### ¿Por qué un monolito?

Hay dos entidades y un plazo acotado. Un proceso de aplicación y una base permiten demostrar las prácticas solicitadas sin introducir comunicación y despliegues distribuidos de negocio.

### ¿Dónde cambiarías una regla de negocio?

En la capa `service` del backend. Después ajustaría sus pruebas unitarias e integración y, si cambia lo que ve el usuario, el frontend y los E2E relevantes. No bastaría con deshabilitar un botón.

### ¿Qué diferencia hay entre entidad, DTO y VM?

La entidad representa persistencia y mapeo JPA. Un DTO transporta los datos seleccionados entre capas o hacia clientes. Un VM modela una entrada o salida concreta de la API, como `LoginVM`. Project y Task se intercambian directamente como entidades; no se generó una capa DTO propia para ellas.

### ¿Cómo evitás borrar tareas accidentalmente al borrar el proyecto?

El servicio rechaza borrar un proyecto con tareas, y la relación tiene una clave foránea en base de datos. La demostración exige borrar primero las tareas. No se implementó un borrado en cascada de negocio.

### ¿Por qué hay validación en formulario, servidor y base?

El formulario da respuesta inmediata al usuario; el servidor protege frente a peticiones que omiten la interfaz; la base conserva integridad persistente. Son controles con responsabilidades complementarias.

### ¿Angular y Spring son ambos backend?

Angular se ejecuta en el navegador. Spring Boot procesa HTTP y accede a PostgreSQL. Node y npm se usan para construir/desarrollar el frontend; la imagen final sirve los archivos Angular desde el JAR Java.

### ¿Qué es una transacción?

Agrupa operaciones que deben completarse de forma consistente. Spring maneja el límite mediante `@Transactional`; ante errores que provocan rollback no deben quedar modificaciones parciales de esa transacción. No debe confundirse eso con garantizar que cada mensaje de log se emita únicamente después del commit.

### ¿Cómo se autentica cada petición? ¿JWT es una contraseña cifrada?

La petición lleva un Bearer JWT firmado, y el servidor verifica firma y expiración. JWT no es una contraseña cifrada y su payload no debe considerarse secreto. Las contraseñas se verifican con hashes BCrypt.

### ¿Qué diferencia hay entre 401 y 403?

401 indica que se requiere una autenticación válida; 403 indica que el acceso no está permitido para esa petición. En esta aplicación hay rutas administrativas restringidas y rutas de negocio que requieren autenticación.

### ¿Qué distingue manifest, ngsw-config y ngsw.json?

`manifest.webapp` describe la instalación y presentación. `ngsw-config.json` es la configuración fuente de caché de Angular. `ngsw.json` es el inventario generado de recursos y hashes que usa el worker para administrar versiones.

### ¿Usaste Workbox? ¿Escribiste el service worker a mano?

No. Se utilizó `@angular/service-worker`, registrado en `app.config.ts`, y Angular genera `ngsw-worker.js` durante el build de producción. La política propia se declara en `ngsw-config.json`.

### ¿Funciona toda la aplicación sin Internet?

Se puede recargar la interfaz cacheada después de la preparación inicial. Se pueden consultar las listas previamente cargadas mediante una copia local por usuario. También se pueden crear, editar y borrar registros: se guardan operaciones en IndexedDB y se sincronizan al reconectar. Iniciar una sesión nueva sí requiere conexión.

### ¿Por qué no aparece el worker con npm start?

La configuración de desarrollo tiene `DEBUG_INFO_ENABLED: true` y el registro se deshabilita. Para mostrar la PWA se usa el build de producción servido por Docker en localhost o un origen HTTPS.

### ¿En qué se diferencia el test unitario del de integración y del E2E?

El unitario de la regla usa mocks y aísla el servicio. El de integración usa Spring, HTTP simulado con MockMvc y una base real de Testcontainers. El E2E usa un navegador y la aplicación completa desplegada. Que uno pase no reemplaza a los demás.

### ¿Cypress simula el backend cuando usa intercept?

En el spec de demostración no. Observa peticiones y espera respuestas reales. `cy.intercept` también puede utilizarse para simular, pero ese uso no está configurado en este flujo.

### ¿Por qué los E2E usan API además de botones?

Los botones prueban el recorrido del usuario. La API permite comprobar el dato persistido y limpiar el escenario de forma directa, evitando que la limpieza dependa de más navegación de interfaz.

### ¿Qué pasa si ejecutás los E2E dos veces?

Generan nombres únicos y capturan IDs de sus propias respuestas. Intentan limpiar sus datos al terminar. Una interrupción del proceso o un fallo antes de capturar un ID puede dejar registros: no son un mecanismo de limpieza universal de la base.

### ¿Dónde se guardan las evidencias de una prueba fallida?

Cypress tiene carpetas bajo `target/cypress/`; Playwright guarda resultados, screenshots, videos y trazas según su configuración bajo `target/playwright/`. GitHub Actions los publica como artifacts. El reporte HTML de Playwright permite revisar las ejecuciones.

### ¿JaCoCo ejecuta los tests? ¿SonarQube mide todo por sí solo?

JUnit y los plugins de Maven ejecutan las pruebas; JaCoCo registra cobertura durante esa ejecución. SonarQube analiza código e importa reportes configurados. La cobertura TypeScript la produce Vitest/V8, no JaCoCo.

### ¿ELK se instaló directamente en la computadora?

No. Los tres componentes se ejecutan con imágenes Docker bajo el perfil `elk`. La configuración está versionada en Compose y el pipeline de Logstash se monta desde el repositorio.

### ¿Cómo llega un evento Java a Kibana?

El servicio emite con SLF4J; Logback usa un appender TCP con JSON hacia Logstash; Logstash escribe en Elasticsearch; Kibana consulta el índice mediante la vista `final-isa-*`. No hay Filebeat ni Kafka en ese recorrido.

### ¿Dónde se guardan los datos cuando se elimina un contenedor?

PostgreSQL utiliza un volumen y Elasticsearch otro. El contenedor puede reemplazarse sin borrar esos volúmenes. Borrar el volumen sí elimina su persistencia; los archivos temporales del contenedor no son el lugar de los datos de negocio.

### ¿Por qué se usa postgresql:5432 dentro de Docker y localhost:5433 afuera?

El primero es el nombre de servicio y puerto interno de la red Compose. El segundo es el puerto publicado en el host. Cada contenedor tiene su propio localhost.

### ¿Dev Container y contenedor productivo son iguales?

No. El Dev Container incluye herramientas, compiladores y navegadores para trabajar. La imagen productiva final incluye el runtime Java y la aplicación empaquetada. Ambos usan contenedores con propósitos distintos.

### ¿Se desplegó automáticamente con Actions?

No. Actions compila, prueba, empaqueta y valida la construcción de la imagen. El despliegue demostrado se realiza con Compose; no se configuró publicación de imagen ni deploy automático a un servidor externo.

### ¿Qué falta para operar públicamente?

Habría que preparar el entorno de servidor, HTTPS, secretos y cuentas reales, protección de ELK, copias de seguridad y políticas operativas. El objetivo actual es una entrega académica local reproducible; las credenciales y configuraciones de demostración no representan un despliegue público terminado.

## 16. Recorrido recomendado para mostrar código

Usá este orden para que cada archivo responda una pregunta concreta:

| Orden | Archivo o pantalla                                                     | Qué demostrar                                            |
| ----- | ---------------------------------------------------------------------- | -------------------------------------------------------- |
| 1     | `app.jdl`                                                              | Qué dominio se eligió y qué tecnologías se generaron.    |
| 2     | `Task.java` y `master.xml`                                             | Relación JPA, validaciones y migración real del esquema. |
| 3     | `task-update.html` → `task-update.ts` → `task.service.ts`              | Cómo un formulario termina en una petición HTTP.         |
| 4     | `TaskResource.java` → `TaskService.java` → `TaskRepository.java`       | Recorrido del backend hasta PostgreSQL.                  |
| 5     | `ProjectService.delete` y `ExceptionTranslator`                        | Regla propia y respuesta de error comprensible.          |
| 6     | `ProjectServiceTest` y `ProjectResourceIT`                             | Regla comprobada de forma aislada y con integración.     |
| 7     | Spec demo Cypress y spec Playwright                                    | Login real, creación, edición, aserciones y limpieza.    |
| 8     | `manifest.webapp`, `app.config.ts`, `angular.json`, `ngsw-config.json` | Las cuatro piezas fuente de la PWA.                      |
| 9     | DevTools Application y `pwa.spec.ts`                                   | Worker activo, caché inicial y recarga offline.          |
| 10    | `LoggingConfiguration`, `pipeline.conf`, `compose.yml` y Discover      | Evento real desde Java hasta Kibana, todo ELK en Docker. |
| 11    | `Dockerfile` y `.devcontainer/devcontainer.json`                       | Diferencia entre construir, ejecutar y desarrollar.      |
| 12    | `.github/workflows/ci.yml` y ejecución de Actions                      | Automatización y artifacts de evidencia.                 |
| 13    | `pom.xml`, cobertura JaCoCo y `12-factores.md`                         | Herramientas de calidad y decisiones de arquitectura.    |

Antes del examen, preparar imágenes y dependencias para evitar descargas durante la presentación. Confirmar que `/management/health` responda UP, que la app permita iniciar sesión y que Kibana tenga datos en el rango temporal seleccionado. Si vas a alternar backend de desarrollo y app Docker, usar un solo proceso por puerto.

Para un repaso rápido de operaciones, ver [demo.md](demo.md). Para los comandos de arranque y requisitos, ver el [README](../README.md). Para las verificaciones realizadas, ver [verificacion.md](verificacion.md).
