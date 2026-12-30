'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthSession } from '../../components/auth-gate';
import { PosReturnPanel, type PosReturnItem, type PosReturnRecord } from '../../components/pos-return-panel';
import { apiGet, apiPost, ApiRequestError } from '../../lib/api';
import './pos.css';

type Item = {
  id: string; name: string; sku: string; barcode?: string; category?: string; imageUrl?: string;
  itemType: 'PRODUCT' | 'SERVICE';
  taxCategory: 'STANDARD' | 'REDUCED' | 'EXEMPT' | 'ZERO'; unitPrice: string;
  priceIncludesTax: boolean; isActive: boolean;
};
type Warehouse = { id: string; name: string; isActive: boolean; isDefault: boolean };
type Customer = {
  id: string;
  legalName: string;
  taxId?: string | null;
  fiscalClassification?: string;
  isActive: boolean;
};
type FiscalSequence = {
  documentType: string;
  isActive: boolean;
  expiresAt?: string;
  remainingCount: number;
  isLowStock: boolean;
  nextFormatted: string | null;
};
type Balance = { itemId: string; warehouseId: string; quantityOnHand: string };
type Shift = {
  id: string;
  registerCode: string;
  status?: 'OPEN' | 'CLOSED';
  expectedCashDop: string;
  differenceDop?: string;
  receiptCount?: number;
  salesByMethod?: { CASH: string; CARD: string; TRANSFER: string };
};
type Ticket = {
  fiscalNumber?: string | null;
  receiptNumber: string;
  ticket58mm: string;
  ticket80mm: string;
  changeAmount: string;
  paymentMethod?: 'CASH' | 'CARD' | 'TRANSFER' | 'MIXED';
  payments?: Array<{ method: 'CASH' | 'CARD' | 'TRANSFER'; amount: string }>;
  customerId?: string | null;
  customerName?: string | null;
  customerTaxId?: string | null;
  discountTotal?: string;
  discountReason?: string | null;
  discountAuthorizedByName?: string | null;
  items?: PosReturnItem[];
  returns?: PosReturnRecord[];
  returnedByLine?: Record<number, number>;
};
type Pending = { key: string; body: Record<string, unknown> };
type Held = {
  id: string; label: string; warehouseId?: string; customerId?: string; discountReason?: string;
  lines: { itemId: string; name: string; quantity: number; discount?: string }[];
  changed: string[];
};
type Panel = 'lookup' | 'hold' | 'held' | 'open' | 'pay' | 'close' | 'ticket' | 'reprint';
const base = '/v1/accounting/pos/';
const payments = { CASH: 'Efectivo', CARD: 'Tarjeta', TRANSFER: 'Transferencia', MIXED: 'Mixto' };
const format = new Intl.NumberFormat('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (cents: number) => 'RD$' + format.format(cents / 100);
const moneyString = (value: number) => Math.trunc(value / 100) + '.' + String(value % 100).padStart(2, '0');
const cents = (value: string) => Math.round(Number(value || 0) * 100);
const rate = (item: Item) => ({ STANDARD: 18, REDUCED: 16, EXEMPT: 0, ZERO: 0 })[item.taxCategory];
const tidy = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function price(item: Item, qty: number, discountCents = 0) {
  const gross = Math.round(Math.round(Number(item.unitPrice) * 10000) * qty / 100);
  const appliedDiscount = Math.min(Math.max(0, discountCents), gross);
  const amount = gross - appliedDiscount;
  const net = item.priceIncludesTax ? Math.round(amount * 100 / (100 + rate(item))) : amount;
  const tax = item.priceIncludesTax ? amount - net : Math.round(net * rate(item) / 100);
  return { gross, discount: appliedDiscount, net, tax, total: net + tax };
}

export default function PointOfSale() {
  const { session, companyId } = useAuthSession();
  const allowed = ['OWNER', 'ADMIN', 'CASHIER'].includes(session?.role ?? '');
  const canCreateCustomer = ['OWNER', 'ADMIN', 'SALES'].includes(session?.role ?? '');
  const canAuthorizeDiscount = ['OWNER', 'ADMIN'].includes(session?.role ?? '');
  const storage = 'rubro.pos.' + companyId + '.' + session?.user.id;
  const [register, setRegister] = useState('CAJA-01');
  const [shift, setShift] = useState<Shift | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouse, setWarehouse] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [taxQuery, setTaxQuery] = useState('');
  const [match, setMatch] = useState<{ taxId: string; legalName: string; customer?: Customer } | null>(null);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [discounts, setDiscounts] = useState<Record<string, string>>({});
  const [discountReason, setDiscountReason] = useState('');
  const [held, setHeld] = useState<Held[]>([]);
  const [resumed, setResumed] = useState<Held | null>(null);
  const [label, setLabel] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todos');
  const [fiscalKind, setFiscalKind] = useState('CONSUMPTION');
  const [sequences, setSequences] = useState<FiscalSequence[]>([]);
  const [sequencesLoaded, setSequencesLoaded] = useState(false);
  const [electronicMode, setElectronicMode] = useState<boolean>(false);
  const [method, setMethod] = useState<keyof typeof payments>('CASH');
  const [mixedAmounts, setMixedAmounts] = useState({ CASH: '', CARD: '', TRANSFER: '' });
  const [amount, setAmount] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [receipt, setReceipt] = useState<Ticket | null>(null);
  const [number, setNumber] = useState('');
  const [wide, setWide] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const lock = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const stock = new Map(balances.filter(b => b.warehouseId === warehouse).map(b => [b.itemId, Number(b.quantityOnHand)]));
  const available = (item: Item) => item.itemType === 'SERVICE' ? Infinity : stock.get(item.id) ?? 0;
  const lines = items.filter(i => cart[i.id]).map(item => {
    const qty = cart[item.id]!;
    const rawDiscount = canAuthorizeDiscount ? (discounts[item.id] ?? '') : '';
    const discountCents = rawDiscount && !Number.isNaN(Number(rawDiscount)) ? cents(rawDiscount) : 0;
    return { item, qty, rawDiscount, ...price(item, qty, discountCents) };
  });
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const discountTotal = lines.reduce((n, l) => n + l.discount, 0);
  const total = lines.reduce((n, l) => n + l.total, 0);
  const tax = lines.reduce((n, l) => n + l.tax, 0);
  const commercialCategories = Array.from(
    new Set(items.map(i => i.category?.trim()).filter((c): c is string => Boolean(c))),
  ).sort((a, b) => a.localeCompare(b, 'es-DO'));
  const categoryOptions = ['Todos', 'Productos', 'Servicios', ...commercialCategories];
  const visible = items.filter(i => {
    const matchesCategory =
      category === 'Todos' ||
      (category === 'Servicios'
        ? i.itemType === 'SERVICE'
        : category === 'Productos'
          ? i.itemType === 'PRODUCT'
          : (i.category ?? '').trim() === category);
    return matchesCategory && tidy([i.name, i.sku, i.barcode, i.category].join(' ')).includes(tidy(query));
  });
  const difference = cents(amount) - (panel === 'close' ? cents(shift?.expectedCashDop ?? '0') : total);
  const mixedCash = cents(mixedAmounts.CASH);
  const mixedCard = cents(mixedAmounts.CARD);
  const mixedTransfer = cents(mixedAmounts.TRANSFER);
  const mixedElectronic = mixedCard + mixedTransfer;
  const mixedSum = mixedCash + mixedElectronic;
  const mixedDiff = mixedSum - total;

  const defaultKindForCustomer = (c?: Customer | null) => {
    switch (c?.fiscalClassification) {
      case 'CREDITO_FISCAL': return 'CREDIT';
      case 'REGIMEN_ESPECIAL': return 'SPECIAL';
      case 'GUBERNAMENTAL': return 'GOVERNMENT';
      default: return 'CONSUMPTION';
    }
  };
  const docCodeForKind = (kind: string, electronic: boolean) => {
    const map: Record<string, readonly [string, string]> = {
      CONSUMPTION: ['B02', 'E32'],
      CREDIT: ['B01', 'E31'],
      SPECIAL: ['B14', 'E44'],
      GOVERNMENT: ['B15', 'E45'],
    };
    return map[kind]?.[electronic ? 1 : 0] ?? '';
  };
  const selectedCustomer = customers.find(c => c.id === customerId) ?? null;
  const activeDocType = fiscalKind ? docCodeForKind(fiscalKind, electronicMode) : '';
  const todayIso = new Date().toISOString().slice(0, 10);
  const matchingSequences = activeDocType
    ? sequences.filter(
        s => s.documentType === activeDocType && s.isActive && s.remainingCount > 0 && (!s.expiresAt || s.expiresAt >= todayIso),
      )
    : [];
  const totalRemaining = matchingSequences.reduce((sum, s) => sum + s.remainingCount, 0);
  const activeSequence = matchingSequences[0] ?? null;
  const sequenceMissing = Boolean(fiscalKind && sequencesLoaded && !activeSequence);
  const sequenceLow = Boolean(
    fiscalKind && sequencesLoaded && activeSequence && (activeSequence.isLowStock || totalRemaining <= 20),
  );

  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await task(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.'); }
    finally { lock.current = false; setBusy(false); }
  }

  async function reload(code: string) {
    const suffix = '?companyId=' + encodeURIComponent(companyId);
    const [products, locations, quantities, active, directory, seqs, companyCfg] = await Promise.all([
      apiGet<Item[]>('/v1/items' + suffix),
      apiGet<Warehouse[]>('/v1/inventory/warehouses' + suffix),
      apiGet<Balance[]>('/v1/inventory/balances' + suffix),
      apiGet<Shift>(base + 'sessions/active?registerCode=' + encodeURIComponent(code))
        .catch(e => { if (e instanceof ApiRequestError && e.status === 404) return null; throw e; }),
      apiGet<Customer[]>('/v1/customers' + suffix)
        .catch(e => { if (e instanceof ApiRequestError && e.status === 403) return []; throw e; }),
      apiGet<FiscalSequence[]>('/v1/fiscal/sequences' + suffix)
        .then(data => ({ ok: true as const, data }))
        .catch(e => { if (e instanceof ApiRequestError && e.status === 403) return { ok: false as const, data: [] }; throw e; }),
      apiGet<{ electronicInvoicingEnabled?: boolean }>('/v1/identity/company')
        .catch(() => null),
    ]);
    setItems(products.filter(i => i.isActive));
    const activeWh = locations.filter(w => w.isActive);
    setWarehouses(activeWh);
    setWarehouse(old => activeWh.some(w => w.id === old) ? old :
      (activeWh.find(w => w.isDefault) ?? activeWh[0])?.id ?? '');
    const activeCustomers = directory.filter(c => c.isActive);
    setCustomers(activeCustomers);
    setCustomerId(old => old && activeCustomers.some(c => c.id === old) ? old : '');
    setSequences(seqs.data);
    setSequencesLoaded(seqs.ok);
    if (companyCfg && typeof companyCfg.electronicInvoicingEnabled === 'boolean') {
      setElectronicMode(companyCfg.electronicInvoicingEnabled);
    }
    setBalances(quantities);
    setShift(active);
    return active;
  }

  useEffect(() => {
    if (!allowed) return;
    void run(async () => {
      const code = localStorage.getItem(storage + '.register') || 'CAJA-01';
      setRegister(code);
      const saved = localStorage.getItem(storage + '.pending');
      if (saved) setPending(JSON.parse(saved));
      await reload(code);
    });
  }, [storage, allowed]);

  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
    else if (panel) return;
    else { dialog.current?.close(); search.current?.focus(); }
  }, [panel]);

  function show(next: Panel | null) {
    setFiscalKind(defaultKindForCustomer(selectedCustomer));
    setError(''); setNotice(''); setAmount(''); setMethod('CASH'); setMixedAmounts({ CASH: '', CARD: '', TRANSFER: '' }); setPanel(next);
  }
  function change(item: Item, delta: number) {
    if (!shift || pending || busy) return;
    const qty = (cart[item.id] ?? 0) + delta;
    if (qty > available(item)) { setError('No hay más unidades disponibles.'); return; }
    if (qty <= 0 && lines.length === 1) clearCart();
    else setCart({ ...cart, [item.id]: Math.max(0, qty) });
    setQuery(''); setError(''); setNotice(''); search.current?.focus();
  }
  function scan() {
    const exact = items.filter(i => [i.sku, i.barcode].some(c => c && tidy(c) === tidy(query)));
    const match = exact.length === 1 ? exact[0] : !exact.length && visible.length === 1 ? visible[0] : null;
    if (!match || !query.trim()) { setError('Selecciona un artículo o escanea un código único.'); return; }
    change(match, 1);
  }
  async function charge(order: Pending) {
    const saved = localStorage.getItem(storage + '.pending');
    if (saved && JSON.parse(saved).key !== order.key) {
      setPending(JSON.parse(saved)); setPanel(null);
      throw new Error('Ya existe un cobro pendiente en este navegador.');
    }
    localStorage.setItem(storage + '.pending', JSON.stringify(order));
    setPending(order);
    let ticket: Ticket;
    try {
      ticket = await apiPost<Ticket>(base + 'checkout', order.body, order.key);
    } catch (e) {
      if (e instanceof ApiRequestError && [400, 404, 409, 422].includes(e.status)) {
        localStorage.removeItem(storage + '.pending'); setPending(null);
      } else setPanel(null);
      throw e;
    }
    localStorage.removeItem(storage + '.pending');
    setPending(null); setReceipt(ticket); setNumber(ticket.receiptNumber); clearCart();
    setPanel('ticket');
    await reload(shift?.registerCode ?? register);
  }
  function clearCart() {
    setCart({}); setDiscounts({}); setDiscountReason(''); setCustomerId(''); setResumed(null);
  }

  async function resume(id: string) {
    if (!shift || count || pending) return;
    const saved = await apiPost<Held>(base + 'held-carts/' + id + '/resume', { sessionId: shift.id });
    if ((await reload(register))?.id !== shift.id) throw new Error('El turno cambió. Vuelve a abrir la caja.');
    setResumed(saved);
    setCart(Object.fromEntries(saved.lines.map(l => [l.itemId, l.quantity])));
    setCustomerId(saved.customerId ?? '');
    if (saved.warehouseId) setWarehouse(saved.warehouseId);
    setDiscounts(canAuthorizeDiscount ? Object.fromEntries(saved.lines.map(l => [l.itemId, l.discount ?? ''])) : {});
    setDiscountReason(canAuthorizeDiscount ? saved.discountReason ?? '' : '');
    show(null);
  }

  async function submit() {
    if (panel === 'lookup' && !pending) {
      const taxId = taxQuery.replace(/[\s-]/g, '');
      if (!/^(?:\d{9}|\d{11})$/.test(taxId)) throw new Error('Indica 9 dígitos para RNC u 11 para cédula.');
      if (!match) {
        const directory = await apiGet<Customer[]>('/v1/customers?companyId=' + encodeURIComponent(companyId) + '&taxId=' + taxId);
        const customer = directory.find(c => c.taxId?.replace(/\D/g, '') === taxId);
        if (customer) {
          if (!customer.isActive) throw new Error('El cliente está inactivo. Solicita su reactivación.');
          setMatch({ taxId, legalName: customer.legalName, customer });
        } else {
          const taxpayer = await apiGet<{ legalName: string; status: string }>('/v1/fiscal/rnc/' + taxId);
          if (taxpayer.status !== 'ACTIVO') throw new Error('El contribuyente no está activo en el padrón local.');
          setMatch({ taxId, legalName: taxpayer.legalName });
        }
        return;
      }
      if (!match.customer && !canCreateCustomer) return;
      const selected = match.customer ?? await apiPost<Customer>('/v1/customers', { companyId, taxId, legalName: match.legalName });
      setCustomers(old => [...old.filter(c => c.id !== selected.id), selected]);
      setCustomerId(selected.id);
      show(null);
      return;
    }
    if (panel === 'hold' && shift && count && !pending) {
      await apiPost(base + 'held-carts', {
        sessionId: shift.id, replaceId: resumed?.id, label: label.trim(),
        warehouseId: warehouse || undefined, customerId: customerId || undefined,
        discountReason: discountTotal ? discountReason.trim() : undefined,
        lines: lines.map(({ item, qty, discount }) => ({
          itemId: item.id, quantity: qty, discount: discount ? moneyString(discount) : undefined,
        })),
      });
      clearCart(); show(null); setNotice('Carrito suspendido · ' + label.trim());
      return;
    }
    if (panel === 'open') {
      if (!register.trim()) throw new Error('Indica un código de caja.');
      const code = register.trim().toUpperCase();
      localStorage.setItem(storage + '.register', code);
      setRegister(code);
      const active = await reload(code);
      setShift(active ?? await apiPost<Shift>(base + 'sessions/open', {
        companyId, registerCode: code, cashierName: session!.user.name, openingCashDop: amount,
      }));
      setPanel(null); setNotice(active ? 'Turno recuperado.' : 'Caja abierta.');
    } else if (panel === 'pay' && shift && !pending) {
      if (discountTotal > 0 && discountReason.trim().length < 3) {
        throw new Error('Indica un motivo de al menos 3 caracteres para aplicar el descuento.');
      }
      let paymentPayload: Record<string, unknown>;
      if (method === 'MIXED') {
        const split = (['CASH', 'CARD', 'TRANSFER'] as const)
          .map(m => ({ method: m, cents: cents(mixedAmounts[m]) }))
          .filter(s => s.cents > 0)
          .map(s => ({ method: s.method, amount: (s.cents / 100).toFixed(2) }));
        if (split.length < 2) throw new Error('Indica al menos dos métodos de pago con monto mayor que cero.');
        if (mixedElectronic > total) throw new Error('Los pagos electrónicos no pueden superar el total.');
        if (mixedSum < total) throw new Error('La suma de los pagos es menor al total.');
        paymentPayload = { paymentMethod: 'MIXED', payments: split };
      } else {
        paymentPayload = {
          paymentMethod: method,
          amountTendered: method === 'CASH' ? amount : (total / 100).toFixed(2),
        };
      }
      const body = {
        companyId, sessionId: shift.id, fiscalKind: fiscalKind || undefined, heldCartId: resumed?.id, warehouseId: warehouse || undefined,
        customerId: customerId || undefined,
        ...paymentPayload,
        ...(discountTotal > 0 ? { discountReason: discountReason.trim() } : {}),
        items: lines.map(({ item: i, qty, discount }) => ({
          itemId: i.id, sku: i.sku, name: i.name, quantity: String(qty),
          unitPrice: i.unitPrice,
          ...(discount > 0 ? { discountAmount: (discount / 100).toFixed(2) } : {}),
          taxRatePercent: String(rate(i)), priceIncludesTax: i.priceIncludesTax,
        })),
      };
      const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
      await charge({ body, key });
    } else if (panel === 'close' && shift) {
      const closed = await apiPost<Shift>(base + 'sessions/' + shift.id + '/close', { countedCashDop: amount });
      setShift(null); setPanel(null);
      setNotice('Caja cerrada · Diferencia ' + money(cents(closed.differenceDop!)));
    } else if (panel === 'reprint') {
      setReceipt(await apiGet<Ticket>(base + 'receipts/' + encodeURIComponent(number.trim().toUpperCase())));
      setPanel('ticket');
    }
  }
  if (!allowed) return <p>Tu rol no tiene permiso para operar la caja.</p>;
  return <div ref={screen} className="pos">
    <header className="flex flex-wrap items-center gap-2">
      <div className="mr-auto">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold tracking-tight text-slate-900">Punto de venta</h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              shift ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${shift ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {shift ? `${shift.registerCode} · Abierta` : 'Sin turno'}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">{session?.user.name}</p>
      </div>
      <button disabled={busy || !shift || !!pending || !!count} onClick={() => void run(async () => {
        setHeld(await apiGet<Held[]>(base + 'held-carts')); show('held');
      })}>Suspendidos</button>
      <button onClick={() => show('reprint')} disabled={busy}>Tickets</button>
      <button disabled={busy || !!pending || !!count} onClick={() => show(shift ? 'close' : 'open')}
        className={shift ? '' : 'primary'}>{shift ? 'Cerrar caja' : 'Abrir caja'}</button>
      <button title="Pantalla completa" aria-label="Pantalla completa" onClick={() => void run(async () => {
        if (document.fullscreenElement) await document.exitFullscreen(); else await screen.current?.requestFullscreen();
      })}><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H3v5m9-5h5v5M3 12v5h5m9-5v5h-5"/></svg></button>
    </header>
    {notice && <p role="status" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">{notice}</p>}
    {!panel && error && <p role="alert">{error}</p>}
    {!shift && !busy && !pending && <p role="status" className="my-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Abre la caja para habilitar la venta. Puedes consultar las existencias con la caja cerrada.</p>}
    {pending && <div className="my-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950"><span>Hay un cobro sin confirmar. Recupera el resultado antes de continuar.</span> <button disabled={busy} onClick={() => void run(() => charge(pending))}>Recuperar cobro</button></div>}
    <div className="pos-layout">
      <section className="min-w-0">
        <div className="flex gap-2">
          <input type="search" ref={search} placeholder="Buscar artículo, SKU o escanear código…" aria-label="Buscar artículo"
            value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') scan(); }}/>
          <button disabled={busy || !!pending} onClick={() => void run(async () => { await reload(shift?.registerCode ?? register); })}>Actualizar</button>
        </div>
        <div className="my-3.5 flex flex-wrap items-center gap-1.5">
          {categoryOptions.map(c => <button key={c} className="pos-chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>)}
          <select aria-label="Almacén" className="ml-auto max-w-full" disabled={!!count || busy || !!pending} value={warehouse} onChange={e => setWarehouse(e.target.value)}>
            {!warehouses.length && <option value="">Sin almacén</option>}
            {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        <div className="pos-grid">
          {visible.map(i => {
            const left = available(i) - (cart[i.id] ?? 0);
            const showImage = Boolean(i.imageUrl && !brokenImages[i.id]);
            const initials = i.name.trim().slice(0, 2).toUpperCase();
            return <button className="product" key={i.id} disabled={busy || !!pending || !shift || left < 1} onClick={() => change(i, 1)}>
              <span className="flex w-full items-center justify-between gap-1.5 text-[11px] font-medium text-slate-500"><span className="truncate font-mono">{i.sku}</span>
                <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${i.itemType === 'SERVICE' ? 'bg-sky-50 text-sky-700' : left < 1 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{i.itemType === 'SERVICE' ? 'Servicio' : left < 1 ? (cart[i.id] ? 'En carrito' : 'Agotado') : left + ' disp.'}</span>
              </span>
              {showImage ? (
                <img
                  src={i.imageUrl}
                  alt={i.name}
                  onError={() => setBrokenImages(prev => ({ ...prev, [i.id]: true }))}
                  className="my-2 h-24 w-full rounded-lg border border-slate-100 object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="my-2 flex h-24 w-full items-center justify-center rounded-lg border border-slate-100 bg-gradient-to-br from-slate-50 to-slate-100 text-xl font-bold tracking-wider text-slate-400"
                >
                  {initials}
                </span>
              )}
              <strong className="mb-0.5 break-words text-sm leading-snug text-slate-900">{i.name}</strong>
              {i.category && <span className="mb-2 text-[11px] font-normal text-slate-500">{i.category}</span>}
              <span className="mt-auto flex w-full items-center justify-between pt-1 text-base font-bold text-slate-900">{money(price(i, 1).total)}<span className="plus">+</span></span>
            </button>;
          })}
        </div>
        {!visible.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">{busy ? 'Cargando catálogo…' : items.length ? 'No hay coincidencias.' : <>Crea artículos en <a href="/productos" className="font-semibold text-emerald-700 underline">Productos</a> para empezar.</>}</p>}
      </section>
      <aside className="pos-cart">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2>Venta actual <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">{count}</span></h2>
          <div className="flex gap-1.5">
            <button disabled={busy || !count || !!pending} onClick={() => {
              setLabel(resumed?.label ?? ''); show('hold');
            }}>Suspender</button>
            <button disabled={busy || !count || !!pending} onClick={clearCart}>Vaciar</button>
          </div>
        </div>
        {resumed && <div className="mt-2 break-words rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950">
          <strong>{resumed.label}</strong> · Vaciar conserva la copia guardada.
          {!!resumed.changed.length && <p role="status">Cambió el precio o el impuesto de {resumed.changed.join(', ')}. Revisa el total.</p>}
        </div>}
        <div className="border-b border-slate-100 py-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="pos-customer" className="text-xs font-semibold text-slate-600">Cliente</label>
            {canCreateCustomer && (
              <a href="/ventas?tab=customers" className="text-[11px] font-medium text-emerald-700 hover:underline">Gestionar clientes</a>
            )}
          </div>
          <select
            id="pos-customer"
            aria-label="Cliente"
            className="w-full"
            disabled={busy || !!pending}
            value={customerId}
            onChange={e => setCustomerId(e.target.value)}
          >
            <option value="">Consumidor final</option>
            {customers.map(c => (
              <option key={c.id} value={c.id}>
                {c.legalName}{c.taxId ? ' · ' + c.taxId : ''}
              </option>
            ))}
          </select>
          <button className="mt-2 w-full" disabled={busy || !!pending} onClick={() => {
            setTaxQuery(''); setMatch(null); show('lookup');
          }}>Buscar por RNC o cédula</button>
        </div>
        {!lines.length && <div className="py-10 text-center text-xs text-slate-500">
          <svg className="mx-auto mb-2.5 text-slate-300" width="36" height="36" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 5h4l4 16h15l3-12H8M15 14h8M19 10v8"/><circle cx="13" cy="26" r="2"/><circle cx="24" cy="26" r="2"/></svg>
          {shift ? 'Selecciona o escanea un artículo.' : 'Abre una caja para empezar a vender.'}</div>}
        {!!lines.length && (
          <div className="pos-cart-lines divide-y divide-slate-100">
            {lines.map(({item:i,qty,rawDiscount,gross,discount,total:t}) => <div key={i.id} className="py-3">
              <div className="flex justify-between gap-2 text-sm font-semibold text-slate-900"><span className="min-w-0 break-words">{i.name}</span><span className="shrink-0 font-mono">{money(t)}</span></div>
              <div className="mt-2 flex items-center gap-2"><button className="pos-step" aria-label={'Restar ' + i.name} disabled={!!pending} onClick={() => change(i,-1)}>−</button>
                <span className="min-w-[20px] text-center font-mono text-sm font-bold">{qty}</span><button className="pos-step" aria-label={'Sumar ' + i.name} disabled={!!pending || qty >= available(i)} onClick={() => change(i,1)}>+</button>
                <span className="ml-auto rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">{rate(i)}% ITBIS</span></div>
              {canAuthorizeDiscount ? (
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <label htmlFor={'desc-' + i.id} className="whitespace-nowrap text-[11px]">Desc. RD$</label>
                  <input
                    id={'desc-' + i.id}
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    max={(gross / 100).toFixed(2)}
                    disabled={!!pending}
                    placeholder="0.00"
                    value={rawDiscount}
                    onChange={e => setDiscounts(prev => ({ ...prev, [i.id]: e.target.value }))}
                    className="min-h-0 w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                  />
                  {discount > 0 && <span className="text-[11px] font-semibold text-amber-700">−{money(discount)}</span>}
                </div>
              ) : null}
            </div>)}
          </div>
        )}
        {discountTotal > 0 && (
          <div className="mt-3">
            <label htmlFor="pos-discount-reason" className="block text-xs font-semibold text-slate-600">Motivo del descuento *</label>
            <input
              id="pos-discount-reason"
              required
              minLength={3}
              maxLength={240}
              disabled={!!pending}
              placeholder="Ej. Promoción o cliente frecuente"
              value={discountReason}
              onChange={e => setDiscountReason(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs"
            />
          </div>
        )}
        <div className="mt-4 space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-xs text-slate-600">
          {discountTotal > 0 && (
            <div className="flex justify-between font-medium text-amber-800">Descuento<span>−{money(discountTotal)}</span></div>
          )}
          <div className="flex justify-between">Subtotal<span className="font-mono font-medium">{money(total-tax)}</span></div>
          <div className="flex justify-between">ITBIS<span className="font-mono font-medium">{money(tax)}</span></div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-bold text-slate-950">Total<span className="font-mono">{money(total)}</span></div>
        </div>
        <button className="primary mt-3 w-full" disabled={!total || busy || !shift || !!pending} onClick={() => show('pay')}>{total > 0 ? `Cobrar · ${money(total)}` : 'Cobrar'}</button>
        <p className="mt-2.5 text-center text-[11px] text-slate-500">Comprobante: <strong>{docCodeForKind(defaultKindForCustomer(selectedCustomer), electronicMode)}</strong>{!canAuthorizeDiscount ? ' · Descuentos solo Admin' : ''}</p>
      </aside>
    </div>
    <dialog ref={dialog} onCancel={e => { e.preventDefault(); if (!busy) show(null); }}>
      <form onSubmit={e => { e.preventDefault(); void run(submit); }} className="space-y-4">
        <header className="flex items-center justify-between"><h2>{panel && ({lookup:'Buscar cliente',hold:'Suspender venta',held:'Carritos suspendidos',open:'Abrir caja',close:'Arqueo de caja',pay:'Cobrar venta',ticket:receipt?.receiptNumber,reprint:'Reimprimir ticket'})[panel]}</h2>
          <button type="button" aria-label="Cerrar ventana" disabled={busy} onClick={() => show(null)}>×</button></header>
        {panel === 'lookup' && <>
          <label>RNC o cédula<input autoFocus inputMode="numeric" required maxLength={16} disabled={busy}
            value={taxQuery} onChange={e => { setTaxQuery(e.target.value); setMatch(null); setError(''); }}/></label>
          {match ? <div role="status" className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs">{match.customer ? 'Cliente registrado' : 'Padrón local DGII'}</p>
            <strong>{match.legalName}</strong><p>{match.taxId}</p>
            {!match.customer && !canCreateCustomer && <p>Solicita el registro a un administrador y vuelve a buscar.</p>}
          </div> : <p>Busca en tus clientes y en el padrón DGII descargado.</p>}
        </>}
        {panel === 'hold' && <>
          <label>Nombre del carrito<input required maxLength={80} value={label} onChange={e => setLabel(e.target.value)} placeholder="Ej. Pedido 12"/></label>
          <p className="text-sm">No se reserva inventario. {resumed && 'Se reemplazará la copia guardada.'}</p>
        </>}
        {panel === 'held' && (!held.length ? <p>No tienes carritos suspendidos.</p> : held.map(h =>
          <section key={h.id} className="break-words border-t pt-3">
            <strong>{h.label}</strong>
            <p className="mb-2 text-sm">{h.lines.map(l => l.quantity + ' × ' + l.name).join(' · ')}</p>
            <button type="button" className="primary mr-2" disabled={busy} onClick={() => void run(() => resume(h.id))}>Reanudar</button>
            <button type="button" disabled={busy} onClick={() => {
              if (window.confirm('¿Descartar el carrito «' + h.label + '»?')) void run(async () => {
                await apiPost(base + 'held-carts/' + h.id + '/discard', {});
                setHeld(old => old.filter(x => x.id !== h.id));
              });
            }}>Descartar</button>
          </section>))}
        {panel === 'open' && <label>Código de caja<input required maxLength={32} value={register} onChange={e => setRegister(e.target.value)}/></label>}
        {panel === 'reprint' && <label>Número de ticket<input required placeholder="POS-000001" value={number} onChange={e => setNumber(e.target.value)}/></label>}
        {panel === 'pay' && <>
          <label>Comprobante
            <select className="w-full" disabled={busy} value={fiscalKind} onChange={e => setFiscalKind(e.target.value)}>
              <option value="CONSUMPTION">Factura de consumo ({docCodeForKind('CONSUMPTION', electronicMode)})</option>
              <option value="CREDIT">Crédito fiscal ({docCodeForKind('CREDIT', electronicMode)})</option>
              <option value="SPECIAL">Régimen especial ({docCodeForKind('SPECIAL', electronicMode)})</option>
              <option value="GOVERNMENT">Gubernamental ({docCodeForKind('GOVERNMENT', electronicMode)})</option>
              <option value="">Modo pruebas · Ticket interno (sin valor fiscal)</option>
            </select>
          </label>
          {fiscalKind && sequenceMissing && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              No hay secuencia fiscal activa y vigente para <strong>{activeDocType}</strong>. Configura un rango en{' '}
              <a href="/fiscal" className="font-semibold underline">Fiscal y DGII</a> antes de facturar.
            </p>
          )}
          {fiscalKind && sequenceLow && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Quedan pocas secuencias para <strong>{activeDocType}</strong>: <strong>{totalRemaining}</strong> disponibles.
              {activeSequence?.nextFormatted ? ` Siguiente: ${activeSequence.nextFormatted}.` : ''}
            </p>
          )}
          {fiscalKind && !sequenceMissing && !sequenceLow && activeSequence && (
            <p className="text-xs text-emerald-800">
              Siguiente <strong>{activeDocType}</strong>: <span className="font-mono">{activeSequence.nextFormatted}</span> · {totalRemaining} disponibles
              {electronicMode ? ' · Pendiente de firma y envío DGII' : ''}
            </p>
          )}
          {!fiscalKind && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Modo pruebas: este ticket interno no genera NCF ni valor fiscal.
            </p>
          )}
          <div className="text-3xl font-bold">{money(total)}</div>
          <p className="text-xs text-slate-600">
            Cliente: <strong>{customers.find(c => c.id === customerId)?.legalName ?? 'Consumidor final'}</strong>
          </p>
          {discountTotal > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Descuento autorizado: <strong>−{money(discountTotal)}</strong>
              {discountReason.trim() ? ` · ${discountReason.trim()}` : ''}
            </p>
          )}
          <div className="flex flex-wrap gap-1">{(Object.keys(payments) as Array<keyof typeof payments>).map(m =>
            <button key={m} type="button" aria-pressed={method===m} onClick={() => setMethod(m)}>{payments[m]}</button>)}</div>
          {method !== 'CASH' && method !== 'MIXED' && <p>Confirma el pago en tu banco o terminal antes de registrarlo aquí.</p>}
          {method === 'MIXED' && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              {(['CASH', 'CARD', 'TRANSFER'] as const).map(m => (
                <label key={m} className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span>{payments[m]} (RD$)</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={mixedAmounts[m]}
                    onChange={e => setMixedAmounts(prev => ({ ...prev, [m]: e.target.value }))}
                    className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-right"
                  />
                </label>
              ))}
              <p className="pt-1 text-xs font-semibold">
                Suma: {money(mixedSum)} · {mixedElectronic > total
                  ? <span className="text-rose-700">Electrónico supera el total</span>
                  : mixedDiff < 0
                    ? <span className="text-amber-700">Falta {money(Math.abs(mixedDiff))}</span>
                    : <span className="text-emerald-700">Devuelta {money(mixedDiff)}</span>}
              </p>
            </div>
          )}
        </>}
        {panel === 'close' && (
          <div className="space-y-2">
            <p>Efectivo esperado · <strong>{money(cents(shift?.expectedCashDop ?? '0'))}</strong></p>
            {shift?.salesByMethod && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <div className="mb-1 font-semibold">Arqueo por método ({shift.receiptCount ?? 0} tickets)</div>
                <div className="flex justify-between"><span>Efectivo neto</span><span>{money(cents(shift.salesByMethod.CASH))}</span></div>
                <div className="flex justify-between"><span>Tarjeta</span><span>{money(cents(shift.salesByMethod.CARD))}</span></div>
                <div className="flex justify-between"><span>Transferencia</span><span>{money(cents(shift.salesByMethod.TRANSFER))}</span></div>
              </div>
            )}
          </div>
        )}
        {(panel === 'open' || panel === 'close' || (panel === 'pay' && method === 'CASH')) && <>
          <label>{panel === 'open' ? 'Fondo inicial' : panel === 'close' ? 'Efectivo contado' : 'Efectivo recibido'} (RD$)
            <input required type="number" inputMode="decimal" step="0.01" min={panel === 'pay' ? total/100 : 0} value={amount} placeholder="0.00" onChange={e => setAmount(e.target.value)}/></label>
          {panel === 'pay' && <button type="button" onClick={() => setAmount((total/100).toFixed(2))}>Monto exacto</button>}
          {panel !== 'open' && amount && <p className="text-lg font-semibold">{panel === 'close' ? 'Diferencia' : difference < 0 ? 'Falta' : 'Devuelta'} · {money(panel === 'close' ? difference : Math.abs(difference))}</p>}
        </>}
        {panel === 'ticket' && receipt && <>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            Cliente: <strong>{receipt.customerName || 'Consumidor final'}</strong>
            {receipt.customerTaxId ? ` · RNC/Cédula: ${receipt.customerTaxId}` : ''}
          </p>
          {Number(receipt.discountTotal ?? 0) > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Descuento: <strong>−{money(cents(receipt.discountTotal!))}</strong>
              {receipt.discountReason ? ` · ${receipt.discountReason}` : ''}
              {receipt.discountAuthorizedByName ? ` · Aut.: ${receipt.discountAuthorizedByName}` : ''}
            </p>
          )}
          <div className="flex gap-2">{[false,true].map(w => <button key={String(w)} type="button" aria-pressed={w===wide} onClick={() => setWide(w)}>{w?'80':'58'} mm</button>)}</div>
          <pre className="pos-ticket" data-wide={wide}>{wide ? receipt.ticket80mm : receipt.ticket58mm}{receipt.fiscalNumber
            ? (receipt.fiscalNumber.startsWith('E') ? '\nPENDIENTE DE FIRMA Y ENVÍO\nSIN VALOR FISCAL' : '')
            : '\nSIN VALOR FISCAL'}</pre>
          <button type="button" onClick={() => window.print()}>Imprimir</button>
          {canAuthorizeDiscount && (
            <PosReturnPanel
              receiptNumber={receipt.receiptNumber}
              items={receipt.items ?? []}
              returnedByLine={receipt.returnedByLine ?? {}}
              priorReturns={receipt.returns ?? []}
              activeSessionId={shift?.status === 'OPEN' ? shift.id : undefined}
              onCompleted={async () => {
                const updated = await apiGet<Ticket>(base + 'receipts/' + encodeURIComponent(receipt.receiptNumber));
                setReceipt(updated);
                if (shift?.id) {
                  try {
                    const updatedShift = await apiGet<Shift>(base + 'sessions/' + encodeURIComponent(shift.id));
                    setShift(updatedShift);
                  } catch {
                    // ignore shift refresh error if closed/different owner
                  }
                }
              }}
            />
          )}
          <button type="button" className="primary w-full" onClick={() => show(null)}>Listo</button>
        </>}
        {error && <p role="alert">{error}</p>}
        {panel && panel !== 'ticket' && panel !== 'held' && !(panel === 'lookup' && match && !match.customer && !canCreateCustomer) && <button type="submit" disabled={busy || ((Boolean(pending) || sequenceMissing) && panel === 'pay')} className="primary w-full">
          {busy ? 'Procesando…' : ({lookup:!match ? 'Buscar' : match.customer ? 'Seleccionar cliente' : 'Registrar y seleccionar',hold:'Guardar carrito',open:'Abrir o recuperar turno',pay:'Confirmar cobro',close:'Confirmar cierre',reprint:'Buscar ticket'})[panel]}</button>}
      </form>
    </dialog>
  </div>;
}
