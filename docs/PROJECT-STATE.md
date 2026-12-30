# Estado de Rubro

Corte funcional del 30 de diciembre de 2026, hasta [PR #41](https://github.com/gntech-dev/rubro/pull/41), commit [9c2570f](https://github.com/gntech-dev/rubro/commit/9c2570fa9b27cb88bfa4c973d000fc7c3f87cf34). Compara con `origin/main` al retomar. La versión declarada en [package.json](../package.json) es `0.1.0`. Las mejoras posteriores se documentan [sin publicar](../CHANGELOG.md).

## Evidencia funcional

| Flujo | Implementación y alcance comprobado |
| --- | --- |
| Compras | [#38](https://github.com/gntech-dev/rubro/pull/38) y [#39](https://github.com/gntech-dev/rubro/pull/39). Órdenes, aprobación, recepciones, costos, facturas, auditoría, cuentas por pagar y lectura desde 606. [Prueba PostgreSQL](../apps/api/test/purchasing-postgres.test.ts). |
| Caja | [#40](https://github.com/gntech-dev/rubro/pull/40). Turnos, tickets, asiento, cierre, aislamiento por cajero y reintentos con clave. [Repositorio POS](../packages/database/src/pos.ts). |
| Mostrador | [#41](https://github.com/gntech-dev/rubro/pull/41). [Pantalla /pos](../apps/web/src/app/pos/page.tsx), catálogo, carrito, salida de inventario y reimpresión. [Prueba PostgreSQL](../apps/api/test/pos-postgres.test.ts). |
| Catálogo POS (POS-01) | Rama `feat/pos-01-catalogo` ([#43](https://github.com/gntech-dev/rubro/pull/43)). Categorías comerciales (`category`) separadas de `taxCategory`, URLs seguras de imagen (`imageUrl`) con alternativa visual, edición en Ventas → Catálogo y filtros dinámicos en `/pos`. [Migración 0007](../packages/database/drizzle/0007_young_shinobi_shaw.sql). |
| Cliente en POS (POS-02) | Rama `feat/pos-02-cliente` ([#44](https://github.com/gntech-dev/rubro/pull/44)). Selector de cliente existente o **Consumidor final** en `/pos`, enlace condicional a `/ventas` según permiso `customers:write`, validación en API/PostgreSQL, snapshot `customer_id`/`customer_name`/`customer_tax_id` en `pos_receipts` e impresión en tickets `58mm`/`80mm` y reimpresión. [Migración 0008](../packages/database/drizzle/0008_absent_romulus.sql). |
| Menú Productos | Rama `feat/productos-menu` ([#45](https://github.com/gntech-dev/rubro/pull/45)). Página dedicada [`/productos`](../apps/web/src/app/productos/page.tsx) en el menú lateral (`Operación ERP`) con creación/edición, búsqueda, filtro por categoría comercial y resumen de existencias por artículo. |
| Descuentos POS (POS-03) | Rama `feat/pos-03-descuentos` ([#46](https://github.com/gntech-dev/rubro/pull/46)). Descuentos autorizados por línea (`OWNER`/`ADMIN`), motivo obligatorio (`>= 3` caracteres), límite por línea, redondeo `ROUND_HALF_UP` antes de ITBIS, auditoría (`discount_total`, `discount_reason`, `discount_authorized_by`), ticket `58mm`/`80mm` y reimpresión. [Migración 0009](../packages/database/drizzle/0009_colossal_colossus.sql). |
| Pagos mixtos POS (POS-04) | Rama `feat/pos-04-pagos-mixtos`. Cobro `MIXED` (`CASH`/`CARD`/`TRANSFER`) con `payments_json`, validación de suma y límite electrónico, devuelta y efectivo neto en caja, asiento dividido (`1101`/`1102`), arqueo por método al cerrar turno, ticket `58mm`/`80mm` e idempotencia. [Migración 0010](../packages/database/drizzle/0010_flowery_cannonball.sql). |

[CI del PR #41](https://github.com/gntech-dev/rubro/actions/runs/52677565630) pasó con Node 22 y PostgreSQL 16. Se ejecutaron 101 pruebas generales y dos de PostgreSQL por separado. En Chromium se probó efectivo, recuperación de un cobro cuya respuesta se perdió y salida PDF de 58 y 80 mm. No se validó hardware físico ni se certificó el cumplimiento fiscal.

## Límites del corte

- La última migración revisada es [0010](../packages/database/drizzle/0010_flowery_cannonball.sql). Revisa el [registro de migraciones](../packages/database/drizzle/meta/_journal.json) antes de trabajar.
- El despliegue usado para las pruebas fue temporal. No dependas de sus procesos, credenciales, archivos ni datos. No hay evidencia aquí de un despliegue de producción.
- La cobertura anterior se limita a los flujos indicados. Revisa los [pendientes](KNOWN-ISSUES.md) antes de ampliar el alcance.

Continúa desde [HANDOFF.md](HANDOFF.md). El [roadmap](roadmap.md) agrupa capacidades y el [backlog](BACKLOG.md) define tareas verificables.
