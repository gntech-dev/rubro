# Despliegue con Cloudflare Tunnel (`cloudflared`)

**Cloudflare Tunnel** te permite publicar **Rubro ERP** con **HTTPS automático**, protección DDoS y sin abrir puertos en tu router ni firewall. Es la opción recomendada para servidores en oficina local, behind-NAT o **CGNAT**.

---

## Arquitectura

```text
Usuario (HTTPS)
   └──► Red Edge de Cloudflare (TLS + WAF + DDoS)
           └──► Túnel saliente cifrado (cloudflared)
                   ├── app.tuempresa.com.do ──► http://web:3000
                   └── api.tuempresa.com.do ──► http://api:3001
```

## Paso 0: Prerrequisitos y descarga del repositorio

Asegúrate de tener instalados **Docker Engine** y **Docker Compose v2** en el servidor (`docker compose version`), y descarga el repositorio oficial (**https://github.com/gntech-dev/rubro**):

```bash
git clone https://github.com/gntech-dev/rubro.git
cd rubro
cp .env.example .env
```

## Paso 1: Crear el túnel en Cloudflare Zero Trust
1. Inicia sesión en **Cloudflare Zero Trust**.
2. Ve a **Networks → Tunnels → Create a tunnel**.
3. Elige **Cloudflared**, asígnale el nombre `rubro-erp` y guarda.
4. Copia el **token** del túnel (`eyJhIjoi...`).

## Paso 2: Configurar `.env`
```env
CLOUDFLARE_TUNNEL_TOKEN=eyJhIjoi...tu-token...
NEXT_PUBLIC_API_URL=https://api.tuempresa.com.do
RUBRO_ENFORCE_AUTH=true
BETTER_AUTH_SECRET=<openssl rand -hex 32>
CERT_ENCRYPTION_KEY=<openssl rand -hex 32>
```

## Paso 3: Configurar los Public Hostnames en el túnel
Agrega dos hostnames apuntando a los nombres internos de los servicios Docker:

| Public Hostname | Servicio | URL Interna |
| :--- | :---: | :--- |
| `app.tuempresa.com.do` | `HTTP` | `web:3000` |
| `api.tuempresa.com.do` | `HTTP` | `api:3001` |

## Paso 4: Levantar Rubro ERP con el perfil `cloudflare`

```bash
# Modo recomendado: CERO puertos 3000/3001 expuestos en el servidor
docker compose -f docker-compose.prod.yml -f docker-compose.cloudflare.yml --profile cloudflare up -d --build

# Alternativa (mantiene puertos locales 3000/3001 accesibles solo para depuración)
docker compose -f docker-compose.prod.yml --profile cloudflare up -d --build
```

## Paso 5: Aplicar migraciones y verificar
```bash
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:migrate
docker compose -f docker-compose.prod.yml exec api pnpm --filter @rubro/database db:seed

curl -fsS https://api.tuempresa.com.do/health
```

## Seguridad adicional recomendada
- Activa **Cloudflare Access** (Zero Trust) si quieres una capa extra de SSO/OTP antes de llegar al login de Rubro.
- Consulta [Despliegue en Producción](Despliegue-en-Produccion) para respaldos diarios (`pg_dump`) y retención legal DGII de 10 años.
