# Bienvenido al Wiki de Rubro ERP

**Rubro ERP** es un sistema open-source (Apache-2.0) y modular diseñado para pequeñas empresas en **República Dominicana** (`DGII`, `e-CF`, `NCF Serie B`, `TSS`, `INFOTEP`, `Código de Trabajo Ley 16-92`), con arquitectura extensible hacia toda Latinoamérica.

---

## Navegación Rápida

- **[[Inicio-Rapido|Inicio Rápido]]** — Levanta el entorno local en 5 minutos.
- **[[Rangos-NCF-Serie-B-y-eCF|Rangos Manuales NCF Serie B y e-CF]]** — Período de gracia extendido de la DGII, carga manual de rangos, alertas y transición progresiva a `e-CF`.
- **[[Modulos-y-Flujos-RD|Módulos y Flujos Operativos RD]]** — Guía de los 10 módulos del ERP.
- **[[Despliegue-Directo-Sin-Proxy|Despliegue Directo sin Proxy (Pruebas)]]** — Levanta Rubro en QA/staging por HTTP directo sin Caddy, Nginx ni Cloudflare.
- **[[Despliegue-con-Cloudflare-Tunnel|Despliegue con Cloudflare Tunnel]]** — Publica Rubro con HTTPS automático sin abrir puertos (ideal detrás de CGNAT).
- **[[Despliegue-en-Produccion|Despliegue en Producción (VPS / Docker)]]** — Caddy, Nginx + Certbot, migraciones, respaldos y retención legal de 10 años.
- **[[Referencia-API|Referencia API REST]]** — Endpoints `/v1/*`, cabeceras RBAC y ejemplos `curl`.
- **[[SDK-Extensibilidad-LATAM|SDK de Extensibilidad LATAM]]** — Crea nuevos paquetes `packages/locale-<iso2>`.

---

## Estado del Proyecto (`v0.1.0+`)

| Área | Estado |
| :--- | :---: |
| **Fases 0 – 5 (Core ERP RD)** | ✅ Completadas |
| **Rangos Manuales NCF Serie `B` (Gracia DGII)** | ✅ Disponible |
| **Despliegue Docker (Proxy, Cloudflare Tunnel y Sin Proxy)** | ✅ Disponible |
| **Repositorios Drizzle PostgreSQL (51 tablas)** | ✅ Disponible |
| **Autenticación Better Auth + RBAC** | ✅ Disponible |
| **CI en GitHub Actions** | ✅ Verde |

---

## Enlaces Útiles

- Repositorio: https://github.com/gntech-dev/rubro
- Releases: https://github.com/gntech-dev/rubro/releases
- Reportar un problema o mejora: https://github.com/gntech-dev/rubro/issues
