# Manual Operativo para PyMEs en República Dominicana — Rubro ERP

Esta guía explica paso a paso cómo operar los módulos de **Rubro ERP** en el día a día de una empresa dominicana, cumpliendo con la **DGII**, la **TSS**, el **INFOTEP** y el **Código de Trabajo (Ley 16-92)**.

---

## Expedientes de personal

Configura el identificador fiscal y la razón social antes de exportar. Comprueba ingresos, cambios y salidas en DGT-4 por fecha efectiva. Revisa banco, cuenta, fechas y novedades antes de aprobar. La aprobación conserva la cuenta de ese momento incluso si editas el expediente después. Si detectas un error detén el desembolso y revisa la corrida. No modifiques las fechas para sortear un aviso de duplicado. Los eventos y corridas previos en memoria requieren conciliación manual.

## Traslados por integración

Indica origen, destino y cantidad por producto. Si las unidades pertenecen a un lote incluye su código. Si falla una línea se revierte todo el traslado. Comprueba ambos almacenes en el Kárdex antes de repetir una solicitud sin respuesta. Los movimientos históricos en memoria requieren conciliación manual.

## Accesos y sucursales

Usa Primer acceso solo para registrar al primer propietario. Después, desde **Configuración → Usuarios y permisos → Agregar usuario**, indica nombre, correo, contraseña inicial y rol. Para Caja y Almacén selecciona una sucursal o Toda la empresa. El alta conserva la sesión administrativa. Comunica las credenciales por un canal privado.

Un usuario limitado a una sucursal consulta los almacenes y existencias de esa sucursal. Los productos y clientes son comunes a la empresa según su rol. Las cajas abiertas usan códigos distintos dentro de la empresa. Los usuarios existentes mantienen sus permisos. Revisa sus roles antes de incorporar personal.

## 1. Configuración Inicial y Rangos Fiscales (Período de Gracia DGII)

Mientras transcurre el período de gracia extendido de la DGII para la implementación obligatoria de **`e-CF`**, Rubro te permite operar en modo **híbrido o tradicional serie `B`**, y migrar progresivamente a **`e-CF` serie `E`** cuando tu empresa esté certificada.

### 1.1 Cargar un rango manual de NCF Serie `B`
Puedes cargar tus rangos autorizados por la DGII de dos formas mediante `POST /v1/fiscal/sequences` (o desde la interfaz web `FiscalSequenceManager`):

- **Por comprobantes completos (`startNcf` / `endNcf`)**:
  - Ejemplo: `startNcf: "B0100000010"`, `endNcf: "B0100000500"`, `expiresAt: "2027-12-31"`.
- **Por números secuenciales (`documentType` + `startNumber` / `endNumber`)**:
  - Ejemplo: `documentType: "B02"`, `startNumber: 1`, `endNumber: 1000`, `expiresAt: "2027-12-31"`.

### 1.2 Continuar un rango que ya empezaste en otro sistema
Si ya usaste hasta el `B0100000012` en facturación manual u otro software:
- Indica `currentNumber: 12`.
- El próximo comprobante emitido por Rubro será automáticamente **`B0100000013`**.

### 1.3 Alertas de agotamiento y edición de rangos
- Configura `alertThreshold` (ej. `20`) para recibir indicador `isLowStock: true` cuando queden pocos comprobantes.
- Rubro **impide automáticamente** registrar rangos solapados del mismo tipo para la misma empresa.
- Puedes ampliar el tope (`endNumber`), extender la fecha de vencimiento (`expiresAt`) o pausar un rango (`isActive: false`) con `PATCH /v1/fiscal/sequences/:id`.

### 1.4 Transición a `e-CF` (Serie `E`)
Cuando obtengas tu certificado digital `.p12`/`.pfx` de una entidad autorizada por **INDOTEL**:
1. Cárgalo cifrado con AES-256-GCM en `POST /v1/fiscal/certificates`.
2. Registra tus secuencias `E31`, `E32`, `E34`, `E41`, `E43` en `POST /v1/fiscal/sequences`.
3. A partir de ese momento, tus facturas electrónicas generarán XML `e-CF`, firma XMLDSig, código de seguridad y QR de validación DGII.

