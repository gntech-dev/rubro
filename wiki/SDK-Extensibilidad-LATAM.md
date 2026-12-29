# SDK de Extensibilidad Regional (LATAM)

Rubro aísla la legislación de cada país en paquetes `packages/locale-<iso2>` implementando los contratos de `@rubro/fiscal-engine`.

Consulta la guía completa con diagramas, plantillas `package.json`/`tsup.config.ts`, ejemplos de código y checklist de pruebas en:
- **[`docs/regional-extensibility-sdk.md`](https://github.com/gntech-dev/rubro/blob/main/docs/regional-extensibility-sdk.md)**

## Reglas clave
1. `src/index.ts` **nunca** debe importar módulos `node:*` (compatibilidad con componentes cliente de Next.js).
2. Toda criptografía y firma digital vive exclusivamente en `src/server.ts` (`@rubro/locale-<iso2>/server`).
3. Todos los parámetros legales (tasas, SMN, tramos de ISR) se definen con `effectiveFrom` / `effectiveTo`.
