# `packages/database` — Esquemas Drizzle ORM y Migraciones (PostgreSQL 16)

Define el modelo relacional multi-empresa de **Rubro**, sus migraciones SQL versionadas y las semillas iniciales de catálogos normativos.

## Convenciones
- Columnas monetarias e impositivas definidas con precisión fija (`NUMERIC(18, 4)` para cálculos e importes unitarios; `NUMERIC(18, 2)` en totales finales).
- Aislamiento estricto por `company_id` (y `branch_id` / `warehouse_id` cuando aplique).
- Tablas inmutables (`append-only`) para `inventory_ledger` (Kárdex) y `audit_logs`.
- Semillas versionadas por fecha (`tax_parameters`, `payroll_parameters`) y plan de cuentas estándar de República Dominicana.
