# Despliegue Directo sin Proxy (Pruebas / QA / Staging / VM Local)

Este modo permite levantar **Rubro ERP** en una **máquina virtual local** o servidor de pruebas **sin** configurar Caddy, Nginx ni Cloudflare Tunnel, accediendo directamente por IP y puerto vía HTTP.

> **Advertencia de seguridad:** Este modo sirve tráfico en **HTTP plano (sin TLS/HTTPS)** y desactiva `RUBRO_ENFORCE_AUTH` por defecto. **NO debe usarse en producción**, ni con certificados digitales `.p12`/`.pfx` reales ni datos fiscales reales de clientes.

---

## Paso 1: Instalar Git y Docker en la VM / servidor (Ubuntu 22.04 / 24.04)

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

---

## Paso 2: Descargar el repositorio de Rubro

Repositorio oficial: **https://github.com/gntech-dev/rubro**

```bash
# Opción recomendada (con Git)
git clone https://github.com/gntech-dev/rubro.git
cd rubro
```

Alternativa sin Git (descargando el paquete `.tar.gz`):

```bash
curl -L https://github.com/gntech-dev/rubro/archive/refs/heads/main.tar.gz -o rubro.tar.gz
tar -xzf rubro.tar.gz
cd rubro-main
```

---

## Paso 3: Configurar `.env` con la IP de la VM / servidor

Obtén la IP de la VM:

```bash
hostname -I
```

Copia `.env.example` y actualiza `NEXT_PUBLIC_API_URL` con esa IP (o `localhost` si usas port-forwarding en NAT):

```bash
cp .env.example .env
VM_IP=$(hostname -I | awk '{print $1}')
sed -i "s|^NEXT_PUBLIC_API_URL=.*|NEXT_PUBLIC_API_URL=http://${VM_IP}:3001|" .env
grep -E '^(NEXT_PUBLIC_API_URL|API_PORT|WEB_PORT|BIND_HOST|RUBRO_ENFORCE_AUTH|DGII_ENV)=' .env
```

> `NEXT_PUBLIC_API_URL` se pasa también como argumento de build a la imagen `web`. Si cambias la IP o el puerto más adelante, reconstruye con `--build`.

---

## Paso 4: Construir y levantar el stack

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml up -d --build
```

> La primera ejecución tarda unos minutos mientras se compilan las imágenes de `api` y `web`. Para detener el stack luego, ejecuta:
> `docker compose -f docker-compose.prod.yml -f docker-compose.test.yml down`

---

## Paso 5: Verificar que los contenedores estén saludables

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml ps
```

Debes ver `postgres`, `redis` y `minio` en estado `healthy`, y `api` y `web` en estado `Up`.

---

## Paso 6: Aplicar migraciones y semillas de prueba

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api \
  pnpm --filter @rubro/database db:migrate

docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api \
  pnpm --filter @rubro/database db:seed
```

---

## Paso 7: Firewall (si la VM tiene `ufw` activo)

```bash
sudo ufw status
# Si aparece "active":
sudo ufw allow 3000/tcp
sudo ufw allow 3001/tcp
```

> Recomendación: restringe el acceso a tu IP de oficina/VPN (ej. `sudo ufw allow from <TU-IP> to any port 3000,3001 proto tcp`) y cierra estos puertos al finalizar las pruebas.

---

## Paso 8: Verificar el acceso (prueba de humo)

```bash
curl -fsS http://<IP-DE-LA-VM>:3001/health
```

Salida esperada (confirma conexión real con PostgreSQL):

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

Prueba rápida creando y listando un rango manual `B01`:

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

- **API Swagger/OpenAPI:** `http://<IP-DE-LA-VM>:3001/docs`
- **Estado de autenticación:** `http://<IP-DE-LA-VM>:3001/v1/identity/auth-status`
- **Interfaz Web (vista previa interactiva):** `http://<IP-DE-LA-VM>:3000`

> **Nota sobre la Web:** Los módulos de **Rangos NCF Serie `B`/`e-CF`**, **Clientes**, **Catálogo** y **Facturación** (con Notas de Crédito `B04`/`E34` y descarga de **PDF**) ya están conectados en vivo a la API. El resto de módulos (Kárdex, Compras, Tesorería, Nómina y Contabilidad) se operan desde **Swagger (`/docs`)** o como vistas previas en la Web.
>
> `postgres`, `redis` y `minio` permanecen internos en la red de Docker y no exponen puertos al exterior.

---

## Paso 9: Solución de problemas frecuentes en una VM

- **Múltiples IPs en `hostname -I`:** ignora IPs internas de Docker (`172.17.x.x`) y usa la IP de tu LAN (`192.168.x.x` / `10.0.x.x`).
- **Falta de RAM al compilar `web` (VM de 2–4 GB):** habilita 2 GB de swap antes de `--build`:
  `sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile`
- **Sin acceso desde el equipo anfitrión:** en modo NAT redirige puertos `3000` y `3001`, o usa adaptador de red **Puente (Bridged)**.
- **Otro SO:** en Debian usa el mismo script `get.docker.com`; en Windows (WSL2)/macOS usa **Docker Desktop** y arranca desde el Paso 2.

---

Ver también: [Producción VPS / Docker](Despliegue-en-Produccion) y [Cloudflare Tunnel](Despliegue-con-Cloudflare-Tunnel).
