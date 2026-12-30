# Changelog — Rubro ERP

## Sin publicar

- `POS-06` completa devoluciones parciales y anulaciones del saldo en POS (`GET /v1/accounting/pos/returns`, `POST /v1/accounting/pos/receipts/:number/returns`) con autorización `OWNER`/`ADMIN`, motivo obligatorio, idempotencia, bloqueos transaccionales, reversa de inventario (`RETURN_IN`), pagos (incluyendo `MIXED`) y asiento contable, preservando el ticket original y turnos cerrados. Vista previa actualizada y panel `PosReturnPanel` en `/pos`. Requiere la [migración 0014](packages/database/drizzle/0014_awesome_warstar.sql).
- Reorganizado el menú lateral (`AppShell`) en los 6 grupos funcionales (`Ventas`, `Inventario`, `Compras`, `Finanzas`, `Fiscal y DGII` y `Configuración`) más `Principal` (`Resumen`), con soporte `?tab=` (`QueryTabSync`) para abrir directamente cada pestaña real y resaltado activo exacto. No requiere migración de base de datos.
- Eliminado el NCF/`e-NCF` duplicado en el pie del ticket térmico (`/pos`) y en el PDF tamaño Carta (`invoice-pdf.service.ts`); el PDF tamaño Carta también adopta fecha `DD-MM-YYYY`, condición de venta, tabla `CÓDIGO`/`DESCRIPCIÓN`/`CANT.`/`PRECIO`/`ITBIS`/`TOTAL`, totales `SUB-TOTAL`/`DESCUENTO`/`ITBIS`/`A PAGAR` y pie `Gracias por Preferirnos`. No requiere migración de base de datos.
- Formato de ticket térmico `58mm`/`80mm` actualizado según factura de referencia comercial RD (encabezado centrado con dirección/teléfono/`RNC-`, tipo y condición de venta, `No.:` y `NCF:`/`e-NCF:`, hora y fecha `DD-MM-YYYY`, `VENDED.:`/`CAJA`, tabla de 2 líneas `CODIGO`/`CANT.`/`PRECIO`/`TOTAL`, totales alineados a la derecha `SUB-TOTAL`, `DESCUENTO`, `ITBIS`, `A PAGAR`, métodos, `DEVUELTA` y pie centrado). No requiere migración de base de datos.
- `POS-07` completa la firma XMLDSig (RSA-SHA256) y transmisión e-CF (`POST /v1/fiscal/invoices/:id/transmit`, `GET /v1/fiscal/invoices/:id/submissions`, `GET /v1/fiscal/submissions`) reutilizando la factura existente sin reservar otra secuencia, preservando `ISSUED_PENDING_DGII` ante fallos o `En Proceso`. No requiere migración de base de datos adicional.
- `FIS-01` establece **Factura de consumo (`B02`/`E32`)** como comprobante predeterminado en `/pos` y `/ventas`, cambia automáticamente según la clasificación del cliente (`B01/E31`, `B14/E44`, `B15/E45`), otorga `fiscal:read` a `CASHIER`, advierte por secuencias bajas, bloquea cobros sin secuencia válida e identifica el ticket interno como **Modo pruebas**. No requiere migración de base de datos.
- `CFG-01` otorga `company:manage` al rol `ADMIN`, muestra errores de carga en `/configuracion`, añade dirección fiscal, teléfono, correo, logotipo seguro, validación contra el padrón DGII local y tabla de comprobantes predeterminados (`B`/`E`). Requiere la [migración 0013](packages/database/drizzle/0013_overjoyed_jetstream.sql).
- POS-07 requiere la migración 0012. El POS guarda factura, emisor, secuencia y cobro juntos. Los documentos electrónicos quedan pendientes de firma y envío.
- El POS permite buscar clientes por RNC o cédula en el padrón descargado, confirmar su registro con permisos y verificar el cliente antes del cobro.
- Se corrigió el bloqueo de edición de productos cuando la web y la API usan puertos diferentes.
- El padrón RNC ahora finaliza cuando el descompresor termina antes de que se guarde el último lote. Un ZIP inválido muestra un fallo y permite reintentar.
- OPS-02 añade `./scripts/update.sh` para actualizar instalaciones Compose y `--check` para consultar migraciones pendientes.
- POS-06 en curso. Los tickets nuevos conservan el ITBIS por línea para consultar devoluciones por API. La consulta no devuelve dinero.
- POS-05 permite suspender y retomar ventas por cajero, revisar precios e impuestos actualizados y comprobar existencias antes de cobrar. Requiere la migración 0011.

