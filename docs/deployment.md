# Guía Detallada de Despliegue y Producción (Self-Hosting) — Rubro ERP `v0.1.0`

Esta guía cubre de extremo a extremo el despliegue, aseguramiento, operación, respaldo y recuperación de **Rubro ERP** en un servidor Linux / VPS con Docker Compose.

---

## NOM-01 · Migración obligatoria

Desde #55 revisar 0013_overjoyed_jetstream.sql, 0014_awesome_warstar.sql y 0015_payroll_snapshot.sql. La última agrega employee_snapshot a payroll_run_lines. En la VM ejecutar `cd /home/ubuntu/rubro && ./scripts/update.sh --check`. Detener operaciones y guardar reportes aún en memoria antes de reiniciar. Ejecutar `./scripts/update.sh` en mantenimiento. Confirmar respaldo verificado, migraciones en orden y arranque de servicios. Verificar acceso y lectura de nóminas. Restringir respaldos por los datos bancarios. Ante fallo detener escrituras y restaurar respaldo e imágenes correspondientes al mismo corte. Conciliar cualquier operación posterior antes de reabrir. Pruebas en laboratorio, VM pendiente.

## Verificación de acceso tras OPS-01

Actualiza API y web juntas. Antes de actualizar revisa que el propietario tenga una sola membresía activa. Conserva los roles existentes y revisa las cuentas administrativas. Prueba el acceso del propietario y de un usuario restringido tras el despliegue. Si hay que revertir, restaura ambas imágenes correspondientes al mismo esquema y limita el acceso mientras se resuelve la incidencia. OPS-01 no requiere migración.

## 1. Requisitos de Hardware Recomendados

| Perfil de Empresa | Usuarios Concurrentes | vCPU | RAM | Almacenamiento SSD |
| :--- | :---: | :---: | :---: | :--- |
| **Microempresa** | 1 – 5 | 2 vCPU | 4 GB | 40 GB SSD |
| **Pequeña empresa** | 6 – 20 | 4 vCPU | 8 GB | 100 GB SSD |
| **Mediana empresa / Multi-sucursal** | 21 – 60 | 8 vCPU | 16 GB | 250 GB NVMe + S3 externo |

### Software base en el servidor
- Ubuntu Server `22.04 LTS` o `24.04 LTS` (64-bit).
- Docker Engine `24+` y plugin Docker Compose v2 (`docker compose version`).
- Firewall (`ufw`) permitiendo únicamente `22/tcp` (SSH), `80/tcp` (HTTP) y `443/tcp` (HTTPS) en producción.

Instalación rápida en Ubuntu:

```bash
sudo apt-get update
sudo apt-get install -y git curl ca-certificates
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# Cierra sesión y vuelve a entrar (o ejecuta: newgrp docker)
docker --version && docker compose version
```

### Descargar el código fuente de Rubro

Repositorio oficial: **https://github.com/gntech-dev/rubro**

```bash
# Opción recomendada (con Git)
git clone https://github.com/gntech-dev/rubro.git
cd rubro
```

Alternativa sin Git (descargando el archivo `.tar.gz`):

```bash
curl -L https://github.com/gntech-dev/rubro/archive/refs/heads/main.tar.gz -o rubro.tar.gz
tar -xzf rubro.tar.gz
cd rubro-main
```

---

## 2. Generación de Secretos y Variables de Entorno

1. Copia la plantilla:
   ```bash
   cp .env.example .env
   ```
2. Genera secretos criptográficos fuertes:
   ```bash
   # BETTER_AUTH_SECRET (32 bytes en hex)
   openssl rand -hex 32

   # CERT_ENCRYPTION_KEY (EXACTAMENTE 64 caracteres hexadecimales para AES-256-GCM)
   openssl rand -hex 32
   ```
3. Referencia completa de variables en `.env`:

