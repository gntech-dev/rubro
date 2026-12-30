# Cumplimiento Normativo — República Dominicana (`packages/locale-do`)

Este documento detalla los requisitos fiscales, tributarios y laborales de República Dominicana verificados al **2026** que Rubro modela de forma nativa.

> **Principio rector:** Ninguna tasa, tope ni tramo impositivo se fija en código duro; todo reside en catálogos versionados por fecha de vigencia (`effective_from`, `effective_to`).

---

## 1. Facturación Electrónica — Ley núm. 32-23 (DGII)

La Ley núm. 32-23 establece la obligatoriedad de emitir **Comprobantes Fiscales Electrónicos (e-CF)** para todos los contribuyentes (incluyendo micro, pequeñas y medianas empresas bajo el calendario escalonado de la DGII, Aviso 06-26 y prórrogas aplicables).

### Estructura del e-NCF
- Longitud fija de **13 caracteres**: letra `E` + **2 dígitos** (tipo) + **10 dígitos** secuenciales.
- Ejemplo: `E310000000001`.

### Los 10 Tipos de e-CF Soportados

| Código | Nombre Oficial | Uso Principal en Rubro |
| :--- | :--- | :--- |
| `E31` | Factura de Crédito Fiscal Electrónica | Ventas B2B a contribuyentes con RNC que deducen gastos y acreditan ITBIS. |
| `E32` | Factura de Consumo Electrónica | Ventas al consumidor final (soporte de Resumen RFCE cuando el monto es `< RD$250,000`). |
| `E33` | Nota de Débito Electrónica | Cargos adicionales o intereses posteriores a la emisión de una factura. |
| `E34` | Nota de Crédito Electrónica | Devoluciones, anulaciones parciales/totales o descuentos posteriores (`ITBIS` reversible dentro de 30 días según Código Tributario). |
| `E41` | Comprobante Electrónico de Compras | Compras de bienes o servicios a proveedores **no registrados** (informales) con retenciones aplicables. |
| `E43` | Comprobante Electrónico para Gastos Menores | Gastos operativos menores sin comprobante fiscal (ej. peajes, dietas, parqueos) sujetos a control interno. |
| `E44` | Comprobante Electrónico para Regímenes Especiales | Ventas a zonas francas, embajadas u organismos exentos de ITBIS/ISC por ley especial. |
| `E45` | Comprobante Electrónico Gubernamental | Ventas de bienes y servicios a instituciones del Estado dominicano. |
| `E46` | Comprobante Electrónico para Exportaciones | Exportación de bienes y servicios fuera del territorio nacional (tasa `0%`). |
| `E47` | Comprobante Electrónico para Pagos al Exterior | Remesas o pagos por servicios prestados desde el extranjero (retención 27% ISR). |

### Firma, Representación Impresa y Conservación
- **Firma Digital**: XMLDSig (`RSA-SHA256`) mediante certificado digital emitido por entidad de certificación autorizada por el **INDOTEL** (custodiado cifrado por empresa con AES-256-GCM).
- **Representación Impresa (RI)**: PDF / tirilla térmica con código QR apuntando a la URL de validación DGII, **Código de Seguridad** (6 caracteres del hash de firma) y fecha/hora de firma digital.
- **Conservación Legal (Art. 13 Ley 32-23 + Ley 11-92)**: Almacenamiento obligatorio de todos los XML emitidos y recibidos por un mínimo de **10 años** en almacenamiento S3 inmutable.
- **Contingencia, Transición y Gracia Extendida e-CF (DGII)**: Mientras transcurre la prórroga/período de gracia otorgado por la DGII para la implementación obligatoria de `e-CF`, Rubro permite el **ingreso manual de rangos de NCF serie `B`** (`B01`, `B02`, `B03`, `B04`, `B11`, `B13`, `B14`, `B15`, `B16`, `B17`) tanto por número inicial/final como por NCF completo (`B0100000001`–`B0100000500`), con soporte de último comprobante usado (`currentNumber`), validación anti-solapamiento, fecha de vencimiento, alertas de agotamiento, emisión de facturas/notas de crédito `B04` en PDF e inclusión automática en el **Formato 607**.

---

## 2. Impuestos, Retenciones y Formatos de Envío — Ley núm. 11-92 (Código Tributario)