---

## 2. Clientes, Cotizaciones, Facturación y Notas de Crédito

1. **Clientes (`POST /v1/customers`)**: Rubro valida algorítmicamente el **RNC (9 dígitos, Módulo 11)** y la **Cédula (11 dígitos, Luhn)**.
2. **Cotizaciones (`POST /v1/sales/quotes`)**: crea cotizaciones y conviértelas directamente en factura (`POST /v1/sales/quotes/:id/convert-to-invoice`) eligiendo `B01`, `B02`, `E31` o `E32`.
3. **Facturas (`POST /v1/sales/invoices`)**:
   - `B01`, `B14`, `B15` y `E31` **exigen** que el cliente tenga RNC o Cédula válida.
   - Las facturas serie `B` se emiten con `status: "ACCEPTED"`, sin requerir XML/QR `e-CF`, e incluyen automáticamente su fecha de vencimiento en el PDF.
   - Descarga el PDF en `GET /v1/sales/invoices/:id/pdf`.
4. **Notas de Crédito (`POST /v1/sales/invoices/:id/credit-note`)**:
   - Si acreditas una factura serie `B`, Rubro emite automáticamente una **`B04`**.
   - Si acreditas una factura serie `E`, Rubro emite automáticamente una **`E34`**.

---

## 3. Inventarios (Kárdex Inmutable) y Compras

1. Crea tus almacenes por sucursal (`POST /v1/inventory/warehouses`).
2. Define el stock mínimo por producto y almacén para activar alertas de reposición.
3. Registra proveedores formales, informales o del exterior (`POST /v1/suppliers`) con sus porcentajes de retención de ITBIS e ISR por defecto.
4. Ciclo de abastecimiento:
   - **Orden de Compra (`OC`)** → **Aprobación** → **Recepción (parcial o total)** → **Entrada automática al Kárdex** (con soporte de lotes y fechas de vencimiento).
   - **Factura de Proveedor**: Rubro ejecuta **cotejo de 3 vías** (`OC ↔ Recepción ↔ Factura`). Si hay discrepancia de cantidad o precio, la factura queda bloqueada (`MISMATCH_BLOCKED`) antes de pagarse.

---

## 4. Pagos, Tesorería y Conciliación Bancaria

1. Crea tus cuentas bancarias (`DOP` o `USD`) y cajas chicas (`POST /v1/payments/accounts`).
2. Registra cobros y pagos (`POST /v1/payments`) admitiendo abonos parciales, anticipos y aplicación de notas de crédito.
3. Para operaciones en `USD`, Rubro calcula automáticamente la **ganancia o pérdida por diferencial cambiario en `DOP`**.
4. Consulta la **antigüedad de saldos (*aging*)** en 5 tramos (`CURRENT`, `1-30`, `31-60`, `61-90`, `>90`) para CxC y CxP.
5. Importa extractos bancarios **CSV o OFX** en `POST /v1/payments/reconciliation/import` para conciliar 1-a-1 contra tesorería.
6. Genera enlaces de cobro con los adaptadores abiertos **Azul** (Banco Popular) y **CardNET** (`POST /v1/payments/gateways/intent`).

---

## 5. Cierre Mensual DGII (Formas 606, 607, 608, 609, IT-1 e IR-17)

| Fecha Límite Referencial | Obligación DGII | Cómo la genera Rubro |
| :---: | :--- | :--- |
| Día **15** del mes siguiente | **Formato 606** (Compras) | `GET /v1/fiscal/reports/606?companyId=...&period=YYYYMM` |
| Día **15** del mes siguiente | **Formato 607** (Ventas serie `B`) | `GET /v1/fiscal/reports/607?companyId=...&period=YYYYMM` *(excluye `e-CF` automáticamente)* |
| Día **15** del mes siguiente | **Formato 608** (Anulados) | `GET /v1/fiscal/reports/608?companyId=...&period=YYYYMM` |
| Día **15** del mes siguiente | **Formato 609** (Pagos al Exterior) | `GET /v1/fiscal/reports/609?companyId=...&period=YYYYMM` |
| Día **20** del mes siguiente | **IT-1** e **IR-17** | `GET /v1/fiscal/reports/tax-drafts?companyId=...&period=YYYYMM` |

