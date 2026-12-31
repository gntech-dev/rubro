# Referencia Rápida de la API REST — Rubro ERP `v0.1.0`

La documentación interactiva completa (OpenAPI / Swagger) está disponible en **`http://localhost:3001/docs`** mientras la API esté en ejecución.

## Convenciones Generales

- **Base URL local**: `http://localhost:3001`
- **Formato**: JSON (`Content-Type: application/json`), salvo descargas PDF (`application/pdf`).
- **Autenticación** · Con `RUBRO_ENFORCE_AUTH=true` utiliza una sesión válida mediante Bearer o la cookie de sesión. La empresa y la sucursal salen de la membresía activa. Consulta [ADR 006](adr/006-alcance-sesion.md).
- **Códigos de estado**: `200`/`201` éxito, `400` validación inválida / regla de negocio incumplida, `401` no autenticado, `403` permiso insuficiente, `404` recurso no encontrado.

---

## Salud e Identidad (`/health`, `/v1/identity`)

| Método | Ruta | Descripción |
| :---: | :--- | :--- |
| `GET` | `/health` | Estado de la API, versión `0.1.0` y conectividad de PostgreSQL / modo `in-memory`. |
| `GET` | `/v1/identity/roles` | Lista los 7 roles RBAC y la matriz de permisos. |
| `POST` | `/v1/identity/auth/register` | Primer propietario únicamente. |
| `POST` | `/v1/identity/members` | PostgreSQL y sesión con `users:manage`. Recibe name, email, password, role distinto de OWNER y branchId opcional para CASHIER o WAREHOUSE. Devuelve identidad y alcance sin token. |
| `GET` | `/v1/identity/pos-settings` | Con `pos:operate` devuelve electronicInvoicingEnabled. |
| `GET` | `/v1/identity/auth-status` | Estado de Better Auth y `RUBRO_ENFORCE_AUTH`. |
| `POST` | `/v1/identity/check-permission` | Evalúa `{ role, permission }`. |
| `GET` | `/v1/identity/protected-audit` | Ejemplo protegido con `@RequirePermission('audit:read')`. |

---

## Cumplimiento Fiscal DGII (`/v1/fiscal`)

| Método | Ruta | Descripción |
| :---: | :--- | :--- |
| `POST` | `/v1/fiscal/validate-tax-id` | Valida RNC (9 dígitos) o Cédula (11 dígitos). |
| `POST` | `/v1/fiscal/validate-sequence` | Valida formato NCF serie `B` o `e-CF` serie `E`. |
| `GET` | `/v1/fiscal/parameters/do` | Parámetros vigentes RD (ITBIS, ISR 2026, TSS/SMN). |
| `POST` | `/v1/fiscal/certificates` | Carga y cifra `.p12`/`.pfx` con `AES-256-GCM`. |
| `POST` | `/v1/fiscal/sequences` | Registra manualmente rangos `B` o `E` (por número o `startNcf`/`endNcf`). |
| `GET` | `/v1/fiscal/sequences` | Lista rangos con `nextFormatted`, `remainingCount` e `isLowStock`. |
| `PATCH` | `/v1/fiscal/sequences/:id` | Amplía `endNumber`, actualiza vencimiento, estado o umbral de alerta. |
| `POST` | `/v1/fiscal/special-ecf` | Emite comprobante `E41` (compras) o `E43` (gastos menores). |
| `POST` | `/v1/fiscal/voids` | Registra anulación de comprobante para Formato `608`. |
| `POST` | `/v1/fiscal/foreign-payments` | Registra pago al exterior (`27%` ISR) para Formato `609`. |
| `GET` | `/v1/fiscal/reports/606\|607\|608\|609` | Exporta TXT pipe-delimited DGII (`?companyId=&period=YYYYMM`). |
| `GET` | `/v1/fiscal/reports/tax-drafts` | Borradores mensuales `IT-1` e `IR-17`. |

### Ejemplo: Cargar rango manual NCF `B01` continuando desde `B0100000012`
```bash
curl -X POST http://localhost:3001/v1/fiscal/sequences \
  -H "Content-Type: application/json" \
  -d '{
    "companyId": "default-company",
    "startNcf": "B0100000010",
    "endNcf": "B0100000500",
    "currentNumber": 12,
    "authorizationNumber": "DGII-2026-001",
    "alertThreshold": 20,
    "expiresAt": "2027-12-31"
  }'
```

