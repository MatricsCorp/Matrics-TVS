import { useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Package,
  PhoneCall,
  Play,
  Plus,
  Receipt,
  ScanLine,
  Search,
  Wrench,
} from 'lucide-react';
import { TECHNICIANS, TVS_MODELS_CATALOG } from '../data/seedData';
import { ErpStore } from '../store/erpStore';
import { JobCategory, SalesLead } from '../types/erp';
import { formatINR } from '../utils/format';

interface WorkbenchProps {
  store: ErpStore;
}

/* ============================================================================
 * 1. TECHNICIAN WORKBENCH — "My Assigned Jobs" (Zero ERP clutter / billing)
 * ============================================================================ */
export function TechnicianWorkbench({ store }: WorkbenchProps) {
  const { state, currentUser } = store;
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [partNo, setPartNo] = useState(state.spareParts[0]?.partNumber || '');
  const [partQty, setPartQty] = useState(1);
  const [diagNote, setDiagNote] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const myJobs = state.jobCards.filter(
    (j) =>
      j.technicianEmployeeId === currentUser.id ||
      j.technician.toLowerCase().includes(currentUser.fullName.toLowerCase())
  );

  const activeJobs = myJobs.filter((j) => j.stage !== 'Billed & Delivered');
  const completedJobs = myJobs.filter((j) => j.stage === 'Billed & Delivered');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleRequestPart = (jobCardId: string) => {
    if (!partNo || partQty <= 0) return;
    store.technicianRequestPart(jobCardId, partNo, partQty);
    notify(`Part request sent to Storekeeper for ${jobCardId}.`);
    setSelectedJobId(null);
    setPartQty(1);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">
            Technician Mobile View · Employee ID {currentUser.id} · Zero Billing Access
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
            My Assigned Jobs — {currentUser.fullName}
          </h2>
        </div>
        <div className="flex items-center gap-6 text-right font-mono tabular-nums">
          <div>
            <div className="text-xs text-slate-500">Active</div>
            <div className="text-xl font-bold text-blue-700">{activeJobs.length}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Completed</div>
            <div className="text-xl font-bold text-emerald-700">{completedJobs.length}</div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="bg-white border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {activeJobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          No open jobs currently assigned to {currentUser.fullName}. Check with the Service Advisor or Workshop Supervisor for bay allocation.
        </div>
      ) : (
        <div className="space-y-4">
          {activeJobs.map((jc) => {
            const isRequesting = selectedJobId === jc.id;
            return (
              <div key={jc.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {jc.id} · {jc.registrationNo} · {jc.odometerKm.toLocaleString('en-IN')} km
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                      {jc.model}
                    </h3>
                  </div>
                  <div className="text-xs font-medium text-slate-700">
                    {jc.stage} · Promised {jc.promisedTime}
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-sm text-slate-800">
                  <div className="text-xs font-medium text-slate-500 mb-1">Customer Complaint & Instructions</div>
                  {jc.complaints}
                </div>

                {jc.technicianNotes && (
                  <div className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">Diagnostic Note:</span> {jc.technicianNotes}
                  </div>
                )}

                {/* Issued & Requested Parts (Quantities Only — Zero Pricing!) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="font-medium text-slate-700 mb-1.5">Approved Tasks</div>
                    {jc.labourLines.length === 0 ? (
                      <div className="text-slate-400">No labour tasks listed yet.</div>
                    ) : (
                      <ul className="space-y-1 text-slate-600">
                        {jc.labourLines.map((l) => (
                          <li key={l.id}>
                            {l.opCode} — {l.description}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="font-medium text-slate-700 mb-1.5">Parts Issued & Requested</div>
                    {jc.partLines.length === 0 && (!jc.partRequests || jc.partRequests.length === 0) ? (
                      <div className="text-slate-400">No parts issued yet.</div>
                    ) : (
                      <ul className="space-y-1 text-slate-600 font-mono">
                        {jc.partLines.map((p) => (
                          <li key={p.id}>
                            {p.qty}x {p.partName} (Issued)
                          </li>
                        ))}
                        {(jc.partRequests || [])
                          .filter((r) => r.status === 'Requested')
                          .map((r) => (
                            <li key={r.id} className="text-amber-700">
                              {r.qty}x {r.partName} (Pending Store)
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Large Touch-Friendly Technician Action Buttons */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  {jc.stage !== 'In Repair' && jc.stage !== 'Quality Check' && jc.stage !== 'Ready for Billing' && (
                    <button
                      type="button"
                      onClick={() => {
                        store.technicianUpdateJob(jc.id, 'In Repair', diagNote || jc.technicianNotes);
                        notify(`Started repair on ${jc.id} (${jc.model}).`);
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Play className="w-4 h-4" />
                      Start Job
                    </button>
                  )}

                  {jc.stage === 'In Repair' && (
                    <button
                      type="button"
                      onClick={() => {
                        store.technicianUpdateJob(
                          jc.id,
                          'Quality Check',
                          diagNote.trim() || 'Repair work completed and road-test ready.'
                        );
                        setDiagNote('');
                        notify(`${jc.id} marked Work Completed and routed to Quality Check.`);
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Report Work Completed
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedJobId(isRequesting ? null : jc.id)}
                    className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200/70 whitespace-nowrap"
                  >
                    <Package className="w-4 h-4" />
                    Request Parts
                  </button>
                </div>

                {isRequesting && (
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
                    <div className="text-xs font-semibold text-slate-800">
                      Send Part Request to Storekeeper (No Stock Editing)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={partNo}
                        onChange={(e) => setPartNo(e.target.value)}
                        className="sm:col-span-2 bg-white border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900"
                      >
                        {state.spareParts.map((sp) => (
                          <option key={sp.partNumber} value={sp.partNumber}>
                            {sp.partNumber} — {sp.name} (Bin {sp.binLocation} · {sp.currentQty} avail)
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={partQty}
                        onChange={(e) => setPartQty(Number(e.target.value))}
                        className="bg-white border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="Optional diagnostic note (e.g., worn front disc pad)"
                      value={diagNote}
                      onChange={(e) => setDiagNote(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-md px-3 py-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(null)}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestPart(jc.id)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
                      >
                        Submit Part Request
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. CASHIER WORKBENCH — Payment Counter POS & Daily Cash Closing (Zero P&L/GL)
 * ============================================================================ */
export function CashierWorkbench({ store }: WorkbenchProps) {
  const { state, financials, currentUser } = store;
  const [search, setSearch] = useState('');
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [mode, setMode] = useState<'Cash' | 'UPI' | 'Card' | 'Bank Transfer'>('UPI');
  const [paymentRef, setPaymentRef] = useState('');
  const [countedCash, setCountedCash] = useState<number>(financials.cashBalance);
  const [feedback, setFeedback] = useState<string | null>(null);

  const unpaidJobs = state.jobCards.filter((j) => !j.customerPaid && j.stage !== 'Reception');
  const filteredUnpaid = unpaidJobs.filter((j) => {
    const cust = state.customers.find((c) => c.id === j.customerId);
    const q = search.toLowerCase();
    return (
      !q ||
      j.id.toLowerCase().includes(q) ||
      j.registrationNo.toLowerCase().includes(q) ||
      (cust?.name.toLowerCase().includes(q) ?? false)
    );
  });

  const estimateJobTotal = (jcId: string) => {
    const jc = state.jobCards.find((j) => j.id === jcId);
    if (!jc) return 0;
    if (jc.customerInvoiceTotal > 0) return jc.customerInvoiceTotal;
    const labour = jc.labourLines
      .filter((l) => l.bearer === 'Customer')
      .reduce((s, l) => s + l.amount, 0);
    const parts = jc.partLines
      .filter((p) => p.bearer === 'Customer')
      .reduce((s, p) => s + p.unitPrice * p.qty * (1 + p.gstRate / 100), 0);
    return Math.round(labour * 1.18 + parts + jc.washingCharge * 1.18);
  };

  const todayReceipts = state.payments.filter((p) => p.direction === 'Inflow');
  const todayCashIn = todayReceipts
    .filter((p) => p.mode === 'Cash')
    .reduce((s, p) => s + p.amount, 0);
  const todayDigitalIn = todayReceipts
    .filter((p) => p.mode !== 'Cash')
    .reduce((s, p) => s + p.amount, 0);

  const handleCollect = (e: React.FormEvent) => {
    e.preventDefault();
    const jc = state.jobCards.find((j) => j.id === selectedJobId);
    if (!jc) return;
    if (mode !== 'Cash' && !paymentRef.trim()) {
      setFeedback('UPI / Card / Bank payments require a verified UTR or terminal reference number.');
      return;
    }
    const cust = state.customers.find((c) => c.id === jc.customerId);
    const due = estimateJobTotal(jc.id);
    if (due <= 0) return;
    store.collectCounterPayment({
      sourceDocId: jc.customerInvoiceId || jc.id,
      partyName: cust?.name || 'Walk-in Customer',
      department: 'Workshop',
      amount: due,
      mode,
      reference: mode === 'Cash' ? `CASH-${jc.id}` : paymentRef.trim(),
      jobCardId: jc.id,
    });
    setFeedback(`Receipt posted for ${jc.id} (${formatINR(due)} via ${mode}).`);
    setSelectedJobId('');
    setPaymentRef('');
  };

  const handleCloseDrawer = (e: React.FormEvent) => {
    e.preventDefault();
    store.submitCashClosing(Number(countedCash));
    const diff = Number(countedCash) - financials.cashBalance;
    if (diff < 0) {
      setFeedback(
        `Cash shortage of ${formatINR(Math.abs(diff))} recorded and automatically routed to Accounts Manager / Owner via Maker-Checker (self-approval blocked).`
      );
    } else {
      setFeedback('Cash drawer closing balanced and handover logged.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Cashier POS Metrics (Drawer Only — Zero P&L / Balance Sheet) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Current Cash Drawer Balance</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(financials.cashBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Cashier: {currentUser.fullName}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Cash Receipts Logged</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {formatINR(todayCashIn)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Physical cash drawer inflows</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Verified UPI / Card / Bank</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {formatINR(todayDigitalIn)}
          </div>
          <div className="mt-1 text-xs text-slate-500">UTR / POS slip reference required</div>
        </div>
      </div>

      {feedback && (
        <div className="bg-white border border-blue-200 rounded-lg px-4 py-3 text-xs text-slate-800 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-blue-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 cols: Open Bills Queue & Payment Collection */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Payment Counter — Collectible Job Cards & Invoices
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Invoice values are read-only at cash counter. Discounts and deletions are blocked.
              </p>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search JC, Reg No, Customer"
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md w-56"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredUnpaid.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                All active workshop bills have been settled.
              </div>
            ) : (
              filteredUnpaid.map((jc) => {
                const cust = state.customers.find((c) => c.id === jc.customerId);
                const amountDue = estimateJobTotal(jc.id);
                const isSelected = selectedJobId === jc.id;
                return (
                  <div key={jc.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70">
                    <div>
                      <div className="text-xs font-mono text-slate-500">
                        {jc.id} · {jc.registrationNo} · {jc.stage}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">
                        {cust?.name} — {jc.model}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-xs text-slate-500">Amount Due (Fixed)</div>
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                          {formatINR(amountDue)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(isSelected ? '' : jc.id)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                      >
                        {isSelected ? 'Close' : 'Collect Payment'}
                      </button>
                    </div>

                    {isSelected && (
                      <form
                        onSubmit={handleCollect}
                        className="w-full mt-2 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">Payment Mode</label>
                          <select
                            value={mode}
                            onChange={(e) => setMode(e.target.value as typeof mode)}
                            className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
                          >
                            <option value="UPI">UPI (Verified UTR Required)</option>
                            <option value="Cash">Cash</option>
                            <option value="Card">POS Card Terminal</option>
                            <option value="Bank Transfer">Bank IMPS / NEFT</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-600 mb-1">
                            {mode === 'Cash' ? 'Cash Slip Note' : 'Verified Bank / UPI UTR Ref'}
                          </label>
                          <input
                            type="text"
                            value={paymentRef}
                            onChange={(e) => setPaymentRef(e.target.value)}
                            placeholder={mode === 'Cash' ? 'Optional note' : 'e.g. UPI-6340981122'}
                            className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
                          />
                        </div>
                        <button
                          type="submit"
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Post Receipt ({formatINR(amountDue)})
                        </button>
                      </form>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right col: Daily Cash Drawer Closing & Handover */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Daily Cash Drawer Closing</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter physical cash counted at shift close. Any shortage is auto-escalated to Accounts Manager.
            </p>
          </div>
          <form onSubmit={handleCloseDrawer} className="space-y-3">
            <div className="flex justify-between text-xs py-2 border-b border-slate-100">
              <span className="text-slate-500">System Expected Cash</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatINR(financials.cashBalance)}
              </span>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Physical Counted Cash (₹)
              </label>
              <input
                type="number"
                value={countedCash}
                onChange={(e) => setCountedCash(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            {countedCash !== financials.cashBalance && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Variance of{' '}
                  <strong className="font-mono">
                    {formatINR(countedCash - financials.cashBalance)}
                  </strong>{' '}
                  detected. Shortage requires separate Accounts Manager / Owner approval.
                </span>
              </div>
            )}
            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
            >
              Submit Shift Cash Closing & Handover
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-medium text-slate-600">Recent Cash Handovers</div>
            {state.cashHandovers.slice(0, 3).map((ch) => (
              <div key={ch.id} className="text-xs flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
                <div>
                  <div className="font-mono text-slate-800">{ch.id}</div>
                  <div className="text-slate-500">{ch.status}</div>
                </div>
                <div className="font-mono font-semibold text-slate-900">
                  {formatINR(ch.countedCash)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. STOREKEEPER WORKBENCH — Scan-First Bin Counter (Zero Purchase Prices/Margins)
 * ============================================================================ */
export function StorekeeperWorkbench({ store }: WorkbenchProps) {
  const { state } = store;
  const [scanQuery, setScanQuery] = useState('');
  const [damagePartNo, setDamagePartNo] = useState(state.spareParts[0]?.partNumber || '');
  const [damageQty, setDamageQty] = useState(1);
  const [damageNote, setDamageNote] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const pendingRequests = state.jobCards.flatMap((jc) =>
    (jc.partRequests || [])
      .filter((r) => r.status === 'Requested')
      .map((r) => ({ ...r, jobCardId: jc.id, model: jc.model, regNo: jc.registrationNo }))
  );

  const filteredParts = state.spareParts.filter((sp) => {
    const q = scanQuery.toLowerCase();
    return (
      !q ||
      sp.partNumber.toLowerCase().includes(q) ||
      sp.name.toLowerCase().includes(q) ||
      sp.binLocation.toLowerCase().includes(q)
    );
  });

  const handleReportDamage = (e: React.FormEvent) => {
    e.preventDefault();
    const part = state.spareParts.find((p) => p.partNumber === damagePartNo);
    if (!part || damageQty <= 0) return;
    store.submitApprovalRequest({
      type: 'Stock Write-Off',
      refDocId: `DMG-${part.partNumber}`,
      description: `Storekeeper bin damage report: ${damageQty}x ${part.name} (${part.binLocation}) — ${damageNote || 'Physical damage noted during bin check'}`,
      amount: part.avgUnitCost * damageQty,
    });
    setDamageNote('');
    setToast(
      `Damage report for ${damageQty}x ${part.partNumber} routed to Parts Manager / Owner for write-off approval.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">
            Scan-First Bin Inventory App · Purchase Costs & Margins Hidden
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
            Spare Parts Bin Counter & Workshop Issue Queue
          </h2>
        </div>
        <div className="relative w-full sm:w-72">
          <ScanLine className="w-4 h-4 text-blue-700 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={scanQuery}
            onChange={(e) => setScanQuery(e.target.value)}
            placeholder="Scan barcode, Part No, or Bin (e.g. BIN-A01)"
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md font-mono"
          />
        </div>
      </div>

      {toast && (
        <div className="bg-white border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-800">
          {toast}
        </div>
      )}

      {/* Pending Technician Part Requests */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Incoming Technician Requisitions ({pendingRequests.length} Pending)
          </h3>
          <span className="text-xs text-slate-500">Pick from bin & confirm physical handover</span>
        </div>
        {pendingRequests.length === 0 ? (
          <div className="p-5 text-xs text-slate-500">
            No pending part requisitions from workshop bays right now.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingRequests.map((req) => {
              const part = state.spareParts.find((p) => p.partNumber === req.partNumber);
              return (
                <div key={req.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {req.jobCardId} · {req.regNo} · Requested by {req.requestedBy}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {req.qty}x {req.partName} ({req.partNumber})
                    </div>
                    <div className="text-xs font-mono text-slate-600 mt-0.5">
                      Bin {part?.binLocation || 'N/A'} · Available Qty: {part?.currentQty ?? 0}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      store.storekeeperFulfillPartRequest(req.jobCardId, req.id);
                      setToast(`Issued ${req.qty}x ${req.partNumber} from Bin ${part?.binLocation} to ${req.jobCardId}.`);
                    }}
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                  >
                    Confirm Bin Issue
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bin Locations Table (Qty & Bin Only — Zero Prices/Valuation!) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Physical Bin Stock Availability</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-4 text-left font-medium">Bin</th>
                  <th className="py-2.5 px-4 text-left font-medium">Part Number & Description</th>
                  <th className="py-2.5 px-4 text-right font-medium">On Hand</th>
                  <th className="py-2.5 px-4 text-right font-medium">Reorder Level</th>
                  <th className="py-2.5 px-4 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredParts.map((sp) => (
                  <tr key={sp.partNumber} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-700">{sp.binLocation}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{sp.name}</div>
                      <div className="font-mono text-slate-500">{sp.partNumber}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900">
                      {sp.currentQty}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {sp.reorderLevel}
                    </td>
                    <td className="py-3 px-4 font-medium">
                      <span className={sp.currentQty <= sp.reorderLevel ? 'text-amber-700' : 'text-emerald-700'}>
                        {sp.currentQty <= sp.reorderLevel ? 'Low Stock' : 'Healthy'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Report Damaged Stock (Maker-Checker Protected) */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Report Damaged / Short Stock</h3>
          <p className="text-xs text-slate-500">
            Storekeepers cannot self-approve write-offs. Submitting routes an adjustment request to Parts Manager / Owner.
          </p>
          <form onSubmit={handleReportDamage} className="space-y-3">
            <select
              value={damagePartNo}
              onChange={(e) => setDamagePartNo(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
            >
              {state.spareParts.map((sp) => (
                <option key={sp.partNumber} value={sp.partNumber}>
                  {sp.binLocation} — {sp.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={damageQty}
              onChange={(e) => setDamageQty(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
              placeholder="Damaged Qty"
            />
            <textarea
              rows={2}
              value={damageNote}
              onChange={(e) => setDamageNote(e.target.value)}
              placeholder="Reason (e.g., cracked lens found during bin count)"
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
            >
              Submit Write-Off for Approval
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. SALES EXECUTIVE WORKBENCH — Simple Mobile Quick-Action Sales Desk
 * ============================================================================ */
export function SalesExecutiveWorkbench({ store }: WorkbenchProps) {
  const { state, currentUser } = store;
  const [activeAction, setActiveAction] = useState<'enquiry' | 'discount' | null>(null);
  const [custName, setCustName] = useState('');
  const [custMobile, setCustMobile] = useState('');
  const [model, setModel] = useState(TVS_MODELS_CATALOG[0].model);
  const [stage, setStage] = useState<SalesLead['stage']>('New Enquiry');
  const [notes, setNotes] = useState('');
  const [financeReq, setFinanceReq] = useState(true);

  const [discAmount, setDiscAmount] = useState(2000);
  const [discRef, setDiscRef] = useState('BKG-2026-0092');
  const [discReason, setDiscReason] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const myLeads = state.salesLeads.filter(
    (l) =>
      l.assignedUserId === currentUser.id ||
      l.assignedSalesperson.toLowerCase() === currentUser.fullName.toLowerCase()
  );

  const inStockByModel = TVS_MODELS_CATALOG.map((cat) => ({
    ...cat,
    availableUnits: state.vehicles.filter((v) => v.model === cat.model && v.status === 'In Stock')
      .length,
  }));

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custMobile.trim()) return;
    const cat = TVS_MODELS_CATALOG.find((c) => c.model === model) || TVS_MODELS_CATALOG[0];
    store.createSalesLead({
      customerName: custName,
      mobile: custMobile,
      model: cat.model,
      variant: cat.variant,
      stage,
      notes,
      financeRequired: financeReq,
    });
    setCustName('');
    setCustMobile('');
    setNotes('');
    setActiveAction(null);
    setToast(`Logged ${stage} for ${custName} (${cat.model}).`);
  };

  const handleDiscountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (discAmount <= 0) return;
    store.submitApprovalRequest({
      type: 'Showroom Discount',
      refDocId: discRef,
      description: `Sales Executive discount request: ${discReason || 'Customer negotiation / festival offer'}`,
      amount: Number(discAmount),
    });
    setDiscReason('');
    setActiveAction(null);
    setToast(`Discount request (${formatINR(discAmount)}) submitted to Sales Manager / GM for approval.`);
  };

  return (
    <div className="space-y-6">
      {/* 4 Large Mobile Quick Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStage('New Enquiry');
            setActiveAction('enquiry');
          }}
          className="bg-blue-700 text-white rounded-lg p-4 text-left hover:bg-blue-800 transition-colors"
        >
          <Plus className="w-5 h-5 mb-2" />
          <div className="font-display font-semibold text-sm">New Enquiry</div>
          <div className="text-xs text-blue-100 mt-0.5">Log walk-in or call lead</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setStage('Follow-up');
            setActiveAction('enquiry');
          }}
          className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:bg-slate-50 transition-colors"
        >
          <PhoneCall className="w-5 h-5 text-slate-700 mb-2" />
          <div className="font-display font-semibold text-sm text-slate-900">Log Follow-up</div>
          <div className="text-xs text-slate-500 mt-0.5">{myLeads.length} assigned leads</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setStage('Test Drive');
            setActiveAction('enquiry');
          }}
          className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:bg-slate-50 transition-colors"
        >
          <Bike className="w-5 h-5 text-slate-700 mb-2" />
          <div className="font-display font-semibold text-sm text-slate-900">Register Test Drive</div>
          <div className="text-xs text-slate-500 mt-0.5">Demo fleet scheduling</div>
        </button>
        <button
          type="button"
          onClick={() => setActiveAction('discount')}
          className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:bg-slate-50 transition-colors"
        >
          <ClipboardCheck className="w-5 h-5 text-slate-700 mb-2" />
          <div className="font-display font-semibold text-sm text-slate-900">Request Discount</div>
          <div className="text-xs text-slate-500 mt-0.5">Routes to Sales Mgr / GM</div>
        </button>
      </div>

      {toast && (
        <div className="bg-white border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-800">
          {toast}
        </div>
      )}

      {activeAction === 'enquiry' && (
        <form onSubmit={handleLeadSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Quick Lead Entry ({stage})</h3>
            <button type="button" onClick={() => setActiveAction(null)} className="text-xs text-slate-500">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Customer Full Name"
              className="border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={custMobile}
              onChange={(e) => setCustMobile(e.target.value)}
              placeholder="10-Digit Mobile Number"
              className="border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
            />
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
            >
              {TVS_MODELS_CATALOG.map((m) => (
                <option key={m.model} value={m.model}>
                  {m.model} — {formatINR(m.price)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Colour preference, exchange or EMI notes"
              className="sm:col-span-2 border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={financeReq}
                onChange={(e) => setFinanceReq(e.target.checked)}
              />
              Finance / EMI Required
            </label>
          </div>
          <button
            type="submit"
            className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
          >
            Save {stage}
          </button>
        </form>
      )}

      {activeAction === 'discount' && (
        <form onSubmit={handleDiscountSubmit} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Submit Showroom Discount Request</h3>
            <button type="button" onClick={() => setActiveAction(null)} className="text-xs text-slate-500">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={discRef}
              onChange={(e) => setDiscRef(e.target.value)}
              placeholder="Booking / Lead Ref"
              className="border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
            />
            <input
              type="number"
              min={500}
              value={discAmount}
              onChange={(e) => setDiscAmount(Number(e.target.value))}
              placeholder="Discount ₹"
              className="border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              value={discReason}
              onChange={(e) => setDiscReason(e.target.value)}
              placeholder="Reason (exchange, corporate, etc.)"
              className="border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
          >
            Send for Approval
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Own Assigned Leads Only */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              My Assigned Leads — {currentUser.fullName} ({myLeads.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Scoped strictly to your assigned enquiries. Final invoicing and payment confirmation require Cashier / Manager.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {myLeads.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">No leads assigned yet. Tap New Enquiry above.</div>
            ) : (
              myLeads.map((lead) => (
                <div key={lead.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {lead.id} · {lead.mobile} · {lead.financeRequired ? 'Finance' : 'Cash'}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {lead.customerName} — {lead.model}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">{lead.notes}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={lead.stage}
                      onChange={(e) =>
                        store.advanceSalesLeadStage(lead.id, e.target.value as SalesLead['stage'])
                      }
                      className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white font-medium"
                    >
                      <option value="New Enquiry">New Enquiry</option>
                      <option value="Follow-up">Follow-up</option>
                      <option value="Test Drive">Test Drive</option>
                      <option value="Booked">Booked</option>
                      <option value="Lost">Lost</option>
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Model Availability (Ex-Showroom Price Only — Dealer Cost Masked!) */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Showroom Stock & Ex-Showroom Prices</h3>
          <p className="text-xs text-slate-500">Dealer base purchase costs and margins are hidden.</p>
          <div className="divide-y divide-slate-100 text-xs">
            {inStockByModel.map((m) => (
              <div key={m.model} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-900">{m.model}</div>
                  <div className="text-slate-500 font-mono">{formatINR(m.price)} Ex-Showroom</div>
                </div>
                <div className={`font-mono font-semibold tabular-nums ${m.availableUnits > 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {m.availableUnits} in stock
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. SERVICE ADVISOR WORKBENCH — Guided Job Card Reception (Tablet-First)
 * ============================================================================ */
export function ServiceAdvisorWorkbench({ store }: WorkbenchProps) {
  const { state, currentUser } = store;
  const [lookup, setLookup] = useState('');
  const [selectedVin, setSelectedVin] = useState(
    state.vehicles.find((v) => v.ownerCustomerId)?.vin || ''
  );
  const [category, setCategory] = useState<JobCategory>('Paid Periodic Service');
  const [odometer, setOdometer] = useState(4200);
  const [complaints, setComplaints] = useState('');
  const [tech, setTech] = useState(TECHNICIANS[0]);
  const [toast, setToast] = useState<string | null>(null);

  const deliveredVehicles = state.vehicles.filter((v) => v.ownerCustomerId);
  const matchingVehicles = deliveredVehicles.filter((v) => {
    const cust = state.customers.find((c) => c.id === v.ownerCustomerId);
    const q = lookup.toLowerCase();
    return (
      !q ||
      v.vin.toLowerCase().includes(q) ||
      (v.registrationNo?.toLowerCase().includes(q) ?? false) ||
      (cust?.mobile.includes(q) ?? false) ||
      (cust?.name.toLowerCase().includes(q) ?? false)
    );
  });

  const activeVehicle = deliveredVehicles.find((v) => v.vin === selectedVin) || matchingVehicles[0];
  const activeCustomer = activeVehicle
    ? state.customers.find((c) => c.id === activeVehicle.ownerCustomerId)
    : undefined;
  const pastJobs = activeVehicle
    ? state.jobCards.filter((j) => j.vin === activeVehicle.vin)
    : [];

  const handleOpenJobCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVehicle || !complaints.trim()) return;
    store.createJobCard({
      vin: activeVehicle.vin,
      odometerKm: Number(odometer),
      fuelLevel: '1/2',
      primaryCategory: category,
      complaints: complaints.trim(),
      technician: tech,
      serviceAdvisor: currentUser.fullName,
      washingCharge: 100,
      otpVerified: category === 'Free Periodic Service',
    });
    setComplaints('');
    setToast(`Guided Job Card created for ${activeVehicle.registrationNo || activeVehicle.vin} and assigned to ${tech}.`);
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="bg-white border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-800">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Step 1: Guided Vehicle Lookup */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="text-xs font-medium text-blue-700">Step 1 · Service Reception Lookup</div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              placeholder="Mobile, Reg No, or VIN..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md"
            />
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {matchingVehicles.map((v) => {
              const cust = state.customers.find((c) => c.id === v.ownerCustomerId);
              const selected = activeVehicle?.vin === v.vin;
              return (
                <button
                  key={v.vin}
                  type="button"
                  onClick={() => {
                    setSelectedVin(v.vin);
                    setOdometer(v.odometerKm + 500);
                  }}
                  className={`w-full text-left p-3 rounded-md border text-xs transition-colors ${
                    selected
                      ? 'bg-blue-50 border-blue-400 text-slate-900'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="font-semibold">{cust?.name} · {v.registrationNo}</div>
                  <div className="text-slate-500 mt-0.5">{v.model} · {cust?.mobile}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Entitlements & Guided Job Card Form */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-blue-700">Step 2 · Entitlement Check & Create Job Card</div>
              <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                {activeVehicle ? `${activeVehicle.model} (${activeVehicle.registrationNo})` : 'Select a vehicle'}
              </h3>
            </div>
            {activeCustomer && (
              <div className="text-xs text-slate-600 font-mono">
                {activeCustomer.name} · {activeCustomer.mobile}
              </div>
            )}
          </div>

          {activeVehicle && (
            <div className="grid grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3 text-xs">
              <div>
                <div className="text-slate-500">Free Services</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {activeVehicle.freeServicesUsed} / {activeVehicle.freeServicesAllowed} Used
                </div>
              </div>
              <div>
                <div className="text-slate-500">Warranty Valid Till</div>
                <div className="font-mono font-semibold text-emerald-700 mt-0.5">
                  {activeVehicle.warrantyExpiryDate || 'Standard 5 Yr'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Prior Visits</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {pastJobs.length} Job Cards
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleOpenJobCard} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Service Type</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as JobCategory)}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
                >
                  <option value="Free Periodic Service">Free Periodic Service</option>
                  <option value="Paid Periodic Service">Paid Periodic Service</option>
                  <option value="General Repair">General Repair</option>
                  <option value="Warranty Repair">Warranty Repair</option>
                  <option value="Accidental / Insurance Repair">Accidental / Insurance Repair</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Current Odometer (km)</label>
                <input
                  type="number"
                  value={odometer}
                  onChange={(e) => setOdometer(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Assign Technician</label>
                <select
                  value={tech}
                  onChange={(e) => setTech(e.target.value)}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
                >
                  {TECHNICIANS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-600 mb-1">Customer Complaint & Estimate Notes</label>
              <textarea
                rows={2}
                required
                value={complaints}
                onChange={(e) => setComplaints(e.target.value)}
                placeholder="Record exact customer complaints, scratches/fuel check, and requested repairs..."
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-500">
                Payment confirmation & TVS warranty approval remain segregated from Reception.
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" />
                Open Job Card
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Step 3: Live Reception Status Board */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Step 3 · Active Job Cards & Customer Estimate Approvals
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-2.5 px-4 text-left font-medium">Job Card</th>
                <th className="py-2.5 px-4 text-left font-medium">Vehicle & Customer</th>
                <th className="py-2.5 px-4 text-left font-medium">Technician</th>
                <th className="py-2.5 px-4 text-left font-medium">Estimate Approval</th>
                <th className="py-2.5 px-4 text-left font-medium">Workshop Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.jobCards.filter((j) => j.stage !== 'Billed & Delivered').map((jc) => {
                const cust = state.customers.find((c) => c.id === jc.customerId);
                return (
                  <tr key={jc.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-medium text-slate-900">{jc.id}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{jc.model} · {jc.registrationNo}</div>
                      <div className="text-slate-500">{cust?.name}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{jc.technician}</td>
                    <td className="py-3 px-4 font-medium">
                      <span className={jc.customerEstimateApproved === false ? 'text-amber-700' : 'text-emerald-700'}>
                        {jc.customerEstimateApproved === false ? 'Awaiting Customer OTP' : 'Customer Approved'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-blue-700">{jc.stage}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
