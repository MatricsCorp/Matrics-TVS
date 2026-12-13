import { useState } from 'react';
import { CheckSquare, Plus, Square } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { formatINR } from '../utils/format';

interface TvsLedgerModuleProps {
  store: ErpStore;
}

export function TvsLedgerModule({ store }: TvsLedgerModuleProps) {
  const { state, financials, ledger } = store;
  const [showPayModal, setShowPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState(50000);
  const [payRef, setPayRef] = useState('RTGS-HDFC-2026-441');

  const securityDeposit = ledger.byCode['1107']?.netBalance || 0;
  const totalPayables = state.tvsLedger.reduce((s, t) => s + t.payableToTvs, 0);
  const totalReceivablesAndPayments = state.tvsLedger.reduce((s, t) => s + t.receivableFromTvs, 0);
  const reconciledCount = state.tvsLedger.filter((t) => t.reconciled).length;

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (payAmount <= 0 || !payRef.trim()) return;
    store.postPaymentToTvs(Number(payAmount), payRef.trim());
    setPayRef(`RTGS-HDFC-2026-${Math.floor(500 + Math.random() * 499)}`);
    setShowPayModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Separate Non-Netted TVS Position Strip (§12) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">TVS Creditor Payable (Vehicles & Parts)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(financials.tvsCreditorBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">A/c 2001 — Kept separate from claims</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">TVS Receivables (Warranty + Free + Inc.)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
            {formatINR(financials.pendingTvsReceivables)}
          </div>
          <div className="mt-1 text-xs text-slate-500">A/c 1104 + 1105 + 1106</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Dealer Security Deposit Asset</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(securityDeposit)}
          </div>
          <div className="mt-1 text-xs text-slate-500">A/c 1107 — Non-current deposit</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Statement Reconciliation</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-700">
            {reconciledCount} / {state.tvsLedger.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Matched against TVS monthly statement</div>
        </div>
      </div>

      {/* Main TVS Current Account Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              TVS Motor Company — Dedicated Current Account & Reconciliation Ledger
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Transaction-level reconciliation of vehicle invoices, parts purchases, credit notes, scheme incentives, warranty settlements, and RTGS remittances.
            </p>
          </div>
          {!store.currentPermissions.isReadOnly && (
            <button
              type="button"
              onClick={() => setShowPayModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Post RTGS Payment to TVS
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Reconciled</th>
                <th className="py-2.5 px-4 text-left font-medium">Date & Reference</th>
                <th className="py-2.5 px-4 text-left font-medium">Transaction Type</th>
                <th className="py-2.5 px-4 text-left font-medium">Description</th>
                <th className="py-2.5 px-4 text-right font-medium">Payable to TVS (Cr)</th>
                <th className="py-2.5 px-6 text-right font-medium">Payments / Claims (Dr)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.tvsLedger.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6">
                    <button
                      type="button"
                      disabled={store.currentPermissions.isReadOnly}
                      onClick={() => {
                        if (!store.currentPermissions.isReadOnly) {
                          store.toggleTvsReconciled(entry.id);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        store.currentPermissions.isReadOnly
                          ? 'text-slate-500 cursor-default'
                          : 'text-slate-700 hover:text-blue-700'
                      }`}
                    >
                      {entry.reconciled ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                      <span>{entry.reconciled ? 'Matched' : 'Pending'}</span>
                    </button>
                  </td>
                  <td className="py-3 px-4 font-mono whitespace-nowrap">
                    <div className="font-medium text-slate-900">{entry.refDocId}</div>
                    <div className="text-slate-500">{entry.date}</div>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                    {entry.type}
                  </td>
                  <td className="py-3 px-4 text-slate-600 max-w-md">{entry.description}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {entry.payableToTvs > 0 ? formatINR(entry.payableToTvs) : '—'}
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums font-medium text-emerald-700">
                    {entry.receivableFromTvs > 0 ? formatINR(entry.receivableFromTvs) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 font-semibold text-xs bg-slate-50/70">
                <td colSpan={4} className="py-3 px-6 text-slate-900">
                  Statement Totals (Non-Netted Gross Sides)
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                  {formatINR(totalPayables)}
                </td>
                <td className="py-3 px-6 text-right font-mono tabular-nums text-emerald-700">
                  {formatINR(totalReceivablesAndPayments)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* MODAL: RTGS PAYMENT TO TVS */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handlePaySubmit}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Post RTGS Payment to TVS Motor Company</h3>
            <p className="text-xs text-slate-500">
              Reduces TVS Creditor balance (A/c 2001) and HDFC Current Bank (A/c 1002) with a linked Payment Voucher.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Remittance Amount (₹)</span>
                <input
                  type="number"
                  min={1000}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Bank UTR / RTGS Reference</span>
                <input
                  required
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Record Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