---

## Clientes, Catálogo y Ventas (`/v1/customers`, `/v1/items`, `/v1/sales`)

| Método | Ruta | Descripción |
| :---: | :--- | :--- |
| `POST` / `GET` | `/v1/customers` | Alta y listado de clientes con validación RNC/Cédula. |
| `POST` / `GET` | `/v1/items` | Catálogo de productos y servicios e ITBIS aplicable. |
| `POST` / `GET` | `/v1/sales/quotes` | Cotizaciones comerciales. |
| `POST` | `/v1/sales/quotes/:id/convert-to-invoice` | Convierte cotización en factura `B01`/`B02`/`E31`/`E32`. |
| `POST` / `GET` | `/v1/sales/invoices` | Emite y lista facturas serie `B` o `E`. |
| `POST` | `/v1/sales/invoices/:id/credit-note` | Emite Nota de Crédito (`B04` si es serie `B`, `E34` si es serie `E`). |
| `GET` | `/v1/sales/invoices/:id/pdf` | Descarga Representación Impresa / Factura en PDF. |

---

## Inventario, Proveedores y Compras (`/v1/inventory`, `/v1/suppliers`, `/v1/purchasing`)

- `POST /v1/inventory/warehouses`, `GET /v1/inventory/balances`, `GET /v1/inventory/kardex`, `POST /v1/inventory/adjustments`, `GET /v1/inventory/alerts/low-stock`.
- `POST /v1/inventory/transfers` requiere `inventory:write`, acceso a ambos almacenes, `fromWarehouseId`, `toWarehouseId` y `lines` con `itemId`, `quantity` decimal en texto y `lotCode` si aplica. Devuelve 201 con número y costos. En PostgreSQL una línea sin existencias revierte todo con 400. Sin clave de idempotencia.
- `POST /v1/suppliers`, `GET /v1/suppliers`.
- `POST /v1/purchasing/orders`, `POST /v1/purchasing/orders/:id/approve`, `POST /v1/purchasing/orders/:id/receipts`, `POST /v1/purchasing/bills` (con cotejo automático de 3 vías).

---

## Pagos, Tesorería y Conciliación (`/v1/payments`)

En PostgreSQL, cada pago toma el siguiente número PAG por empresa en la misma transacción que registra las aplicaciones y modifica el saldo. La numeración continúa después de reiniciar la API. Una segunda solicitud de pago constituye otra operación. Verifica el historial antes de repetir una solicitud sin respuesta.

- `POST` / `GET /v1/payments/accounts` (bancos `DOP`/`USD` y cajas chicas).
- `POST` / `GET /v1/payments` (abonos parciales, anticipos y diferencial cambiario).
- `GET /v1/payments/aging/receivables` y `GET /v1/payments/aging/payables`.
- `POST /v1/payments/reconciliation/import` (CSV / OFX).
- `POST /v1/payments/gateways/intent` (`AZUL` / `CARDNET`).

---

## Empleados y Nómina RD (`/v1/hr`)

NOM-01 · Con PostgreSQL las novedades pendientes de los empleados incluidos se marcan en la transacción de aprobación. El mismo empleado con fechas inicial y final idénticas en una corrida aprobada o pagada provoca 409. Una línea histórica sin datos del empleado requiere revisión y devuelve 409 al consultar la corrida o una lista que la incluya.

Con PostgreSQL, DGT-3, DGT-4, ACH y SUIR+ usan el emisor de la empresa activa e ignoran el parámetro de emisor externo. Un emisor incompleto o de ejemplo devuelve 400. ACH rechaza cuentas vacías o de solo ceros y bancos vacíos. Altas y ediciones guardan los eventos laborales asociados en la misma transacción.

- `POST` / `GET /v1/hr/employees`, `PATCH /v1/hr/employees/:id` (tracking automático DGT-4).
- `POST /v1/hr/novelties`.
- `POST` / `GET /v1/hr/payroll-runs`, `GET /v1/hr/payroll-runs/:id/payslips/:employeeId/pdf`.
- `GET /v1/hr/payroll-runs/:id/ach`, `GET /v1/hr/payroll-runs/:id/suir-plus?fileType=AM|NM`.
- `GET /v1/hr/reports/dgt3?companyId=&year=2026`, `GET /v1/hr/reports/dgt4?companyId=&period=YYYYMM`.
- `POST /v1/hr/calculators/christmas-bonus | vacation | profit-sharing | severance`.

