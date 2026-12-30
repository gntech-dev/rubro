# 006 · Empresa y sucursal de la sesión

Aceptada el 30 de diciembre de 2026. Complementa [003](003-transactional-pos.md).

## Contexto y decisión

El usuario de PostgreSQL debe tener una sola membresía activa en una empresa activa. Si tiene sucursal, esta debe estar activa y pertenecer a esa empresa. La API revisa la membresía al autenticar cada solicitud. Ante ambigüedad se deniega el acceso. Se descartó seleccionar una empresa por orden de consulta o por un dato libre enviado por el navegador.

La aplicación usa AsyncLocalStorage para conservar el contexto durante la solicitud. La autorización por operación precede a la comprobación de referencias y los filtros por empresa y sucursal. El alias `default-company` se resuelve dentro del contexto autenticado. Los nuevos controladores que usen identificadores ajenos deben incorporar su validación y una prueba negativa. El menú refleja permisos y la API toma la decisión final.

El primer propietario se registra dentro de una transacción con bloqueo de la empresa. Las altas posteriores requieren gestión de usuarios. El alta administrativa no inicia sesión en nombre del usuario nuevo. No se reasignan roles existentes.

## Alcance y consecuencias

Los perfiles de caja y almacén pueden limitarse a una sucursal. Los almacenes, saldos y movimientos se filtran por sucursal. Catálogo y clientes se comparten en la empresa según permisos. Se excluyen de esos perfiles restringidos los reportes globales y las devoluciones administrativas. El código de caja sigue siendo único entre turnos abiertos por empresa. El turno pertenece al cajero. No existe asignación permanente de un terminal físico a una sucursal.

No hay selector de múltiples membresías, políticas RLS ni cambio de esquema. Las tareas de fondo sin petición HTTP deben recibir la empresa explícita. No se certifica el aislamiento de integraciones externas.

## Evidencia

La [prueba de PostgreSQL](../../apps/api/test/scope-postgres.test.ts) usa dos empresas y tres sucursales de prueba, permisos distintos, solicitudes simultáneas, reinicio y suspensión. [El recorrido web](../../scripts/audit-pages.py) cubre el alta y el acceso reducido de caja.
