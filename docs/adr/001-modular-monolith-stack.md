# ADR-001: Arquitectura de Monolito Modular y Stack TypeScript

- **Estado:** Aceptado
- **Fecha:** 2026-12-16
- **Contexto:** Rubro nace como un ERP open-source orientado a pequeñas y medianas empresas (PyMEs) en República Dominicana. Debe cubrir módulos fuertemente interconectados (ventas, facturación electrónica e-CF, inventarios/kárdex, órdenes de compra, tesorería, nómina TSS/ISR y contabilidad), ser fácil de auto-hospedar en un VPS económico o servidor local, y atraer colaboradores de código abierto.

---

## Decisión

Se elige una arquitectura de **Monolito Modular** dentro de un monorepo `pnpm` + `Turborepo` con el siguiente stack:

- **Lenguaje único:** TypeScript estricto en frontend, backend, workers y motor normativo.
- **Backend (`apps/api`):** NestJS sobre adaptador Fastify.
- **Colas y trabajos asíncronos (`apps/worker`):** Redis 7 + BullMQ.
- **Frontend (`apps/web`):** Next.js (App Router) + React 19 + Tailwind CSS + shadcn/ui + TanStack Table/Query.
- **Base de datos (`packages/database`):** PostgreSQL 16+ con Drizzle ORM (`NUMERIC(18,4)` + `Decimal.js`).
- **Autenticación:** Better Auth (self-hosted, multi-empresa nativo, RBAC, 2FA).
- **Archivo de documentos:** Almacenamiento S3-compatible (MinIO en Docker Compose para self-hosting, o Cloudflare R2 / AWS S3).
- **Empaquetado:** Docker + Docker Compose.

---

## Alternativas Evaluadas

1. **Microservicios desde el inicio (ej. API Gateway + servicios separados para Inventario, Facturación, Nómina):**
   - *Descartado:* Introduce complejidad innecesaria (transacciones distribuidas entre inventario, facturación y contabilidad, mayor consumo de RAM/CPU para PyMEs y fricción para contribuidores que solo quieren correr el proyecto localmente).

2. **Backend en Python (FastAPI/Django) o Go + Frontend React separado:**
   - *Descartado:* Aunque excelentes opciones, dividir lenguajes entre backend y frontend duplica esquemas de validación (`RNC`, `Cédula`, DTOs de facturas e-CF, cálculos previos en UI) y eleva la barrera para equipos pequeños. TypeScript end-to-end permite reutilizar exactamente los mismos validadores y esquemas Zod entre el navegador, el API y el worker.

3. **Odoo / ERPNext fork o módulos sobre frameworks pesados:**
   - *Descartado:* Limita la flexibilidad de UX moderna para PyMEs dominicanas, acopla las reglas locales a un núcleo monolítico heredado y suele presentar fricciones de licenciamiento o mantenimiento complejo en actualizaciones mayores.

---

## Consecuencias

### Positivas
- **Transacciones ACID simples:** Una factura que asigna `e-NCF`, descuenta inventario en Kárdex y registra asiento contable ocurre en una sola transacción PostgreSQL sin sagas distribuidas.
- **Despliegue económico:** Todo el sistema corre en un solo VPS (2–4 GB RAM) o servidor local mediante `docker compose up -d`.
- **Resiliencia DGII:** Las llamadas lentas o caídas temporales de servicios externos de DGII quedan aisladas en `apps/worker` con BullMQ sin bloquear la pantalla del usuario.

### Compromisos y Mitigaciones
- *Riesgo de acoplamiento interno entre módulos:* Mitigado mediante fronteras explícitas en `apps/api/src/modules/*`, prohibiendo importaciones directas entre repositorios de distintos módulos (comunicación por servicios públicos o eventos internos).
- *Cargas pesadas de CPU (ej. generación masiva de PDFs o nóminas grandes):* Mitigado delegando ese trabajo a `apps/worker`, que puede escalarse horizontalmente en procesos separados cuando la empresa crezca.