### ITBIS y Tasas
- **General**: `18%`
- **Reducido**: `16%` (productos lácteos, café, aceites comestibles, cacao, azúcar, etc. según Art. 343)
- **Exportaciones**: `0%`
- **Exento**: Bienes y servicios exentos por ley (medicamentos, agropecuarios primarios, educativos, etc.)

### Retenciones de ITBIS e ISR (Terceros)
- **Retención ITBIS**:
  - `30%` del ITBIS facturado (servicios profesionales prestados por personas jurídicas en los casos que aplique norma).
  - `75%` del ITBIS facturado (proveedores informales / normas específicas de bienes).
  - `100%` del ITBIS facturado (servicios prestados por personas físicas, seguridad, alquileres no exentos, etc.).
- **Retención ISR (Declaración IR-17)**:
  - `2%`: Servicios técnicos / mano de obra prestados por personas físicas (Norma 07-07 / contratistas).
  - `10%`: Honorarios profesionales y servicios independientes de personas físicas (Art. 309).
  - `27%`: Pagos al exterior (`E47`, Art. 305).

### Formatos de Envío de Datos (TXT / Pre-Validador DGII)
- **Formato 606**: Compras de bienes y servicios (generado automáticamente desde facturas de proveedores, compras `E41` y gastos `E43`, clasificando ITBIS facturado, llevado al costo, adelantado y retenciones).
- **Formato 607**: Ventas de bienes y servicios (necesario únicamente para ventas emitidas bajo serie `B` en contingencia/transición; los emisores de `e-CF` quedan eximidos de reportar en el 607 las ventas ya remitidas en línea como `e-CF`).
- **Formato 608**: Comprobantes fiscales anulados (incluye motivo oficial de anulación DGII).
- **Formato 609**: Pagos al exterior (vinculado a comprobantes `E47` y cálculo de retención 27%).
- **Borradores Fiscales**: Hojas resumen mensuales listas para cotejar los formularios **IT-1** (ITBIS) e **IR-17** (Retenciones y Retribuciones Complementarias).

### Validación de Identificación Fiscal y Padrón DGII
- **RNC (9 dígitos — DGII Módulo 11)**: Se multiplican los primeros 8 dígitos por los pesos `[7, 9, 8, 6, 5, 4, 3, 2]`, se calcula `resto = suma % 11` (si `0` → `2`; si `1` → `1`; en otro caso → `11 - resto`) y se verifica contra el 9.º dígito.
- **Cédula de Identidad y Electoral (11 dígitos — JCE Luhn Módulo 10)**: Se multiplican los primeros 10 dígitos por pesos alternos `[1, 2, 1, 2, 1, 2, 1, 2, 1, 2]` (restando `9` si el producto supera `9`) y se valida `(10 - (suma % 10)) % 10` contra el 11.º dígito.
- **Padrón local DGII (`dgii_taxpayers`)**: Caché PostgreSQL sincronizable con el archivo diario de la DGII en formato `TXT` (`|`, `DGII_RNC.TXT`) o `CSV` (`RNC_CONTRIBUYENTES.csv`).
  - `GET /v1/fiscal/rnc/:rnc`: consulta exacta por RNC/Cédula (`ACTIVO`, `SUSPENDIDO`, `DADO DE BAJA`, régimen y actividad económica).
  - `GET /v1/fiscal/rnc?q=...`: búsqueda por razón social.
  - `GET /v1/fiscal/rnc/stats`: total de contribuyentes cargados y modo (`postgresql` / `in-memory`).
  - `POST /v1/fiscal/rnc/import`: carga/actualización por lotes en JSON (`{ "content": "...", "format": "TXT_PIPE" | "CSV" }`, permiso `fiscal:configure`). *(Disponible desde el panel **Padrón DGII (RNC)** en la Web y vía API; en **Clientes** el botón **Buscar DGII** autocompleta los datos.)*

---

## 3. Seguridad Social — Ley núm. 87-01 (TSS / SUIR+) e INFOTEP (Ley 116-80)

### Tasas de Cotización Vigentes (Régimen Contributivo)

| Concepto | Aporte Trabajador | Aporte Empleador | Total | Base Legal |
| :--- | :---: | :---: | :---: | :--- |
| **AFP** (Pensiones) | `2.87%` | `7.10%` | `9.97%` | Ley 87-01 |
| **SFS / ARS** (Salud) | `3.04%` | `7.09%` | `10.13%` | Ley 87-01 |
| **SRL / IDOPPRIL** (Riesgos Laborales) | `0.00%` | `1.10%` – `1.30%`* | `1.10%` – `1.30%` | Ley 87-01 |
| **INFOTEP** (Capacitación) | `0.00%`** | `1.00%` | `1.00%` | Ley 116-80 |