| Variable | Obligatoria | Descripción | Ejemplo / Valor recomendado |
| :--- | :---: | :--- | :--- |
| `POSTGRES_USER` | Sí | Usuario de PostgreSQL 16 | `rubro` |
| `POSTGRES_PASSWORD` | Sí | Contraseña robusta de BD | `<generar-con-openssl>` |
| `POSTGRES_DB` | Sí | Nombre de la base de datos | `rubro` |
| `DATABASE_URL` | Sí | URI de conexión PostgreSQL | `postgres://rubro:<pass>@postgres:5432/rubro` |
| `REDIS_URL` | Sí | URI de Redis 7 para BullMQ | `redis://redis:6379` |
| `BETTER_AUTH_SECRET` | Sí | Clave de firma de sesiones Better Auth | `<64-hex>` |
| `RUBRO_ENFORCE_AUTH` | Sí (prod) | Activa validación estricta RBAC (`401`/`403`) | `true` |
| `CERT_ENCRYPTION_KEY` | Sí (prod) | Llave maestra `AES-256-GCM` para `.p12`/`.pfx` | `<64-hex>` |
| `S3_ENDPOINT` | Sí | Endpoint S3/MinIO para archivo 10 años | `http://minio:9000` |
| `S3_ACCESS_KEY` | Sí | Credencial de acceso S3/MinIO | `<usuario-s3>` |
| `S3_SECRET_KEY` | Sí | Secret de acceso S3/MinIO | `<clave-s3>` |
| `S3_BUCKET` | Sí | Bucket para XML `e-CF`, acuses y PDFs | `rubro-fiscal-archive` |
| `DGII_ENV` | Opcional | Entorno DGII (`precert`, `cert`, `prod`) | `precert` |
| `AZUL_MERCHANT_ID` | Opcional | Comercio **Azul** (Banco Popular) | *(vacío = sandbox)* |
| `AZUL_PAYMENT_URL` | Opcional | URL de pasarela Azul | `https://pruebas.azul.com.do/PaymentPage/` |
| `CARDNET_MERCHANT_NUMBER` | Opcional | Comercio **CardNET** | *(vacío = sandbox)* |
| `CARDNET_PAYMENT_URL` | Opcional | URL de autorización CardNET | `https://labservicios.cardnet.com.do/authorize` |
| `NEXT_PUBLIC_API_URL` | Sí | URL pública de la API consumida por `web` | `https://api.tuempresa.com.do` |
| `API_PORT` / `WEB_PORT` | Opcional | Puertos expuestos localmente | `3001` / `3000` |
| `BIND_HOST` | Opcional | Interfaz de escucha en modo sin proxy (pruebas) | `0.0.0.0` |

> **Regla de seguridad:** Nunca versiones `.env` ni archivos `.p12`, `.pfx`, `.pem` o `.key` en Git. Los certificados digitales de firma DGII se cargan vía `POST /v1/fiscal/certificates` y se cifran con `AES-256-GCM`.

---

## 3. Reverse Proxy con HTTPS Automático

No expongas directamente los puertos `3000`/`3001` ni PostgreSQL/Redis a internet. Usa **Caddy** o **Nginx**.

### Opción A: Caddy (HTTPS automático con Let's Encrypt)

```caddyfile
app.tuempresa.com.do {
    reverse_proxy 127.0.0.1:3000
}

api.tuempresa.com.do {
    reverse_proxy 127.0.0.1:3001
}
```

### Opción B: Nginx + Certbot

```nginx
server {
    server_name api.tuempresa.com.do;
    client_max_body_size 15m;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    server_name app.tuempresa.com.do;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Luego emite los certificados TLS:
```bash
sudo certbot --nginx -d app.tuempresa.com.do -d api.tuempresa.com.do
```

### Opción C: Cloudflare Tunnel (`cloudflared` — Sin abrir puertos)

Ideal si tu servidor está en una oficina local, detrás de **CGNAT** o prefieres no exponer puertos `80`/`443`/`3000`/`3001` a internet.

1. En **Cloudflare Zero Trust → Networks → Tunnels**, crea un nuevo túnel tipo **Cloudflared** (ej. `rubro-erp`).
2. Copia el token del túnel en tu `.env`:
   ```env
   CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...tu-token...
   NEXT_PUBLIC_API_URL=https://api.tuempresa.com.do
   ```
3. En la pestaña **Public Hostnames** del túnel, agrega las dos rutas internas de Docker:
   - **`app.tuempresa.com.do`** → Tipo `HTTP`, URL `web:3000`
   - **`api.tuempresa.com.do`** → Tipo `HTTP`, URL `api:3001`
4. Levanta el stack activando el perfil `cloudflare`:
   ```bash
   # Estándar (con puertos locales disponibles para depuración)
   docker compose -f docker-compose.prod.yml --profile cloudflare up -d --build

   # Zero-exposed-ports (recomendado en producción: sin puertos 3000/3001 en el host)
   docker compose -f docker-compose.prod.yml -f docker-compose.cloudflare.yml --profile cloudflare up -d --build
   ```

> **Ventaja:** Cloudflare gestiona automáticamente TLS/HTTPS, protección DDoS y acceso opcional con Cloudflare Access sin modificar reglas de firewall ni router.

### Opción D: Despliegue directo sin proxy (solo pruebas / QA / staging)

Útil para entornos de pruebas, demos internas o laboratorios en red local donde no deseas configurar Caddy, Nginx ni Cloudflare Tunnel y prefieres acceder directamente por IP y puerto.

> **Advertencia:** Este modo expone **HTTP sin TLS/HTTPS** y desactiva `RUBRO_ENFORCE_AUTH` por defecto. **Nunca lo uses en producción**, ni cargues certificados digitales `.p12`/`.pfx` reales ni datos fiscales reales de clientes.

1. Si aún no lo has hecho, descarga el repositorio oficial (**https://github.com/gntech-dev/rubro**):
   ```bash
   git clone https://github.com/gntech-dev/rubro.git
   cd rubro
   ```

2. Configura `.env` (reemplaza `<IP-DEL-SERVIDOR>` por la IP del servidor o `localhost`):
   ```bash
   cp .env.example .env
   ```
   ```env
   NEXT_PUBLIC_API_URL=http://<IP-DEL-SERVIDOR>:3001
   API_PORT=3001
   WEB_PORT=3000
   BIND_HOST=0.0.0.0
   RUBRO_ENFORCE_AUTH=false
   DGII_ENV=precert
   ```
   > Si cambias `NEXT_PUBLIC_API_URL`, reconstruye la imagen `web` con `--build`.

3. Levanta el stack con el overlay `docker-compose.test.yml`:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.test.yml up -d --build
   # Equivalente con pnpm:
   # pnpm deploy:test
   ```

