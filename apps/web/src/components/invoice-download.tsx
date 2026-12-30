'use client';

import { useState } from 'react';
import { apiUrl, getStoredSessionToken } from '../lib/api';

export function InvoiceDownload({ id, number }: { id: string; number: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    setBusy(true);
    setError('');
    try {
      const token = getStoredSessionToken();
      const response = await fetch(apiUrl('/v1/sales/invoices/' + encodeURIComponent(id) + '/pdf'), {
        headers: token ? { Authorization: 'Bearer ' + token } : {},
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) {
        throw new Error('PDF unavailable');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = number + '.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError('No se pudo descargar el PDF. Verifica tu sesión y vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button type="button" aria-label={'Descargar PDF ' + number} disabled={busy}
      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
      onClick={() => void download()}>{busy ? 'Descargando…' : 'PDF'}</button>
    {error && <span role="alert" className="block max-w-48 whitespace-normal text-xs text-rose-700">{error}</span>}
  </>;
}
