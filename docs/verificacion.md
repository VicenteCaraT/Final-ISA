# Verificación de la implementación

El alcance actual es **PWA con consultas offline de solo lectura**. Se retiró la ampliación de creación, edición, borrado y sincronización offline. La guía vigente es [pwa-cache.md](pwa-cache.md).

## Comprobaciones de la versión actual

- La interfaz se cachea con `assetGroups` y las consultas de cuenta, proyectos y tareas con `dataGroups.private-api` en `ngsw-config.json`.
- La política de datos es `freshness`: red primero, timeout de 3 segundos, máximo de cien respuestas y vencimiento de un día.
- Cada login utiliza un identificador de caché distinto. Un token expirado no habilita consultas privadas cacheadas.
- Crear, editar y eliminar requieren conexión. Los botones se deshabilitan offline y el interceptor rechaza esas peticiones sin confirmarlas ni guardarlas.
- No queda una cola ni un endpoint de sincronización. La migración conserva el historial y elimina únicamente la tabla técnica de acuses de la versión anterior.

Verificación local del 17 de diciembre de 2026:

- Lint y formato correctos; 389 tests frontend correctos.
- Maven `clean verify`: 51 unitarios Java y 149 de integración correctos; cero violaciones Checkstyle.
- Cypress: escenario de demostración correcto.
- Playwright: tres escenarios correctos, incluidos consulta offline de ambas listas desde Cache Storage y bloqueo de controles de escritura.
- Imagen Docker reconstruida y aplicación saludable.

Los reportes se generan en `target/`, que no se versiona.

## Herramientas y evidencia

| Comprobación   | Evidencia                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| Frontend       | `npm run lint`, `npm run test:unit`, build de producción.                                             |
| Backend        | Maven `clean verify` con Java 21; unitarios, integración en Testcontainers y Checkstyle.              |
| Cobertura Java | HTML/XML en `target/site/jacoco/` y `target/site/jacoco-it/`.                                         |
| Cypress        | Spec de demostración del flujo online sobre la aplicación real.                                       |
| Playwright     | Flujo de negocio, interfaz offline y consultas en Cache Storage con escrituras deshabilitadas.        |
| Docker         | Construcción desde el Dockerfile y healthchecks de aplicación y PostgreSQL.                           |
| ELK            | Contenedores Elasticsearch, Logstash y Kibana; [captura de eventos reales](evidencias/kibana.png).    |
| Dev Container  | Entorno construido e iniciado; Java, Node, Docker y Playwright verificados en la implementación base. |
| SonarQube      | Configurado como opcional; análisis no ejecutado.                                                     |

La instalación manual de la PWA desde el menú del navegador no está automatizada. El test offline usa el build de producción y espera a que el worker controle la página antes de cargar las consultas.
