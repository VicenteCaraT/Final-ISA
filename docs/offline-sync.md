# Trabajo offline y sincronización

La PWA permite consultar, crear, editar y eliminar proyectos y tareas sin conexión, después de iniciar sesión y cargar datos con conexión. El service worker conserva los archivos de Angular; **IndexedDB** conserva los datos de cada usuario y una cola persistente de operaciones pendientes.

## Demostración

1. Abrir la versión de producción en `http://localhost:8080`, iniciar sesión y visitar Proyectos y Tareas.
2. En DevTools → Application, mostrar Service Workers y **IndexedDB → final-isa-offline → users**.
3. Activar Offline en Network. Crear un proyecto, crear una tarea asociada y editarla a HECHA. Se pueden eliminar tareas y luego proyectos que ya no tengan tareas.
4. Observar el contador de pendientes y los IDs negativos, que son identificadores locales temporales.
5. Recargar sin conexión: los datos y la cola permanecen en IndexedDB.
6. Restablecer conexión. Con la aplicación abierta se inicia la sincronización automáticamente; también existe el botón Sincronizar. Cuando el servidor confirma las operaciones, se retiran de la cola y se sustituyen los IDs temporales.
7. Actualizar las listas para mostrar los registros e identificadores definitivos del servidor. Buscar `offline_operation_applied` en Kibana para comprobar la aplicación de los cambios.

No hay edición colaborativa en tiempo real. Las listas representan datos previamente cargados y cambios locales, no una copia completa continuamente actualizada de toda la base del servidor.

## Archivos

