<div align="center">

# Rubro

**ERP open-source, modular y moderno para pequeñas empresas**, diseñado de forma nativa para las leyes fiscales y laborales de la **República Dominicana** (`DGII`, `NCF Serie B`, `e-CF`, `TSS`, `INFOTEP`, `Código de Trabajo Ley 16-92`) con arquitectura extensible hacia toda Latinoamérica.

[![Licencia Apache-2.0](https://img.shields.io/badge/Licencia-Apache--2.0-blue.svg)](LICENSE)
[![CI](https://github.com/gntech-dev/rubro/actions/workflows/ci.yml/badge.svg)](https://github.com/gntech-dev/rubro/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/gntech-dev/rubro)](https://github.com/gntech-dev/rubro/releases)
[![Wiki](https://img.shields.io/badge/Wiki-Documentación-informational)](https://github.com/gntech-dev/rubro/wiki)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose%20v2-2496ED?logo=docker&logoColor=white)](docker-compose.prod.yml)

[Instalación en VM Local](#-instalación-y-prueba-en-una-vm-local) ·
[Modos de Despliegue](#-modos-de-despliegue) ·
[Módulos](#-módulos-funcionales) ·
[Cumplimiento RD](#-cumplimiento-normativo-república-dominicana) ·
[Arquitectura](#-arquitectura-y-estructura-del-monorepo) ·
[Documentación](#-documentación-guías-y-wiki) ·
[Roadmap](#-estado-del-proyecto-roadmap)

</div>

---

## ¿Por qué **Rubro**?

En contabilidad y administración hispana, un **rubro** es cada partida o línea de negocio que da orden a las finanzas. **Rubro** ofrece a las MiPyMEs dominicanas un ERP transparente, auditable y sin costos por usuario para operar y cumplir con la normativa local desde el primer día:

- **Multi-empresa (RNC)**, multi-sucursal y multi-almacén.
- **NCF Serie `B` (gracia extendida DGII) + `e-CF` (Ley 32-23)**: carga manual de rangos fiscales y convivencia progresiva hacia facturación electrónica.
- **Nómina RD integrada**: `TSS` (`AFP`, `SFS`, `SRL`), `INFOTEP`, `ISR` 2026, `SUIR+`, `DGT-3`/`DGT-4` y prestaciones (Ley 16-92).
- **Contabilidad automática de partida doble**: asientos generados desde ventas, compras, pagos y nómina.
- **Self-hosted y Apache-2.0**: despliega en tu propia VM, oficina local o VPS con Docker Compose.

---

## 🚀 Instalación y Prueba en una VM Local

Esta guía paso a paso está pensada para probar **Rubro** en una **máquina virtual Linux local** (VirtualBox, VMware, Proxmox, UTM, Hyper-V o Multipass).

### Requisitos mínimos de la VM

| Recurso | Mínimo recomendado |
| :--- | :--- |
| **Sistema operativo** | Ubuntu Server `22.04 LTS` o `24.04 LTS` (64-bit) |
| **CPU / RAM / Disco** | `2 vCPU` · `4 GB RAM` · `20 GB` libres |
| **Red** | Adaptador **Puente (Bridged)** o **NAT con redirección** de los puertos `3000` y `3001` |

---

### Opción 1 (Recomendada): Docker Compose completo sin proxy

Levanta **PostgreSQL 16**, **Redis 7**, **MinIO**, **API (NestJS)** y **Web (Next.js)** directamente por HTTP en la IP de tu VM, sin instalar Node.js ni configurar Caddy/Nginx/Cloudflare.

> **Solo para pruebas/QA:** Este modo sirve HTTP sin TLS y deja `RUBRO_ENFORCE_AUTH=false` por defecto. No lo uses en producción ni cargues certificados `.p12`/`.pfx` reales ni datos fiscales reales.

#### 1. Instalar Git y Docker en la VM (Ubuntu)

```bash
sudo apt-get update
sudo apt-get install -y git curl ca-certificates
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
```

Cierra sesión y vuelve a entrar (o ejecuta `newgrp docker`) para usar `docker` sin `sudo`. Verifica:

```bash
docker --version && docker compose version
```

#### 2. Descargar el repositorio de Rubro

Repositorio oficial en GitHub: **https://github.com/gntech-dev/rubro**

```bash
# Opción recomendada (con Git)
git clone https://github.com/gntech-dev/rubro.git
cd rubro
```

Si prefieres descargarlo sin Git (archivo `.tar.gz`):

```bash
curl -L https://github.com/gntech-dev/rubro/archive/refs/heads/main.tar.gz -o rubro.tar.gz
tar -xzf rubro.tar.gz
cd rubro-main
```

#### 3. Configurar `.env` con la IP de la VM

Obtén la IP de tu VM:

```bash
hostname -I
```

Copia la plantilla y ajusta `NEXT_PUBLIC_API_URL` con la IP real de tu VM (ejemplo: `192.168.1.50`):

```bash
cp .env.example .env
VM_IP=$(hostname -I | awk '{print $1}')
sed -i "s|^NEXT_PUBLIC_API_URL=.*|NEXT_PUBLIC_API_URL=http://${VM_IP}:3001|" .env
grep -E '^(NEXT_PUBLIC_API_URL|API_PORT|WEB_PORT|BIND_HOST|RUBRO_ENFORCE_AUTH|DGII_ENV)=' .env
```

> Si en lugar de la IP usas `localhost` (por ejemplo con port-forwarding en NAT), reemplaza `VM_IP=localhost` en el comando anterior.

#### 4. Construir y levantar todos los servicios

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml up -d --build
```

> La primera compilación tarda unos minutos porque construye las imágenes de `api` y `web` dentro de la VM. Si luego cambias `NEXT_PUBLIC_API_URL`, vuelve a ejecutar este comando con `--build`.

#### 5. Verificar que los contenedores estén saludables

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml ps
```

Debes ver `postgres`, `redis`, `minio` en estado `healthy`, y `api` y `web` en estado `Up`.

#### 6. Aplicar migraciones y semillas normativas de RD

```bash
# Crear las 51 tablas en PostgreSQL (Drizzle ORM)
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api \
  pnpm --filter @rubro/database db:migrate

# Cargar parámetros iniciales RD (ITBIS, ISR 2026, TSS SMN)
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api \
  pnpm --filter @rubro/database db:seed
```

#### 7. Abrir puertos en el firewall (solo si `ufw` está activo)

```bash
sudo ufw status
# Si aparece "active":
sudo ufw allow 3000/tcp
sudo ufw allow 3001/tcp
```

#### 8. Verificar el funcionamiento (prueba de humo)

Desde la VM o desde el equipo anfitrión:

```bash
curl -fsS http://<IP-DE-LA-VM>:3001/health
```

Respuesta esperada (confirma que PostgreSQL está conectado y no en modo `in-memory`):

```json
{
  "status": "ok",
  "version": "0.1.0",
  "service": "rubro-api",
  "country": "DO",
  "timezone": "America/Santo_Domingo",
  "database": { "mode": "postgresql", "connected": true }
}
```

Prueba rápida de la API creando y consultando un rango manual **NCF Serie `B`** (`B01`):

```bash
curl -X POST http://<IP-DE-LA-VM>:3001/v1/fiscal/sequences \
  -H "Content-Type: application/json" \
  -d '{
    "companyId": "default-company",
    "startNcf": "B0100000001",
    "endNcf": "B0100000500",
    "alertThreshold": 20,
    "expiresAt": "2027-12-31"
  }'

curl -fsS http://<IP-DE-LA-VM>:3001/v1/fiscal/sequences
```

- **Documentación interactiva API (Swagger):** `http://<IP-DE-LA-VM>:3001/docs`
- **Estado de autenticación:** `http://<IP-DE-LA-VM>:3001/v1/identity/auth-status`
- **Interfaz Web (vista previa interactiva):** `http://<IP-DE-LA-VM>:3000`

> **Nota sobre la interfaz Web:** Los módulos de **Rangos NCF Serie `B`/`e-CF`**, **Clientes**, **Catálogo** y **Facturación** (incluyendo Notas de Crédito `B04`/`E34` y descarga de **PDF**) ya están conectados en vivo a la API (`NEXT_PUBLIC_API_URL`). Los módulos restantes (Kárdex, Compras, Tesorería, Nómina y Contabilidad) siguen disponibles en **Swagger (`/docs`)** y como vistas previas interactivas en la parte inferior de la Web.

#### 9. Comandos útiles en la VM

```bash
# Ver logs en tiempo real (API y Web)
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml logs -f api web

# Reiniciar servicios
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml restart

# Detener (conserva los datos de PostgreSQL, Redis y MinIO)
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml down

# Detener y BORRAR todos los datos de prueba (volúmenes)
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml down -v
```

#### 10. Solución de problemas frecuentes en una VM local

- **`hostname -I` devuelve varias IPs:** si la VM ya tenía Docker instalado, puede mostrar primero o después una IP interna `172.17.x.x`. Usa la IP de tu red local (por ejemplo `192.168.x.x` o `10.0.x.x`) para `NEXT_PUBLIC_API_URL`.
- **La compilación de `web` se cierra por falta de memoria (`Killed` / OOM):** en VMs de `2–4 GB` de RAM, crea un archivo de intercambio (*swap*) de `2 GB` antes de ejecutar `--build`:
  ```bash
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
  ```
- **No abre desde el navegador del equipo anfitrión:** si usas VirtualBox/VMware en modo **NAT**, configura redirección de puertos (`3000 → 3000` y `3001 → 3001`) o cambia el adaptador de red a **Puente (Bridged)**. Verifica además `sudo ufw status`.
- **¿Usas otro SO?** En **Debian** aplica el mismo script de Docker (`get.docker.com`). En **Windows (WSL2)** o **macOS** instala **Docker Desktop** y sigue desde el paso 2. En **Fedora/Rocky**, instala `git` y Docker Engine con `dnf`.

---

<details>
<summary><strong>Opción 2: Desarrollo local (Node.js 22 + pnpm 9.15, sin construir imágenes Docker)</strong></summary>

Ideal si vas a editar código y probar cambios rápidamente usando Docker solo para PostgreSQL, Redis y MinIO.

```bash
# 1. Instalar dependencias (requiere Node.js 22+ y pnpm 9.15.0)
corepack enable && corepack prepare pnpm@9.15.0 --activate
pnpm install

# 2. Copiar variables de entorno
cp .env.example .env

# 3. Levantar infraestructura (PostgreSQL 16, Redis 7, MinIO)
docker compose up -d
docker compose ps

# 4. Compilar paquetes, migrar y sembrar
pnpm build
set -a && source .env && set +a
pnpm --filter @rubro/database db:migrate
pnpm --filter @rubro/database db:seed

# 5. Arrancar API (terminal 1) y Web (terminal 2)
pnpm --filter @rubro/api start   # http://localhost:3001/docs
pnpm --filter @rubro/web dev     # http://localhost:3000
```

También puedes ejecutar la batería de verificación completa:

```bash
pnpm typecheck && pnpm test
```

</details>

---

## 🌐 Modos de Despliegue

| Modo | Cuándo usarlo | TLS / Proxy | Comando principal |
| :--- | :--- | :---: | :--- |
| **Desarrollo local** | Edición de código y pruebas unitarias | No | `docker compose up -d` + `pnpm` |
| **VM / Pruebas sin proxy** | Laboratorio, QA, demos en red local | No (HTTP) | `docker compose -f docker-compose.prod.yml -f docker-compose.test.yml up -d --build` (o `pnpm deploy:test`) |
| **Producción con Caddy / Nginx** | VPS público con dominio propio | Sí (HTTPS) | `docker compose -f docker-compose.prod.yml up -d --build` |
| **Producción con Cloudflare Tunnel** | Oficina local o detrás de CGNAT (sin abrir puertos) | Sí (HTTPS Edge) | `docker compose -f docker-compose.prod.yml -f docker-compose.cloudflare.yml --profile cloudflare up -d --build` |

Consulta la guía completa en [`docs/deployment.md`](docs/deployment.md) y en el [Wiki](https://github.com/gntech-dev/rubro/wiki).

---

## 📦 Módulos Funcionales

Rubro está diseñado como un **monolito modular** con 10 dominios de negocio:

| # | Módulo | Prefijo API | Capacidades clave |
| :-: | :--- | :--- | :--- |
| 1 | **`identity`** | `/v1/identity/*` | Multi-empresa (RNC), sucursales, Better Auth, 7 roles RBAC (`RbacGuard`) y bitácora de auditoría. |
| 2 | **`customers`** | `/v1/customers/*` | Maestro de clientes, filtro por `?taxId=`, validación de RNC/Cédula y autocompletado con padrón DGII. |
| 3 | **`suppliers`** | `/v1/suppliers/*` | Proveedores formales, informales y del exterior con reglas de retención ITBIS/ISR. |
| 4 | **`inventory`** | `/v1/inventory/*` | Catálogo, múltiples almacenes, **Kárdex inmutable** (Costo Promedio / FIFO), lotes/vencimientos y alertas. |
| 5 | **`purchasing`** | `/v1/purchasing/*` | Requisiciones, órdenes de compra, recepciones parciales/totales, cotejo de 3 vías y `E41`/`E43`. |
| 6 | **`sales`** | `/v1/sales/*` | Cotizaciones, facturas **NCF serie `B`** (`B01`/`B02`/`B14`/`B15`) y **`e-CF`** (`E31`/`E32`), notas de crédito (`B04`/`E34`), PDF/RI. |
| 7 | **`payments`** | `/v1/payments/*` | CxC/CxP con *aging* en 5 tramos, abonos parciales, multi-moneda `DOP`/`USD`, conciliación CSV/OFX y adaptadores **Azul / CardNET**. |
| 8 | **`hr-payroll`** | `/v1/hr/*` | Expediente JCE, nómina quincenal/mensual (`AFP`, `SFS`, `SRL`, `INFOTEP`, `ISR 2026`), recibos PDF, ACH, **SUIR+**, **DGT-3/DGT-4** y Ley 16-92. |
| 9 | **`fiscal-compliance`** | `/v1/fiscal/*` | Custodia cifrada `AES-256-GCM` de `.p12`/`.pfx`, rangos manuales `B`/`E`, XMLDSig, padrón RNC DGII (`TXT`/`CSV`), Formatos **`606`–`609`** y borradores **`IT-1`/`IR-17`**. |
| 10 | **`accounting-lite`** | `/v1/accounting/*` | Catálogo PyME RD, asientos automáticos de partida doble, Libro Diario, Mayor General, Balance de Comprobación y Estado de Resultados. |

---

## 🇩🇴 Cumplimiento Normativo (República Dominicana)

| Marco Legal / Entidad | Cobertura nativa en Rubro |
| :--- | :--- |
| **Período de gracia DGII (Serie `B`)** | Carga manual de rangos tradicionales (`B01`, `B02`, `B03`, `B04`, `B11`, `B13`, `B14`, `B15`, `B16`, `B17`), alertas de agotamiento y transición progresiva a `e-CF`. |
| **Ley 32-23 (DGII — `e-CF`)** | Emisión de tipos `E31`–`E47`, firma XMLDSig (RSA-SHA256), Representación Impresa (RI) con QR y Código de Seguridad, archivo legal de 10 años. |
| **Ley 11-92 (Código Tributario)** | ITBIS (`18%`, `16%`, `0%`, exento), retenciones ITBIS (`30%`, `75%`, `100%`) e ISR (`2%`, `10%`, `27%`), Formatos `606`, `607`, `608` y `609`, validación RNC/Cédula. |
| **Ley 87-01 (`TSS`) y Ley 116-80 (`INFOTEP`)** | Descuentos empleado (`AFP 2.87%`, `SFS 3.04%`) y aportes patronales (`AFP 7.10%`, `SFS 7.09%`, `SRL`, `INFOTEP 1.00%`) con topes en SMN versionados y exportación `SUIR+`. |
| **ISR Asalariados (Escala DGII 2026)** | Cálculo progresivo sobre salario neto tras TSS (`RD$416,220.01` exento; tramos `15%`, `20%`, `25%`) en tablas históricas por año fiscal. |
| **Ley 16-92 (Código de Trabajo)** | Regalía Pascual (Salario 13), vacaciones, preaviso (Art. 76), auxilio de cesantía (Art. 80), bonificación anual y reportes `DGT-3` / `DGT-4`. |

> Detalle completo en [`docs/dominican-republic-compliance.md`](docs/dominican-republic-compliance.md).

---

## 🏗️ Arquitectura y Estructura del Monorepo

```text
rubro/
├── apps/
│   ├── web/                       # Next.js 16 (App Router) + React 19 + Tailwind CSS v4
│   ├── api/                       # NestJS + Fastify (10 módulos de dominio + Swagger en /docs)
│   └── worker/                    # Procesador BullMQ (e-CF DGII, reportes 606–609, PDFs, nómina)
├── packages/
│   ├── core-domain/               # Entidades puras, reglas de negocio y cálculos monetarios (Decimal.js)
│   ├── database/                  # Esquemas Drizzle ORM (51 tablas), migraciones y script db:seed
│   ├── fiscal-engine/             # Contratos e interfaces agnósticas por país
│   ├── locale-do/                 # Implementación República Dominicana (DGII, e-CF, TSS, Ley 16-92)
│   ├── shared/                    # Esquemas Zod, tipos y utilidades compartidas
│   └── ui/                        # Componentes de interfaz reutilizables
├── docs/                          # Guías detalladas, referencia API, despliegue y ADRs
├── wiki/                          # Fuente sincronizada automáticamente con GitHub Wiki
├── docker-compose.yml             # Infraestructura de desarrollo (PostgreSQL, Redis, MinIO)
├── docker-compose.prod.yml        # Stack completo para producción (con Caddy / Nginx)
├── docker-compose.test.yml        # Overlay sin proxy para pruebas / QA / VM local
├── docker-compose.cloudflare.yml  # Overlay zero-exposed-ports para Cloudflare Tunnel
├── Dockerfile.api                 # Imagen de producción para @rubro/api
├── Dockerfile.web                 # Imagen de producción para @rubro/web
└── .env.example                   # Plantilla de variables de entorno
```

### Stack Tecnológico

| Capa | Tecnología |
| :--- | :--- |
| **Lenguaje y Monorepo** | TypeScript estricto · `pnpm` workspaces (`9.15.0`) |
| **Backend y API** | NestJS + Fastify + Swagger/OpenAPI |
| **Frontend** | Next.js (App Router) + React 19 + Tailwind CSS |
| **Base de Datos y Colas** | PostgreSQL 16 + Drizzle ORM · Redis 7 + BullMQ |
| **Autenticación y Archivo** | Better Auth (self-hosted, RBAC) · S3-compatible (MinIO / R2 / AWS S3) |
| **Infraestructura** | Docker Engine + Docker Compose v2 |

---

## 📚 Documentación, Guías y Wiki

**Para retomar el desarrollo**, empieza en [AGENTS.md](AGENTS.md). Consulta el [estado actual](docs/PROJECT-STATE.md), el [relevo](docs/HANDOFF.md), el [backlog](docs/BACKLOG.md), los [problemas conocidos](docs/KNOWN-ISSUES.md) y la [guía de desarrollo](docs/DEVELOPMENT.md). El [índice de ADR](docs/adr/README.md) explica las decisiones técnicas.

| Recurso | Contenido |
| :--- | :--- |
| [**Wiki de Rubro**](https://github.com/gntech-dev/rubro/wiki) | Portada navegable sincronizada automáticamente desde [`wiki/`](wiki/). |
| [**Manual Operativo PyME RD**](docs/user-guide-rd.md) | Rangos manuales NCF serie `B`, transición a `e-CF`, ventas, Kárdex, compras, pagos, `606`–`609`, nómina y POS. |
| [**Referencia API REST**](docs/api-reference.md) | Endpoints `/v1/*`, cabeceras RBAC, códigos de estado y ejemplos `curl`. |
| [**Guía de Despliegue**](docs/deployment.md) | Hardware, variables `.env`, Caddy/Nginx, **Cloudflare Tunnel**, **despliegue sin proxy (pruebas)**, respaldos y troubleshooting. |
| [**Cumplimiento Normativo RD**](docs/dominican-republic-compliance.md) | Ley 32-23, gracia extendida serie `B`, Ley 11-92, Ley 87-01, INFOTEP y Ley 16-92. |
| [**SDK de Extensibilidad LATAM**](docs/regional-extensibility-sdk.md) | Guía paso a paso para crear nuevos paquetes `packages/locale-<iso2>` sobre `@rubro/fiscal-engine`. |
| [**Arquitectura y ADRs**](docs/architecture.md) | Diseño del monolito modular y decisiones técnicas documentadas. |
| [**CHANGELOG**](CHANGELOG.md) | Versiones publicadas y cambios pendientes de publicación. |

---

## 🗺️ Estado del Proyecto (Roadmap)

| Fase / Hito | Estado | Resumen |
| :--- | :---: | :--- |
| **Fase 0 — Fundación** | ✅ Completada | Esquema multi-empresa PostgreSQL, Better Auth, parámetros RD y validadores RNC/Cédula. |
| **Fase 1 — Ventas, Clientes y e-CF base** | ✅ Completada | Clientes, catálogo, cotizaciones, facturación `E31`/`E32` y flujo XMLDSig pre-certificación. |
| **Fase 2 — Inventarios y Compras** | En curso | Almacenes, Kárdex inmutable, órdenes de compra, recepciones y cotejo de 3 vías. |
| **Fase 3 — Pagos, Tesorería y 606/608** | ✅ Completada | CxC/CxP, abonos, cajas/bancos, conciliación, Azul/CardNET y `E41`/`E43`. |
| **Fase 4 — Empleados y Nómina RD** | ✅ Completada | Nómina quincenal/mensual, TSS/INFOTEP, ISR 2026, SUIR+, DGT-3/DGT-4 y Ley 16-92. |
| **Fase 5 — Contabilidad, POS y SDK LATAM** | En curso | Partida doble automática, estados financieros, API y simulador de caja. |
| **Rubro POS** | En curso | [Caja web y guía de uso](docs/user-guide-rd.md#punto-de-venta-en-pos), cobro, inventario, impresión desde el navegador y arqueo. |
| **Extras post-`v0.1.0`** | ✅ Completados | Rangos manuales NCF serie `B` (gracia DGII), despliegue con Cloudflare Tunnel, modo sin proxy para pruebas y Wiki. |

Detalle completo en [`docs/roadmap.md`](docs/roadmap.md).

---

## 🤝 Contribuir y Licencia

¡Las contribuciones de desarrolladores, contadores y especialistas fiscales dominicanos y latinoamericanos son bienvenidas!
- Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) y [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) antes de abrir un Pull Request.
- Reporta errores o sugiere mejoras en [GitHub Issues](https://github.com/gntech-dev/rubro/issues).
- Distribuido bajo la licencia **Apache 2.0** — consulta [`LICENSE`](LICENSE).
