# Relevo de desarrollo

Siguiente tarea: FIS-02

PROD-01 listo. Seguir los bloques de [preparación operativa](roadmap.md) en orden. Para cada bloque actualizar estado, backlog, manual, changelog y relevo. No introducir datos de laboratorio en la VM. Revisar por separado los registros previos con el propietario.

OPS-01 parte de #75. Consulta [ADR 006](adr/006-alcance-sesion.md). Para reproducir las altas del [recorrido web](UI-AUDIT.md) usa una base vacía. Las pruebas de PostgreSQL de CI usan usuarios de laboratorio y ejecutan el aislamiento al final. Actualiza la API y la web juntas. OPS-01 no añade migraciones. Desde #55 hasta OPS-01 hacen falta 0013 y 0014. Confirma la versión instalada.

INV-01 (#78) y NOM-02 (#79) sin migración. NOM-01 sí requiere 0015, aplicada en laboratorio. Desde #55 revisar 0013 a 0015 según [despliegue](deployment.md). Ejecutar labor-postgres.test.ts y payroll-postgres.test.ts con autenticación y base desechable. Para FIS-02 revisar fiscal-reports.service.ts y asegurar que la numeración y el documento especial se confirmen juntos. Probar fallo intermedio, dos empresas y 608/609 tras reinicio.

`CFG-01` (migración `0013`), `FIS-01`, `POS-07` (firma XMLDSig y transmisión e-CF), reorganización del menú lateral en 6 grupos ERP (PR #61) y `POS-06` (devoluciones y anulaciones transaccionales en POS con tabla `pos_returns`, migración `0014`, vista previa descontando devoluciones previas, reversa de inventario/pagos/asiento y panel `PosReturnPanel` en `/pos`) quedaron completadas. Comprueba `origin/main` antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Próximos pasos sugeridos

1. **`FIS-02` (P0)** · Documentos especiales, anulaciones y pagos al exterior.
2. **`OPS-03` (P1)** · Terminales por sucursal y selección de membresía.
3. **`QA-02` (P1)**: unificar cálculo y redondeo del POS con las reglas monetarias y de localización.
4. **Certificación DGII en vivo**: cuando el usuario cuente con certificado `.p12` real y credenciales DGII precert, probar `POST /v1/fiscal/invoices/:id/transmit` contra `testecf`.

## Notas de POS-06 (turnos cerrados)

- Si el turno original del ticket está **OPEN**, el efectivo neto devuelto se descuenta de `cash_sales_dop` y `expected_cash_dop` de ese turno.
- Si el turno original está **CLOSED**, **no** se altera el historial de ese turno cerrado; si el supervisor tiene otro turno **OPEN** y se envía `refundSessionId`, el descuento de efectivo se aplica al turno activo.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
