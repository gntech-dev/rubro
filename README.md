# Rubro

> **ERP open-source, modular y moderno para pequeñas empresas**, diseñado de forma nativa para las leyes fiscales y laborales de la **República Dominicana** (`DGII`, `e-CF`, `TSS`, `INFOTEP`, `Código de Trabajo`) con arquitectura extensible hacia el resto de Latinoamérica.

[![Licencia Apache-2.0](https://img.shields.io/badge/Licencia-Apache--2.0-blue.svg)](LICENSE)
[![CI](https://github.com/gntech-dev/rubro/actions/workflows/ci.yml/badge.svg)](https://github.com/gntech-dev/rubro/actions/workflows/ci.yml)

---

## ¿Por qué **Rubro**?

En contabilidad, comercio y administración hispana, un **rubro** representa cada partida, categoría o línea de negocio que da orden a las finanzas y operaciones de una empresa. El nombre refleja el propósito del proyecto: ofrecer a las MiPyMEs dominicanas un sistema limpio, transparente y sin costos prohibitivos por usuario para controlar cada aspecto operativo y cumplir con la normativa local desde el día uno.

---

## Alcance funcional (Módulos)

Rubro se construye como un **Monolito Modular** multi-empresa (RNC), multi-sucursal y multi-almacén:

1. **Identidad y Seguridad (`identity`)**: Usuarios, organizaciones/empresas por RNC, sucursales, control de acceso por roles (RBAC), sesiones seguras y bitácora de auditoría.
2. **Clientes (`customers`)**: Maestro de clientes, validación algorítmica de Cédula (11 dígitos) y RNC (9 dígitos), tipo de comprobante por defecto y límites de crédito.
3. **Proveedores (`suppliers`)**: Proveedores formales e informales, condiciones de pago y reglas de retención de ITBIS e ISR aplicables.
4. **Inventarios y Kárdex (`inventory`)**: Catálogo de productos y servicios, múltiples almacenes, Kárdex inmutable (Costo Promedio Ponderado / FIFO), transferencias, alertas de stock mínimo y soporte opcional de lotes/vencimientos.
5. **Compras (`purchasing`)**: Requisiciones, órdenes de compra, recepciones parciales o totales, facturas de proveedor con cotejo de 3 vías (OC → Recepción → Factura) y comprobantes `E41` / `E43`.
6. **Ventas y Facturación (`sales`)**: Cotizaciones, pedidos, conduces de entrega, facturación NCF y e-CF (`E31`, `E32`, `E33`, `E34`, `E44`, `E45`, `E46`), notas de crédito/débito y punto de venta ligero con apertura/arqueo/cierre de caja.
7. **Pagos y Tesorería (`payments`)**: Cuentas por cobrar (CxC), cuentas por pagar (CxP), abonos parciales, pagos en efectivo, transferencia, cheque y tarjeta (adaptadores listos para Azul / CardNET), multi-moneda (`DOP` / `USD`), cajas y conciliación bancaria.
8. **Empleados y Nómina RD (`hr-payroll`)**: Expediente de empleados, NSS/AFP/ARS, novedades y horas extras, cálculo automático de nómina quincenal/mensual según TSS e ISR, regalía pascual, vacaciones, prestaciones laborales (Ley 16-92) y exportación para **SUIR+** y **DGT-3 / DGT-4**.
9. **Cumplimiento Fiscal DGII (`fiscal-compliance`)**: Custodia cifrada de certificados `.p12`/`.pfx`, firma XMLDSig y envío asíncrono de e-CF, conservación por 10 años, generación de formatos **606, 607, 608 y 609** y borradores **IT-1** / **IR-17**.
10. **Contabilidad Automática (`accounting-lite`)**: Catálogo de cuentas estándar RD, asientos automáticos de partida doble por cada operación de venta, compra, cobro o nómina, y estados financieros básicos.

---

## Cumplimiento normativo (República Dominicana)

| Marco Legal / Entidad | Cobertura nativa en Rubro |
| :--- | :--- |
| **Ley 32-23 (DGII — e-CF)** | Emisión de los 10 tipos de e-CF (`E31`–`E47`), firma XMLDSig (RSA-SHA256), Representación Impresa (RI) con QR y Código de Seguridad, conservación de XML por 10 años y contingencia. |
| **Ley 11-92 (Código Tributario)** | ITBIS (`18%`, `16%`, `0%`, exento), retenciones de ITBIS (`30%`, `75%`, `100%`) e ISR (`2%`, `10%`, `27%`), Formatos `606`, `607` (transición), `608` y `609`, validación RNC/Cédula. |
| **Ley 87-01 (TSS) y Ley 116-80 (INFOTEP)** | Descuentos empleado (`AFP 2.87%`, `SFS 3.04%`) y aportes patronales (`AFP 7.10%`, `SFS 7.09%`, `SRL`, `INFOTEP 1.00%`) con topes en SMN versionados por fecha efectiva y archivo SUIR+. |
| **ISR Asalariados (Escala DGII 2026)** | Cálculo progresivo sobre salario neto tras TSS (`RD$416,220.01` exento; tramos `15%`, `20%`, `25%`) parametrizado en tablas históricas por año fiscal. |
| **Ley 16-92 (Código de Trabajo)** | Regalía Pascual (Salario 13), vacaciones, preaviso (Art. 76), auxilio de cesantía (Art. 80), bonificación anual y reportes `DGT-3` / `DGT-4`. |

> Consulta el detalle técnico completo en [`docs/dominican-republic-compliance.md`](docs/dominican-republic-compliance.md).

---

## Stack tecnológico recomendado

| Capa | Tecnología | Motivo principal |
| :--- | :--- | :--- |
| **Lenguaje** | TypeScript (estricto end-to-end) | Un solo lenguaje para frontend, API, workers y motor fiscal; tipado fuerte y alta disponibilidad de talento en RD. |
| **Monorepo** | `pnpm` workspaces + `Turborepo` | Compartición directa de validadores, tipos y reglas entre API, web y worker. |
| **Backend** | NestJS + adaptador Fastify | Estructura modular clara por dominios, inyección de dependencias, Swagger/OpenAPI y bajo overhead HTTP. |
| **Colas y Tareas** | Redis 7 + BullMQ | Envío resiliente y reintentos ante servicios DGII, firma XML, PDFs y generación masiva de nómina. |
| **Frontend** | Next.js (App Router) + React 19 + Tailwind CSS + shadcn/ui + TanStack Table/Query | UI rápida, accesible y en español (`es-DO`) para facturación, inventarios y tableros. |
| **Base de Datos** | PostgreSQL 16+ + Drizzle ORM | Integridad ACID, `NUMERIC(18,4)` + `Decimal.js` para exactitud monetaria y auditoría transaccional. |
| **Autenticación** | Better Auth (self-hosted) | Multi-empresa nativo, roles/permisos (RBAC) y 2FA/TOTP sin costos externos por usuario. |
| **Archivo de Documentos** | S3-compatible (MinIO / Cloudflare R2 / AWS S3) | Conservación legal de 10 años para XML e-CF firmados, acuses DGII y facturas PDF. |
| **Infraestructura** | Docker + Docker Compose | Despliegue en un solo comando en servidor local o VPS económico. |

---

## Estructura del monorepo

```text
rubro/
├── apps/
│   ├── web/                    # Aplicación web Next.js (UI operativa y POS ligero)
│   ├── api/                    # Monolito modular NestJS + Fastify (10 módulos de dominio)
│   └── worker/                 # Procesador BullMQ (e-CF DGII, reportes 606-609, PDFs, nómina)
├── packages/
│   ├── core-domain/            # Entidades puras, reglas de negocio y cálculos monetarios
│   ├── database/               # Esquemas Drizzle ORM, migraciones y semillas
│   ├── fiscal-engine/          # Contratos e interfaces agnósticas por país
│   ├── locale-do/              # Implementación República Dominicana (DGII, e-CF, TSS, Código de Trabajo)
│   ├── shared/                 # Tipos, esquemas de validación y utilidades comunes
│   └── ui/                     # Componentes de interfaz compartidos
├── docs/
│   ├── architecture.md
│   ├── dominican-republic-compliance.md
│   ├── roadmap.md
│   └── adr/
├── docker-compose.yml          # PostgreSQL + Redis + MinIO para desarrollo y self-hosting
├── pnpm-workspace.yaml
└── turbo.json
```

---

## Inicio rápido (Infraestructura base)

> Las **Fases 0 a 5** del roadmap inicial están completadas y verificadas con CI (`identity`, `customers`, `suppliers`, `inventory`, `purchasing`, `sales`, `payments`, `hr-payroll`, `fiscal-compliance`, `accounting-lite`, POS ligero y guía SDK LATAM en [`docs/regional-extensibility-sdk.md`](docs/regional-extensibility-sdk.md)). Los servicios de infraestructura ya están listos para levantarse localmente.

1. Copia el archivo de variables de entorno:
   ```bash
   cp .env.example .env
   ```
2. Levanta los servicios de infraestructura (`PostgreSQL 16`, `Redis 7` y `MinIO`):
   ```bash
   docker compose up -d
   ```
3. Verifica que todos los contenedores reporten estado `healthy`:
   ```bash
   docker compose ps
   ```

---

## Roadmap

El desarrollo se organiza en 6 fases incrementales (ver [`docs/roadmap.md`](docs/roadmap.md)):

- **Fase 0 — Fundación**: Esquema multi-empresa PostgreSQL, Better Auth, parámetros legales RD versionados y validadores de RNC/Cédula.
- **Fase 1 — Ventas, Clientes y e-CF base**: Clientes, catálogo simple, cotizaciones, facturación `E31`/`E32` y flujo XMLDSig en pre-certificación DGII.
- **Fase 2 — Inventarios y Compras**: Almacenes, Kárdex inmutable, órdenes de compra, recepciones parciales y cotejo de 3 vías.
- **Fase 3 — Pagos, Tesorería y Formatos 606/608**: CxC, CxP, abonos parciales, cajas/bancos, formatos `606`/`608` y `E41`/`E43`.
- **Fase 4 — Empleados y Nómina RD**: Nómina quincenal/mensual, TSS/INFOTEP, ISR asalariados, exportador SUIR+ y cálculo de prestaciones.
- **Fase 5 — Contabilidad Automática, POS y Expansión LATAM**: Partida doble automática, POS con lector de barras e impresora térmica, y soporte de nuevas localizaciones.

---

## Documentación y Guías

| Guía | Contenido |
| :--- | :--- |
| [**Wiki del Repositorio**](https://github.com/gntech-dev/rubro/wiki) | Portada navegable (sincronizada automáticamente desde [`wiki/`](wiki/)). |
| [**Manual Operativo PyME RD**](docs/user-guide-rd.md) | Rangos manuales NCF serie `B` (gracia DGII), transición a `e-CF`, ventas, Kárdex, compras, pagos, `606`–`609`, nómina TSS/Ley 16-92 y POS. |
| [**Referencia API REST**](docs/api-reference.md) | Endpoints `/v1/*`, cabeceras RBAC, códigos de estado y ejemplos `curl`. |
| [**Despliegue en Producción**](docs/deployment.md) | Requisitos de hardware, variables de entorno, Caddy/Nginx HTTPS, **Cloudflare Tunnel**, **despliegue directo sin proxy (pruebas)**, migraciones, respaldos (`10 años`), restauración y troubleshooting. |
| [**Cumplimiento Normativo RD**](docs/dominican-republic-compliance.md) | Ley 32-23 (`e-CF`), gracia extendida serie `B`, Ley 11-92 (`ITBIS`/`ISR`), Ley 87-01 (`TSS`), INFOTEP y Ley 16-92. |
| [**SDK de Extensibilidad LATAM**](docs/regional-extensibility-sdk.md) | Guía paso a paso para crear nuevos paquetes `packages/locale-<iso2>` sobre `@rubro/fiscal-engine`. |
| [**Arquitectura**](docs/architecture.md) | Diseño del monolito modular, ADRs y decisiones técnicas. |
| [**Roadmap**](docs/roadmap.md) | Estado de las Fases 0 a 5 (todas completadas). |

---

## Contribuir

¡Las contribuciones de desarrolladores, contadores y especialistas fiscales dominicanos son bienvenidas!
Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) y [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) antes de abrir un Pull Request.

---

## Licencia

Distribuido bajo la licencia **Apache 2.0**. Consulta [`LICENSE`](LICENSE) para más detalles.
