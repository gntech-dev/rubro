# Relevo de desarrollo

Siguiente tarea: POS-01

El último bloque funcional integrado es [#41](https://github.com/gntech-dev/rubro/pull/41). Este relevo propone empezar el POS avanzado por el catálogo visual. Comprueba si ya existe trabajo posterior antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Primeros pasos

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina el [esquema de artículos](../packages/database/src/schema/catalog.ts), los [contratos compartidos](../packages/shared/src/schemas/catalog.ts), el [servicio](../apps/api/src/modules/catalog/items.service.ts), [Ventas](../apps/web/src/components/erp-core-workspace.tsx) y [POS](../apps/web/src/app/pos/page.tsx).
3. Hoy existen filtros de producto y servicio. `taxCategory` determina impuestos. Mantén separadas las categorías comerciales. Documenta dónde se guardarán las imágenes y cómo se preservarán artículos existentes sin imagen.
4. Implementa una porción vertical en `feat/pos-01-catalogo`. Prueba creación, edición, lectura tras reinicio y filtrado en la caja. Comprueba que SKU, lector de barras, precio, ITBIS y salidas de inventario sigan funcionando. Verifica escritorio y móvil.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia. Si se integra la tarea, mueve el puntero superior a una fila pendiente del backlog dentro del mismo cambio.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
