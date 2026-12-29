# Módulos y Flujos Operativos — República Dominicana

Rubro implementa los **10 módulos** del monolito modular sobre NestJS + Fastify, PostgreSQL (Drizzle ORM), Redis/BullMQ y Next.js.

| Módulo | Cobertura Principal |
| :--- | :--- |
| **`identity`** | Multi-empresa por RNC, Better Auth, 7 roles RBAC y `RbacGuard`. |
| **`customers`** | Clientes con validación algorítmica RNC (Módulo 11) y Cédula (Luhn). |
| **`suppliers`** | Proveedores formales, informales y del exterior con reglas de retención. |
| **`inventory`** | Múltiples almacenes, **Kárdex inmutable**, lotes/vencimientos, transferencias y alertas de stock mínimo. |
| **`purchasing`** | Órdenes de compra, recepciones parciales/totales y **cotejo de 3 vías** (`OC ↔ Recepción ↔ Factura`). |
| **`sales`** | Cotizaciones, facturas `B01`/`B02`/`B14`/`B15` (gracia DGII) y `E31`/`E32`, notas de crédito `B04`/`E34`, PDF/RI con QR y POS ligero. |
| **`payments`** | CxC/CxP con *aging* en 5 tramos, abonos parciales, multi-moneda `DOP`/`USD`, diferencial cambiario, conciliación CSV/OFX y **Azul / CardNET**. |
| **`hr-payroll`** | Expediente JCE, nómina quincenal/mensual (`AFP`, `SFS`, `SRL`, `INFOTEP`, `ISR 2026`), recibos PDF, ACH, **SUIR+**, **DGT-3/DGT-4** y Ley 16-92. |
| **`fiscal-compliance`** | Certificados `.p12`/`.pfx` cifrados `AES-256-GCM`, rangos manuales serie `B`/`E`, XMLDSig, `E41`/`E43`, Formatos **`606`–`609`** y borradores **`IT-1`/`IR-17`**. |
| **`accounting-lite`** | Catálogo PyME RD (17 cuentas), partida doble automática, Libro Diario, Mayor General, Balance de Comprobación y Estado de Resultados. |

Para la guía operativa detallada paso a paso, consulta **[`docs/user-guide-rd.md`](https://github.com/gntech-dev/rubro/blob/main/docs/user-guide-rd.md)** y **[`docs/dominican-republic-compliance.md`](https://github.com/gntech-dev/rubro/blob/main/docs/dominican-republic-compliance.md)**.
