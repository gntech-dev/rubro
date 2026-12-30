# Relevo de desarrollo

Siguiente tarea: POS-06

`CFG-01` (permisos `ADMIN`, errores visibles y campos fiscales de empresa, migración `0013`), `FIS-01` (factura de consumo `B02`/`E32` predeterminada y validación de secuencias) y `POS-07` (firma XMLDSig y transmisión e-CF sin reservar otra secuencia, sin migración adicional) quedaron integradas en `main`. Este relevo continúa con `POS-06` (registro transaccional y UI de devoluciones/anulaciones) o con el rediseño del menú de navegación según prioridad del usuario. Comprueba `origin/main` antes de crear una rama. La prioridad del usuario prevalece sobre esta propuesta.

## Próximos pasos sugeridos

1. **`POS-06`**: completar el registro transaccional y la UI de devoluciones y anulaciones (ver sección **Continuidad de POS-06** abajo).
2. **Navegación**: reorganizar el menú lateral en **Ventas**, **Inventario**, **Compras**, **Finanzas**, **Fiscal y DGII** y **Configuración**.
3. **Certificación DGII en vivo**: cuando el usuario cuente con certificado `.p12` real y credenciales DGII precert, probar `POST /v1/fiscal/invoices/:id/transmit` contra `testecf`.

## Continuidad de POS-06

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina [pos.ts](../packages/database/src/pos.ts), [pos_receipts](../packages/database/src/schema/accounting.ts), [accounting.service.ts](../apps/api/src/modules/accounting/accounting.service.ts) y [POS](../apps/web/src/app/pos/page.tsx).
3. Usa [returnShare](../packages/core-domain/src/pos-return.ts) con la cantidad ya devuelta obtenida bajo bloqueo del ticket. Actualiza también la vista previa para descontar devoluciones previas. Implementa devoluciones parciales y anulación del saldo con autorización y motivo. Conserva el ticket original. Comprueba que dos solicitudes concurrentes y los reintentos no reviertan dos veces inventario, pagos ni asiento. Prueba cantidades superiores al saldo, descuentos, ITBIS, pagos mixtos y permisos.
4. Trabaja en `feat/pos-06-registro`. Documenta el tratamiento de turnos cerrados y verifica persistencia tras reiniciar la API con PostgreSQL. Prueba la interfaz en escritorio y móvil.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