4. Aplica migraciones y semillas de prueba:
   ```bash
   docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api pnpm --filter @rubro/database db:migrate
   docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api pnpm --filter @rubro/database db:seed
   ```

5. Si `ufw` está activo, habilita temporalmente los puertos de prueba (preferiblemente restringidos a tu IP de oficina/VPN):
   ```bash
   sudo ufw allow 3000/tcp
   sudo ufw allow 3001/tcp
   ```
   Cierra estos puertos al terminar las pruebas.

6. Verifica el acceso directo:
   ```bash
   curl -fsS http://<IP-DEL-SERVIDOR>:3001/health
   ```
   - Interfaz Web: `http://<IP-DEL-SERVIDOR>:3000`
   - Swagger/OpenAPI: `http://<IP-DEL-SERVIDOR>:3001/docs`

   `postgres`, `redis` y `minio` permanecen internos en la red Docker (sin puertos expuestos). Para depurarlos temporalmente, descomenta los bloques opcionales en `docker-compose.test.yml`.

---

## 4. Despliegue Inicial, Migraciones y Semillas

```bash
# 1. Construir e iniciar todos los servicios
docker compose -f docker-compose.prod.yml up -d --build

# 2. Verificar que los contenedores estén saludables
docker compose -f docker-compose.prod.yml ps

# 3. Aplicar migraciones Drizzle (51 tablas)
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:migrate

# 4. Cargar semillas normativas RD (ITBIS, ISR 2026, TSS SMN)
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:seed
```

### Verificación post-despliegue
```bash
curl -fsS https://api.tuempresa.com.do/health
# Esperado: {"status":"ok","version":"0.1.0","database":{"mode":"postgresql","connected":true},...}

curl -fsS https://api.tuempresa.com.do/v1/identity/auth-status
# Esperado: {"provider":"better-auth","emailAndPassword":true,"databaseMode":"postgresql","enforceAuth":true,"authSecretConfigured":true}
```
- Documentación interactiva Swagger/OpenAPI: `https://api.tuempresa.com.do/docs`.
- Interfaz Web: `https://app.tuempresa.com.do`.

---

## 5. Respaldos y Retención Legal DGII (10 Años)

La **Ley núm. 32-23 (Art. 13)** y el **Código Tributario (Ley 11-92)** exigen conservar los XML `e-CF`, acuses de recibo y libros contables por un mínimo de **10 años**.

### Respaldo diario automático de PostgreSQL (`cron`)
Crea `/opt/rubro/backup-pg.sh`:
```bash
#!/usr/bin/env bash
set -euo pipefail
STAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR=/var/backups/rubro
mkdir -p "$BACKUP_DIR"

docker compose -f /opt/rubro/docker-compose.prod.yml exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-rubro}" -Fc "${POSTGRES_DB:-rubro}" \
  > "$BACKUP_DIR/rubro_${STAMP}.dump"

# Conservar últimos 30 días localmente (sincronizar copia cifrada a S3/R2 externo)
find "$BACKUP_DIR" -name "rubro_*.dump" -mtime +30 -delete
```

Programa ejecución diaria a las 02:00 AM (`America/Santo_Domingo`):
```cron
0 2 * * * /opt/rubro/backup-pg.sh >> /var/log/rubro-backup.log 2>&1
```

### Restauración desde respaldo
```bash
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U rubro -d rubro --clean --if-exists < /var/backups/rubro/rubro_YYYYMMDD_HHMMSS.dump
```

