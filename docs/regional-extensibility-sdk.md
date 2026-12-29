# Guía de Extensibilidad Regional (SDK LATAM) — `packages/locale-<iso2>`

Rubro separa el núcleo ERP (`@rubro/core-domain`, `@rubro/database`, `apps/*`) de las leyes fiscales y laborales de cada país mediante los contratos agnósticos definidos en [`@rubro/fiscal-engine`](../packages/fiscal-engine/src/contracts.ts).

República Dominicana (`packages/locale-do`) es la implementación de referencia. Para agregar un nuevo país (ej. Colombia `locale-co`, Panamá `locale-pa`, México `locale-mx`, Costa Rica `locale-cr`), sigue esta guía.

---

## 1. Estructura mínima del paquete

```text
packages/locale-<iso2>/
├── package.json         # Exporta "." (isomórfico) y "./server" (crypto / firma)
├── tsconfig.json
├── tsup.config.ts
├── src/
│   ├── index.ts         # Solo código isomórfico (SIN node:* para Next.js client)
│   ├── server.ts        # Criptografía, firma digital (XMLDSig/XAdES), certificados
│   ├── parameters.ts    # Tablas versionadas por effective_from / effective_to
│   ├── tax-id.ts        # Implementa TaxIdValidator (ej. NIT, RUC, RFC, RUT)
│   ├── tax-calculator.ts# Implementa TaxCalculator (IVA/ITBIS/IGV, retenciones)
│   ├── payroll.ts       # Implementa PayrollComplianceEngine (seguridad social, ISR)
│   └── reports.ts       # Declaraciones mensuales y nómina electrónica local
└── test/
    └── *.test.ts        # Pruebas unitarias Vitest con casos reales oficiales
```

---

## 2. Separación estricta Cliente vs. Servidor

- `src/index.ts` **nunca** debe importar módulos `node:*` (`node:crypto`, `node:fs`, etc.). Esto permite que `apps/web` importe validadores de identificación fiscal, tasas y simuladores directamente en componentes cliente.
- Toda operación criptográfica (cifrado AES-256-GCM de certificados `.p12`/`.pfx`, firma XMLDSig/XAdES) debe vivir exclusivamente en `src/server.ts` y exponerse bajo el subpath `@rubro/locale-<iso2>/server`.

---

## 3. Contratos obligatorios de `@rubro/fiscal-engine`

1. **`TaxIdValidator`**: valida y normaliza identificaciones fiscales de empresas y personas físicas.
2. **`TaxCalculator`**: calcula impuestos por línea (`STANDARD`, `REDUCED`, `ZERO`, `EXEMPT`), soporte de precios con impuesto incluido y retenciones a terceros.
3. **`PayrollComplianceEngine`**: calcula nómina periódica (descuentos trabajador, aportes patronales, impuesto sobre la renta salarial) y liquidación laboral.
4. **Parámetros versionados**: prohibido fijar tasas, salarios mínimos o tramos de ISR en código duro sin fecha de vigencia (`effectiveFrom`, `effectiveTo`).

---

## 4. Checklist para contribuir un nuevo `locale-<iso2>`

- [ ] Referenciar normativa oficial vigente y fecha de última verificación en `docs/<country>-compliance.md`.
- [ ] Exportar `.` (isomórfico) y `./server` (Node crypto) en `package.json`.
- [ ] Incluir pruebas unitarias Vitest para IDs válidos/inválidos, impuestos, retenciones, nómina y redondeo con `Decimal.js` / `Money`.
- [ ] Verificar que `pnpm build && pnpm typecheck && pnpm test` pase al 100% incluyendo el build de producción de `apps/web`.
