# Estado de Rubro

Corte funcional del 30 de diciembre de 2026 con POS-05 sobre [PR #47](https://github.com/gntech-dev/rubro/pull/47). Compara con `origin/main` al retomar. La versión declarada en [package.json](../package.json) es `0.1.0`. Las mejoras posteriores se documentan [sin publicar](../CHANGELOG.md).

## Evidencia funcional

NOM-01 · [Prueba PostgreSQL](../apps/api/test/payroll-postgres.test.ts) en base nueva y actualizada desde 0014. Solo una de dos aprobaciones idénticas se confirma. El ACH se conserva tras editar la cuenta y reiniciar. Recibo PDF y SUIR+ disponibles. Requiere 0015. Sin transmisión bancaria.

NOM-02 · [Prueba de personal](../apps/api/test/labor-postgres.test.ts) con dos reinicios, cambios salariales, salida y DGT-4 por período. La prueba en memoria cubre rechazo de ACH sin cuenta. NOM-01 sigue abierto. Sin migración.

INV-01 · [Prueba PostgreSQL](../apps/api/test/inventory-postgres.test.ts) de costo promedio, fallo en segunda línea, competencia por existencias, reinicio y retorno por lote. Sin migración. Solo API.

PROD-01 · Formularios operativos revisados en Chromium a 1440 × 940 y 390 × 844 con PostgreSQL. Los ejemplos visuales no se envían como valores. El recorrido se conserva en [audit-pages.py](../scripts/audit-pages.py).

OPS-01 sobre #75. Se comprobaron dos empresas, tres sucursales, los roles OWNER, WAREHOUSE, CASHIER, ACCOUNTANT y SALES, turnos y suspensión de una membresía. Consulta [alcance y límites](adr/006-alcance-sesion.md). Sin migración nueva.

[QA-03 sobre #74](UI-AUDIT.md) documenta 42 recorridos de pantalla y el alcance de cada comprobación. No requiere migración adicional.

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

## Carritos suspendidos (POS-05)

[Persistencia por cajero](../packages/database/src/held-carts.ts) y [prueba de integración](../apps/api/test/pos-postgres.test.ts). Se comprobó recuperación tras reinicio, aislamiento, cambio de precio, falta de stock y reintento de cobro. En Chromium a 1440 × 940 y 390 × 844 se suspendió y reanudó tras recargar. El cierre tras el cobro móvil dio RD$0.00 de diferencia.

## Devoluciones y anulaciones POS (POS-06)

Tabla inmutable `pos_returns` ([migración 0014](../packages/database/drizzle/0014_awesome_warstar.sql)), endpoints `GET /v1/accounting/pos/returns` y `POST /v1/accounting/pos/receipts/:number/returns`, vista previa actualizada para descontar devoluciones previas (`returnShare`), reversa atómica de inventario (`RETURN_IN`), pagos (incluyendo `MIXED`) y asiento contable (`4101`/`2102`/`1101`/`1102`/`1104`/`5101`), preservando el ticket original y los turnos cerrados. Interfaz [`PosReturnPanel`](../apps/web/src/components/pos-return-panel.tsx) integrada en el modal de ticket de `/pos`. Prueba unitaria: [pos06-returns.test.ts](../apps/api/test/pos06-returns.test.ts). Pendiente de prueba interactiva en navegador con PostgreSQL en vivo y concurrencia real.

## Actualizador OPS-02

[Guía](deployment.md) y [prueba de integración](../scripts/test-update.sh) con Git, Compose y PostgreSQL. Se simulan las aplicaciones y el comando de migración. La validación en la VM queda pendiente.

## RNC-01 · Cierre del padrón

[Prueba de regresión](../apps/api/test/rnc-sync.test.ts) con ZIP local, descompresor real y escritura simulada con demora. Cubre finalización, segunda ejecución y ZIP corrupto. Pendiente de confirmar con la descarga de la VM.

## CAT-01 · Edición de productos

[Prueba de catálogo](../apps/api/test/pos01-catalog.test.ts) con OPTIONS y PATCH. Chromium envió solicitudes autenticadas desde el puerto 3000 al 3001 con datos ficticios en memoria. Se comprobó el cambio de nombre y precio. Pendiente de verificar en la VM.

## POS-10 · Consulta local desde caja

En Chromium a 390 × 844 y 1440 × 940 se verificó búsqueda con guiones, alta y selección posterior sin duplicados con datos sintéticos en memoria. La [prueba de API](../apps/api/test/pos02-customer.test.ts) incluye consulta como cajero.

## POS-07 · Numeración, firma XMLDSig y transmisión e-CF

[Prueba PostgreSQL](../apps/api/test/pos-postgres.test.ts) con reintento concurrente, ausencia de secuencia, reversión de stock, competencia con Ventas, cambio de emisor y reinicio. Chromium verificó B02 a 1440 × 940 y E32 pendiente a 390 × 844. Se añadieron [`ecfRepository`](../packages/database/src/ecf.ts) y [`EcfTransmissionService`](../apps/api/src/modules/fiscal/ecf-transmission.service.ts) (`POST /v1/fiscal/invoices/:id/transmit`, `GET /v1/fiscal/invoices/:id/submissions`, `GET /v1/fiscal/submissions`) sin reservar otra secuencia, con [prueba de firma RSA-2048 y estados DGII](../apps/api/test/pos07-ecf-transmission.test.ts) (aceptado, rechazado, en proceso sin marcar aceptado y recuperación tras fallo de red). La certificación en vivo contra `testecf` queda pendiente de certificado real. Sin cambios de esquema ni migraciones adicionales.

## CFG-01 · Configuración de empresa y permisos

`ADMIN` ahora posee `company:manage` junto a `OWNER`. [`/configuracion`](../apps/web/src/components/settings-workspace.tsx) muestra errores de carga explícitos, incluye dirección fiscal, teléfono, correo, logotipo con URL segura, validación del RNC contra el padrón DGII local y tabla de comprobantes predeterminados según modalidad (`B`/`E`). [Migración 0013](../packages/database/drizzle/0013_overjoyed_jetstream.sql).

## FIS-01 · Factura de consumo predeterminada y validación de secuencias

[`defaultFiscalKindForClassification`](../packages/locale-do/src/index.ts) y [pruebas](../packages/locale-do/test/pos-fiscal.test.ts). `/pos` y `/ventas` ahora seleccionan `B02`/`E32` por defecto y cambian automáticamente según la clasificación del cliente (`CREDITO_FISCAL` → `B01`/`E31`, `REGIMEN_ESPECIAL` → `B14`/`E44`, `GUBERNAMENTAL` → `B15`/`E45`). `/pos` consulta `/v1/fiscal/sequences` (`CASHIER` ahora posee `fiscal:read`), advierte secuencias bajas, bloquea el cobro sin secuencia válida y etiqueta el ticket interno como **Modo pruebas**. Sin cambios de esquema ni migraciones.

## Límites del corte

- La última migración revisada es [0013](../packages/database/drizzle/0013_overjoyed_jetstream.sql). Revisa el [registro de migraciones](../packages/database/drizzle/meta/_journal.json) antes de trabajar.
- El despliegue usado para las pruebas fue temporal. No dependas de sus procesos, credenciales, archivos ni datos. No hay evidencia aquí de un despliegue de producción.
- La cobertura anterior se limita a los flujos indicados. Revisa los [pendientes](KNOWN-ISSUES.md) antes de ampliar el alcance.

Continúa desde [HANDOFF.md](HANDOFF.md). El [roadmap](roadmap.md) agrupa capacidades y el [backlog](BACKLOG.md) define tareas verificables.
