# Arquitectura del Sistema — Rubro

Rubro adopta una arquitectura de **Monolito Modular (DDD / Contextos Delimitados)** dentro de un monorepo `pnpm` + `Turborepo`. Este patrón evita la complejidad operativa de los microservicios (latencia de red, transacciones distribuidas, despliegue costoso) mientras mantiene límites estrictos entre módulos para facilitar la mantenibilidad, las pruebas y el escalamiento futuro.

---

## Diagrama de Arquitectura

```mermaid
flowchart TD
    user["Usuario / Contador / Cajero"] --> web["Web App y POS (Next.js App Router + Tailwind)"]
    web -->|REST / OpenAPI| api["API Modular (NestJS + Fastify)"]
    api --> auth["Better Auth (Multi-Empresa / RBAC / 2FA)"]
    api --> core["Núcleo de Dominio (packages/core-domain)"]
    api --> fiscal_if["Contratos Fiscales (packages/fiscal-engine)"]
    fiscal_if --> locale_do["Localización RD (packages/locale-do)"]

    api --> pg[("PostgreSQL 16 (Drizzle ORM + NUMERIC 18,4)")]
    api --> redis[("Redis 7 + Colas BullMQ")]
    redis --> worker["Worker Asíncrono (apps/worker)"]

    worker --> locale_do
    worker --> pg
    worker --> s3[("Almacenamiento S3 / MinIO (Archivo Legal 10 Años)")]
    worker -->|XMLDSig + REST| dgii["Servicios Web DGII (e-CF / Pre-certificación / Producción)"]
```

---

## Los 10 Módulos del Dominio (`apps/api`)

Cada módulo vive aislado en su propio directorio (`apps/api/src/modules/<modulo>/`) con sus controladores, servicios de aplicación, repositorios y eventos de dominio internos:

| # | Módulo | Responsabilidad Principal | Tablas / Agregados Clave |
| :--- | :--- | :--- | :--- |
| 1 | `identity` | Usuarios, empresas (por RNC), sucursales, almacenes, roles/permisos (RBAC), sesiones y bitácora de auditoría. | `companies`, `branches`, `users`, `memberships`, `audit_logs` |
| 2 | `customers` | Maestro de clientes, validación algorítmica de Cédula/RNC, clasificación fiscal, tipo de e-CF por defecto y límite de crédito. | `customers`, `customer_contacts`, `customer_credit_profiles` |
| 3 | `suppliers` | Proveedores formales e informales (personas físicas sin NCF), condiciones de pago y reglas de retención ITBIS/ISR. | `suppliers`, `supplier_tax_rules` |
| 4 | `inventory` | Catálogo de productos y servicios, unidades de medida, stock por almacén, **Kárdex inmutable** (CPP / FIFO), transferencias, alertas de mínimo y lotes opcionales. | `items`, `warehouses`, `inventory_ledger`, `stock_balances`, `transfers` |
| 5 | `purchasing` | Requisiciones, órdenes de compra (OC), recepciones parciales/totales, facturas de proveedor, **cotejo de 3 vías** y comprobantes `E41`/`E43`. | `purchase_orders`, `goods_receipts`, `supplier_bills` |
| 6 | `sales` | Cotizaciones, pedidos, conduces, facturación NCF/e-CF (`E31`, `E32`, `E44`, `E45`, `E46`), notas de débito/crédito (`E33`, `E34`) y POS ligero con turnos de caja. | `quotes`, `sales_orders`, `delivery_notes`, `invoices`, `pos_shifts` |
| 7 | `payments` | Cuentas por cobrar (CxC) y por pagar (CxP), abonos parciales, cobros en efectivo/transferencia/cheque/tarjeta (adaptadores Azul / CardNET), multi-moneda `DOP`/`USD`, cuentas bancarias y conciliación. | `bank_accounts`, `cash_registers`, `payments`, `payment_allocations` |
| 8 | `hr-payroll` | Expediente de empleados (Cédula, NSS, AFP, ARS), novedades y horas extras, cálculo de nómina RD (TSS + ISR + INFOTEP), regalía pascual, vacaciones, prestaciones Ley 16-92 y exportadores SUIR+ / DGT-3 / DGT-4. | `employees`, `payroll_runs`, `payroll_items`, `leave_requests`, `terminations` |
| 9 | `fiscal-compliance` | Custodia cifrada de certificados `.p12`/`.pfx`, secuencias NCF/e-CF con bloqueo transaccional, orquestación XMLDSig DGII, conservación S3 10 años, reportes `606`/`607`/`608`/`609` y borradores `IT-1`/`IR-17`. | `digital_certificates`, `fiscal_sequences`, `ecf_submissions`, `tax_parameters` |
| 10 | `accounting-lite` | Catálogo de cuentas estándar RD, reglas de contabilización automática (partida doble), libro diario, mayor general, balance de comprobación y estado de resultados. | `chart_of_accounts`, `journal_entries`, `journal_lines` |

