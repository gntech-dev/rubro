# Backlog de Rubro

Orden propuesto para continuar el desarrollo. La prioridad P0 señala un requisito antes de producción. Las tareas P1 y P2 pueden desarrollarse en el laboratorio. Los IDs se conservan al cerrar una tarea. Los estados admitidos son Pendiente, En curso, Bloqueada y Hecha.

| ID | Prioridad | Estado | Alcance y criterio de aceptación |
| --- | --- | --- | --- |
| QA-03 | P1 | Hecha | [Auditoría de las 21 vistas](UI-AUDIT.md), navegación adaptable y pruebas de operaciones con datos de laboratorio. |
| QA-04 | P1 | Pendiente | Ampliar QA-03 a Safari y Android físicos, configuración, usuarios, bitácora por evento, padrón y certificados en pruebas. |
| POS-01 | P1 | Hecha | Fotos y categorías comerciales. Crear y editar artículos, conservar los antiguos, filtrar por categoría y mostrar alternativa sin imagen. Verificar tras reinicio, en móvil y escritorio. |
| POS-02 | P1 | Hecha | Seleccionar cliente o consumidor final. Reutilizar el catálogo de clientes y respetar permisos de alta. Recuperar el vínculo al reimprimir sin duplicar clientes. |
| POS-03 | P1 | Hecha | Descuentos autorizados. Registrar responsable, importe y motivo. Probar límites, autorización denegada y redondeo por línea. |
| POS-04 | P1 | Hecha | Pagos mixtos. Comprobar suma, devuelta y arqueo por método. Un reintento conserva el mismo asiento y ticket. |
| POS-05 | P1 | Hecha | Suspender y recuperar carritos por cajero. Revalidar existencias y precios al reanudar. Suspender no registra un ingreso. |
| POS-06 | P1 | Hecha | Devoluciones y anulaciones con autorización (`OWNER`/`ADMIN`), motivo obligatorio, idempotencia, bloqueos transaccionales, reversa de inventario (`RETURN_IN`) y asiento contable, preservando el ticket original y turnos cerrados. Vista previa y registro desde `/pos`. Migración `0014`. |
| POS-10 | P1 | Hecha | Buscar por RNC o cédula desde caja, reutilizar clientes y consultar el padrón local antes del alta. |
| POS-07 | P1 | Hecha | Emitir NCF o e-CF según la configuración de la empresa en POS. Vincular venta y comprobante, evitar dobles secuencias, firma XMLDSig y transmisión DGII (`POST /v1/fiscal/invoices/:id/transmit`) probando aceptación, rechazo, estado pendiente y recuperación. Certificación en vivo con DGII queda para despliegue con certificado real. |
| POS-08 | P2 | Pendiente | Validar impresoras y lectores físicos. Documentar modelos, anchos, acentos, corte de papel y reimpresión. |
| POS-09 | P2 | Pendiente | Operación sin conexión. Sincronizar dos terminales sin duplicar cobros ni asientos y resolver conflictos de inventario. |
| RNC-01 | P1 | Hecha | Finalizar la sincronización ZIP aunque el descompresor termine durante la última escritura. |
| CAT-01 | P1 | Hecha | Permitir PATCH en la comprobación CORS del catálogo. |
| CFG-01 | P0 | Hecha | Corregir permisos de configuración de empresa (`ADMIN` incluido con `company:manage`), mostrar errores de carga en `/configuracion`, añadir dirección fiscal, teléfono, correo, logotipo seguro, validación contra padrón DGII y tabla de comprobantes predeterminados. |
| FIS-01 | P0 | Hecha | Factura de consumo (`B02`/`E32`) predeterminada en `/pos` y `/ventas`, cambio automático según clasificación del cliente (`B01/E31`, `B14/E44`, `B15/E45`), advertencia por secuencias bajas, bloqueo sin secuencias válidas y ticket interno identificado como modo pruebas. |
| OPS-01 | P0 | Hecha | [Verificación con dos empresas y tres sucursales](adr/006-alcance-sesion.md), permisos de escritura, turnos por cajero, suspensión y alta administrativa. |
| OPS-03 | P1 | Pendiente | Asociar terminales físicos a sucursales y verificar reasignaciones históricas. Incluir selector seguro para varias membresías. |
| OPS-02 | P1 | Hecha | Actualización manual con un comando, respaldo, migraciones y comprobación de servicios. |
| PROD-01 | P0 | Hecha | Eliminar precio, banco y autorización de ejemplo de las altas reales. |
| INV-01 | P0 | Hecha | API de traslados y ajustes con PostgreSQL. Pruebas de concurrencia, reversión y reinicio. |
| NOM-02 | P0 | Hecha | Expediente y eventos laborales en PostgreSQL. Emisor de sesión y validación de cuentas ACH. |
| NOM-01 | P0 | Pendiente | Persistir novedades y corridas con recibos y exportaciones tras reinicio. Conservar datos del empleado al aprobar. |
| FIS-02 | P0 | Pendiente | Persistir documentos especiales y secuencia juntos, usar emisor real y recuperar anulaciones y pagos al exterior en 608 y 609. |
| TES-01 | P0 | Pendiente | Persistir conciliación e intenciones de pago y reconstruir saldos pendientes sin cachés. |
| PROD-02 | P1 | Pendiente | Recuperar estado del padrón, revisar almacenamiento temporal y aislar simuladores en producción. Repetir pruebas de reinicio. |
| QA-01 | P1 | Pendiente | Automatizar el recorrido de navegador de caja, reimpresión, corte de red tras confirmar y cierre. Incluir una vista móvil en CI. |
| QA-02 | P1 | Pendiente | Unificar cálculo y redondeo del POS con las reglas monetarias y de localización. Probar frontera de centavos, precios con y sin ITBIS y coincidencia entre pantalla, ticket y asiento. |

Consulta [HANDOFF.md](HANDOFF.md) para saber por dónde empezar y [KNOWN-ISSUES.md](KNOWN-ISSUES.md) para conocer las limitaciones. Al completar una fila, enlaza la evidencia disponible en el estado del proyecto.
