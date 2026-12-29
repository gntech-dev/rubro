# Inicio Rápido — Rubro ERP

## Requisitos
- Node.js **22+**
- `pnpm` **9.15+**
- Docker y Docker Compose v2 (opcional para desarrollo en modo `in-memory`)

> ¿Quieres probar **Rubro** en una **VM local** usando solo Docker (sin instalar Node.js ni `pnpm`)? Ve directo a [Despliegue Directo sin Proxy (Pruebas)](Despliegue-Directo-Sin-Proxy).

## 1. Clonar e instalar dependencias
```bash
git clone https://github.com/gntech-dev/rubro.git
cd rubro
pnpm install
```

## 2. Configurar variables de entorno
```bash
cp .env.example .env
```

## 3. Levantar infraestructura (PostgreSQL 16, Redis 7, MinIO)
```bash
docker compose up -d
docker compose ps
```

## 4. Ejecutar migraciones y semillas normativas RD
```bash
pnpm --filter @rubro/database db:migrate
pnpm --filter @rubro/database db:seed
```

## 5. Compilar, verificar y probar
```bash
pnpm build
pnpm typecheck
pnpm test
```

## 6. Arrancar servicios
- **API**: `pnpm --filter @rubro/api dev` → Swagger en `http://localhost:3001/docs`
- **Web**: `pnpm --filter @rubro/web dev` → Interfaz en `http://localhost:3000`
- **Worker**: `pnpm --filter @rubro/worker dev`

Siguiente paso: [Configurar rangos NCF Serie B o e-CF](Rangos-NCF-Serie-B-y-eCF).
