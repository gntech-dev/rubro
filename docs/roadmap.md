# Roadmap de Desarrollo — Rubro

Rubro se construye de forma iterativa para entregar valor verificable en cada fase sin comprometer la precisión contable ni el cumplimiento normativo.

---

## Fase 0 — Fundación Técnica y Núcleo Normativo RD
**Objetivo:** Tener la base del monorepo funcionando de punta a punta con pruebas automatizadas, multi-empresa y parámetros legales de RD.

- [x] Inicializar aplicaciones y paquetes TypeScript (`apps/web`, `apps/api`, `apps/worker`, `packages/*`).
- [x] Configurar esquema inicial en `packages/database` (PostgreSQL + Drizzle ORM): `companies`, `branches`, `warehouses`, `users`, `memberships`, `tax_parameters`, `payroll_parameters`, `audit_logs`.
- [x] Integrar **Better Auth** con soporte multi-empresa, sucursales y RBAC básico (`Administrador`, `Contador`, `Vendedor`, `Almacén`, `RRHH`).
- [x] Implementar en `packages/locale-do`:
  - Validadores algorítmicos de **RNC (9 dígitos)** y **Cédula (11 dígitos)**.
  - Semillas versionadas de tasas **ITBIS**, escala **ISR 2026**, porcentajes **TSS/INFOTEP** y topes SMN.
  - Utilidades monetarias basadas en `Decimal.js`.
- [x] Configurar pipeline CI completo en GitHub Actions (`lint`, `typecheck`, `test`, `build`).

---

## Fase 1 — Clientes, Productos y Facturación Electrónica (e-CF Base)
**Objetivo:** Permitir que una PyME emita cotizaciones y facturas electrónicas válidas ante el entorno de pre-certificación de DGII.

- [x] Módulo `customers`: CRUD con validación RNC/Cédula, clasificación fiscal y límites de crédito.
- [x] Catálogo simple de productos/servicios e impuestos aplicables (`ITBIS 18%`, `16%`, `0%`, exento).
- [x] Módulo `fiscal-compliance` (primera etapa):
  - Carga y cifrado AES-256-GCM de certificado `.p12`/`.pfx`.
  - Gestión de secuencias `e-NCF` (`E31`, `E32`, `E33`, `E34`) con bloqueo transaccional `SELECT ... FOR UPDATE`.
  - Generador XML e-CF + firma **XMLDSig (RSA-SHA256)** en `packages/locale-do`.
  - Worker BullMQ para envío y consulta de estado (`TrackId`) en pre-certificación DGII y archivado en S3/MinIO.
- [x] Módulo `sales`: Cotizaciones, facturas de crédito fiscal (`E31`) y consumo (`E32`), notas de crédito (`E34`) y descarga de Representación Impresa (PDF con QR).

---

## Fase 2 — Inventarios (Kárdex Inmutable) y Compras (Órdenes de Compra)
**Objetivo:** Controlar existencias reales por almacén y automatizar el ciclo de abastecimiento con proveedores.

- [x] Módulo `inventory`:
  - Múltiples almacenes por sucursal.
  - **Kárdex inmutable** (`inventory_ledger`) con valuación por **Costo Promedio Ponderado** (y preparación para FIFO).
  - Transferencias entre almacenes, ajustes justificados y alertas de stock mínimo.
  - Soporte opcional de lotes y fechas de vencimiento.
- [x] Módulo `suppliers`: Maestro de proveedores formales e informales (reglas de retención).
- [x] Órdenes de compra en PostgreSQL con líneas, aprobación, recepciones y bitácora por usuario.
- [x] Guardar recepción, líneas de orden, existencias, costo promedio, lotes, Kárdex y auditoría en una transacción PostgreSQL.
- [x] Persistir facturas de proveedor y sus líneas. Recuperarlas en Compras, Cuentas por Pagar y el reporte 606 tras reiniciar.
- [x] INV-01 · Transferencias atómicas entre almacenes por API.
- [ ] Pantalla de traslados y conciliación de existencias históricas.
- [ ] Completar el módulo `purchasing`:
  - Requisiciones y Órdenes de Compra (OC) con flujo de aprobación.
  - Recepciones parciales y totales que alimentan el Kárdex automáticamente.
  - Registro de facturas de proveedor con **cotejo de 3 vías** (OC ↔ Recepción ↔ Factura).

---

## Fase 3 — Pagos, Tesorería y Formatos DGII (606, 607, 608, 609)
**Objetivo:** Cerrar el ciclo financiero de cuentas por cobrar/pagar y automatizar las declaraciones mensuales ante DGII.

- [x] Módulo `payments`:
  - Cuentas por Cobrar (CxC) y Cuentas por Pagar (CxP) con antigüedad de saldos (*aging*).
  - Abonos parciales, anticipos y notas de crédito aplicadas.
  - Métodos de pago locales (efectivo, transferencia ACH/LBTR, cheque, tarjeta) y adaptadores abiertos para pasarelas dominicanas (**Azul**, **CardNET**).
  - Multi-moneda (`DOP` / `USD`) con diferencial cambiario.
  - Cajas chicas, cuentas bancarias y conciliación por extracto CSV/OFX.
- [x] Módulo `fiscal-compliance` (reportes mensuales):
  - Generación y exportación de **Formato 606** (Compras), **607** (contingencia/transición), **608** (Anulados) y **609** (Pagos al Exterior).
  - Emisión de comprobantes **`E41`** (Compras a informales) y **`E43`** (Gastos menores).
  - Borradores de resumen para **IT-1** e **IR-17**.

