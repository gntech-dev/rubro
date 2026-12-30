import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '../components/app-shell';
import { AuthGate } from '../components/auth-gate';
import './globals.css';

export const metadata: Metadata = {
  title: 'Rubro ERP — Gestión Open-Source para PyMEs (República Dominicana)',
  description:
    'ERP modular open-source nativo para la normativa fiscal y laboral de República Dominicana (DGII e-CF, 606-609, TSS, INFOTEP y Código de Trabajo).',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-DO">
      <body className="min-h-screen antialiased">
        <AuthGate>
          <AppShell>{children}</AppShell>
        </AuthGate>
      </body>
    </html>
  );
}
