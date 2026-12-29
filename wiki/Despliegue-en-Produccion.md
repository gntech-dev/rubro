# Despliegue en Producción (VPS / Docker)

Para el manual completo con ejemplos de Caddy, Nginx + Certbot, Cloudflare Tunnel, scripts de respaldo `pg_dump` y *troubleshooting*, consulta:

- **[`docs/deployment.md`](https://github.com/gntech-dev/rubro/blob/main/docs/deployment.md)**

## Prerrequisito: descargar el repositorio

Requiere **Docker Engine** y **Docker Compose v2** (`docker compose version`). Descarga el repositorio oficial (**https://github.com/gntech-dev/rubro**):

```bash
git clone https://github.com/gntech-dev/rubro.git
cd rubro
cp .env.example .env
```

## Resumen de comandos esenciales

```bash
# 1. Generar secretos
openssl rand -hex 32   # BETTER_AUTH_SECRET
openssl rand -hex 32   # CERT_ENCRYPTION_KEY (64 chars hex para AES-256-GCM)

# 2. Levantar en producción (con Caddy/Nginx)
docker compose -f docker-compose.prod.yml up -d --build

# 2b. O con Cloudflare Tunnel (sin abrir puertos)
docker compose -f docker-compose.prod.yml -f docker-compose.cloudflare.yml --profile cloudflare up -d --build

# 2c. O directo sin proxy (solo pruebas / QA / staging, HTTP sin TLS)
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml up -d --build

# 3. Migrar y sembrar parámetros RD
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:migrate
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:seed
```

## Retención Legal DGII (10 años)
La Ley 32-23 (Art. 13) y la Ley 11-92 exigen conservar XML `e-CF`, acuses y libros contables por un mínimo de **10 años**. Configura respaldos diarios de PostgreSQL y replicación del bucket S3/MinIO.

Ver también: [Directo sin Proxy (Pruebas)](Despliegue-Directo-Sin-Proxy) y [Cloudflare Tunnel](Despliegue-con-Cloudflare-Tunnel).
