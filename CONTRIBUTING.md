# Guía para Contribuir a Rubro

¡Gracias por tu interés en contribuir a **Rubro**! Este proyecto busca ofrecer a las pequeñas empresas de República Dominicana (y próximamente de toda Latinoamérica) un ERP open-source confiable, auditable y alineado con la ley.

---

## Flujo de Trabajo

1. Haz un **fork** del repositorio (o crea una rama si eres mantenedor) a partir de `main`.
2. Usa nombres de rama descriptivos:
   - `feat/<modulo>-<descripcion>` (ej. `feat/locale-do-rnc-validator`)
   - `fix/<modulo>-<descripcion>` (ej. `fix/payroll-tss-cap`)
   - `docs/<tema>` (ej. `docs/dgii-606-spec`)
   - `chore/<tema>` (ej. `chore/ci-node-22`)
3. Asegúrate de mantener un historial limpio usando **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
4. Abre un **Pull Request** contra `main` completando la plantilla del repositorio.

---

## Reglas Técnicas Obligatorias

### 1. Aritmética Monetaria y Tributaria
- **Prohibido usar `number` de coma flotante (`float`/`double`)** para calcular precios, impuestos, retenciones, descuentos, nómina o balances contables.
- En TypeScript usa `Decimal.js` (o enteros en centavos donde aplique según el contrato del dominio) y en PostgreSQL usa `NUMERIC(18, 4)` (o `NUMERIC(18, 2)` en totales redondeados conforme a norma).

### 2. Reglas Fiscales y Laborales (`packages/locale-do`)
- Todo cambio que agregue o modifique cálculos de **ITBIS, retenciones, ISR, TSS, INFOTEP, prestaciones laborales o estructuras XML/TXT de DGII/TSS** debe incluir:
  1. **Referencia normativa explícita** (artículo de ley, norma general DGII o resolución TSS vigente).
  2. **Pruebas unitarias con casos reales y de borde** (ej. topes salariales en SMN, redondeos de centavos, exención de regalía, facturas mixtas gravadas/exentas).
  3. **Parametrización por fecha efectiva (`effective_from` / `effective_to`)**: nunca hardcodees tasas ni escalas en el código de negocio; deben residir en tablas o catálogos versionados por fecha.

### 3. Separación de Localización
- El núcleo en `packages/core-domain` y los módulos en `apps/api` deben permanecer **agnósticos del país**.
- Las reglas específicas de República Dominicana viven exclusivamente en `packages/locale-do` e implementan los contratos definidos en `packages/fiscal-engine`.

---

## Política de Seguridad y Certificados Digitales

- **NUNCA** subas certificados digitales reales ni de prueba emitidos a empresas reales (`*.p12`, `*.pfx`, `*.pem`, `*.key`, `*.crt`), ni archivos `.env` con credenciales, claves API o secretos de firma.
- El flujo de firma XMLDSig debe usar certificados sintéticos autofirmados generados en memoria durante las pruebas automatizadas.
- Si descubres una vulnerabilidad de seguridad (especialmente en custodia de certificados, multi-tenancy o autenticación), repórtala de forma privada mediante GitHub Security Advisories o contactando a los mantenedores antes de divulgarla públicamente.

---

## Estilo y Calidad

- Mantén mensajes de error, interfaz de usuario y documentación orientados a **español (`es-DO`)**.
- El código (identificadores de tablas, variables, clases e interfaces) se escribe en **inglés** para facilitar la colaboración internacional, mientras que la terminología normativa propia (`NCF`, `e-CF`, `RNC`, `ITBIS`, `TSS`, `SFS`, `AFP`, `SRL`, `INFOTEP`) conserva sus siglas oficiales.