- Emite **`E41`** (compras a proveedores informales con retenciones) y **`E43`** (gastos menores) desde `POST /v1/fiscal/special-ecf`.
- Registra anulaciones desde `POST /v1/fiscal/voids` y pagos al exterior (`27%` ISR Art. 305) desde `POST /v1/fiscal/foreign-payments`.

---

## 6. Empleados y Nómina RD (TSS / INFOTEP / Ley 16-92)

1. Registra cada trabajador (`POST /v1/hr/employees`); Rubro valida su **Cédula JCE** y genera automáticamente el evento de ingreso para **DGT-4**.
2. Cualquier aumento salarial o salida registrada con `PATCH /v1/hr/employees/:id` queda registrada para **DGT-4**.
3. Registra novedades del período (horas extras, bonos, comisiones, préstamos) en `POST /v1/hr/novelties`.
4. Ejecuta la nómina quincenal o mensual (`POST /v1/hr/payroll-runs`):
   - Descuentos empleado: `AFP 2.87%`, `SFS 3.04%` (respetando topes SMN) e **ISR salarial 2026**.
   - Aportes patronales: `AFP 7.10%`, `SFS 7.09%`, `SRL` (`1.10%–1.30%`) e `INFOTEP 1.00%`.
5. Exportables listos para cargar en portales oficiales:
   - Recibo de pago en PDF (`/payslips/:employeeId/pdf`).
   - Dispersión bancaria **ACH CSV** (`/ach`).
   - Archivo **SUIR+ (`AM`/`NM`)** para TSS (`/suir-plus`).
   - Planillas **DGT-3** y **DGT-4** para Ministerio de Trabajo (`/v1/hr/reports/dgt3` y `/dgt4`).
6. Calculadoras integradas **Ley 16-92**: Regalía Pascual (Art. 219), Vacaciones (Art. 177), Bonificación anual (Art. 223 + `0.50%` INFOTEP trabajador) y Prestaciones Laborales (Preaviso Art. 76 + Cesantía Art. 80).

---

## 7. Contabilidad Automática y POS Ligero de Mostrador

1. Inicializa el catálogo estándar PyME RD (17 cuentas) con `POST /v1/accounting/accounts/seed`.
2. Registra asientos manuales o automáticos desde ventas, compras, pagos y nómina; Rubro exige **partida doble exacta** (`Débitos = Créditos`).
3. Consulta **Libro Diario**, **Mayor General**, **Balance de Comprobación** y **Estado de Resultados**.

### Punto de venta en `/pos`

**Buscar cliente en caja**

Pulsa **Buscar por RNC o cédula** e introduce los 9 u 11 dígitos, con o sin guiones. Comprueba la razón social. Si ya existe, pulsa **Seleccionar cliente**. Si solo aparece en el padrón local, un propietario o administrador puede pulsar **Registrar y seleccionar**. El cajero puede consultar el padrón y seleccionar clientes registrados. Revisa el cliente antes de confirmar el cobro. El ticket interno sigue disponible sin numeración fiscal.


**Atender otra venta sin perder el carrito**

1. Con el turno abierto, pulsa **Suspender**, asigna un nombre corto y pulsa **Guardar carrito**. Queda disponible solo para tu usuario. Puedes atender otra venta. No se reserva mercancía ni se registra un ingreso.
2. Con la venta actual vacía, abre **Suspendidos** y pulsa **Reanudar**. Revisa los precios, impuestos y descuentos antes de cobrar. Si falta mercancía, el carrito sigue guardado.
3. Para guardar modificaciones, vuelve a suspender. **Vaciar** conserva la última copia guardada. Al cobrar se elimina esa copia. Para eliminarla sin vender, pulsa **Descartar** en la lista y confirma.

**Abrir y operar la caja**

Para vender, inicia sesión con un rol de caja, administración o propietario. La caja utiliza PostgreSQL. Configura los artículos y las existencias del almacén antes del primer turno. Trabaja en una pestaña por caja.

