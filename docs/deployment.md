# Guía de Despliegue (Self-Hosting) — Rubro ERP `v0.1.0`

Esta guía describe cómo desplegar **Rubro ERP** en un servidor Linux / VPS usando Docker Compose.

## 1. Requisitos previos
- Docker Engine 24+ y Docker Compose v2.
- Mínimo 2 vCPU y 4 GB de RAM para correr PostgreSQL 16, Redis 7, MinIO, API y Web.

## 2. Variables de entorno obligatorias
Copia `.env.example` a `.env` y define valores fuertes antes de levantar producción:

```env
POSTGRES_USER=rubro
POSTGRES_PASSWORD=<clave-fuerte-postgres>
POSTGRES_DB=rubro
BETTER_AUTH_SECRET=<secret-aleatorio-32-bytes>
RUBRO_ENFORCE_AUTH=true
CERT_ENCRYPTION_KEY=<clave-hex-64-chars-para-AES-256-GCM>
S3_ACCESS_KEY=<usuario-minio-s3>
S3_SECRET_KEY=<clave-minio-s3>
S3_BUCKET=rubro-fiscal-archive
NEXT_PUBLIC_API_URL=https://api.tuempresa.com.do
```

> **Seguridad:** Nunca versiones `.env` ni certificados digitales `.p12`/`.pfx`. Los certificados de firma e-CF deben cargarse vía API (`POST /v1/fiscal/certificates`) donde se cifran automáticamente con `AES-256-GCM`.

## 3. Levantar servicios en producción

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

## 4. Ejecutar migraciones Drizzle y semillas normativas RD

```bash
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:migrate
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:seed
```

## 5. Verificación de salud

- API: `GET http://localhost:3001/health` → verifica `version: "0.1.0"` y `database: { mode: "postgresql", connected: true }`.
- Estado de autenticación: `GET http://localhost:3001/v1/identity/auth-status`.
- Swagger OpenAPI: `http://localhost:3001/docs`.
- Web UI: `http://localhost:3000`.

## 6. Respaldos recomendados (Retención legal DGII: 10 años)
- Programa respaldos diarios de `postgres` con `pg_dump`.
- Configura replicación o *lifecycle lock* en el bucket S3/MinIO para conservar XML `e-CF` firmados y acuses DGII durante un mínimo de **10 años** (Art. 13 Ley 32-23 + Ley 11-92).
