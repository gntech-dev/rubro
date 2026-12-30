# Rubro · Guía para agentes

Trabaja desde la raíz del monorepo. Para retomar el proyecto sin el chat, lee en orden el [estado](docs/PROJECT-STATE.md), el [relevo](docs/HANDOFF.md), la fila correspondiente del [backlog](docs/BACKLOG.md) y los [problemas conocidos](docs/KNOWN-ISSUES.md). Consulta [desarrollo](docs/DEVELOPMENT.md) antes de ejecutar pruebas.

## Ciclo de trabajo

1. Confirma el alcance autorizado. Revisa el estado de Git, la rama remota, los PR abiertos y los cambios locales. Conserva el trabajo ajeno. Si otra persona desarrolla la misma tarea, coordina antes de duplicarla.
2. Lee [CONTRIBUTING](CONTRIBUTING.md), el código, las pruebas, el esquema y las [decisiones de arquitectura](docs/adr/README.md) pertinentes. Contrasta el relevo con el código actual. Una casilla marcada en el roadmap no demuestra que el flujo esté probado.
3. Crea una rama desde el último `origin/main`. Trabaja por tarea, añade una prueba que reproduzca el fallo o el comportamiento esperado y revisa el diff. Usa datos ficticios y una base desechable.
4. Ejecuta las validaciones aplicables. En una operación persistente verifica el resultado tras reiniciar la API. Si cambia la interfaz, pruébala en navegador con datos reales de prueba y registra los tamaños de pantalla.
5. Actualiza la documentación afectada en el mismo PR. Incluye en la descripción el ID de tarea, resultados, limitaciones, cambios de esquema, recuperación y siguiente paso. Indica en cada PR y en el informe al usuario si se requiere migración de base de datos (Sí o No). Si se requiere, destaca el aviso al inicio e incluye el archivo, el comando, el orden de despliegue, la recuperación y en qué entorno se aplicó o sigue pendiente. Distingue el cambio del PR de las migraciones acumuladas desde la versión instalada.
6. Revisa los checks del SHA exacto y la compatibilidad con la base actual. Si falla una prueba, corrige la causa y vuelve a validar. Con autorización de fusión y checks satisfactorios, fusiona el SHA probado según las reglas del repositorio. Verifica el resultado en `main`. Una fusión no publica una versión ni despliega producción.
7. Si el encargo continúa, parte del nuevo `origin/main`. Si hay un bloqueo, deja en el relevo la rama, el PR, el síntoma y la próxima comprobación. Nunca declares terminado un cambio pendiente de validación.

## Qué mantener

| Cambio | Documentos |
| --- | --- |
| Funcionalidad, prioridades o limitaciones | [Estado](docs/PROJECT-STATE.md), [backlog](docs/BACKLOG.md), [relevo](docs/HANDOFF.md), [roadmap](docs/roadmap.md) y [problemas](docs/KNOWN-ISSUES.md) según corresponda |
| Comportamiento visible | [Manual](docs/user-guide-rd.md) y sección sin publicar del [changelog](CHANGELOG.md) |
| Contrato, permisos o configuración | [API](docs/api-reference.md), [despliegue](docs/deployment.md) y ejemplos afectados |
| Decisión arquitectónica duradera | Añade un ADR numerado y enlázalo desde el índice. Conserva el historial de decisiones anteriores. |

Mantén el código en inglés y la interfaz y documentación en español dominicano. Usa aritmética decimal o unidades enteras exactas para dinero. Las reglas locales corresponden a `packages/locale-do` y requieren fuente, vigencia y pruebas de borde. Usa `docker compose`. Excluye secretos, tokens, certificados y datos de clientes del repositorio y de las evidencias. Trata hallazgos sensibles por un canal privado según la guía de contribución.
