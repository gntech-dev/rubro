# `apps/worker` — Procesador Asíncrono (BullMQ + Redis)

Servicio de colas y tareas en segundo plano encargado de las operaciones de larga duración o dependientes de servicios externos.

## Colas Planificadas
- `ecf-dispatch`: Construcción de XML e-CF, firma XMLDSig en memoria, archivado en S3/MinIO (10 años) y envío/consulta de `TrackId` ante DGII con reintentos exponenciales.
- `statutory-reports`: Generación asíncrona de archivos `606`, `607`, `608`, `609`, `SUIR+` y `DGT-3`/`DGT-4`.
- `pdf-rendering`: Generación de Representación Impresa (RI) con QR, recibos de nómina y órdenes de compra en PDF.
- `alerts`: Notificaciones de stock mínimo, vencimiento de secuencias NCF/e-CF y expiración próxima de certificados digitales.
