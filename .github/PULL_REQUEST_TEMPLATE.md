## Descripción
Resume los cambios incluidos en este Pull Request y el problema o fase del roadmap que aborda.

## Tipo de Cambio
- [ ] Nueva funcionalidad (`feat`)
- [ ] Corrección de error (`fix`)
- [ ] Documentación / ADR (`docs`)
- [ ] Infraestructura / CI (`chore`)

## Lista de Verificación
- [ ] Los montos monetarios e impuestos usan `Decimal.js` / `NUMERIC(18,4)` (sin punto flotante).
- [ ] Si modifica reglas fiscales o laborales (`packages/locale-do`), incluye referencia legal y pruebas unitarias.
- [ ] No se incluyeron secretos, `.env` ni certificados digitales (`*.p12`, `*.pfx`, `*.pem`, `*.key`).
- [ ] La documentación relevante fue actualizada.

## Evidencia y continuidad

- Tarea del [backlog](https://github.com/gntech-dev/rubro/blob/main/docs/BACKLOG.md) o motivo del cambio
- Pruebas ejecutadas, resultados y validaciones pendientes
- Migración, riesgos y recuperación si aplica
- Próximo paso y documentos actualizados, incluido el relevo si cambia la tarea
