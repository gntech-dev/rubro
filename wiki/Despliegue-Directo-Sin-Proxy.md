# Despliegue Directo sin Proxy (Pruebas / QA / Staging)

Este modo permite levantar **Rubro ERP** rápidamente en un servidor de pruebas, laboratorio o red local **sin** configurar Caddy, Nginx ni Cloudflare Tunnel, accediendo directamente por IP y puerto vía HTTP.

> **Advertencia de seguridad:** Este modo sirve tráfico en **HTTP plano (sin TLS/HTTPS)** y desactiva `RUBRO_ENFORCE_AUTH` por defecto. **NO debe usarse en producción**, ni con certificados digitales `.p12`/`.pfx` reales ni datos fiscales reales de clientes.

---

## 1. Configurar `.env`

```bash
cp .env.example .env
```

Ajusta las siguientes variables en `.env` (reemplaza `<IP-DEL-SERVIDOR>` por la IP de tu servidor o `localhost` si pruebas localmente):

```env
NEXT_PUBLIC_API_URL=http://<IP-DEL-SERVIDOR>:3001
API_PORT=3001
WEB_PORT=3000
BIND_HOST=0.0.0.0
RUBRO_ENFORCE_AUTH=false
DGII_ENV=precert
```

> `NEXT_PUBLIC_API_URL` se pasa también como argumento de build a la imagen `web`. Si cambias la IP o el puerto más adelante, reconstruye con `--build`.

---

## 2. Levantar el stack

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml up -d --build
```

O con el script de `pnpm`:

```bash
pnpm deploy:test
```

Para detenerlo:

```bash
pnpm deploy:test:down
```

---

## 3. Migraciones y semillas de prueba

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api \
  pnpm --filter @rubro/database db:migrate

docker compose -f docker-compose.prod.yml -f docker-compose.test.yml exec api \
  pnpm --filter @rubro/database db:seed
```

---

## 4. Firewall (si el servidor tiene `ufw` activo)

```bash
sudo ufw allow 3000/tcp
sudo ufw allow 3001/tcp
```

> Recomendación: restringe el acceso a tu IP de oficina/VPN (ej. `sudo ufw allow from <TU-IP> to any port 3000,3001 proto tcp`) y cierra estos puertos al finalizar las pruebas.

---

## 5. Verificación

```bash
# Salud de la API
curl -fsS http://<IP-DEL-SERVIDOR>:3001/health
```

- **Interfaz Web:** `http://<IP-DEL-SERVIDOR>:3000`
- **API Swagger/OpenAPI:** `http://<IP-DEL-SERVIDOR>:3001/docs`

> `postgres`, `redis` y `minio` permanecen internos en la red de Docker y no exponen puertos al exterior. Si necesitas depurarlos temporalmente, descomenta los bloques opcionales en `docker-compose.test.yml`.

---

Ver también: [[Despliegue-en-Produccion|Producción VPS / Docker]] y [[Despliegue-con-Cloudflare-Tunnel|Cloudflare Tunnel]].
