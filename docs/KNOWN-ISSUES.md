# Limitaciones y verificaciones pendientes

PROD-01 no modifica datos históricos. Revisar antes de usar en producción las funciones abiertas FIS-02, TES-01 y PROD-02 del backlog. Los simuladores siguen siendo locales.

Corte del [estado funcional](PROJECT-STATE.md). Las referencias de tarea corresponden al [backlog](BACKLOG.md).

| Área | Evidencia y efecto | Acción |
| --- | --- | --- |
| Nómina | Los datos previos en memoria no se recuperan. Se evitan duplicados por fechas idénticas. Los períodos parcialmente solapados requieren revisión. | Revisar fechas, cuentas y emisor antes de desembolsar. Una línea histórica sin expediente bloquea la consulta que la incluye. |
| Cobertura de interfaz | [QA-03](UI-AUDIT.md) usa Chromium y una sesión de laboratorio. Las altas de órdenes y facturas de compra se preparan por API. | OPS-01, QA-01 y QA-04 cubren permisos, caja y verificaciones pendientes. |
| Padrón RNC | El estado del trabajo vive en la API y se pierde al reiniciar. Los lotes confirmados en PostgreSQL se conservan. | Tras una interrupción, repetir la sincronización y verificar el estado final. |
| Inventario | INV-01 cubre nuevos movimientos vía API. Los traslados previos en memoria y los lotes históricos incompletos requieren conciliación. | Verificar físicamente existencias antes de ajustar. Falta interfaz de traslados. |
| Caja | El flujo de catálogo con identificadores descuenta existencias. El contrato anterior de líneas libres sigue disponible y no produce salidas. | Usar el [contrato de catálogo](api-reference.md) para ventas con inventario. |
| Cobros | La clave de reintento y la solicitud pendiente se conservan en el navegador. Borrar los datos locales puede impedir la recuperación. La caja requiere conexión. | Una pestaña por caja. Conciliar antes de repetir un cobro incierto. POS-09. |
| Facturación | La serie E del POS reserva el número y registra una factura pendiente sin firmar ni enviar. El ticket interno sigue disponible. Tarjeta y transferencia registran pagos confirmados externamente. | POS-07. Separar pruebas de caja de emisión fiscal y de procesamiento bancario. |
| Calidad | El [script web](../apps/web/package.json) delega la comprobación en compilación y tipos. Las pruebas de navegador del PR #41 fueron manuales. | QA-01. Las impresoras físicas siguen pendientes en POS-08. |
| Cálculos | [La interfaz](../apps/web/src/app/pos/page.tsx) y [el servidor](../apps/api/src/modules/accounting/accounting.service.ts) calculan importes por separado. Falta comprobar todos los casos de redondeo. | QA-02. Comparar importes exactos antes de ampliar descuentos. |
| Organización | [OPS-01](adr/006-alcance-sesion.md) cubre empresa, almacenes por sucursal y turno por cajero. Se requiere una sola membresía activa. El código de caja es único por empresa para turnos abiertos. | OPS-03 para selector y terminales físicos. |

No adjuntes datos de clientes ni detalles de seguridad sensibles en este documento público. Sigue [CONTRIBUTING](../CONTRIBUTING.md).
