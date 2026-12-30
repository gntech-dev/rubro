# ADR-003 · Cobro de catálogo y recuperación de caja

Aceptada. Documentada el 30 de diciembre de 2026 a partir de los PR [#40](https://github.com/gntech-dev/rubro/pull/40) y [#41](https://github.com/gntech-dev/rubro/pull/41).

## Contexto

Una caída de la API puede interrumpir un turno. Una respuesta perdida después de confirmar una venta puede llevar al cajero a repetir el cobro. Guardar existencias, ticket y asiento por separado permitiría que los saldos divergieran.

## Decisión

El [repositorio POS](../../packages/database/src/pos.ts) agrupa las escrituras del cobro de catálogo en una transacción PostgreSQL. Serializa la numeración por empresa, verifica el turno y consulta la clave de reintento antes de descontar existencias. La misma clave con la misma venta devuelve el ticket previo. Reutilizarla con otros datos produce un conflicto.

La [migración 0006](../../packages/database/drizzle/0006_pos_sessions.sql) limita la apertura simultánea por empresa y código de caja y vincula el turno al operador. La [interfaz](../../apps/web/src/app/pos/page.tsx) conserva la petición pendiente para recuperarla tras perder una respuesta.

## Alternativas y consecuencias

Guardar el turno solo en memoria pierde el estado al reiniciar. Reintentar con una clave distinta puede duplicar la venta. La serialización por empresa favorece la consistencia y puede limitar la concurrencia. Medirla antes de modificar los bloqueos. La cola fuera de línea, la emisión fiscal y el cobro bancario externo quedan fuera de esta decisión.

Mantén la [prueba de integración](../../apps/api/test/pos-postgres.test.ts) y verifica reintentos, stock, asientos y arqueo después de cada cambio en este flujo.
