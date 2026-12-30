# 004 · Conservar el carrito hasta el cobro

Aceptada el 30 de diciembre de 2026. Complementa [003](003-transactional-pos.md).

## Contexto y alternativas

El almacenamiento local limita la recuperación al navegador original. Borrar al reanudar perdería el pedido si se recarga la página antes del cobro.

## Decisión

Guardar una copia por pedido en PostgreSQL, vinculada a empresa y cajero. Reanudar solo consulta y revalida. Volver a suspender sustituye la copia con un identificador nuevo. El cobro bloquea y consume esa revisión dentro de la transacción, después de buscar reintentos.

## Consecuencias y evidencia

Los cambios locales requieren una nueva suspensión para persistir. Un carrito puede sobrevivir al turno y permanecer hasta el descarte o cobro. No reserva stock ni genera asientos. La [prueba PostgreSQL](../../apps/api/test/pos-postgres.test.ts) cubre reinicio, aislamiento, conflictos y cobro.
