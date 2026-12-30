# Relevo de desarrollo

Siguiente tarea: POS-03

`POS-02` (selección de cliente o consumidor final en el POS con vínculo persistido y reimpresión) quedó implementada con migración `0008_absent_romulus.sql`. Este relevo continúa con `POS-03` (descuentos autorizados en caja). Comprueba `origin/main` antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Primeros pasos

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina [pos.ts](../packages/database/src/pos.ts), [pos_receipts](../packages/database/src/schema/accounting.ts), [accounting.service.ts](../apps/api/src/modules/accounting/accounting.service.ts), [accounting.controller.ts](../apps/api/src/modules/accounting/accounting.controller.ts) y [POS](../apps/web/src/app/pos/page.tsx).
3. Implementa descuentos autorizados por línea o total registrando responsable, importe y motivo. Prueba límites, autorización denegada y redondeo por línea.
4. Trabaja en una porción vertical en `feat/pos-03-descuentos`. Añade pruebas con PostgreSQL y verifica el asiento y ticket tras reinicio de la API.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
