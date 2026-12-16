import { useState } from 'react';
import { FileText, Plus, Search } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { daysBetween, formatINR } from '../utils/format';
import { useBackDismiss, useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';
import { PhysicalStockAuditPanel } from './Ops3sPanels';

interface SparesModuleProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}

type SparesTab = 'inventory' | 'po_grn' | 'vouchers' | 'movements' | 'otc' | 'stock_audit';

export function SparesModule({ store, onOpenDocument }: SparesModuleProps) {
  const { state } = store;
  const [tab, setTab] = useHistorySubTab<SparesTab>('spares', 'inventory');
  const [search, setSearch] = useState('');
  const [ageingFilter, setAgeingFilter] = useState<'all' | 'reorder' | 'slow' | 'fast'>('all');
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showOtcModal, setShowOtcModal] = useState(false);

  useBackDismiss(showPurchaseModal, () => setShowPurchaseModal(false), 'spares-purchase');
  useBackDismiss(showOtcModal, () => setShowOtcModal(false), 'spares-otc');

  // Purchase Parts form
  const [pPartNum, setPPartNum] = useState(state.spareParts[0]?.partNumber || '');
  const [pQty, setPQty] = useState(20);
  const [pCost, setPCost] = useState(260);
  const [pSupplier, setPSupplier] = useState<'TVS' | 'Local'>('TVS');
  const [pInvRef, setPInvRef] = useState('TVS-SP-2026-1492');

  // OTC Counter Sale form
  const [oCust, setOCust] = useState('');
  const [oMobile, setOMobile] = useState('');
  const [oPartNum, setOPartNum] = useState(state.spareParts[0]?.partNumber || '');
  const [oQty, setOQty] = useState(2);
  const [oMode, setOMode] = useState<'UPI' | 'Cash' | 'Card'>('UPI');

  const totalStockValue = state.spareParts.reduce((s, p) => s + p.currentQty * p.avgUnitCost, 0);
  const lowStockCount = state.spareParts.filter((p) => p.currentQty <= p.reorderLevel).length;
  const otcTotal = state.counterSales.reduce((s, c) => s + c.totalAmount, 0);

  const filteredParts = state.spareParts.filter((sp) => {
    const q = search.toLowerCase();
    const matchesQuery =
      !q ||
      sp.partNumber.toLowerCase().includes(q) ||
      sp.name.toLowerCase().includes(q) ||
      sp.binLocation.toLowerCase().includes(q);
    if (!matchesQuery) return false;
    const daysSlow = daysBetween(sp.lastMovedDate);
    if (ageingFilter === 'reorder') return sp.currentQty <= sp.reorderLevel;
    if (ageingFilter === 'slow') return daysSlow > 60;
    if (ageingFilter === 'fast') return daysSlow <= 30;
    return true;
  });

  const handlePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    store.purchaseSparePart({
      partNumber: pPartNum,
      qty: Number(pQty),
      unitCost: Number(pCost),
      supplierType: pSupplier,
      invoiceRef: pInvRef,
    });
    setShowPurchaseModal(false);
  };

  const handleOtcSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oCust.trim()) return;
    store.createCounterSale({
      customerName: oCust.trim(),
      mobile: oMobile.trim() || 'Walk-in',
      partNumber: oPartNum,
      qty: Number(oQty),
      paymentMode: oMode,
    });
    setOCust('');
    setOMobile('');
    setShowOtcModal(false);
    setTab('otc');
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Closing Stock Valuation (Moving Avg)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(totalStockValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{state.spareParts.length} active part SKUs</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Reorder Level Alerts</div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {lowStockCount} SKUs
          </div>
          <div className="mt-1 text-xs text-slate-500">At or below minimum stock level</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Workshop Parts Issue Vouchers</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {state.partsIssueVouchers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">100% job-card linked issues</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Over-the-Counter (OTC) Sales</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(otcTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{state.counterSales.length} counter bills</div>
        </div>
      </div>

      {/* Navigation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'inventory', label: 'Parts Ledger & Ageing' },
              {
                id: 'po_grn',
                label: `Supplier POs & GRN (${state.supplierOrders.filter((o) => o.status !== 'GRN Confirmed').length})`,
              },
              { id: 'vouchers', label: `Issue Vouchers (${state.partsIssueVouchers.length})` },
              { id: 'movements', label: `Stock Movement (${state.stockMovements.length})` },
              { id: 'otc', label: `Counter Sales (${state.counterSales.length})` },
              {
                id: 'stock_audit',
                label: `Stock Take (${state.stockAudits.filter((a) => a.status === 'Pending Approval').length})`,
              },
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

        {!store.currentPermissions.isReadOnly && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPurchaseModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Purchase Stock
            </button>
            <button
              type="button"
              onClick={() => setShowOtcModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Counter Sale
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: INVENTORY MASTER */}
      {tab === 'inventory' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search part number, name, bin..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All SKUs' },
                  { id: 'reorder', label: 'Reorder Alert' },
                  { id: 'fast', label: 'Fast-Moving (≤30d)' },
                  { id: 'slow', label: 'Slow-Moving (>60d)' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAgeingFilter(f.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                    ageingFilter === f.id
                      ? 'bg-slate-900 text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Part Number & Name</th>
                  <th className="py-2.5 px-4 text-left font-medium">Bin / Category / GST</th>
                  <th className="py-2.5 px-4 text-right font-medium">Closing Qty</th>
                  <th className="py-2.5 px-4 text-right font-medium">Moving Avg Cost</th>
                  <th className="py-2.5 px-4 text-right font-medium">MRP</th>
                  <th className="py-2.5 px-4 text-right font-medium">Stock Value</th>
                  <th className="py-2.5 px-6 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredParts.map((sp) => {
                  const isLow = sp.currentQty <= sp.reorderLevel;
                  const daysSlow = daysBetween(sp.lastMovedDate);
                  return (
                    <tr key={sp.partNumber} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">{sp.name}</div>
                        <div className="font-mono text-slate-500">
                          {sp.partNumber} · HSN {sp.hsn}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="font-mono">{sp.binLocation}</span> · {sp.category} · {sp.gstRate}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        <span className={isLow ? 'text-red-700' : 'text-slate-900'}>{sp.currentQty}</span>
                        <span className="text-slate-400 font-normal"> / ROL {sp.reorderLevel}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(sp.avgUnitCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(sp.mrp)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(sp.currentQty * sp.avgUnitCost)}
                      </td>
                      <td className="py-3 px-6 text-right font-medium">
                        {isLow ? (
                          <span className="text-red-700">Reorder Required</span>
                        ) : daysSlow > 60 ? (
                          <span className="text-amber-700">Slow-Moving ({daysSlow}d)</span>
                        ) : (
                          <span className="text-emerald-700">Healthy</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 1B: SUPPLIER POs & GRN RECEIPT */}
      {tab === 'po_grn' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Supplier Purchase Orders & GRN Confirmation
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Confirming GRN on dispatched supplier orders updates moving-average stock valuation and posts the Purchase Voucher with Input GST ITC automatically.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {state.supplierOrders.filter((o) => o.status === 'Dispatched').length} Ready for GRN
            </span>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">PO & Date</th>
                <th className="py-2.5 px-4 text-left font-medium">Supplier & Invoice</th>
                <th className="py-2.5 px-4 text-left font-medium">Part Ordered</th>
                <th className="py-2.5 px-4 text-right font-medium">Qty × Rate</th>
                <th className="py-2.5 px-4 text-right font-medium">Total Value</th>
                <th className="py-2.5 px-4 text-left font-medium">Status</th>
                <th className="py-2.5 px-6 text-right font-medium">GRN Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.supplierOrders.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono">
                    <div className="font-semibold text-slate-900">{po.id}</div>
                    <div className="text-slate-500">{po.date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{po.supplierName}</div>
                    <div className="font-mono text-slate-500">{po.invoiceNo || 'Invoice pending dispatch'}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{po.partName}</div>
                    <div className="font-mono text-slate-500">{po.partNumber}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {po.qty} × {formatINR(po.unitRate)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(po.totalValue)}
                  </td>
                  <td className="py-3 px-4 font-medium">
                    <span
                      className={
                        po.status === 'GRN Confirmed'
                          ? 'text-emerald-700'
                          : po.status === 'Dispatched'
                          ? 'text-blue-700'
                          : 'text-amber-700'
                      }
                    >
                      {po.status}
                    </span>
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    {po.status === 'Dispatched' && !store.currentPermissions.isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => store.confirmSupplierGrn(po.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                      >
                        Confirm GRN & Stock In
                      </button>
                    ) : po.status === 'GRN Confirmed' ? (
                      <span className="text-emerald-700 font-medium">Stock Posted</span>
                    ) : (
                      <span className="text-slate-400">Awaiting Dispatch</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: ISSUE VOUCHERS */}
      {tab === 'vouchers' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Voucher ID & Date</th>
                <th className="py-2.5 px-4 text-left font-medium">Job Card & Vehicle</th>
                <th className="py-2.5 px-4 text-left font-medium">Technician</th>
                <th className="py-2.5 px-4 text-right font-medium">Items</th>
                <th className="py-2.5 px-4 text-right font-medium">Total Value</th>
                <th className="py-2.5 px-6 text-right font-medium">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.partsIssueVouchers.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono">
                    <div className="font-semibold text-slate-900">{v.id}</div>
                    <div className="text-slate-500">{v.date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-mono font-medium text-slate-900">{v.jobCardId}</div>
                    <div className="text-slate-500">{v.model} · {v.registrationNo}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{v.technician}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{v.items.length}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(v.totalValue)}
                  </td>
                  <td className="py-3 px-6 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenDocument({ kind: 'parts_voucher', data: v })}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Print Voucher
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: STOCK MOVEMENT REGISTER */}
      {tab === 'movements' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Date & Ref</th>
                <th className="py-2.5 px-4 text-left font-medium">Part</th>
                <th className="py-2.5 px-4 text-left font-medium">Movement Type</th>
                <th className="py-2.5 px-4 text-right font-medium">Qty Delta</th>
                <th className="py-2.5 px-6 text-right font-medium">Cost Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.stockMovements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono">
                    <div className="text-slate-900 font-medium">{m.refDocId}</div>
                    <div className="text-slate-500">{m.date}{m.jobCardId ? ` · ${m.jobCardId}` : ''}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{m.partName}</div>
                    <div className="font-mono text-slate-500">{m.partNumber}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{m.type}</td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                      m.qtyDelta >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(m.totalValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: OTC COUNTER SALES */}
      {tab === 'otc' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Invoice & Date</th>
                <th className="py-2.5 px-4 text-left font-medium">Walk-in / Garage Buyer</th>
                <th className="py-2.5 px-4 text-left font-medium">Parts Sold</th>
                <th className="py-2.5 px-4 text-right font-medium">Taxable</th>
                <th className="py-2.5 px-4 text-right font-medium">GST</th>
                <th className="py-2.5 px-6 text-right font-medium">Total Collected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.counterSales.map((cs) => (
                <tr key={cs.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono">
                    <div className="font-semibold text-slate-900">{cs.id}</div>
                    <div className="text-slate-500">{cs.date} · {cs.paymentMode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{cs.customerName}</div>
                    <div className="font-mono text-slate-500">{cs.mobile}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {cs.items.map((i) => `${i.qty}× ${i.partName}`).join(', ')}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(cs.taxableValue)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(cs.gstAmount)}</td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(cs.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: PURCHASE PARTS */}
      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handlePurchase}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Purchase Spare Parts / Lubricants</h3>
            <p className="text-xs text-slate-500">
              Updates moving-average unit cost, records stock movement, and posts Purchase Voucher with Input GST ITC.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Part SKU</span>
                <select
                  value={pPartNum}
                  onChange={(e) => {
                    setPPartNum(e.target.value);
                    const found = state.spareParts.find((s) => s.partNumber === e.target.value);
                    if (found) setPCost(found.avgUnitCost);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {state.spareParts.map((sp) => (
                    <option key={sp.partNumber} value={sp.partNumber}>
                      {sp.partNumber} — {sp.name} (Stock: {sp.currentQty})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Quantity</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pQty}
                    onChange={(e) => setPQty(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Unit Purchase Cost (₹)</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={pCost}
                    onChange={(e) => setPCost(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Supplier</span>
                  <select
                    value={pSupplier}
                    onChange={(e) => setPSupplier(e.target.value as 'TVS' | 'Local')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    <option value="TVS">TVS Motor Company</option>
                    <option value="Local">Local Approved Supplier</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Supplier Invoice Ref</span>
                  <input
                    required
                    value={pInvRef}
                    onChange={(e) => setPInvRef(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPurchaseModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Receive Stock & Post
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: OTC COUNTER SALE */}
      {showOtcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleOtcSale}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Over-the-Counter (OTC) Parts Sale</h3>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Buyer / Garage Name</span>
                <input
                  required
                  value={oCust}
                  onChange={(e) => setOCust(e.target.value)}
                  placeholder="e.g., Mahadev Two-Wheeler Workshop"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Mobile</span>
                <input
                  value={oMobile}
                  onChange={(e) => setOMobile(e.target.value)}
                  placeholder="98261-XXXXX"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Select Part</span>
                <select
                  value={oPartNum}
                  onChange={(e) => setOPartNum(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {state.spareParts.map((sp) => (
                    <option key={sp.partNumber} value={sp.partNumber}>
                      {sp.name} (Avail: {sp.currentQty} · MRP {formatINR(sp.mrp)})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Quantity</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={oQty}
                    onChange={(e) => setOQty(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Payment Mode</span>
                  <select
                    value={oMode}
                    onChange={(e) => setOMode(e.target.value as 'UPI' | 'Cash' | 'Card')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowOtcModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Generate OTC Invoice
              </button>
            </div>
          </form>
        </div>
      )}
      {tab === 'stock_audit' && <PhysicalStockAuditPanel store={store} />}
    </div>
  );
}