---

## Principios de Diseño de Datos y Consistencia

1. **Multi-Tenancy Estricto desde el Día Uno**:
   - Toda entidad operativa incluye `company_id` (y cuando aplica, `branch_id` y `warehouse_id`).
   - El aislamiento se aplica de forma obligatoria en el contexto de sesión y consultas parametrizadas de Drizzle ORM.

2. **Precisión Financiera Absoluta (`NUMERIC(18, 4)` + `Decimal.js`)**:
   - Ningún monto monetario, tasa tributaria ni cantidad de inventario utiliza aritmética de punto flotante (`float` / `double`).
   - Los cálculos intermedios conservan 4 decimales (`NUMERIC(18,4)`) y el redondeo oficial a 2 decimales (`ROUND_HALF_UP`) se aplica exclusivamente en totales finales conforme a norma.

3. **Kárdex Inmutable (Append-Only)**:
   - El stock actual (`stock_balances`) nunca se edita manualmente sin registro. Todo cambio genera una fila inmutable en `inventory_ledger` vinculada al documento origen (recepción de OC, factura, nota de crédito, transferencia o ajuste autorizado).

4. **Secuencias Fiscales sin Colisiones ni Saltos Indebidos**:
   - La asignación de un `NCF` o `e-NCF` (`E310000000001`) se ejecuta dentro de una transacción ACID utilizando `SELECT ... FOR UPDATE` sobre la tabla `fiscal_sequences`, validando fecha de vencimiento de secuencia autorizada por la DGII.

5. **Parametrización Normativa Versionada por Fecha Efectiva**:
   - Las tasas de ITBIS, tramos de ISR anual, topes de cotización TSS (4 / 10 / 20 SMN), porcentajes de AFP/SFS/SRL e INFOTEP viven en tablas `tax_parameters` / `payroll_parameters` con columnas `effective_from` y `effective_to`. Reprocesar una nómina o factura histórica siempre usa las reglas vigentes en su fecha original.

---

## Flujo Asíncrono de Facturación Electrónica (e-CF)

1. El usuario emite una factura en `apps/web` (`sales`).
2. `apps/api` guarda la factura en PostgreSQL en estado `ISSUED_PENDING_DGII`, asigna el `e-NCF` mediante `SELECT ... FOR UPDATE` y encola un trabajo en Redis/BullMQ.
3. `apps/worker` toma el trabajo:
   - Invoca a `packages/locale-do` para construir el XML según el esquema XSD oficial de DGII (`E31`–`E47`).
   - Descifra temporalmente en memoria el certificado `.p12`/`.pfx` de la empresa (cifrado en reposo con AES-256-GCM) y aplica la firma **XMLDSig (RSA-SHA256)**.
   - Almacena el XML firmado en el bucket S3/MinIO (retención mínima legal de **10 años**).
   - Envía el comprobante al web service de DGII (entorno `precert`, `cert` o `prod`), gestionando el `TrackId` y reintentos exponenciales ante caídas o lentitud temporal.
4. Al recibir el estado `Aceptado` o `Aceptado Condicional`, actualiza la factura, habilita la descarga de la **Representación Impresa (RI)** con su código QR oficial y Código de Seguridad de 6 caracteres.
5. Para facturas de consumo `E32` menores a `RD$250,000`, el worker soporta la generación y envío del **Resumen de Factura de Consumo Electrónica (RFCE)** cumpliendo la normativa vigente.
