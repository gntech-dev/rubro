# Referencia API REST

La documentación interactiva Swagger/OpenAPI se expone en `http://localhost:3001/docs`.

La referencia completa con tablas de rutas y ejemplos `curl` vive en:
- **[`docs/api-reference.md`](https://github.com/gntech-dev/rubro/blob/main/docs/api-reference.md)**

## Prefijos principales
- `/health` — Salud de API y conectividad de base de datos.
- `/v1/identity/*` — Roles RBAC, estado Better Auth y verificación de permisos.
- `/v1/fiscal/*` — Certificados, rangos manuales `B`/`E`, `E41`/`E43`, Formatos `606`–`609` e `IT-1`/`IR-17`.
- `/v1/customers/*`, `/v1/items/*`, `/v1/sales/*` — Clientes, catálogo, cotizaciones, facturas y PDFs.
- `/v1/inventory/*`, `/v1/suppliers/*`, `/v1/purchasing/*` — Kárdex, proveedores y cotejo 3 vías.
- `/v1/payments/*` — Cuentas, pagos, *aging*, conciliación CSV/OFX y Azul/CardNET.
- `/v1/hr/*` — Empleados, nómina, PDF, ACH, SUIR+, DGT-3/DGT-4 y Ley 16-92.
- `/v1/accounting/*` — Catálogo RD, partida doble, estados financieros y POS ligero.