| Archivo                                                                            | Responsabilidad                                                                                                                              |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/webapp/app/core/offline/offline-store.ts`                                | Acceso a IndexedDB. Una transacción guarda atómicamente el estado de un usuario: cuenta, listas, cola, mapa de IDs y próximo ID temporal.    |
| `src/main/webapp/app/core/offline/offline-data.service.ts`                         | Escrituras locales, lectura de copias, IDs negativos, envío secuencial, confirmaciones y mensajes de estado.                                 |
| `src/main/webapp/app/core/interceptor/offline.interceptor.ts`                      | Integra esta función con los servicios HTTP existentes de Angular. Mantiene las peticiones normales cuando hay conexión y no hay pendientes. |
| `src/main/webapp/app/core/auth/state-storage.service.ts`                           | Notifica cambios de sesión; la cola IndexedDB no se borra al cerrar sesión.                                                                  |
| `src/main/webapp/app/layouts/main/main.html`                                       | Aviso offline, contador, Sincronizar y Descartar pendientes.                                                                                 |
| `src/main/java/ar/edu/um/finalisa/web/rest/OfflineSyncResource.java`               | Endpoint autenticado `POST /api/offline-sync`; representa conflictos mediante HTTP 409.                                                      |
| `src/main/java/ar/edu/um/finalisa/service/dto/OfflineCommand.java`                 | Contrato: UUID de operación, tipo de entidad, acción, datos y copia base para detectar cambios.                                              |
| `src/main/java/ar/edu/um/finalisa/service/OfflineSyncService.java`                 | Aplica cada comando en una transacción, verifica su copia base, valida entidades y reutiliza las reglas de negocio.                          |
| `src/main/java/ar/edu/um/finalisa/domain/OfflineReceipt.java`                      | Acuse persistente con solicitud y resultado por UUID, asociado al usuario que lo ejecutó.                                                    |
| `src/main/java/ar/edu/um/finalisa/repository/OfflineReceiptRepository.java`        | Persistencia de esos acuses.                                                                                                                 |
| `src/main/resources/config/liquibase/changelog/20261217000000_offline_receipt.xml` | Migración que crea `offline_receipt`. Es infraestructura propia, no una tercera entidad funcional generada desde JDL.                        |
| `src/main/webapp/app/core/interceptor/offline.interceptor.spec.ts`                 | Pruebas de IndexedDB, aislamiento, cola, remapeo, errores, reintentos y recuperación de sesión.                                              |
| `src/test/java/ar/edu/um/finalisa/web/rest/OfflineSyncResourceIT.java`             | Pruebas contra Spring/PostgreSQL de idempotencia, validaciones, conflictos y CRUD.                                                           |
| `src/test/javascript/playwright/offline-sync.spec.ts`                              | Flujos reales de escritura offline, recarga, sincronización y conflicto.                                                                     |

## Cómo se evita duplicar una creación

Cada operación recibe un UUID cuando se guarda localmente. Se mantiene el mismo UUID en todos sus reintentos. El servidor guarda el resultado y el acuse en la **misma transacción** que el cambio de negocio. Si recibe otra vez esa operación, devuelve su resultado anterior en lugar de crear otro registro.

El servidor serializa los comandos de un mismo usuario mediante un bloqueo de base de datos sobre su registro de usuario. Si un UUID se reutiliza con otro usuario o datos diferentes, se rechaza. No es una deduplicación basada únicamente en memoria del proceso.

Este mecanismo protege los comandos enviados por `/api/offline-sync`. Una escritura ordinaria que empezó online y perdió su respuesta **no se encola ciegamente**, porque pudo haberse aplicado ya en el servidor: se muestra un mensaje para revisar los datos antes de reintentar.

## Relaciones y orden

Un proyecto creado offline puede tener, por ejemplo, ID `-1`. Una tarea creada después referencia ese ID. La cola envía primero la creación del proyecto; con el ID positivo confirmado actualiza las referencias locales y las operaciones posteriores. Después envía la tarea con la relación correcta.

Las operaciones se envían en orden y se confirman individualmente. No se elimina ninguna de la cola antes de recibir una respuesta correcta y guardar la confirmación en IndexedDB. Si se cae la conexión, el reintento conserva su UUID.

## Conflictos y reglas de negocio

Al editar o borrar un registro se guarda la copia base de sus campos. Antes de aplicar el comando, el servidor bloquea el registro y compara esa copia con el estado actual. Si alguien ya lo cambió o eliminó, responde 409; la cola se detiene y los pendientes se conservan.

La regla que impide borrar proyectos con tareas sigue aplicándose en el servidor. La interfaz también la comprueba contra las tareas disponibles localmente, pero una copia incompleta puede no conocer todas las tareas del servidor. En ese caso, la validación definitiva ocurre al sincronizar.

**Descartar pendientes** requiere confirmación y elimina toda la cola de ese usuario en ese dispositivo junto con sus copias de listas; al recargar con conexión se consultan otra vez los datos del servidor. No borra operaciones ya confirmadas. No existe una interfaz para combinar campos o resolver automáticamente cada conflicto.

La comparación de la copia base no es un sistema completo de control de versiones para todos los endpoints: los CRUD online existentes mantienen su comportamiento. No se garantiza una política global de edición colaborativa para todos los escritores concurrentes.

## Sesión, almacenamiento y límites

- Para leer o modificar offline se necesita un JWT existente no expirado y una sesión previamente iniciada con conexión. No se autentican credenciales nuevas contra IndexedDB.
- Los datos y pendientes se separan por usuario. Al cerrar sesión dejan de estar disponibles en la aplicación, pero permanecen en IndexedDB para recuperar el trabajo al iniciar sesión nuevamente con el mismo usuario.
- Si expira el token, se conserva la cola y se pide iniciar sesión. Otro usuario no sincroniza esa cola.
- IndexedDB pertenece al navegador, perfil y origen. No está cifrada por esta implementación. Limpiar los datos del sitio, usar otro navegador o perder almacenamiento puede eliminar trabajo que todavía no se envió. No reemplaza una copia de seguridad.
- La sincronización corre con la aplicación abierta: al reconectar, al recuperar la sesión, mediante el botón o con reintentos periódicos mientras hay pendientes. Si se cierra el navegador, la cola persiste, pero se reanuda al abrir la aplicación y disponer de una sesión válida.
- No se utiliza Workbox ni la API Background Sync. No se promete ejecución en segundo plano con el navegador cerrado.
- Los acuses del servidor se conservan; no se implementó una política de purga para esta entrega académica.

## Comandos

```bash
npm run test:unit
npm run test:integration
npm run e2e:playwright -- offline-sync.spec.ts
```

Los E2E requieren la aplicación de producción en el puerto 8080. Para reconstruirla, manteniendo ELK habilitado:

```bash
docker compose build app
LOGSTASH_ENABLED=true docker compose --profile elk up -d --wait app
```
