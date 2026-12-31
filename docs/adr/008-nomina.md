# 008 · Datos del empleado al aprobar la nómina

Cada línea conserva nombre, cédula, NSS, puesto y datos de pago del empleado en employee_snapshot. Estos campos son sensibles y requieren la misma protección que el expediente. El emisor se consulta desde la empresa activa al exportar. No reconstruir cuentas faltantes a partir del expediente actual.

La aprobación bloquea la empresa, empleados y novedades pendientes. Guarda cabecera, líneas y aplicación de novedades en una transacción. Una segunda aprobación del mismo empleado con las mismas fechas se rechaza. Esta regla permite grupos disjuntos y no detecta solapamientos parciales.
