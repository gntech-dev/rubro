# `packages/locale-do` — Motor Normativo de República Dominicana

Implementación oficial de los contratos de `packages/fiscal-engine` para la legislación fiscal y laboral de la **República Dominicana**.

## Capacidades
- **Identificación Tributaria**: Validadores algorítmicos de **RNC** (9 dígitos) y **Cédula** (11 dígitos), además de adaptador para consulta de padrón DGII.
- **DGII e-CF (Ley 32-23)**: Generación XML conforme a los XSD de los 10 tipos (`E31`–`E47`), firma **XMLDSig (RSA-SHA256)**, RFCE (`E32 < RD$250,000`), código QR y cliente HTTP para entornos `precert`, `cert` y `prod`.
- **Formatos DGII**: Generación y pre-validación estructural de **606**, **607** (contingencia/transición), **608** y **609**, más resúmenes **IT-1** e **IR-17**.
- **Nómina y Seguridad Social**: Cálculos versionados de **TSS** (`AFP`, `SFS`, `SRL` con topes en SMN), **INFOTEP**, escala **ISR asalariados**, exportador **SUIR+**, **DGT-3 / DGT-4**, regalía pascual, vacaciones y prestaciones (Ley 16-92).