---

## Contabilidad Automática y POS (`/v1/accounting`)

- `POST /v1/accounting/accounts/seed`, `POST` / `GET /v1/accounting/accounts`.
- `POST` / `GET /v1/accounting/journal-entries`.
- `POST /v1/accounting/auto-post/sale | purchase | payment | payroll`.
- `GET /v1/accounting/reports/general-ledger | trial-balance | income-statement`.
- `POST /v1/accounting/pos/sessions/open`, `POST /v1/accounting/pos/checkout`, `POST /v1/accounting/pos/sessions/:id/close`.


### Recepciones y facturas con PostgreSQL

En `POST /v1/purchasing/orders/:id/receive`, cada línea admite `unitCost` en DOP. Para órdenes en otra moneda, indique el costo convertido a DOP en cada línea. La API no aplica una tasa de cambio implícita. En órdenes DOP se usa el costo de la orden si se omite el valor.

La recepción actualiza el costo promedio ponderado, las existencias, los lotes y el Kárdex dentro de la transacción de la orden. Si otra terminal modificó la orden, consulte las cantidades pendientes antes de volver a enviar la recepción.

En `POST /v1/purchasing/bills`, un comprobante fiscal repetido para el mismo proveedor y empresa devuelve HTTP 409. Las facturas sin número fiscal requieren control manual de duplicados.

La actualización registra operaciones nuevas. No reconstruye movimientos históricos que existían solamente en memoria. Concilie las existencias anteriores antes de operar.


### Turnos persistentes del POS

Aplique la migración `0006_pos_sessions` con `pnpm --filter @rubro/database db:migrate` antes de iniciar la nueva API. Cierre y concilie los turnos en memoria antes de actualizar. La migración no recupera operaciones perdidas. Compruebe que no haya dos turnos abiertos de la misma empresa con códigos equivalentes al ignorar espacios exteriores y mayúsculas.

Configure `DATABASE_URL` y `RUBRO_ENFORCE_AUTH=true`. Todas las rutas requieren `pos:operate`. El usuario autenticado que abre el turno conserva el acceso a sus tickets y al cierre. El nombre visible del cajero no concede permisos.

| Método | Ruta bajo `/v1/accounting/pos` | Uso |
| --- | --- | --- |
| POST | `/sessions/open` | Abra una caja con `companyId`, `registerCode`, `cashierName` y `openingCashDop`. Una segunda apertura devuelve 409. |
| GET | `/sessions/active?registerCode=CAJA-01` | Recupere el turno abierto tras reiniciar. |
| GET | `/sessions/:id` | Consulte un turno y su arqueo. |
| POST | `/checkout` | Registre la venta y el asiento. Solo CASH incrementa el efectivo esperado. CARD y TRANSFER exigen el importe exacto y se registran en Bancos. |
| GET | `/receipts/:number` | Recupere el ticket de 58 y 80 mm y su identificador contable sin repetir la venta. |
| POST | `/sessions/:id/close` | Envíe `countedCashDop` y opcionalmente `notes`. La diferencia es el efectivo contado menos el esperado. |

En cada venta genere un UUID y envíelo en la cabecera `Idempotency-Key`. Si la respuesta se pierde, repita el mismo cuerpo y clave, incluso después del cierre. Otro contenido con la misma clave devuelve 409. La clave es opcional por compatibilidad. Omitirla permite que un reintento registre una segunda venta. El modo en memoria rechaza la cabecera.

El ticket interno no emite un comprobante fiscal. El registro de un pago electrónico no procesa cargos con una pasarela.

### Cobro de catálogo

#### Carritos suspendidos

Bajo `/v1/accounting/pos/` se requiere PostgreSQL, usuario autenticado y permiso `pos:operate`. La empresa y el cajero se resuelven en el servidor.

