# ADR-002: Aislamiento de Localización Fiscal y Laboral por País

- **Estado:** Aceptado
- **Fecha:** 2026-12-16
- **Contexto:** Aunque el enfoque inicial de Rubro es 100% República Dominicana (DGII, Ley 32-23 e-CF, Formatos 606–609, TSS/SUIR+, Código de Trabajo Ley 16-92), el diseño del ERP debe permitir extender el sistema a otros países de Latinoamérica en el futuro sin contaminar ni reescribir el núcleo comercial (clientes, inventario, órdenes de compra, pagos).

---

## Decisión

Se separa estrictamente la lógica de localización nacional en dos paquetes dedicados dentro del monorepo:

1. **`packages/fiscal-engine`**:
   - Define únicamente interfaces, contratos TypeScript y puertos agnósticos por país:
     - `TaxIdValidator` (validación y normalización de identificador tributario / personal).
     - `TaxCalculator` (cálculo de impuestos, percepciones y retenciones por línea y documento).
     - `ElectronicInvoicingProvider` (construcción, firma digital, envío, consulta de estado y representación impresa).
     - `StatutoryReportGenerator` (reportes fiscales periódicos como 606/607/608/609).
     - `PayrollComplianceEngine` (cálculo de seguridad social, retención salarial, prestaciones y archivos de planilla).

2. **`packages/locale-do`**:
   - Implementa todos los contratos de `packages/fiscal-engine` específicamente para **República Dominicana (`DO`)**:
     - Validadores de RNC (9 dígitos) y Cédula (11 dígitos).
     - Reglas de ITBIS (`18%`, `16%`, `0%`, exento) y retenciones DGII.
     - Generador y firmador XMLDSig de los 10 tipos de `e-CF` (`E31`–`E47`) + adaptador HTTP hacia los endpoints DGII (`precert`, `cert`, `prod`).
     - Exportadores de Formatos `606`, `607`, `608`, `609`.
     - Motor de cálculo de nómina TSS (AFP, SFS, SRL, INFOTEP), escala ISR vigente y archivos `SUIR+` / `DGT-3` / `DGT-4`.

---

## Alternativas Evaluadas

1. **Integrar las reglas de RD directamente dentro de `apps/api` (`sales`, `purchasing`, `hr-payroll`):**
   - *Descartado:* Acoplaría las tablas de facturación y nómina directamente a campos rígidos de DGII/TSS, dificultando pruebas unitarias puras e impidiendo habilitar otro régimen fiscal en el futuro.

---

## Consecuencias

### Positivas
- **Pruebas unitarias rápidas y determinísticas:** `packages/locale-do` es código puro sin dependencias de base de datos ni framework web; sus cálculos legales pueden probarse con cientos de casos en milisegundos.
- **Claridad para contadores y auditores:** Quien desee auditar una fórmula de ISR, TSS o XML e-CF tiene un único paquete bien documentado que revisar.
- **Extensibilidad limpia:** Agregar soporte para otro país (por ejemplo `packages/locale-co` o `packages/locale-mx`) requerirá implementar los contratos de `packages/fiscal-engine` sin alterar `packages/core-domain`.
