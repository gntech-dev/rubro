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

## Paso 8: Verificar el acceso

```bash
curl -fsS http://<IP-DE-LA-VM>:3001/health
```

- **Interfaz Web:** `http://<IP-DE-LA-VM>:3000`
- **API Swagger/OpenAPI:** `http://<IP-DE-LA-VM>:3001/docs`
- **Estado de autenticación:** `http://<IP-DE-LA-VM>:3001/v1/identity/auth-status`

> `postgres`, `redis` y `minio` permanecen internos en la red de Docker y no exponen puertos al exterior. Si necesitas depurarlos temporalmente, descomenta los bloques opcionales en `docker-compose.test.yml`.

---

Ver también: [Producción VPS / Docker](Despliegue-en-Produccion) y [Cloudflare Tunnel](Despliegue-con-Cloudflare-Tunnel).