Selección de cambios posteriores a la primera versión. Consulta la [comparación completa](https://github.com/gntech-dev/rubro/compare/v0.1.0...main).

- [#37](https://github.com/gntech-dev/rubro/pull/37) añadió configuración empresarial, compras y auditoría en la web.
- [#38](https://github.com/gntech-dev/rubro/pull/38) y [#39](https://github.com/gntech-dev/rubro/pull/39) incorporaron persistencia y auditoría de compras, inventario de recepciones y facturas de proveedor.
- [#40](https://github.com/gntech-dev/rubro/pull/40) incorporó turnos y tickets persistentes. Antes de actualizar, concilia los turnos en memoria y aplica la [migración 0006](packages/database/drizzle/0006_pos_sessions.sql).
- [#41](https://github.com/gntech-dev/rubro/pull/41) añadió la caja web en `/pos`, cobros de catálogo con inventario y reimpresión.
- Se incorporaron [instrucciones para agentes](AGENTS.md), relevo, backlog y validación de continuidad.
- `POS-01` ([#43](https://github.com/gntech-dev/rubro/pull/43)) añadió categorías comerciales (`category`) y fotos seguras (`imageUrl`) al catálogo con edición en Ventas → Catálogo y filtros dinámicos/alternativa sin imagen en `/pos`. Requiere aplicar la [migración 0007](packages/database/drizzle/0007_young_shinobi_shaw.sql).
- `POS-02` ([#44](https://github.com/gntech-dev/rubro/pull/44)) añadió selección de cliente existente o **Consumidor final** en `/pos` reutilizando el catálogo de clientes, respetando permisos de alta y conservando el vínculo en tickets `58mm`/`80mm` y al reimprimir. Requiere aplicar la [migración 0008](packages/database/drizzle/0008_absent_romulus.sql).
- Se agregó el menú y página dedicada **`/productos`** (**Productos y Servicios**) ([#45](https://github.com/gntech-dev/rubro/pull/45)) con búsqueda, filtro por categoría comercial, existencias por artículo y enlace directo desde `/ventas` y `/pos`.
- `POS-03` ([#46](https://github.com/gntech-dev/rubro/pull/46)) añadió descuentos autorizados por línea en `/pos` (roles `OWNER`/`ADMIN`), motivo obligatorio, límites y redondeo por línea, registro en tickets `58mm`/`80mm` y auditoría. Requiere aplicar la [migración 0009](packages/database/drizzle/0009_colossal_colossus.sql).
- `POS-04` añadió pagos mixtos (`MIXED`) en `/pos` con desglose en `payments_json`, asiento dividido (`1101`/`1102`), devuelta y efectivo neto en caja, arqueo por método al cerrar e idempotencia. Requiere aplicar la [migración 0010](packages/database/drizzle/0010_flowery_cannonball.sql).

## [0.1.0] — 2026-12-29

Primer release oficial de **Rubro ERP**, sistema modular open-source (Apache-2.0) diseñado para pequeñas empresas en **República Dominicana** (`DGII`, `e-CF`, `TSS`, `INFOTEP`, `Código de Trabajo Ley 16-92`) con arquitectura extensible hacia Latinoamérica.

### Incluido en `v0.1.0`
- **Fase 0 — Fundación y Motor Normativo RD** ([#2](https://github.com/gntech-dev/rubro/pull/2)): Monorepo `pnpm` (`apps/web`, `apps/api`, `apps/worker`, `packages/*`), validadores RNC (Módulo 11) y Cédula (Luhn), parámetros versionados de ITBIS, ISR 2026 y TSS SMN (`RD$21,674.80` / `RD$23,223.00`), Drizzle ORM y Better Auth base.
- **Fase 1 — Clientes, Catálogo y Facturación Electrónica `e-CF`** ([#3](https://github.com/gntech-dev/rubro/pull/3)): Clientes, productos/servicios, cifrado AES-256-GCM de certificados `.p12`/`.pfx`, secuencias `e-NCF` con `SELECT ... FOR UPDATE`, XML e-CF + firma XMLDSig RSA-SHA256, worker BullMQ + S3/MinIO, cotizaciones, facturas `E31`/`E32`, notas de crédito `E34` y Representación Impresa PDF con QR.
- **Fase 2 — Inventarios (Kárdex Inmutable) y Compras** ([#4](https://github.com/gntech-dev/rubro/pull/4)): Múltiples almacenes, Kárdex append-only con Costo Promedio Ponderado y preparación FIFO, lotes/vencimientos, alertas de stock mínimo, proveedores formales/informales, órdenes de compra, recepciones parciales/totales y cotejo de 3 vías.
- **Fase 3 — Pagos, Tesorería y Formatos DGII** ([#5](https://github.com/gntech-dev/rubro/pull/5)): CxC/CxP con antigüedad de saldos (*aging* en 5 tramos), abonos parciales, anticipos, multi-moneda `DOP`/`USD` con diferencial cambiario, conciliación bancaria CSV/OFX, adaptadores abiertos **Azul** y **CardNET**, emisión `E41`/`E43`, Formatos TXT **`606`/`607`/`608`/`609`** y borradores **`IT-1`/`IR-17`**.
- **Fase 4 — Empleados y Nómina RD** ([#6](https://github.com/gntech-dev/rubro/pull/6)): Expediente con validación JCE de Cédula, tracking DGT-4, corridas quincenales/mensuales (AFP, SFS, SRL, INFOTEP, ISR 2026), recibos PDF, dispersión bancaria ACH, exportación **SUIR+** (`AM`/`NM`), **`DGT-3`/`DGT-4`** y calculadoras Ley 16-92 (Regalía Pascual, Vacaciones, Bonificación Art. 223 + 0.50% INFOTEP y Prestaciones Laborales).
- **Fase 5 — Contabilidad Automática, POS Ligero y SDK LATAM** ([#7](https://github.com/gntech-dev/rubro/pull/7)): Catálogo estándar PyME RD (17 cuentas), validación de partida doble, asientos automáticos, Mayor General, Balance de Comprobación, Estado de Resultados, POS ligero con tickets térmicos `58mm`/`80mm` y guía `docs/regional-extensibility-sdk.md`.
- **Producción y Despliegue (`v0.1.0`)**:
  - Repositorios tipados PostgreSQL Drizzle (`createRubroRepositories`) sobre **51 tablas**.
  - `DatabaseModule` global con detección automática `postgresql` / `in-memory` y health check enriquecido.
  - `RbacGuard`, `@RequirePermission` y endpoints `v1/identity/*` sobre Better Auth y `ROLE_PERMISSIONS`.
  - `Dockerfile.api`, `Dockerfile.web`, `docker-compose.prod.yml` y guía `docs/deployment.md`.
