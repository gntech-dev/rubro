# `apps/api` — API Modular (NestJS + Fastify)

Backend monolítico modular de **Rubro** construido sobre **NestJS** con adaptador **Fastify**, documentación automática **OpenAPI/Swagger** y autenticación **Better Auth**.

## Módulos Delimitados (`src/modules/`)

1. `identity`: Usuarios, empresas (RNC), sucursales, almacenes, RBAC y auditoría.
2. `customers`: Maestro de clientes, validación RNC/Cédula y perfiles de crédito.
3. `suppliers`: Proveedores formales e informales y reglas de retención.
4. `inventory`: Catálogo de productos/servicios, almacenes, Kárdex inmutable (CPP/FIFO), transferencias y lotes.
5. `purchasing`: Requisiciones, órdenes de compra, recepciones parciales/totales, cotejo de 3 vías y comprobantes `E41`/`E43`.
6. `sales`: Cotizaciones, pedidos, conduces, facturación NCF/e-CF (`E31`–`E34`, `E44`–`E46`) y turnos de POS.
7. `payments`: CxC, CxP, pagos parciales, métodos locales (efectivo, transferencia, cheque, Azul/CardNET), multi-moneda `DOP`/`USD` y conciliación bancaria.
8. `hr-payroll`: Empleados, nómina quincenal/mensual RD (TSS/ISR/INFOTEP), regalía, vacaciones, prestaciones Ley 16-92 y exportadores SUIR+/DGT-3/DGT-4.
9. `fiscal-compliance`: Custodia cifrada de certificados `.p12`/`.pfx`, secuencias fiscales con `SELECT ... FOR UPDATE`, orquestación DGII y formatos `606`/`607`/`608`/`609`.
10. `accounting-lite`: Catálogo de cuentas RD, asientos automáticos de partida doble y reportes financieros básicos.
