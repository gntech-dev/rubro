# Relevo de desarrollo

Siguiente tarea: OPS-01

QA-03 completada sobre #74. Consulta la [matriz por pantalla](UI-AUDIT.md) y repite el script de navegador con una base desechable. Para OPS-01 compara el menú, las solicitudes y los rechazos directos por rol y empresa. QA-04 conserva los límites del recorrido. Actualizar web y API juntas. Tesorería incluye numeración persistente y prueba concurrente con reinicios. No se agregan migraciones. Desde #55 hacen falta 0013 y 0014. Verifica la versión real antes del despliegue.

`CFG-01` (migración `0013`), `FIS-01`, `POS-07` (firma XMLDSig y transmisión e-CF), reorganización del menú lateral en 6 grupos ERP (PR #61) y `POS-06` (devoluciones y anulaciones transaccionales en POS con tabla `pos_returns`, migración `0014`, vista previa descontando devoluciones previas, reversa de inventario/pagos/asiento y panel `PosReturnPanel` en `/pos`) quedaron completadas. Comprueba `origin/main` antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Próximos pasos sugeridos

1. **`OPS-01` (P0)**: validar permisos y aislamiento por empresa, sucursal y caja con dos empresas y roles distintos.
2. **`INV-01` (P0)**: persistir transferencias entre almacenes en PostgreSQL de forma atómica.
3. **`QA-02` (P1)**: unificar cálculo y redondeo del POS con las reglas monetarias y de localización.
4. **Certificación DGII en vivo**: cuando el usuario cuente con certificado `.p12` real y credenciales DGII precert, probar `POST /v1/fiscal/invoices/:id/transmit` contra `testecf`.

## Notas de POS-06 (turnos cerrados)

- Si el turno original del ticket está **OPEN**, el efectivo neto devuelto se descuenta de `cash_sales_dop` y `expected_cash_dop` de ese turno.
- Si el turno original está **CLOSED**, **no** se altera el historial de ese turno cerrado; si el supervisor tiene otro turno **OPEN** y se envía `refundSessionId`, el descuento de efectivo se aplica al turno activo.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