---

## Fase 4 — Empleados y Nómina de República Dominicana (TSS / Código de Trabajo)
**Objetivo:** Automatizar la gestión laboral y el cálculo exacto de nómina, impuestos salariales y prestaciones.

- [x] NOM-01 y NOM-02 · Persistencia de personal, eventos, novedades y aprobaciones en PostgreSQL. Migración 0015.

- [x] Módulo `hr-payroll`:
  - Expediente completo del trabajador (Cédula, NSS, AFP, ARS, salario, fecha de ingreso, dependientes/novedades).
  - Generación de nómina quincenal y mensual con cálculo automático de:
    - Descuentos empleado (`AFP 2.87%`, `SFS 3.04%`) respetando topes SMN.
    - Aportes patronales (`AFP 7.10%`, `SFS 7.09%`, `SRL`, `INFOTEP 1.00%`).
    - Retención mensual/quincenal de **ISR salarial** según escala vigente.
  - Recibos de pago en PDF y dispersión bancaria (archivos ACH).
  - Exportación compatible con **SUIR+ (TSS)** y plantillas **DGT-3 / DGT-4 (Ministerio de Trabajo)**.
  - Calculadoras de **Regalía Pascual**, **Vacaciones**, **Bonificación** y **Prestaciones Laborales** (Preaviso Art. 76 + Cesantía Art. 80).

---

## Fase 5 — Contabilidad Automática, POS Ligero y Expansión LATAM
**Objetivo:** Completar el ERP para operación diaria en mostrador y facilitar su adopción en otros países.

- [x] Módulo `accounting-lite`:
  - Catálogo de cuentas estándar para PyMEs en RD.
  - Asientos contables automáticos de partida doble desde ventas, compras, pagos, inventarios y nómina.
  - Libro Diario, Mayor General, Balance de Comprobación y Estado de Resultados.
- [x] API de apertura, cobro y arqueo con permiso `pos:operate`. Simulador web en `/simuladores`.
- [x] Caja operativa conectada con la API en `/pos`. El simulador sigue separado.
- [x] Extensibilidad regional:
  - Documentación y SDK guía para crear nuevos paquetes `packages/locale-<iso2>` sobre `packages/fiscal-engine`.

## Rubro POS — punto de venta integrado

### 1. Datos y permisos antes de operar con ventas reales

- [x] Separar la operación de caja del permiso de lectura de contabilidad.
- [x] Persistir turnos, tickets, cobros, asientos, arqueos y auditoría en PostgreSQL por empresa, terminal y usuario.
- [x] Probar la recuperación tras reinicios, un solo turno por caja, acceso por cajero y reintentos con `Idempotency-Key`.
- [ ] Vincular sucursales, procesar devoluciones y validar el aislamiento multiempresa.
- [x] Registrar un cobro de catálogo, descontar inventario y contabilizar la venta en una sola transacción. Reintentar la misma petición debe devolver el mismo ticket sin duplicar cargos.

### 2. Mostrador en `/pos`

- [x] Pantalla completa, controles táctiles, búsqueda por nombre, SKU o lector de barras con Enter.
- [x] Carrito, cantidades, ITBIS, apertura, cobro por efectivo, tarjeta o transferencia, devuelta y arqueo.
- [x] Tickets de 58 y 80 mm, reimpresión desde el navegador y recuperación de cobros pendientes.
- [x] Fotos, categorías, selección de cliente, descuentos autorizados, ventas suspendidas y pagos mixtos.
- [x] CAT-01 · Edición de productos entre puertos distintos.
- [x] Vista previa por API del importe a devolver por línea en tickets nuevos con cantidades enteras.
- [ ] Confirmar devoluciones y anulaciones con reversión de pagos, asiento e inventario.
- [x] Buscar clientes desde caja por RNC o cédula en el padrón DGII local.
- [x] Selección de serie por empresa y reserva de numeración junto con la venta.
- [ ] Firma, envío y respuesta DGII desde caja, impresión directa ESC/POS y conciliación por método de pago.

### 3. Operación sin conexión

- [ ] Cola local por terminal, conciliación de conflictos y sincronización al reconectar. Distinguir ventas pendientes de comprobantes fiscales emitidos.
- [ ] Validar dos terminales concurrentes, pérdida de conexión durante el cobro y reintentos sin duplicar ventas, existencias ni asientos.

## Operaciones

Preparación operativa por bloques con pruebas y relevo en cada PR. Orden acordado de trabajo PROD-01 → INV-01 → NOM-02 (expediente y emisor) → NOM-01 → FIS-02 → TES-01 → PROD-02. Consultar el [backlog](BACKLOG.md) antes de continuar.

- [x] QA-03 · [Auditoría del menú web](UI-AUDIT.md) en dos tamaños.
- [ ] QA-04 · Ampliar la verificación a dispositivos físicos y flujos externos.

- [x] OPS-01 · [Permisos, empresas, sucursales y turnos](adr/006-alcance-sesion.md).
- [ ] OPS-03 · Terminales por sucursal y selección de membresía.
- [x] OPS-02 · Actualizar una instalación Compose con respaldo y verificación de migraciones.
- [x] RNC-01 · Finalización del padrón ZIP y reintento tras el último lote.
