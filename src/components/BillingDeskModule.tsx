import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileText,
  Printer,
  Receipt,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { getVehicleGstRate, TVS_MODELS_CATALOG } from '../data/seedData';
import { ErpStore } from '../store/erpStore';
import { GstWarrantyScenario, NavSection } from '../types/erp';
import { formatINR } from '../utils/format';
import { useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';

interface BillingDeskModuleProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
  onNavigate: (tab: NavSection) => void;
}

type BillingTab = 'queue' | 'counter' | 'register' | 'accessories_quotes' | 'cash_closing';

export function BillingDeskModule({
  store,
  onOpenDocument,
  onNavigate,
}: BillingDeskModuleProps) {
  const { state, financials, currentUser, currentPermissions } = store;
  const isReadOnly = currentPermissions.isReadOnly;
  const isCashierOnly = currentUser.role === 'Cashier';

  const [tab, setTab] = useHistorySubTab<BillingTab>('billing', isCashierOnly ? 'counter' : 'queue');
  const [search, setSearch] = useState('');

  // Quick Workshop Billing mode
  const [wsPayMode, setWsPayMode] = useState<'UPI' | 'Cash' | 'Card' | 'Bank Transfer'>('UPI');

  // Quick OTC billing
  const [otcName, setOtcName] = useState('');
  const [otcMobile, setOtcMobile] = useState('');
  const [otcPartNo, setOtcPartNo] = useState(state.spareParts[0]?.partNumber || '');
  const [otcQty, setOtcQty] = useState(1);
  const [otcMode, setOtcMode] = useState<'UPI' | 'Cash' | 'Card'>('UPI');

  // Unified Payment Counter form
  const [collectKey, setCollectKey] = useState('');
  const [collectMode, setCollectMode] = useState<'UPI' | 'Cash' | 'Card' | 'Bank Transfer'>('UPI');
  const [collectRef, setCollectRef] = useState('');

  // Credit Release modal/inline
  const [crTarget, setCrTarget] = useState<{
    stream: 'Showroom Sale' | 'Workshop Job Card';
    docId: string;
    amount: number;
  } | null>(null);
  const [crReason, setCrReason] = useState('');

  // Proforma Quotation form
  const [qCustomer, setQCustomer] = useState('');
  const [qMobile, setQMobile] = useState('');
  const [qModelIdx, setQModelIdx] = useState(0);
  const [qIns, setQIns] = useState(6400);
  const [qRto, setQRto] = useState(9800);
  const [qAcc, setQAcc] = useState(2200);
  const [qDisc, setQDisc] = useState(0);

  // Accessory Invoice form
  const [accCustomer, setAccCustomer] = useState('');
  const [accMobile, setAccMobile] = useState('');
  const [accVin, setAccVin] = useState('');
  const [accItemName, setAccItemName] = useState('TVS Genuine Crash Guard & Seat Cover Pack');
  const [accHsn, setAccHsn] = useState('87141090');
  const [accQty, setAccQty] = useState(1);
  const [accPrice, setAccPrice] = useState(2450);
  const [accGst, setAccGst] = useState(18);
  const [accMode, setAccMode] = useState<'UPI' | 'Cash' | 'Card' | 'Bank Transfer'>('UPI');
  const [accPaid, setAccPaid] = useState(true);

  // Cash Drawer closing
  const [countedCash, setCountedCash] = useState<number>(financials.cashBalance);

  // Derived Billing Queues
  const activeBookings = state.bookings.filter((b) => b.status === 'Active');
  const readyJobCards = state.jobCards.filter(
    (j) => j.stage === 'Ready for Billing' && !j.customerInvoiceId
  );

  // Unified Collectible Items across all 3 streams
  const estimateJcTotal = (jcId: string) => {
    const jc = state.jobCards.find((j) => j.id === jcId);
    if (!jc) return 0;
    if (jc.customerInvoiceTotal > 0) return jc.customerInvoiceTotal;
    const lab = jc.labourLines.filter((l) => l.bearer === 'Customer').reduce((s, l) => s + l.amount, 0);
    const parts = jc.partLines
      .filter((p) => p.bearer === 'Customer')
      .reduce((s, p) => s + p.unitPrice * p.qty * (1 + p.gstRate / 100), 0);
    return Math.round(lab * 1.18 + parts + jc.washingCharge * 1.18);
  };

  interface CollectibleRow {
    key: string;
    stream: 'Showroom Sale' | 'Workshop Job Card' | 'Accessory Invoice';
    docId: string;
    partyName: string;
    subtitle: string;
    amountDue: number;
    creditReleaseApprovedBy?: string;
  }

  const collectibles: CollectibleRow[] = [
    ...state.vehicleSales
      .map((s) => {
        const cust = state.customers.find((c) => c.id === s.customerId);
        const due =
          s.customerBalanceDue ??
          Math.max(0, s.totalCustomerCollectible - s.bookingAdjusted - s.customerDownPayment - s.financeAmount);
        return {
          key: `SALE:${s.id}`,
          stream: 'Showroom Sale' as const,
          docId: s.id,
          partyName: cust?.name || s.customerId,
          subtitle: `VIN ${s.vin} · On-Road ${formatINR(s.totalCustomerCollectible)}`,
          amountDue: due,
          creditReleaseApprovedBy: s.creditReleaseApprovedBy,
        };
      })
      .filter((row) => row.amountDue > 0),
    ...state.jobCards
      .filter((j) => !j.customerPaid && j.stage !== 'Reception')
      .map((j) => {
        const cust = state.customers.find((c) => c.id === j.customerId);
        return {
          key: `JC:${j.id}`,
          stream: 'Workshop Job Card' as const,
          docId: j.id,
          partyName: cust?.name || j.customerId,
          subtitle: `${j.model} (${j.registrationNo}) · ${j.stage}`,
          amountDue: estimateJcTotal(j.id),
          creditReleaseApprovedBy: j.creditReleaseApprovedBy,
        };
      })
      .filter((row) => row.amountDue > 0),
    ...state.accessoryInvoices
      .filter((a) => !a.paymentPaid)
      .map((a) => ({
        key: `ACC:${a.id}`,
        stream: 'Accessory Invoice' as const,
        docId: a.id,
        partyName: a.customerName,
        subtitle: `Accessories (${a.items.length} item${a.items.length === 1 ? '' : 's'})${a.vin ? ` · VIN ${a.vin}` : ''}`,
        amountDue: a.totalAmount,
      })),
  ];

  const totalCollectible = collectibles.reduce((s, c) => s + c.amountDue, 0);
  const totalInflows = state.payments
    .filter((p) => p.direction === 'Inflow')
    .reduce((s, p) => s + p.amount, 0);

  const canCreateVehicleOrServiceInv = !isReadOnly && !isCashierOnly;

  const handleQuickOtc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otcName.trim() || !otcPartNo) return;
    store.createCounterSale({
      customerName: otcName.trim(),
      mobile: otcMobile.trim() || '98261 00000',
      partNumber: otcPartNo,
      qty: Number(otcQty) || 1,
      paymentMode: otcMode,
    });
    setOtcName('');
    setOtcMobile('');
    setOtcQty(1);
  };

  const handleCollectSubmit = (e: React.FormEvent, row: CollectibleRow) => {
    e.preventDefault();
    const res = store.collectUnifiedPayment({
      stream: row.stream,
      docId: row.docId,
      amount: row.amountDue,
      mode: collectMode,
      reference: collectRef,
    });
    if (res.ok) {
      setCollectKey('');
      setCollectRef('');
    }
  };

  const handleCreditReleaseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!crTarget || !crReason.trim()) return;
    const res = store.requestCreditRelease({
      refDocId: crTarget.docId,
      stream: crTarget.stream,
      amountOutstanding: crTarget.amount,
      justification: crReason.trim(),
    });
    if (res.ok) {
      setCrTarget(null);
      setCrReason('');
    }
  };

  const handleCreateQuotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qCustomer.trim()) return;
    const m = TVS_MODELS_CATALOG[qModelIdx] || TVS_MODELS_CATALOG[0];
    const res = store.createShowroomQuotation({
      customerName: qCustomer,
      mobile: qMobile || '98261 00000',
      model: m.model,
      variant: m.variant,
      colour: m.colour,
      exShowroomPrice: m.price,
      gstRate: getVehicleGstRate(m.model),
      insuranceEstimate: Number(qIns) || 0,
      rtoEstimate: Number(qRto) || 0,
      accessoriesEstimate: Number(qAcc) || 0,
      indicativeDiscount: Number(qDisc) || 0,
    });
    if (res.ok && res.quotation) {
      setQCustomer('');
      setQMobile('');
      onOpenDocument({ kind: 'quotation', data: res.quotation });
    }
  };

  const handleCreateAccessoryInv = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accCustomer.trim() || !accItemName.trim()) return;
    const res = store.createAccessoryInvoice({
      customerName: accCustomer,
      mobile: accMobile || '98261 00000',
      vin: accVin || undefined,
      items: [
        {
          name: accItemName.trim(),
          hsn: accHsn.trim() || '87141090',
          qty: Number(accQty) || 1,
          unitPrice: Number(accPrice) || 0,
          gstRate: Number(accGst) || 18,
        },
      ],
      paymentMode: accMode,
      paymentPaid: accPaid,
    });
    if (res.ok && res.invoice) {
      setAccCustomer('');
      setAccMobile('');
      setAccVin('');
      onOpenDocument({ kind: 'accessory_invoice', data: res.invoice });
    }
  };

  // Unified Printable Document Register
  const queryLower = search.trim().toLowerCase();
  const unifiedDocs: {
    id: string;
    date: string;
    type: string;
    party: string;
    amount: number;
    status: string;
    doc: ActiveDocument;
  }[] = [
    ...state.vehicleSales.map((s) => ({
      id: s.id,
      date: s.date,
      type: 'Vehicle Tax Invoice',
      party: state.customers.find((c) => c.id === s.customerId)?.name || s.customerId,
      amount: s.totalCustomerCollectible,
      status: s.financed ? (s.financeDisbursed ? 'Financed · Disbursed' : 'Finance Pending UTR') : 'Settled',
      doc: { kind: 'vehicle_invoice', data: s } as ActiveDocument,
    })),
    ...state.jobCards
      .filter((j) => Boolean(j.customerInvoiceId))
      .map((j) => ({
        id: j.customerInvoiceId!,
        date: j.date,
        type: 'Service Tax Invoice',
        party: state.customers.find((c) => c.id === j.customerId)?.name || j.customerId,
        amount: j.customerInvoiceTotal,
        status: j.customerPaid ? `Paid (${j.customerPaymentMode || 'Counter'})` : j.creditReleaseApprovedBy ? 'Credit Release' : 'Payment Due',
        doc: { kind: 'service_invoice', data: j } as ActiveDocument,
      })),
    ...state.counterSales.map((c) => ({
      id: c.id,
      date: c.date,
      type: 'Spares OTC Invoice',
      party: c.customerName,
      amount: c.totalAmount,
      status: `Paid (${c.paymentMode})`,
      doc: { kind: 'otc_invoice', data: c } as ActiveDocument,
    })),
    ...state.accessoryInvoices.map((a) => ({
      id: a.id,
      date: a.date,
      type: 'Accessory Tax Invoice',
      party: a.customerName,
      amount: a.totalAmount,
      status: a.paymentPaid ? `Paid (${a.paymentMode})` : 'Payment Due',
      doc: { kind: 'accessory_invoice', data: a } as ActiveDocument,
    })),
    ...state.bookings.map((b) => ({
      id: b.id,
      date: b.date,
      type: 'Booking Advance Receipt',
      party: state.customers.find((c) => c.id === b.customerId)?.name || b.customerId,
      amount: b.bookingAmount,
      status: b.status,
      doc: { kind: 'booking_receipt', data: b } as ActiveDocument,
    })),
    ...state.quotations.map((q) => ({
      id: q.id,
      date: q.date,
      type: 'Proforma Quotation',
      party: q.customerName,
      amount: q.totalOnRoadEstimate,
      status: `${q.status} (Valid ${q.validUntil})`,
      doc: { kind: 'quotation', data: q } as ActiveDocument,
    })),
    ...state.creditNotes.map((cn) => ({
      id: cn.id,
      date: cn.date,
      type: 'GST Credit Note',
      party: cn.customerName,
      amount: -cn.totalCredit,
      status: cn.status,
      doc: { kind: 'credit_note', data: cn } as ActiveDocument,
    })),
  ].filter(
    (d) =>
      !queryLower ||
      d.id.toLowerCase().includes(queryLower) ||
      d.party.toLowerCase().includes(queryLower) ||
      d.type.toLowerCase().includes(queryLower)
  );

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Pending Billing Queue</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {activeBookings.length + readyJobCards.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {activeBookings.length} showroom booking{activeBookings.length === 1 ? '' : 's'} · {readyJobCards.length} ready job card{readyJobCards.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Open Counter Collectibles</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {formatINR(totalCollectible)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {collectibles.length} open bill{collectibles.length === 1 ? '' : 's'} across Showroom, Workshop & Accessories
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Receipts Collected</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
            {formatINR(totalInflows)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Cash drawer: {formatINR(financials.cashBalance)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Controlled Printable Documents</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {unifiedDocs.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            QR-coded invoices, receipts, quotes & credit notes
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'queue', label: `Pending Billing (${activeBookings.length + readyJobCards.length})` },
              { id: 'counter', label: `Payment Counter (${collectibles.length})` },
              { id: 'register', label: `All Invoices & QR Print (${unifiedDocs.length})` },
              { id: 'accessories_quotes', label: `Accessories & Quotations (${state.quotations.length + state.accessoryInvoices.length})` },
              { id: 'cash_closing', label: 'Cash Closing' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: PENDING BILLING QUEUE */}
      {tab === 'queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Ready-for-Billing Workshop Job Cards */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Workshop Job Cards Ready for Billing</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  FQI-cleared jobs ready for Split Service Tax Invoice & TVS Claims
                </p>
              </div>
              <select
                value={wsPayMode}
                onChange={(e) => setWsPayMode(e.target.value as typeof wsPayMode)}
                className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
            <div className="divide-y divide-slate-100">
              {readyJobCards.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">
                  No FQI-cleared Job Cards pending billing right now.
                </div>
              ) : (
                readyJobCards.map((jc) => {
                  const cust = state.customers.find((c) => c.id === jc.customerId);
                  const est = estimateJcTotal(jc.id);
                  return (
                    <div key={jc.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-xs text-slate-500">
                          {jc.id} · {jc.registrationNo} · {jc.primaryCategory}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">
                          {cust?.name || jc.customerId} — {jc.model}
                        </div>
                        <div className="text-xs text-slate-500">
                          Advisor: {jc.serviceAdvisor} · Est. Customer Bill:{' '}
                          <span className="font-mono font-semibold text-slate-900">{formatINR(est)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDocument({ kind: 'job_card', data: jc })}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          Job Card
                        </button>
                        {canCreateVehicleOrServiceInv && (
                          <button
                            type="button"
                            onClick={() =>
                              store.billAndSettleJobCard(
                                jc.id,
                                wsPayMode,
                                'S1: Free customer replacement on behalf of TVS (No customer GST)' as GstWarrantyScenario
                              )
                            }
                            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                          >
                            Generate Split Invoice
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Showroom Bookings + Quick OTC Spares */}
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Active Showroom Bookings Ready to Invoice</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Advance receipted in A/c 2101 · Convert to Vehicle Tax Invoice in Showroom
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {activeBookings.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500 text-center">
                    No active showroom bookings awaiting conversion.
                  </div>
                ) : (
                  activeBookings.map((b) => {
                    const cust = state.customers.find((c) => c.id === b.customerId);
                    return (
                      <div key={b.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs text-slate-500">
                            {b.id} · Advance {formatINR(b.bookingAmount)} ({b.paymentMode})
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5">
                            {cust?.name || b.customerId} — {b.model} ({b.colour})
                          </div>
                          <div className="text-xs text-slate-500">
                            VIN: {b.allocatedVin || 'Pending Allocation'} · Expected {b.expectedDeliveryDate}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDocument({ kind: 'booking_receipt', data: b })}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            Receipt
                          </button>
                          {store.currentPermissions.allowedTabs.includes('showroom') && (
                            <button
                              type="button"
                              onClick={() => onNavigate('showroom')}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                            >
                              Open Vehicle Invoicing →
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Quick Spare Parts OTC Billing */}
            {!isReadOnly && (
              <form onSubmit={handleQuickOtc} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Quick Spare Parts OTC Counter Invoice</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Deducts store stock, computes GST, posts balanced Sales Voucher & Cash/UPI receipt
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input
                    required
                    value={otcName}
                    onChange={(e) => setOtcName(e.target.value)}
                    placeholder="Walk-in Customer / Garage Name"
                    className="px-3 py-2 border border-slate-200 rounded-md"
                  />
                  <input
                    value={otcMobile}
                    onChange={(e) => setOtcMobile(e.target.value)}
                    placeholder="Mobile Number"
                    className="px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                  <select
                    value={otcPartNo}
                    onChange={(e) => setOtcPartNo(e.target.value)}
                    className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    {state.spareParts.map((sp) => (
                      <option key={sp.partNumber} value={sp.partNumber}>
                        {sp.name} ({sp.partNumber}) · Stock {sp.currentQty} · MRP {formatINR(sp.mrp)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={otcQty}
                    onChange={(e) => setOtcQty(Number(e.target.value))}
                    className="px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                  <select
                    value={otcMode}
                    onChange={(e) => setOtcMode(e.target.value as typeof otcMode)}
                    className="px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                  >
                    Generate OTC Tax Invoice
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: UNIFIED PAYMENT COUNTER (ALL 3 STREAMS + CREDIT RELEASE) */}
      {tab === 'counter' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Unified Payment Counter — Showroom, Workshop & Accessory Collectibles
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Invoice totals are locked at cash counter. Unpaid vehicle releases require explicit Maker-Checker Credit Release approval.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {collectibles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto mb-2" />
                All active Showroom, Workshop, and Accessory customer bills are settled.
              </div>
            ) : (
              collectibles.map((row) => {
                const isExpanded = collectKey === row.key;
                return (
                  <div key={row.key} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          {row.stream} · {row.docId}
                          {row.creditReleaseApprovedBy && (
                            <span className="text-amber-700 font-semibold">
                              {' '}· Credit Release: {row.creditReleaseApprovedBy}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">{row.partyName}</div>
                        <div className="text-xs text-slate-500">{row.subtitle}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-xs text-slate-500">Fixed Collectible</div>
                          <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                            {formatINR(row.amountDue)}
                          </div>
                        </div>
                        {!isReadOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => setCollectKey(isExpanded ? '' : row.key)}
                              className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                            >
                              {isExpanded ? 'Close' : 'Collect Receipt'}
                            </button>
                            {row.stream !== 'Accessory Invoice' && !row.creditReleaseApprovedBy && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCrTarget({
                                    stream: row.stream as 'Showroom Sale' | 'Workshop Job Card',
                                    docId: row.docId,
                                    amount: row.amountDue,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 whitespace-nowrap"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                Credit Release
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <form
                        onSubmit={(e) => handleCollectSubmit(e, row)}
                        className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs"
                      >
                        <div>
                          <label className="block text-slate-600 mb-1">Payment Mode</label>
                          <select
                            value={collectMode}
                            onChange={(e) => setCollectMode(e.target.value as typeof collectMode)}
                            className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                          >
                            <option value="UPI">UPI (UTR Required)</option>
                            <option value="Cash">Cash</option>
                            <option value="Card">POS Card</option>
                            <option value="Bank Transfer">NEFT / IMPS</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            {collectMode === 'Cash' ? 'Cash Slip Memo' : 'Verified UTR / POS Slip Ref'}
                          </label>
                          <input
                            value={collectRef}
                            onChange={(e) => setCollectRef(e.target.value)}
                            placeholder={collectMode === 'Cash' ? 'Optional memo' : 'e.g. UPI-634109921'}
                            className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                          />
                        </div>
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Post Receipt ({formatINR(row.amountDue)})
                        </button>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {crTarget && (
            <form
              onSubmit={handleCreditReleaseSubmit}
              className="p-5 border-t border-amber-200 bg-amber-50/50 space-y-3 text-xs"
            >
              <div className="flex items-center gap-2 font-semibold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                Request Authorised Credit Release for {crTarget.docId} ({formatINR(crTarget.amount)} unpaid)
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  required
                  value={crReason}
                  onChange={(e) => setCrReason(e.target.value)}
                  placeholder="Justification (e.g. Corporate fleet credit 7 days / Bank UTR in transit)"
                  className="flex-1 min-w-[260px] px-3 py-2 bg-white border border-amber-300 rounded-md"
                />
                <button
                  type="submit"
                  className="px-4 py-2 font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 whitespace-nowrap"
                >
                  Submit for Manager Approval
                </button>
                <button
                  type="button"
                  onClick={() => setCrTarget(null)}
                  className="px-3 py-2 font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: UNIFIED ALL INVOICES & QR PRINT REGISTER */}
      {tab === 'register' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                All Dealership Invoices, Receipts, Quotations & Credit Notes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every document renders with GST breakdown, version control, and scannable verification QR code
              </p>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter doc ID, customer, type"
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md w-64"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Document ID & Date</th>
                  <th className="py-2.5 px-4 text-left font-medium">Type</th>
                  <th className="py-2.5 px-4 text-left font-medium">Customer / Party</th>
                  <th className="py-2.5 px-4 text-left font-medium">Status</th>
                  <th className="py-2.5 px-4 text-right font-medium">Amount</th>
                  <th className="py-2.5 px-6 text-right font-medium">Print / QR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {unifiedDocs.map((row) => (
                  <tr key={`${row.type}-${row.id}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <div className="font-mono font-semibold text-slate-900">{row.id}</div>
                      <div className="font-mono text-slate-500">{row.date}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-medium">{row.type}</td>
                    <td className="py-3 px-4 text-slate-900">{row.party}</td>
                    <td className="py-3 px-4 text-slate-600">{row.status}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(row.amount)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(row.doc)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print / QR
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: STANDALONE ACCESSORY INVOICES & PROFORMA QUOTATIONS */}
      {tab === 'accessories_quotes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Proforma Quotation Builder */}
          <form onSubmit={handleCreateQuotation} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Create Showroom On-Road Quotation / Proforma
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Zero GL or stock impact · Prints with 7-day validity and indicative GST breakup
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input
                required
                value={qCustomer}
                onChange={(e) => setQCustomer(e.target.value)}
                placeholder="Customer Full Name"
                className="px-3 py-2 border border-slate-200 rounded-md"
              />
              <input
                value={qMobile}
                onChange={(e) => setQMobile(e.target.value)}
                placeholder="Mobile Number"
                className="px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
              <select
                value={qModelIdx}
                onChange={(e) => setQModelIdx(Number(e.target.value))}
                className="col-span-2 px-3 py-2 border border-slate-200 rounded-md bg-white"
              >
                {TVS_MODELS_CATALOG.map((m, idx) => (
                  <option key={m.model} value={idx}>
                    {m.model} {m.variant} ({m.colour}) — Ex-Showroom {formatINR(m.price)}
                  </option>
                ))}
              </select>
              <label className="space-y-1">
                <span className="text-slate-600">Insurance Est. (₹)</span>
                <input
                  type="number"
                  value={qIns}
                  onChange={(e) => setQIns(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">RTO & HSRP Est. (₹)</span>
                <input
                  type="number"
                  value={qRto}
                  onChange={(e) => setQRto(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Accessories Pack (₹)</span>
                <input
                  type="number"
                  value={qAcc}
                  onChange={(e) => setQAcc(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Indicative Offer (₹)</span>
                <input
                  type="number"
                  value={qDisc}
                  onChange={(e) => setQDisc(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isReadOnly}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                Issue & Print Quotation
              </button>
            </div>
          </form>

          {/* Standalone Accessory Tax Invoice */}
          <form onSubmit={handleCreateAccessoryInv} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Standalone Genuine Accessory Tax Invoice
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Posts balanced Sales Voucher (Cr 3003 Accessories Sales + Cr 2201 Output GST) separately from Vehicle Invoice
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input
                required
                value={accCustomer}
                onChange={(e) => setAccCustomer(e.target.value)}
                placeholder="Customer Name"
                className="px-3 py-2 border border-slate-200 rounded-md"
              />
              <input
                value={accMobile}
                onChange={(e) => setAccMobile(e.target.value)}
                placeholder="Mobile Number"
                className="px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
              <input
                value={accVin}
                onChange={(e) => setAccVin(e.target.value)}
                placeholder="Optional Vehicle VIN"
                className="col-span-2 px-3 py-2 border border-slate-200 rounded-md font-mono"
              />
              <input
                required
                value={accItemName}
                onChange={(e) => setAccItemName(e.target.value)}
                placeholder="Accessory Description"
                className="col-span-2 px-3 py-2 border border-slate-200 rounded-md"
              />
              <label className="space-y-1">
                <span className="text-slate-600">HSN Code</span>
                <input
                  value={accHsn}
                  onChange={(e) => setAccHsn(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Unit Taxable Rate (₹)</span>
                <input
                  type="number"
                  value={accPrice}
                  onChange={(e) => setAccPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Qty / GST %</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={accQty}
                    onChange={(e) => setAccQty(Number(e.target.value))}
                    className="w-1/2 px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                  <select
                    value={accGst}
                    onChange={(e) => setAccGst(Number(e.target.value))}
                    className="w-1/2 px-2 py-2 border border-slate-200 rounded-md bg-white font-mono"
                  >
                    <option value={18}>18%</option>
                    <option value={5}>5%</option>
                  </select>
                </div>
              </label>
              <label className="space-y-1">
                <span className="text-slate-600">Settlement</span>
                <select
                  value={accMode}
                  onChange={(e) => setAccMode(e.target.value as typeof accMode)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={accPaid}
                onChange={(e) => setAccPaid(e.target.checked)}
              />
              Mark paid immediately (uncheck to send to Cashier Payment Counter)
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isReadOnly}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Receipt className="w-3.5 h-3.5" />
                Post Accessory Tax Invoice
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 5: CASH CLOSING & HANDOVER */}
      {tab === 'cash_closing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              store.submitCashClosing(Number(countedCash));
            }}
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">End-of-Day Cash Drawer Handover</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Any cash shortage automatically triggers a Maker-Checker approval routed to Accounts Manager / Owner
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-md p-4">
              <div>
                <div className="text-slate-500">System Cash Book Balance</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatINR(financials.cashBalance)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Counted Variance</div>
                <div
                  className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                    countedCash - financials.cashBalance < 0
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatINR(countedCash - financials.cashBalance)}
                </div>
              </div>
            </div>
            <label className="block text-xs space-y-1">
              <span className="font-medium text-slate-700">Physical Counted Cash in Drawer (₹)</span>
              <input
                type="number"
                value={countedCash}
                onChange={(e) => setCountedCash(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={isReadOnly}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              Submit Shift Cash Closing
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Recent Cash Handover Log</h3>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {state.cashHandovers.map((ch) => (
                <div key={ch.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">{ch.id} · {ch.date}</div>
                    <div className="text-slate-600">{ch.cashierName} · {ch.status}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-slate-900">{formatINR(ch.countedCash)}</div>
                    <div className={ch.variance < 0 ? 'text-red-700' : 'text-emerald-700'}>
                      Var: {formatINR(ch.variance)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
