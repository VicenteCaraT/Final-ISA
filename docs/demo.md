# Guion de demostración

Preparar antes: Docker activo, `.env` creado, imagen construida y dependencias npm instaladas. Evitar descargar ELK durante la presentación.

1. Mostrar `app.jdl`: Project, Task, enumeración y relación obligatoria. Abrir la configuración de Dev Containers.
2. Ejecutar `docker compose up -d --wait app` y abrir `http://localhost:8080`.
3. Entrar con `admin / admin`, crear un proyecto, agregar una tarea PENDIENTE y editarla a HECHA.
4. Intentar borrar el proyecto: debe informar que tiene tareas. Borrar la tarea y luego el proyecto para mostrar la operación válida.
5. Mostrar los tests de `ProjectServiceTest` y `ProjectResourceIT`, los reportes de tests y `target/site/jacoco/index.html`.
6. Ejecutar `npm run e2e:cypress:demo` y `npm run e2e:playwright`; explicar datos independientes y limpieza.
7. Mostrar manifest, service worker y `dataGroups` de `ngsw-config.json`. Esperar que el worker controle la página, cargar ambas listas con sesión iniciada y recargar sin conexión. Mostrar las respuestas en Cache Storage y los botones de escritura deshabilitados. Volver a habilitar la red. Ver `pwa-cache.md`.
8. Mostrar el workflow de GitHub Actions y, cuando esté subido y ejecutado, su resultado y artifacts.
9. Activar ELK con el comando del README, crear un proyecto y encontrar `project_created` en Discover usando la vista `final-isa-*`.
10. Explicar la tabla de los 12 factores con ejemplos: variables externas, base independiente, stdout y separación de compilación/ejecución.

Si SonarQube está preparado, mostrar el análisis y la cobertura importada. Es una extensión opcional.

Para mantener la presentación breve, dejar los reportes y Kibana abiertos y los contenedores preparados antes de comenzar.
