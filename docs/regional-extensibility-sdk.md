# Guía Detallada de Extensibilidad Regional (SDK LATAM) — `packages/locale-<iso2>`

Rubro separa el núcleo ERP (`@rubro/core-domain`, `@rubro/database`, `apps/*`) de las leyes fiscales, tributarias y laborales de cada país mediante los contratos definidos en [`@rubro/fiscal-engine`](../packages/fiscal-engine/src/contracts.ts).

República Dominicana (`packages/locale-do`) es la implementación de referencia. Esta guía te lleva paso a paso para crear un nuevo paquete regional (por ejemplo, `locale-co` para Colombia, `locale-pa` para Panamá, `locale-mx` para México o `locale-cr` para Costa Rica).

---

## 1. Arquitectura de Paquetes

```mermaid
flowchart TD
  FE["@rubro/fiscal-engine\n(Contratos agnósticos)"]
  CD["@rubro/core-domain\n(Money, Kárdex, Pagos, Partida Doble)"]
  DO["@rubro/locale-do\n(DGII, e-CF/NCF, TSS, Ley 16-92)"]
  XX["@rubro/locale-<iso2>\n(Nuevo país LATAM)"]
  API["apps/api (NestJS)"]
  WEB["apps/web (Next.js Cliente)"]
  WRK["apps/worker (BullMQ)"]

  FE --> DO
  FE --> XX
  CD --> DO
  CD --> XX
  DO --> API
  DO --> WEB
  DO --> WRK
```

---

## 2. Estructura de Directorios del Nuevo Paquete

```text
packages/locale-<iso2>/
├── package.json            # Exports duales: "." (isomórfico) y "./server" (Node crypto)
├── tsconfig.json
├── tsup.config.ts
├── src/
│   ├── index.ts            # Solo código isomórfico (PROHIBIDO importar node:*)
│   ├── server.ts           # Criptografía, cifrado AES-256-GCM y firma digital XML/XAdES
│   ├── parameters.ts       # Tasas, SMN y tramos ISR versionados por vigencia
│   ├── tax-id.ts           # Implementa TaxIdValidator (NIT, RUC, RFC, RUT, Cédula)
│   ├── fiscal-sequence.ts  # Implementa FiscalSequenceValidator
│   ├── tax-calculator.ts   # Implementa TaxCalculator (IVA/ITBIS/IGV, retenciones)
│   ├── payroll.ts          # Implementa PayrollComplianceEngine
│   └── reports.ts          # Formatos electrónicos y declaraciones locales
└── test/
    └── *.test.ts           # Pruebas unitarias Vitest con casos oficiales
```

---

## 3. Regla de Oro: Separación Cliente vs. Servidor

- **`src/index.ts`** es importado por componentes cliente de `apps/web` (Next.js). **Nunca** debe importar módulos `node:*` (`node:crypto`, `node:fs`, `node:path`).
- **`src/server.ts`** concentra exclusivamente utilidades de servidor (descifrado de certificados, XMLDSig/XAdES, comunicación TLS mutua) y se publica bajo el subpath `@rubro/locale-<iso2>/server`.
- Verifica siempre esta regla ejecutando:
  ```bash
  pnpm --filter @rubro/web build
  ```

---

## 4. Configuración Base (`package.json` y `tsup.config.ts`)

### `package.json`
```json
{
  "name": "@rubro/locale-pa",
  "version": "0.1.0",
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    },
    "./server": {
      "types": "./dist/server.d.ts",
      "import": "./dist/server.js",
      "require": "./dist/server.cjs"
    }
  },
  "scripts": {
    "build": "tsup",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@rubro/core-domain": "workspace:*",
    "@rubro/fiscal-engine": "workspace:*",
    "decimal.js": "^10.5.0"
  }
}
```

### `tsup.config.ts`
```ts
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/server.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  target: 'es2023',
});
```

---

## 5. Implementación de los Contratos Obligatorios

### A. Parámetros versionados por fecha (`parameters.ts`)
Nunca fijes tasas ni salarios mínimos en código duro sin rango de vigencia:
```ts
export interface EffectiveDatedRecord {
  effectiveFrom: string; // 'YYYY-MM-DD'
  effectiveTo: string | null;
}

export const PA_ITBMS_RATES = [
  {
    effectiveFrom: '2010-07-01',
    effectiveTo: null,
    standardPercent: '7.00',
    reducedPercent: '0.00',
    zeroPercent: '0.00',
    exemptPercent: '0.00',
  },
] as const;
```

### B. Validador de Identificación Fiscal (`tax-id.ts`)
Implementa `TaxIdValidator` de `@rubro/fiscal-engine`:
```ts
import type { TaxIdValidationResult, TaxIdValidator } from '@rubro/fiscal-engine';

export class PanamaTaxIdValidator implements TaxIdValidator {
  readonly countryCode = 'PA' as const;

  validate(raw: string): TaxIdValidationResult {
    const normalized = raw.replace(/\s+/g, '').toUpperCase();
    // Implementa el algoritmo oficial del país (ej. RUC/DV, NIT, RFC, etc.)
    return {
      valid: normalized.length >= 6,
      kind: 'RUC',
      normalized,
      formatted: normalized,
    };
  }
}
```

### C. Calculadora de Impuestos (`tax-calculator.ts`)
Implementa `TaxCalculator` usando siempre `Money` (`@rubro/core-domain`) y `Decimal.js` para exactitud monetaria (`ROUND_HALF_UP`):
- Debe soportar categorías `STANDARD`, `REDUCED`, `ZERO` y `EXEMPT`.
- Debe soportar `priceIncludesTax: true | false`.
- Debe calcular retenciones aplicables a terceros según norma local.

### D. Motor de Nómina (`payroll.ts`)
Implementa `PayrollComplianceEngine`:
- `calculatePayroll(input)`: descuentos empleado, aportes patronales, impuesto sobre la renta salarial y neto a pagar.
- `calculateTermination(input)`: liquidación laboral según el código de trabajo local.

---

## 6. Checklist para Contribuir un Nuevo País

- [ ] Documentar el marco legal oficial vigente y la fecha de verificación en `docs/<country>-compliance.md`.
- [ ] Exportar `.` (isomórfico) y `./server` (Node crypto) en `package.json`.
- [ ] Registrar todos los parámetros legales en tablas versionadas (`effectiveFrom`, `effectiveTo`).
- [ ] Incluir pruebas unitarias Vitest para:
  - Identificaciones fiscales válidas, inválidas y casos borde (dígitos verificadores `0`/`1`, todos ceros).
  - Impuestos con y sin impuesto incluido + retenciones.
  - Nómina respetando topes cotizables y tramos de ISR.
  - Liquidación laboral por distintos tramos de antigüedad.
- [ ] Ejecutar `pnpm build && pnpm typecheck && pnpm test` y confirmar que los 9+ workspaces compilan (incluyendo `apps/web`).
