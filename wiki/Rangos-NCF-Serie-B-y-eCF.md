# Rangos Manuales NCF Serie `B` y `e-CF` (Gracia Extendida DGII)

Mientras transcurre el período de gracia extendido de la **DGII** para la implementación obligatoria de facturación electrónica (`e-CF`), **Rubro ERP** permite ingresar y gestionar manualmente rangos de comprobantes fiscales **tradicionales serie `B`** (`B01`, `B02`, `B03`, `B04`, `B11`, `B13`, `B14`, `B15`, `B16`, `B17`) y convivir con **`e-CF` serie `E`** (`E31`–`E47`).

---

## 1. Dos formas de ingresar un rango

### A. Por comprobantes completos (`startNcf` / `endNcf`)
```bash
curl -X POST http://localhost:3001/v1/fiscal/sequences \
  -H "Content-Type: application/json" \
  -d '{
    "companyId": "default-company",
    "startNcf": "B0100000010",
    "endNcf": "B0100000500",
    "currentNumber": 12,
    "authorizationNumber": "DGII-GRACE-2026-01",
    "alertThreshold": 20,
    "expiresAt": "2027-12-31"
  }'
```

### B. Por números secuenciales (`documentType` + `startNumber` / `endNumber`)
```bash
curl -X POST http://localhost:3001/v1/fiscal/sequences \
  -H "Content-Type: application/json" \
  -d '{
    "companyId": "default-company",
    "documentType": "B02",
    "startNumber": 1,
    "endNumber": 1000,
    "alertThreshold": 50,
    "expiresAt": "2027-12-31"
  }'
```

## 2. Continuar un rango iniciado en otro sistema
Usa el campo `currentNumber` con el **último comprobante ya emitido**:
- Si ya usaste hasta `B0100000012`, envía `"currentNumber": 12`.
- El próximo comprobante que emitirá Rubro será **`B0100000013`**.

## 3. Reglas automáticas de protección
- **Anti-solapamiento:** Rubro rechaza rangos activos que se crucen con otro rango existente del mismo tipo y empresa.
- **Límites de longitud:** Serie `B` admite hasta **8 dígitos**; serie `E` (`e-CF`) admite hasta **10 dígitos**.
- **Alertas de agotamiento:** `GET /v1/fiscal/sequences` devuelve `remainingCount` e `isLowStock` cuando los disponibles son `<= alertThreshold`.
- **Actualización segura:** Usa `PATCH /v1/fiscal/sequences/:id` para ampliar `endNumber`, cambiar `expiresAt`, pausar (`isActive: false`) o ajustar `alertThreshold`.

## 4. Comportamiento al facturar
- Las facturas **`B01`**, **`B14`**, **`B15`** y **`E31`** requieren cliente con RNC o Cédula válida.
- Las facturas serie **`B`** se emiten con `status: "ACCEPTED"` sin requerir XML/QR `e-CF`, muestran su fecha de vencimiento en el PDF y **entran automáticamente en el Formato `607`**.
- Al acreditar una factura serie **`B`**, Rubro emite automáticamente una nota de crédito **`B04`**.

Volver a [[Home|Inicio]] · Ver [[Referencia-API|Referencia API]].