*\* El porcentaje de SRL depende de la clasificación de riesgo asignada a la empresa por IDOPPRIL (base fija `1.10%` + variable `0.00%`–`0.20%`).*
*\*\* Sobre bonificaciones extraordinarias pagadas a empleados aplica retención del `0.50%` al trabajador para INFOTEP según Ley 116-80.*

### Topes de Cotización en Salarios Mínimos Nacionales (SMN)
- **Salario Mínimo Nacional (SMN) Cotizable TSS (Resolución 01-2025)**:
  - Del `2025-04-01` al `2026-01-31`: `RD$21,674.80` mensuales.
  - A partir del `2026-02-01`: **`RD$23,223.00`** mensuales.
- **Riesgos Laborales (SRL)**: Tope de **4 SMN** (`RD$92,892.00` desde feb. 2026).
- **Seguro Familiar de Salud (SFS)**: Tope de **10 SMN** (`RD$232,230.00` desde feb. 2026).
- **Pensiones (AFP)**: Tope de **20 SMN** (`RD$464,460.00` desde feb. 2026).
- El valor vigente del **SMN para fines de TSS** se almacena en la tabla versionada `payroll_parameters` para actualizarlo sin modificar código.

### Exportación TSS (SUIR+)
- Generación de archivo de autodeterminación mensual / novedades (`AM`, `NM`) en formato delimitado compatible con el portal **SUIR+** de la TSS.

---

## 4. Impuesto Sobre la Renta de Asalariados — Escala DGII 2026

El ISR salarial se calcula **después de deducir los aportes del trabajador a la TSS (AFP + SFS)** sobre el salario ordinario cotizable:

| Rango de Renta Neta Imponible Anual | Tasa Aplicable |
| :--- | :--- |
| Hasta `RD$416,220.01` | **Exento** |
| Desde `RD$416,220.01` hasta `RD$624,329.01` | `15%` del excedente de `RD$416,220.01` |
| Desde `RD$624,329.01` hasta `RD$867,123.00` | `RD$31,216.00` más el `20%` del excedente de `RD$624,329.01` |
| Desde `RD$867,123.01` en adelante | `RD$79,776.00` más el `25%` del excedente de `RD$867,123.01` |

- Rubro anualiza o proyecta los ingresos quincenales/mensuales, registra retenciones acumuladas por agente de retención único o múltiple, y genera el detalle mensual para **IR-3 / TSS**.

---

## 5. Código de Trabajo — Ley núm. 16-92

El módulo `hr-payroll` incorpora calculadoras y registros auditables para:
- **Regalía Pascual (Salario de Navidad, Art. 219)**: Doceava parte (`1/12`) del salario ordinario devengado en el año calendario, exenta de ISR hasta un tope de **5 SMN** y no sujeta a descuentos TSS.
- **Vacaciones (Art. 177)**: `14` días laborables tras 1 a 5 años de servicio; `18` días tras más de 5 años.
- **Participación en Beneficios / Bonificación (Art. 223)**: Distribución del `10%` de las utilidades netas anuales con tope de `45` días (< 3 años) o `60` días (>= 3 años).
- **Liquidación / Prestaciones Laborales**:
  - **Preaviso (Art. 76)**: `7`, `14` o `28` días según antigüedad.
  - **Auxilio de Cesantía (Art. 80)**: `6`, `13`, `21` o `23` días por año de servicio según antigüedad y salario diario promedio (factor `23.83` mensual / `11.91` quincenal).
- **Reportes del Ministerio de Trabajo (SIRLA)**: Estructuras exportables para **DGT-3** (Planilla de Personal Fijo) y **DGT-4** (Cambios en el Personal).

---

## 6. Convenciones Regionales Base
- **Zona horaria por defecto**: `America/Santo_Domingo` (`UTC-4`, sin horario de verano).
- **Moneda funcional por defecto**: `DOP` (`RD$`), con soporte multi-moneda (`USD`) y registro histórico de tasa de cambio por documento y fecha.
- **Idioma y formato**: `es-DO`.
