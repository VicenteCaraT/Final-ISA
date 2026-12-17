# PWA: caché de interfaz y consultas de solo lectura

La aplicación permite abrir la interfaz y consultar proyectos y tareas previamente cargados sin conexión. Crear, editar y eliminar requieren conexión. No hay cola, IDs temporales ni sincronización de escrituras.

## Dónde está la estrategia

La configuración está en **`ngsw-config.json`**:

- `assetGroups.app`: `installMode: prefetch`; descarga HTML, JavaScript, CSS y manifest para que la interfaz esté disponible offline.
- `assetGroups.assets`: `installMode: lazy`; guarda imágenes y otros recursos cuando se solicitan.
- `dataGroups.private-api`: cachea las respuestas GET de `/api/account`, `/api/projects` y `/api/tasks`. Usa `strategy: freshness`: intenta la red primero y recurre a una respuesta guardada si la red falla o no responde dentro del timeout configurado.
- `timeout: 3s`, `maxAge: 1d`, `maxSize: 100`: espera hasta tres segundos, conserva respuestas válidas hasta un día y limita el grupo a cien respuestas. Son respuestas HTTP, no cien registros individuales.
- `ignoreSearch: false`: diferentes parámetros de consulta tienen entradas distintas.
- `navigationUrls` evita que una ruta de API se resuelva como el HTML de inicio. No impide cachear las respuestas mediante `dataGroups`.

`angular.json` habilita el service worker en producción y `app.config.ts` lo registra. Angular genera `ngsw-worker.js` y `ngsw.json`. No se usa Workbox.

## Código de apoyo

`src/main/webapp/app/core/interceptor/offline.interceptor.ts` **no guarda ni devuelve copias de datos**. Agrega un parámetro `offlineScope` aleatorio y persistente durante la sesión a las consultas privadas, para que la caché de una sesión no se reutilice en otra. Comprueba la expiración del JWT para no utilizar la caché privada con una sesión expirada. Una petición sin token válido omite el worker mediante `ngsw-bypass`.

`StateStorageService` cambia ese identificador en cada login/logout. No abre, lee ni borra Cache Storage: el service worker gestiona la caché y su política de vencimiento y tamaño. Las respuestas de sesiones anteriores no se reutilizan por la nueva sesión y no se promete borrado físico inmediato al cerrar sesión. El parámetro no contiene el JWT ni una contraseña. El backend sigue autenticando las peticiones que llegan a él; el navegador no valida credenciales nuevas offline.

`src/main/webapp/app/core/offline/offline-status.service.ts` solamente observa los eventos online/offline para mostrar el aviso y deshabilitar botones de escritura. El interceptor también rechaza escrituras offline: no las guarda para enviarlas después.

## Demostración

1. Ejecutar la versión de producción con Docker y abrir `http://localhost:8080`.
2. Esperar que el service worker esté activo y controle la página en DevTools → Application → Service Workers.
3. Iniciar sesión y abrir las listas de Proyectos y Tareas con conexión. Si es la primera visita, recargar con conexión después de que el worker quede activo y volver a visitar las listas.
4. En Application → Cache Storage mostrar el grupo `private-api`: contiene las respuestas de las consultas, además de los grupos de archivos estáticos.
5. Activar Offline en Network, recargar y alternar entre ambas listas. Se muestra la última respuesta cacheada. Crear, editar y eliminar quedan deshabilitados.
6. Restablecer la conexión y refrescar: vuelve a consultarse el servidor.

Una consulta o variante de ordenamiento nunca visitada puede no estar disponible offline. La caché vence y el navegador puede eliminarla: no es una copia de seguridad ni una base sincronizada. La sesión debe conservar un JWT vigente; no se puede iniciar una sesión nueva sin el servidor.

## Retirada de la sincronización anterior

Se retiraron el endpoint `/api/offline-sync`, los acuses, la cola y la base IndexedDB propia de la lógica activa. Las migraciones Liquibase conservan el historial y una migración posterior elimina únicamente la tabla técnica `offline_receipt`, sin borrar proyectos, tareas ni usuarios. Si el navegador conserva una IndexedDB de la versión anterior, esta versión no la utiliza ni reenvía sus operaciones.

## Pruebas

`src/test/javascript/playwright/pwa.spec.ts` verifica carga de interfaz offline, consultas cacheadas reales, recarga con sesión y listas, y bloqueo de botones de escritura. Los tests unitarios de `offline.interceptor.spec.ts` verifican separación entre sesiones, expiración de token y rechazo de escrituras offline.
