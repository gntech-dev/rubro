# Relevo de desarrollo

Siguiente tarea: POS-06

POS-05 guarda carritos por cajero con la migración 0011. Al retomar, comprueba los PR abiertos y la última versión de `origin/main`. El siguiente objetivo es autorizar y registrar devoluciones y anulaciones de tickets internos.

## Primeros pasos

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina [pos.ts](../packages/database/src/pos.ts), [pos_receipts](../packages/database/src/schema/accounting.ts), [accounting.service.ts](../apps/api/src/modules/accounting/accounting.service.ts) y [POS](../apps/web/src/app/pos/page.tsx).
3. Implementa devoluciones parciales y anulación del saldo con autorización y motivo. Conserva el ticket original. Comprueba que dos solicitudes concurrentes y los reintentos no reviertan dos veces inventario, pagos ni asiento. Prueba cantidades superiores al saldo, descuentos, ITBIS, pagos mixtos y permisos.
4. Trabaja en `feat/pos-06-devoluciones`. Documenta el tratamiento de turnos cerrados y verifica persistencia tras reiniciar la API con PostgreSQL. Prueba la interfaz en escritorio y móvil.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
