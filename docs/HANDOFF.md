# Relevo de desarrollo

Siguiente tarea: POS-07

POS-06 en curso. La API calcula una vista previa por línea en tickets nuevos. Falta registrar y autorizar el movimiento efectivo, incluir los pagos y exponerlo en caja. Revisa origin/main y los PR abiertos antes de continuar.

OPS-02 añade [actualización con un comando](deployment.md). Antes de actualizar una VM consulta `./scripts/update.sh --check`.

RNC-01 corrige la espera infinita al cerrar un ZIP. Verifica una nueva importación después de actualizar la API de la VM.

CAT-01 corrige la edición de productos entre puertos distintos. Actualizar la API y verificar el guardado desde la VM.

## Primeros pasos para POS-07

1. La migración 0012 y la asignación de número en caja ya están implementadas. Revisa [POS](../packages/database/src/pos.ts) y [Ventas](../apps/api/src/modules/sales/sales.service.ts).
2. Continúa con firma y envío electrónico a partir de la factura existente, sin reservar otra secuencia. Conserva los datos históricos y revisa descuentos y precios con impuestos incluidos.
3. Prueba aceptación, rechazo y recuperación tras reinicio con certificados sintéticos. No marques un documento pendiente como aceptado.

## Continuidad de POS-06

1. Revisa [AGENTS.md](../AGENTS.md), el [estado](PROJECT-STATE.md), el [backlog](BACKLOG.md) y los [riesgos](KNOWN-ISSUES.md). Ejecuta la preparación de [DEVELOPMENT.md](DEVELOPMENT.md).
2. Examina [pos.ts](../packages/database/src/pos.ts), [pos_receipts](../packages/database/src/schema/accounting.ts), [accounting.service.ts](../apps/api/src/modules/accounting/accounting.service.ts) y [POS](../apps/web/src/app/pos/page.tsx).
3. Usa [returnShare](../packages/core-domain/src/pos-return.ts) con la cantidad ya devuelta obtenida bajo bloqueo del ticket. Actualiza también la vista previa para descontar devoluciones previas. Implementa devoluciones parciales y anulación del saldo con autorización y motivo. Conserva el ticket original. Comprueba que dos solicitudes concurrentes y los reintentos no reviertan dos veces inventario, pagos ni asiento. Prueba cantidades superiores al saldo, descuentos, ITBIS, pagos mixtos y permisos.
4. Trabaja en `feat/pos-06-registro`. Documenta el tratamiento de turnos cerrados y verifica persistencia tras reiniciar la API con PostgreSQL. Prueba la interfaz en escritorio y móvil.
5. Actualiza los documentos afectados, ejecuta `node scripts/check-continuity.mjs` y abre el PR con evidencia.

## Para dejar otro relevo

Sustituye los primeros pasos por el próximo objetivo, sus archivos y la prueba de aceptación. Si interrumpes una tarea, identifica el PR o rama y distingue lo verificado, lo que falló y lo que falta probar. Conserva una sola línea de siguiente tarea. Usa `Siguiente tarea: NINGUNA` únicamente cuando no queden filas abiertas.
