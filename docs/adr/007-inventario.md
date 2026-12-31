# 007 · Traslados y ajustes atómicos

Se acepta un bloqueo por empresa para serializar ajustes y traslados en PostgreSQL, incluso cuando falta el saldo de destino. Esto limita la concurrencia entre almacenes de la misma empresa. Se bloquean también saldos y lotes afectados. El costo promedio de origen valora la salida y la entrada. El número se calcula dentro de la operación. Cabecera, líneas, ambos movimientos, lotes y auditoría del traslado se confirman juntos. Ante un error se revierte todo.

El modo en memoria queda para desarrollo. La operación carece de clave de idempotencia. Verificar el Kárdex antes de reintentar.
