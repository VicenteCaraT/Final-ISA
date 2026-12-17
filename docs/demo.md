# Guion de demostración

Preparar antes: Docker activo, `.env` creado, imagen construida y dependencias npm instaladas. Evitar descargar ELK durante la presentación.

1. Mostrar `app.jdl`: Project, Task, enumeración y relación obligatoria. Abrir la configuración de Dev Containers.
2. Ejecutar `docker compose up -d --wait app` y abrir `http://localhost:8080`.
3. Entrar con `admin / admin`, crear un proyecto, agregar una tarea PENDIENTE y editarla a HECHA.
4. Intentar borrar el proyecto: debe informar que tiene tareas. Borrar la tarea y luego el proyecto para mostrar la operación válida.
5. Mostrar los tests de `ProjectServiceTest` y `ProjectResourceIT`, los reportes de tests y `target/site/jacoco/index.html`.
6. Ejecutar `npm run e2e:cypress:demo` y `npm run e2e:playwright`; explicar datos independientes y limpieza.
7. Mostrar manifest y service worker, esperar la caché inicial, instalar la PWA, cargar ambas listas con sesión iniciada y recargar sin conexión para mostrar los datos guardados. Crear un proyecto y tarea sin conexión, editar o eliminar, recargar para mostrar la cola en IndexedDB y reconectar para demostrar la sincronización. Ver `offline-sync.md`. Volver a habilitar la red.
8. Mostrar el workflow de GitHub Actions y, cuando esté subido y ejecutado, su resultado y artifacts.
9. Activar ELK con el comando del README, crear un proyecto y encontrar `project_created` en Discover usando la vista `final-isa-*`.
10. Explicar la tabla de los 12 factores con ejemplos: variables externas, base independiente, stdout y separación de compilación/ejecución.

Si SonarQube está preparado, mostrar el análisis y la cobertura importada. Es una extensión opcional.

Para mantener la presentación breve, dejar los reportes y Kibana abiertos y los contenedores preparados antes de comenzar.
