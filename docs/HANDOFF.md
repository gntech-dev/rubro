# Relevo de desarrollo

Siguiente tarea: POS-04

`POS-03` (descuentos autorizados por línea en POS con responsable, motivo, límites y redondeo exacto) quedó implementada con migración `0009_colossal_colossus.sql`. Este relevo continúa con `POS-04` (pagos mixtos). Comprueba `origin/main` antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Primeros pasos

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina [pos.ts](../packages/database/src/pos.ts), [pos_receipts](../packages/database/src/schema/accounting.ts), [accounting.service.ts](../apps/api/src/modules/accounting/accounting.service.ts) y [POS](../apps/web/src/app/pos/page.tsx).
3. Implementa pagos mixtos (efectivo/tarjeta/transferencia en una sola venta). Comprueba suma, devuelta y arqueo por método; un reintento debe conservar el mismo asiento y ticket.
4. Trabaja en una porción vertical en `feat/pos-04-pagos-mixtos`. Añade pruebas con PostgreSQL y verifica tras reinicio de la API.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