- `GET held-carts` lista los carritos propios, más recientes primero.
- `POST held-carts` recibe `sessionId` de un turno propio abierto, `label` de 1 a 80 caracteres y `lines` de 1 a 500 artículos distintos con `itemId`, `quantity` entera positiva y `discount` decimal opcional como texto para OWNER o ADMIN. Admite `customerId`, `warehouseId` (necesario para productos), `discountReason` y `replaceId` para sustituir una copia propia. Devuelve un nuevo `id`.
- `POST held-carts/:id/resume` recibe `sessionId` del turno abierto y devuelve el carrito con precios vigentes y `changed` con nombres de artículos cuyo precio o impuesto cambió. Un conflicto de existencias, artículo, almacén o cliente devuelve 409 y conserva la copia.
- `POST held-carts/:id/discard` con cuerpo `{}` elimina una copia propia. Una copia ajena o inexistente devuelve 404.
- Para cobrar, incluya `heldCartId` junto con la venta completa. Un cobro confirmado consume la copia en la misma transacción. Reutilice la clave original al reintentar.

#### Cobro de catálogo

En `POST /v1/accounting/pos/checkout`, envíe `Idempotency-Key` y, en cada línea, `itemId`, `sku`, `name`, `quantity`, `unitPrice`, `priceIncludesTax` y `taxRatePercent`. Para productos incluya también `warehouseId` en el cuerpo de la venta. Agrupe cada artículo en una sola línea. Se requiere PostgreSQL.

La API valida los datos contra el catálogo activo y rechaza precios desactualizados o existencias insuficientes con HTTP 409. La misma transacción registra ticket, asiento, salida a costo promedio, lotes y arqueo. Los lotes con fecha de vencimiento más próxima se consumen primero. Los servicios no generan salidas. El flujo anterior de líneas libres sin identificadores sigue disponible para compatibilidad y no modifica inventario.

### Vista previa de devolución POS

Envía `POST /v1/accounting/pos/receipts/:number/return-preview` con `{"lineIndex":0,"quantity":1}`. Requiere usuario autenticado OWNER o ADMIN con permiso de caja. Solo se consultan tickets propios, incluso de turnos cerrados. El índice comienza en cero y la cantidad es entera positiva.

Responde 201 con `preview: true`, número de ticket, índice, cantidad y los importes decimales `subtotal`, `taxTotal`, `grandTotal` y `discount`. El subtotal ya incluye el descuento. Se prorratean los importes originales, sin consultar precios actuales. La consulta no registra devoluciones ni modifica saldos.

Una cantidad superior a la vendida o línea inexistente devuelve 400. Un rol sin autorización devuelve 403 y un ticket ajeno o inexistente devuelve 404. Los tickets sin `items[].lineTax` o con cantidades fraccionarias devuelven 409 al consultar esa línea.

### Edición del catálogo desde otro origen

La API anuncia PATCH en la respuesta OPTIONS para permitir cambios desde la web en otro puerto. La edición conserva los requisitos de autenticación y permisos del endpoint.

### Comprobantes POS (0012)

`POST /v1/identity/company` acepta el booleano `electronicInvoicingEnabled` con permiso de gestión. En PostgreSQL, `POST /v1/accounting/pos/checkout` admite `fiscalKind` opcional junto con artículos de catálogo e Idempotency-Key. Omitirlo mantiene el ticket interno. No envíes la serie ni el número desde el cliente.

| fiscalKind | false | true |
| --- | --- | --- |
| CONSUMPTION | B02 | E32 |
| CREDIT | B01 | E31 |
| SPECIAL | B14 | E44 |
| GOVERNMENT | B15 | E45 |

La respuesta y la reimpresión incluyen `invoiceId` y `fiscalNumber`. La serie E queda en `ISSUED_PENDING_DGII` sin firma ni transmisión. Un emisor o cliente inválido devuelve 400. Sin rango disponible se devuelve 409 y se revierte el cobro. Las facturas antiguas sin datos de emisor guardados consultan la empresa actual.

Referencias consultadas el 30 de diciembre de 2026. [DGII, estructura y tipos, NG 06-2018 y NG 05-2019](https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscales/Paginas/tiposComprobantes.aspx) y [Guía 5 de comprobantes fiscales](https://dgii.gov.do/publicacionesOficiales/bibliotecaVirtual/GuiasContribuyente/Comprobantes%20Fiscales%20y%20Facturacin/1-Guia%205-Comprobantes%20Fiscales.pdf).
