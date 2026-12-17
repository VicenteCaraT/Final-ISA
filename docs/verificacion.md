# Verificación de la implementación

Verificación local realizada el **16 de diciembre de 2026**. No confundir estas verificaciones con una ejecución remota de GitHub Actions.

| Comprobación               | Resultado                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend de producción     | `npm run build`: compilación correcta y generación de `ngsw.json` y `ngsw-worker.js`.                                                |
| Lint frontend              | `npm run lint`: correcto.                                                                                                            |
| Tests frontend             | `npm run test:unit`: 74 archivos, 383 tests correctos. Cobertura de líneas: 56,94 %.                                                 |
| Backend completo           | Maven `verify` con Java 21: 51 tests unitarios y 149 de integración correctos; cero violaciones Checkstyle.                          |
| Cobertura JaCoCo           | Reportes HTML/XML generados: líneas de unitarios 25,6 %, integración 79,0 %. Son reportes separados, no se suman porcentajes.        |
| Regla de negocio           | Verificada con Mockito, HTTP/PostgreSQL y Playwright; no se elimina un proyecto con tareas y la API devuelve 400.                    |
| Docker                     | Imagen construida desde cero con frontend y backend; aplicación y PostgreSQL saludables con Compose.                                 |
| Cypress sobre Docker       | Escenario completo correcto, con creación, edición a HECHA y limpieza.                                                               |
| Playwright sobre Docker    | Dos tests correctos: flujo de negocio y recarga offline de la PWA.                                                                   |
| Dev Container              | Construcción, arranque y postCreate completados; Java 21, Node 24.18.0 y acceso al Docker del host verificados.                      |
| Navegador en Dev Container | Playwright ejecutó correctamente el flujo funcional contra la aplicación Docker por su red interna.                                  |
| ELK                        | Elasticsearch, Logstash y Kibana ejecutados como contenedores Docker; eventos reales de aplicación indexados y visibles en Discover. |
| SonarQube                  | Configuración y comando de análisis disponibles; análisis no ejecutado, por ser opcional.                                            |
| GitHub Actions             | Workflow implementado; su estado remoto debe comprobarse en GitHub después de subir los cambios.                                     |

La evidencia visual de ELK está en [evidencias/kibana.png](evidencias/kibana.png). Los reportes ejecutables y de cobertura se generan en `target/`, que no se versiona.

Para repetir la validación del flujo desde el Dev Container contra el despliegue Docker, usar `E2E_BASE_URL=http://final-isa-app-1:8080 npx playwright test project-task.spec.ts`. El test PWA debe ejecutarse desde localhost o HTTPS para disponer de un contexto seguro.

La instalación manual de la PWA desde el menú de Chrome no está automatizada; sí están verificados el manifest, el registro del service worker y la recarga de la interfaz sin conexión.

## Ampliación del 17 de diciembre: lectura offline

Se agregó una copia local por usuario de la identidad y las listas de proyectos y tareas consultadas. El interceptor usa esa copia ante fallos de red, con un JWT existente y no expirado; no sustituye respuestas 401/403. Las peticiones GET correspondientes omiten el manejo del service worker mediante `ngsw-bypass` para recibir el fallo de red directamente. Al cerrar sesión o iniciar otra se elimina la copia privada. No se agregó edición ni sincronización offline.

Validación: lint correcto, 389 tests frontend correctos y tres tests Playwright correctos sobre Docker. El nuevo E2E inicia sesión, carga ambas listas, desconecta, recarga y verifica las listas y el aviso offline; después vuelve a conectar. La imagen de la aplicación se reconstruyó y se dejó ejecutándose con ELK habilitado. Esta verificación corresponde a la ejecución local; no es una nueva ejecución remota de Actions.

## Ampliación del 17 de diciembre: escritura offline y sincronización

Este apartado reemplaza el alcance de solo lectura de la etapa anterior. Los datos y la cola se guardan ahora en IndexedDB, separados por usuario. Se pueden crear, editar y borrar proyectos/tareas offline; al reconectar se envían en orden al endpoint autenticado `/api/offline-sync`. El servidor guarda acuses persistentes por UUID para evitar duplicados al reintentar y compara la copia base para detener conflictos. La cola permanece disponible para el mismo usuario tras volver a iniciar sesión.

Validación local de esta ampliación:

- Lint y formato correctos.
- 393 tests frontend correctos, incluidos diez tests de IndexedDB, persistencia de cola, IDs temporales, reintentos, conflictos, aislamiento, cambio de sesión y almacenamiento fallido.
- 51 tests unitarios Java y 155 de integración correctos; cero violaciones Checkstyle. Incluyen seis tests nuevos de sincronización sobre PostgreSQL.
- Cypress: flujo principal correcto sobre Docker.
- Playwright: los cinco escenarios correctos sobre la imagen final. Incluyen crear proyecto y tarea offline, editar, borrar, recargar, sincronizar relaciones y comprobar persistencia en el servidor, además de un conflicto que no sobrescribe los cambios remotos.
- Imagen Docker reconstruida y aplicación saludable, con ELK habilitado.

Ver [offline-sync.md](offline-sync.md) para recorrer archivos y repetir la demostración. La sincronización requiere la aplicación abierta, una sesión válida y conexión al backend. No se usa Workbox ni Background Sync. Los acuses no tienen política automática de purga y los endpoints CRUD online conservan su política previa de concurrencia.
