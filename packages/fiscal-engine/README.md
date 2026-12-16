# `packages/fiscal-engine` — Contratos de Localización Fiscal y Laboral

Define las interfaces TypeScript agnósticas del país que permiten desacoplar el núcleo ERP de las reglas legales nacionales (ver [ADR-002](../../docs/adr/002-country-localization-isolation.md)).

## Interfaces Principales
- `TaxIdValidator`: Validación y normalización de identificación tributaria y personal.
- `TaxCalculator`: Cálculo de impuestos indirectos, exenciones y retenciones por documento.
- `ElectronicInvoicingProvider`: Generación XML, firma digital, envío, consulta de estado y Representación Impresa.
- `StatutoryReportGenerator`: Exportación de libros y anexos oficiales periódicos.
- `PayrollComplianceEngine`: Reglas de seguridad social, retención salarial, prestaciones y planillas gubernamentales.
