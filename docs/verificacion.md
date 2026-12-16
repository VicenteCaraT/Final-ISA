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