---

## 6. Checklist de Seguridad antes de Abrir a Usuarios

- [ ] `RUBRO_ENFORCE_AUTH=true` y `BETTER_AUTH_SECRET` único de 64 caracteres hex.
- [ ] `CERT_ENCRYPTION_KEY` único y respaldado fuera del servidor (si se pierde, no podrás descifrar los `.p12` almacenados).
- [ ] Contraseñas por defecto cambiadas en `.env` (`POSTGRES_PASSWORD`, `S3_SECRET_KEY`).
- [ ] Acceso público habilitado únicamente vía HTTPS (TLS 1.2/1.3).
- [ ] Respaldo diario probado con una restauración de verificación en entorno staging.

---

## 7. Solución de Problemas Frecuentes (*Troubleshooting*)

- **`/health` devuelve `connected: false`:** verifica que el servicio `postgres` esté en estado `healthy` y que `POSTGRES_PASSWORD` coincida con `DATABASE_URL`.
- **Error 401** · Comprueba la sesión, una única membresía activa, la empresa y la sucursal. Mantén `RUBRO_ENFORCE_AUTH=true` en producción.
- **No se descifra un certificado `.p12`:** confirma que `CERT_ENCRYPTION_KEY` no haya cambiado desde que se cargó el certificado.
- **Error al emitir facturas:** verifica en `GET /v1/fiscal/sequences` que exista un rango activo, no vencido y con comprobantes disponibles (`remainingCount > 0`) para el tipo solicitado (`B01`, `B02`, `E31`, `E32`, etc.).

## Actualización para POS-05

Respalda PostgreSQL y ejecuta `pnpm --filter @rubro/database db:migrate` antes de actualizar API y web juntas. La migración aditiva 0011 crea `pos_held_carts`. Verifica suspensión y recuperación en una caja de prueba. Para revertir, concilia cobros pendientes y vuelve a las versiones previas de API y web conservando la tabla y el registro de migraciones. Los carritos volverán a estar disponibles al reinstalar POS-05.

## Actualizar una instalación existente (OPS-02)

En Linux con Bash, Git, Python 3, flock y Docker Compose v2, entra al clon limpio de main que inició PostgreSQL. Usa el mismo usuario, archivo .env y variables de despliegue. El script detecta el proyecto y los archivos Compose del contenedor activo, incluida la combinación de producción y pruebas. No admite instalaciones nuevas, un archivo de variables alternativo ni cambios de credenciales durante la actualización.

```bash
./scripts/update.sh --check
./scripts/update.sh
```

La consulta descarga referencias de origin/main y compara fechas y hashes de Drizzle sin actualizar archivos, contenedores ni datos de negocio. Un historial divergente detiene la operación. La ejecución completa avanza por fast-forward, compila, crea un respaldo privado en ~/backups/rubro y lee todo el archivo con pg_restore. Esta comprobación no sustituye un ensayo de restauración. Requiere espacio para imágenes y respaldos. Los archivos .partial indican respaldos incompletos.

Reserva una ventana sin ventas ni escrituras. Revisa antes las migraciones incompatibles con la versión anterior, que sigue activa durante la migración. El script aplica las pendientes, comprueba el historial y actualiza API, web y worker. Incluso sin cambios en Git vuelve a comprobar la base y desplegar para recuperar ejecuciones incompletas. Comprueba /health con PostgreSQL, respuesta HTTP de la web y estabilidad del proceso worker durante diez segundos. Comprueba también las colas y una venta de prueba.

Si falla, revisa la etapa indicada y los logs antes de reintentar. Git o la BD pueden haber avanzado. Conserva el SHA inicial y el respaldo. Para cambios aditivos compatibles, reconstruye la versión anterior desde ese SHA y conserva el esquema. Ante cambios incompatibles, detén escrituras y valida la restauración en una base aparte antes de cambiar la conexión. Reconcilia operaciones posteriores al respaldo. Nunca se restaura automáticamente.

## POS-07 · Migración 0012 obligatoria

En ventana sin cobros ni facturación, ejecuta `./scripts/update.sh --check` y `./scripts/update.sh`. El actualizador respalda y aplica `0012_pos_fiscal.sql` antes de iniciar las nuevas imágenes. Añade campos opcionales de emisor en invoices y número y vínculo único a factura en pos_receipts. No reconstruye emisores históricos. Confirma los datos de empresa, la serie y los rangos antes de cobrar. Valida con datos sintéticos. Para revertir detén escrituras, concilia los números asignados y restaura las imágenes anteriores conservando columnas y secuencias. Evita operar con la versión anterior si ya usaste comprobantes de caja.