1. En **Punto de venta**, pulsa **Abrir caja**, escribe el código de la terminal y el fondo inicial. Si ya tienes un turno abierto con ese código, Rubro lo recupera y conserva el fondo original.
2. Elige el almacén antes de agregar productos. Escanea el código en la búsqueda con un lector que envíe Enter o selecciona un artículo. Usa los botones de cantidad para agregar o quitar unidades enteras. El importe incluye el ITBIS que corresponda.
3. Selecciona **Cobrar**. Para efectivo, registra el monto recibido y entrega la devuelta indicada. Para tarjeta o transferencia, confirma primero el pago fuera de Rubro. Se admite un método por venta.
4. Confirma una sola vez. Si la respuesta se pierde, vuelve a la misma cuenta y navegador y usa **Recuperar cobro**. La caja guarda la petición pendiente en el almacenamiento local hasta resolverla. No borres los datos del navegador ni cobres de nuevo mientras haya dudas.
5. En **Tickets** puedes buscar el número de una venta propia e imprimirla otra vez en formato de 58 u 80 mm mediante el navegador. Elige el tamaño de papel correspondiente en el controlador. La reimpresión conserva el número asignado.
6. Termina o vacía el carrito, pulsa **Cerrar caja** y registra el efectivo contado. La diferencia compara el conteo con el fondo inicial más las ventas en efectivo.

Las ventas de productos generan salidas por almacén en el Kárdex. Los servicios no consumen existencias. Si se rechaza una venta por cambios de precio o disponibilidad, actualiza el catálogo y revisa el carrito.

### Sincronización del padrón RNC

En Cumplimiento Fiscal y DGII, pulsa **Refrescar estado** y espera **Última sync OK**. Los contadores por sí solos no confirman el cierre. Si la API se reinició, la pantalla pierde el estado anterior. Los lotes confirmados en PostgreSQL permanecen. Tras actualizar una instalación bloqueada, inicia una sincronización nueva para verificar el proceso completo.

Si puedes crear un artículo pero falla la edición al usar puertos diferentes, verifica que la API esté actualizada y que el proxy permita OPTIONS y PATCH. Vuelve a abrir Productos y comprueba el cambio tras recargar.

### Comprobantes en caja

1. En **Configuración → Empresa**, revisa la razón social y el RNC. Elige **Comprobantes en el POS** y guarda. Verifica la serie antes de operar, ya que la columna de facturación electrónica tiene valor inicial activo.
2. Registra el rango correspondiente en la configuración fiscal. En pruebas utiliza únicamente rangos ficticios y una base aislada.
3. En **Cobrar**, la opción inicial es **Ticket interno sin valor fiscal**. Puedes seleccionar consumo, crédito fiscal, régimen especial o gubernamental. Salvo consumo, elige un cliente con identificación. La selección no cambia los impuestos del artículo.
4. Si falta numeración, corrige la configuración antes de reintentar. Si se perdió la conexión, usa **Recuperar cobro**. Evita volver a facturar la venta en Ventas.

La serie E reserva un número y guarda una factura pendiente. El POS todavía no firma ni envía a la DGII. No uses esa impresión como e-CF válido. El flujo de caja debe validarse en pruebas antes de utilizar rangos reales.

## Uso del menú y verificación de datos

Introduce el precio del artículo y, cuando corresponda, el nombre del banco. En Fiscal indica el rango y vencimiento autorizados. Si cambias de tipo o serie, vuelve a introducir el rango y la autorización. Los ejemplos en gris son orientativos.

En el celular, abre el menú y elige la pantalla. Puedes cerrarlo con Escape. En Mi cuenta, Cerrar sesión devuelve al acceso. Para vender abre la caja aunque el artículo tenga existencias. Si Productos muestra «Stock sin confirmar», actualiza antes de prometer disponibilidad. En Resumen y Facturación usa PDF con la sesión activa.

En Inventario indica cantidad, costo de entrada y motivo. En Nómina indica fecha de ingreso y salario. Para proveedores formales introduce RNC o cédula. Los del exterior admiten identificaciones con letras. En Tesorería el movimiento sin factura queda como anticipo. Revisa la fecha, el sentido, la cuenta, el método y el monto antes de confirmar. En Reportes usa AAAAMM, con mes entre 01 y 12, y verifica el período antes de descargar.
