# Referencia Rápida de la API REST — Rubro ERP `v0.1.0`

La documentación interactiva completa (OpenAPI / Swagger) está disponible en **`http://localhost:3001/docs`** mientras la API esté en ejecución.

## Convenciones Generales

- **Base URL local**: `http://localhost:3001`
- **Formato**: JSON (`Content-Type: application/json`), salvo descargas PDF (`application/pdf`).
- **RBAC / Autenticación**: cuando `RUBRO_ENFORCE_AUTH=true`, las rutas protegidas requieren el encabezado `x-rubro-role` con un rol válido (`OWNER`, `ADMIN`, `ACCOUNTANT`, `SALES`, `WAREHOUSE`, `HR`, `CASHIER`) o sesión activa Better Auth.
- **Códigos de estado**: `200`/`201` éxito, `400` validación inválida / regla de negocio incumplida, `401` no autenticado, `403` permiso insuficiente, `404` recurso no encontrado.

---

## Salud e Identidad (`/health`, `/v1/identity`)

| Método | Ruta | Descripción |
| :---: | :--- | :--- |
| `GET` | `/health` | Estado de la API, versión `0.1.0` y conectividad de PostgreSQL / modo `in-memory`. |
| `GET` | `/v1/identity/roles` | Lista los 7 roles RBAC y la matriz de permisos. |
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

- `POST /v1/inventory/warehouses`, `GET /v1/inventory/balances`, `GET /v1/inventory/ledger`, `POST /v1/inventory/transfers`, `POST /v1/inventory/adjustments`, `GET /v1/inventory/alerts`.
- `POST /v1/suppliers`, `GET /v1/suppliers`.
- `POST /v1/purchasing/orders`, `POST /v1/purchasing/orders/:id/approve`, `POST /v1/purchasing/orders/:id/receipts`, `POST /v1/purchasing/bills` (con cotejo automático de 3 vías).

---

## Pagos, Tesorería y Conciliación (`/v1/payments`)

- `POST` / `GET /v1/payments/accounts` (bancos `DOP`/`USD` y cajas chicas).
- `POST` / `GET /v1/payments` (abonos parciales, anticipos y diferencial cambiario).
- `GET /v1/payments/aging/receivables` y `GET /v1/payments/aging/payables`.
- `POST /v1/payments/reconciliation/import` (CSV / OFX).
- `POST /v1/payments/gateways/intent` (`AZUL` / `CARDNET`).

---

## Empleados y Nómina RD (`/v1/hr`)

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
