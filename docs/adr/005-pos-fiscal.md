# 005 · Factura y cobro en una transacción

Aceptada el 30 de diciembre de 2026. Complementa [003](003-transactional-pos.md).

## Contexto y alternativas

Emitir desde el navegador después de cobrar deja dos operaciones independientes. Una respuesta perdida puede consumir otra secuencia.

## Decisión y consecuencias

PostgreSQL comprueba primero el reintento, bloquea el rango y guarda la factura con emisor, ticket, inventario y asiento en la misma transacción. Ventas comparte el bloqueo de numeración. El bloqueo no convierte las solicitudes manuales de Ventas en operaciones idempotentes. La firma electrónica y la comunicación externa deben reutilizar la factura confirmada. El número reservado por sí solo no demuestra aceptación.

## Evidencia

[Prueba concurrente y recuperación](../../apps/api/test/pos-postgres.test.ts).
