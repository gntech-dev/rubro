# QA-03 · Auditoría del menú del 30 de diciembre de 2026

Base #74. Prueba local con PostgreSQL desechable migrado hasta 0014, API autenticada y web compilada. Se revisaron capturas y se recorrieron los 21 enlaces de 12 rutas en Chromium a 1440 × 940 y 390 × 844. Las 42 vistas pasaron las comprobaciones de destino, contenido, enlace activo y ancho de página. Las tablas anchas tienen desplazamiento interno. Se probó Escape en el menú móvil y la recuperación de una pestaña desconocida en Ventas.
Como comprobación adicional se recorrieron los 21 destinos en 768 × 1024 y 360 × 800 sin desbordamiento de página. Se adaptó el buscador de la prueba para convivir con proveedores sin identificación fiscal.


## Evidencia por pantalla

Las altas y ediciones se ejecutaron en escritorio. El segundo recorrido usó los registros creados. La columna de alcance delimita las acciones verificadas además de navegar.

| Pantalla | Alcance |
| --- | --- |
| Resumen | PDF autenticado, tabla con datos y error simulado de facturación. Corregido desborde móvil de 45 px. |
| Punto de venta | Aviso de caja cerrada y apertura del formulario de turno. Sin cobro en este recorrido. |
| Facturación | Factura B02 ficticia creada por API y descarga con firma de archivo PDF desde la lista. |
| Clientes | Alta sin RNC y confirmación. |
| Productos | Crear, buscar, editar y recargar. Fallo simulado de saldos muestra stock sin confirmar. |
| Existencias y almacenes | Alta de almacén, entrada y registro en Kárdex. |
| Proveedores | Identificación extranjera alfanumérica preservada y consultada por API. |
| Órdenes de compra | Orden preparada por API, búsqueda y aprobación en pantalla. |
| Facturas de proveedores | Factura preparada por API y búsqueda por proveedor. |
| Tesorería | Alta de cuenta, entrada por ACH con fecha y monto como anticipo. |
| Contabilidad | Inicialización del catálogo RD y recarga. |
| Nómina | Alta con cédula de prueba, fecha de ingreso y salario explícitos. |
| Comprobantes y padrón | Filtros B y E y presencia de B02. Sin descarga remota DGII. |
| Reportes DGII | 607, mes 13 rechazado, salida anterior retirada y TXT con período 202611. |
| Empresa | Carga y refresco. Datos de laboratorio. |
| Sucursales | Alta y confirmación. |
| Usuarios y permisos | Lista y refresco en la sesión de prueba. |
| Certificados | Presentación del panel y refresco. Sin certificado ni firma real. |
| Auditoría | Carga y refresco del listado. |
| Mi cuenta | Cierre de sesión, retorno al acceso y retiro del token local. |
| Simuladores | Añadir artículo y limpiar. Corregido desborde móvil de 7931 px. |

Tras reiniciar la API se compararon los recuentos de artículos, clientes, almacenes, Kárdex, proveedores, órdenes, facturas de compra, cuentas de tesorería, pagos, cuentas contables, empleados, sucursales y facturas de venta. Coincidieron los 13 y se conservó la aprobación de la orden.

La repetición tras reiniciar reveló un conflicto al volver a emitir PAG-000001. Se corrigió con numeración transaccional por empresa en PostgreSQL. La [prueba de tesorería](../apps/api/test/payments-postgres.test.ts) verifica dos reinicios, tres números únicos y el saldo 14.1500 al sumar 10.10 y 5.20 y restar 1.15 con los dos últimos movimientos simultáneos. Se requiere actualizar la API junto con la web. No cambia el esquema.

## Ampliación OPS-01

El recorrido ahora crea un cajero asignado a una sucursal desde Usuarios y permisos. Comprueba que el propietario conserva su sesión, el cajero ve POS y no ve la administración de usuarios, el enlace directo no abre el panel y el catálogo queda en lectura. Cada ejecución requiere una base nueva.

## Repetir en laboratorio

Usar una instancia vacía y desechable. La prueba crea usuarios, datos comerciales, movimientos y comprobantes ficticios, y consume secuencias. No usar una conexión a producción ni servicios externos. Seguir [desarrollo](DEVELOPMENT.md) con NEXT_PUBLIC_API_URL=http://127.0.0.1:3001 al compilar, API en 3001, registro local habilitado, web en 3000 y autenticación activa. En un entorno virtual de Python con Chromium disponible se puede indicar CHROMIUM_PATH o instalarlo con Playwright.

```bash
python -m pip install playwright httpx
python -m playwright install chromium
RUBRO_TEST_UI=1 python scripts/audit-pages.py
```

Se espera el mensaje final «OK 42 destinos y cierre de sesión». El 404 de turno activo sin caja abierta es esperado. El script aborta dos consultas deliberadamente al final para probar estados de error. Descartar la base de laboratorio al terminar. Esta prueba es manual y complementa la integración continua.

Pendientes de QA-04 y OPS-01 quedan Safari y Android físicos, roles restringidos y aislamiento entre empresas, edición completa de configuración, gestión de permisos, revisión de auditoría por evento y validación externa de padrón y certificados. QA-01 cubre caja de extremo a extremo. Esta revisión no certifica cumplimiento tributario ni disponibilidad en producción.
