# Relevo de desarrollo

Siguiente tarea: POS-02

`POS-01` (fotos y categorías comerciales en catálogo y POS) quedó implementada con migración `0007_young_shinobi_shaw.sql`. Este relevo continúa con `POS-02` (seleccionar cliente o consumidor final en la caja). Comprueba `origin/main` antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Primeros pasos

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina [pos.ts](../packages/database/src/pos.ts), [pos_receipts](../packages/database/src/schema/accounting.ts), [accounting.controller.ts](../apps/api/src/modules/accounting/accounting.controller.ts), [customers.service.ts](../apps/api/src/modules/customers/customers.service.ts) y [POS](../apps/web/src/app/pos/page.tsx).
3. Permite seleccionar un cliente existente o mantener **Consumidor final** sin duplicar clientes. Respeta permisos de alta de cliente y conserva el vínculo `customerId` en el ticket y al reimprimir.
4. Implementa una porción vertical en `feat/pos-02-cliente`. Añade pruebas con PostgreSQL y verifica tras reinicio de la API.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
