# `packages/core-domain` — Núcleo de Dominio Agnóstico

Contiene las entidades de negocio puras, objetos de valor y reglas de cálculo independientes del país y del framework web o base de datos.

## Responsabilidades
- Entidades y lógica de cálculo monetario exacto mediante `Decimal.js` (precios, descuentos, subtotales, abonos y saldos).
- Reglas de valuación de inventario (Costo Promedio Ponderado y FIFO) y consistencia de movimientos de Kárdex.
- Máquinas de estado de documentos comerciales (cotización → pedido → conduce → factura; requisición → orden de compra → recepción → factura).
