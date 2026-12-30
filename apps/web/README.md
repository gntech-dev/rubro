# `apps/web` — Aplicación Web y POS Ligero

Interfaz web de **Rubro** construida con **Next.js (App Router)**, **React 19**, **Tailwind CSS**, **shadcn/ui** y **TanStack Table / TanStack Query**.

## Responsabilidades
- Experiencia de usuario localizada al español de República Dominicana (`es-DO`), moneda `DOP` (`RD$`) / `USD` y zona horaria `America/Santo_Domingo`.
- Flujos operativos para facturación rápida (e-CF `E31`/`E32`), caja con inventario en `/pos` y simulador independiente en `/simuladores`, recepción de órdenes de compra, Kárdex de inventario, cuentas por cobrar/pagar y nómina TSS.
- Validación inmediata en formulario usando los mismos esquemas compartidos de `packages/shared` y validadores de RNC/Cédula de `packages/locale-do`.
