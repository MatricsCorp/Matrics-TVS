import { useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { ACCOUNT_MAP, CHART_OF_ACCOUNTS } from '../data/seedData';
import { ErpStore } from '../store/erpStore';
import { formatINR } from '../utils/format';
import { useBackDismiss, useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';
import { DataExchangePanel } from './DataExchangePanel';
import { GstCreditNotePanel } from './Ops3sPanels';

interface AccountsModuleProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}

type AccTab =
  | 'daybook'
  | 'trial_balance'
  | 'statements'
  | 'cash_bank'
  | 'bank_recon'
  | 'gst'
  | 'credit_notes'
  | 'imports_tally';

export function AccountsModule({ store, onOpenDocument }: AccountsModuleProps) {
  const { state, ledger, financials } = store;
  const [tab, setTab] = useHistorySubTab<AccTab>('accounts', 'daybook');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [selectedAccountCode, setSelectedAccountCode] = useState<string | null>(null);
  const [showExpenseModal, setShowExpenseModal] = useState(false);

  useBackDismiss(showExpenseModal, () => setShowExpenseModal(false), 'accounts-expense');
  useBackDismiss(Boolean(selectedAccountCode), () => setSelectedAccountCode(null), 'accounts-ledger-detail');

  // Post Expense form
  const [expAccount, setExpAccount] = useState('5003');
  const [payAccount, setPayAccount] = useState<'1001' | '1002'>('1001');
  const [expAmount, setExpAmount] = useState(1500);
  const [expNarration, setExpNarration] = useState('');

  const filteredJournals = state.journals.filter((j) =>
    deptFilter === 'All' ? true : j.department === deptFilter
  );

  const expenseAccounts = CHART_OF_ACCOUNTS.filter(
    (a) =>
      a.group === 'Expenses' ||
      a.group === 'Workshop Expenses' ||
      a.group === 'Inventory Expenses' ||
      a.group === 'Finance Expenses'
  );

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expNarration.trim() || expAmount <= 0) return;
    store.postExpenseVoucher({
      expenseAccountCode: expAccount,
      paymentAccountCode: payAccount,
      amount: Number(expAmount),
      narration: expNarration.trim(),
    });
    setExpNarration('');
    setShowExpenseModal(false);
  };

  // Compute account drilldown lines
  const drilldownLines = selectedAccountCode
    ? state.journals.flatMap((jv) =>
        jv.lines
          .filter((l) => l.accountCode === selectedAccountCode)
          .map((l) => ({
            jvId: jv.id,
            date: jv.date,
            narration: l.memo || jv.narration,
            sourceDocId: jv.sourceDocId,
            debit: l.debit,
            credit: l.credit,
            jv,
          }))
      )
    : [];

  // Balance sheet verification
  const assetRows = ledger.rows.filter(
    (r) =>
      (r.group === 'Assets' || r.group === 'Inventory' || r.code === '2201') &&
      Math.abs(r.netBalance) > 0
  );
  const liabilityRows = ledger.rows.filter(
    (r) =>
      (r.group === 'Liabilities' || r.code === '2202') && Math.abs(r.netBalance) > 0
  );
  const equityBase = ledger.byCode['2901']?.netBalance || 0;
  const totalAssets = assetRows.reduce((s, r) => s + r.netBalance, 0);
  const totalLiabilities = liabilityRows.reduce((s, r) => s + r.netBalance, 0);
  const totalLiabAndEquity = totalLiabilities + equityBase + financials.netProfit;

  return (
    <div className="space-y-6">
      {/* Financial Control Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Trial Balance Verification</div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${ledger.isBalanced ? 'text-emerald-700' : 'text-red-700'}`}>
            {ledger.isBalanced ? 'Balanced' : 'Mismatch'}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">
            Dr = Cr = {formatINR(ledger.totalDebits)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Cash & HDFC Bank Closing</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(financials.cashBalance + financials.bankBalance)}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">
            Cash {formatINR(financials.cashBalance)} · Bank {formatINR(financials.bankBalance)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Net Profit (Live P&L)</div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${financials.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            {formatINR(financials.netProfit)}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">
            Rev {formatINR(financials.totalRevenue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">GST Position (Output − Input ITC)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {financials.netGstPayable >= 0
              ? `${formatINR(financials.netGstPayable)} Due`
              : `${formatINR(Math.abs(financials.netGstPayable))} ITC`}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">
            Out {formatINR(financials.outputGst)} · In {formatINR(financials.inputGst)}
          </div>
        </div>
      </div>

      {/* Sub-navigation + Expense Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'daybook', label: `Daybook & Vouchers (${state.journals.length})` },
              { id: 'trial_balance', label: 'Trial Balance & Ledger' },
              { id: 'statements', label: 'P&L & Balance Sheet' },
              { id: 'cash_bank', label: 'Daily Cash & Bank Closing' },
              {
                id: 'bank_recon',
                label: `Bank Recon & Period Lock (${state.bankReconEntries.filter((b) => !b.reconciled).length})`,
              },
              { id: 'gst', label: 'GST Registers (GSTR-1 / 2B)' },
              {
                id: 'credit_notes',
                label: `Credit Notes & GSTR JSON (${state.creditNotes.length})`,
              },
              {
                id: 'imports_tally',
                label: 'Imports, GSTR-1/2B & Tally XML',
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
          <button
            type="button"
            onClick={() => setShowExpenseModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Post Expense / Petty Cash
          </button>
        )}
      </div>

      {/* TAB 1: DAYBOOK & JOURNAL VOUCHERS */}
      {tab === 'daybook' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Unified Dealership Daybook</h3>
            <div className="flex items-center gap-1">
              {['All', 'Showroom', 'Workshop', 'Warranty', 'Spares', 'TVS', 'Accounts'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDeptFilter(d)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                    deptFilter === d ? 'bg-slate-900 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Voucher & Date</th>
                  <th className="py-2.5 px-4 text-left font-medium">Dept / Type</th>
                  <th className="py-2.5 px-4 text-left font-medium">Source Document</th>
                  <th className="py-2.5 px-4 text-left font-medium">Narration</th>
                  <th className="py-2.5 px-4 text-right font-medium">Voucher Total</th>
                  <th className="py-2.5 px-6 text-right font-medium">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredJournals.map((jv) => {
                  const total = jv.lines.reduce((s, l) => s + l.debit, 0);
                  return (
                    <tr key={jv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{jv.id}</div>
                        <div className="text-slate-500">{jv.date}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                        <div className="font-medium text-slate-900">{jv.department}</div>
                        <div className="text-slate-500">{jv.voucherType}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {jv.sourceDocId || 'Manual'}
                        {jv.jobCardId ? ` · ${jv.jobCardId}` : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-700 max-w-md truncate">{jv.narration}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(total)}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenDocument({ kind: 'journal', data: jv })}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Voucher
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TRIAL BALANCE & GENERAL LEDGER DRILLDOWN */}
      {tab === 'trial_balance' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Trial Balance (Click any account for Ledger)</h3>
              <span className="font-mono text-xs text-emerald-700 font-medium">
                {ledger.isBalanced ? 'Debits = Credits Verified' : 'Check Balance'}
              </span>
            </div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Account Head</th>
                  <th className="py-2.5 px-4 text-left font-medium">Group</th>
                  <th className="py-2.5 px-4 text-right font-medium">Total Debit</th>
                  <th className="py-2.5 px-6 text-right font-medium">Total Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ledger.rows
                  .filter((r) => r.totalDebit > 0 || r.totalCredit > 0)
                  .map((r) => (
                    <tr
                      key={r.code}
                      onClick={() => setSelectedAccountCode(r.code)}
                      className={`cursor-pointer transition-colors ${
                        selectedAccountCode === r.code ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-6">
                        <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                        <span className="font-medium text-slate-900">{r.name}</span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{r.group}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {r.totalDebit > 0 ? formatINR(r.totalDebit) : '—'}
                      </td>
                      <td className="py-2.5 px-6 text-right font-mono tabular-nums text-slate-800">
                        {r.totalCredit > 0 ? formatINR(r.totalCredit) : '—'}
                      </td>
                    </tr>
                  ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 font-semibold text-xs bg-slate-50/70">
                  <td colSpan={2} className="py-3 px-6 text-slate-900">Trial Balance Total</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(ledger.totalDebits)}
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(ledger.totalCredits)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {selectedAccountCode
                  ? `${selectedAccountCode} — ${ACCOUNT_MAP[selectedAccountCode]?.name}`
                  : 'General Ledger Account Drill-Down'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedAccountCode
                  ? `Net Balance: ${formatINR(ledger.byCode[selectedAccountCode]?.netBalance || 0)} (${ACCOUNT_MAP[selectedAccountCode]?.normalBalance} normal)`
                  : 'Select an account row from the Trial Balance to inspect all postings.'}
              </p>
            </div>
            {selectedAccountCode ? (
              <div className="divide-y divide-slate-100 text-xs max-h-[540px] overflow-y-auto">
                {drilldownLines.map((dl, idx) => (
                  <div key={idx} className="px-6 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenDocument({ kind: 'journal', data: dl.jv })}
                        className="font-mono font-semibold text-blue-700 hover:underline"
                      >
                        {dl.jvId}
                      </button>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="font-mono text-slate-500">{dl.date}</span>
                      <div className="text-slate-700 mt-0.5">{dl.narration}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      {dl.debit > 0 && <div className="text-slate-900">Dr {formatINR(dl.debit)}</div>}
                      {dl.credit > 0 && <div className="text-emerald-700">Cr {formatINR(dl.credit)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">
                Click any account on the left (e.g., 1104 TVS Warranty Receivable or 1201 New Vehicle Inventory) to view its complete transaction audit trail.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PROFIT & LOSS + BALANCE SHEET */}
      {tab === 'statements' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* P&L Statement */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Dealership Profit & Loss Statement
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Consolidated across Showroom, Workshop, Spares, Warranty & Other Income
              </p>
            </div>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex justify-between font-medium text-slate-900">
                <dt>Net Vehicle Sales (excl. GST & Discounts)</dt>
                <dd className="font-mono tabular-nums">{formatINR(financials.vehicleSalesNet)}</dd>
              </div>
              <div className="py-2 flex justify-between text-slate-600">
                <dt>Less: Cost of Vehicles Sold (COGS)</dt>
                <dd className="font-mono tabular-nums">({formatINR(financials.vehicleCogs)})</dd>
              </div>
              <div className="py-2 flex justify-between font-semibold text-slate-900 bg-slate-50/70 px-2 -mx-2 rounded">
                <dt>Vehicle Gross Trading Margin</dt>
                <dd className="font-mono tabular-nums">{formatINR(financials.vehicleGrossMargin)}</dd>
              </div>

              <div className="py-2 flex justify-between text-slate-800">
                <dt>Workshop Service, Warranty & Free-Service Recovery</dt>
                <dd className="font-mono tabular-nums">{formatINR(financials.workshopRevenue)}</dd>
              </div>
              <div className="py-2 flex justify-between text-slate-800">
                <dt>Spare Parts, Oil & Accessories Sales</dt>
                <dd className="font-mono tabular-nums">{formatINR(financials.partsRevenue)}</dd>
              </div>
              <div className="py-2 flex justify-between text-slate-600">
                <dt>Less: Cost of Spare Parts & Oil Sold</dt>
                <dd className="font-mono tabular-nums">({formatINR(financials.partsCogs)})</dd>
              </div>
              <div className="py-2 flex justify-between text-slate-800">
                <dt>Finance Comm., Insurance Comm. & TVS Incentives</dt>
                <dd className="font-mono tabular-nums">{formatINR(financials.otherIncome)}</dd>
              </div>

              <div className="py-2 flex justify-between text-slate-600">
                <dt>Less: Warranty Parts Consumption & Rejection Loss</dt>
                <dd className="font-mono tabular-nums">
                  ({formatINR((ledger.byCode['4003']?.netBalance || 0) + (ledger.byCode['5005']?.netBalance || 0))})
                </dd>
              </div>
              <div className="py-2 flex justify-between text-slate-600">
                <dt>Less: Payroll, Technician Wages, Utilities & Internal Demo</dt>
                <dd className="font-mono tabular-nums">
                  ({formatINR(
                    (ledger.byCode['5001']?.netBalance || 0) +
                      (ledger.byCode['5002']?.netBalance || 0) +
                      (ledger.byCode['5003']?.netBalance || 0) +
                      (ledger.byCode['5004']?.netBalance || 0) +
                      (ledger.byCode['5006']?.netBalance || 0) +
                      (ledger.byCode['5007']?.netBalance || 0)
                  )})
                </dd>
              </div>

              <div className="pt-3 flex justify-between text-sm font-bold border-t-2 border-slate-300">
                <dt className="text-slate-900">Net Dealership Profit</dt>
                <dd className={`font-mono tabular-nums ${financials.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                  {formatINR(financials.netProfit)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Balance Sheet */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Balance Sheet</h3>
                <p className="text-xs text-slate-500 mt-0.5">Live financial position as of 06 Dec 2026</p>
              </div>
              <span className="font-mono text-xs font-medium text-emerald-700">
                {Math.abs(totalAssets - totalLiabAndEquity) < 2 ? 'Assets = L + E' : 'Check'}
              </span>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-900 mb-1.5">Assets & Inventory</div>
                <dl className="divide-y divide-slate-100">
                  {assetRows.map((a) => (
                    <div key={a.code} className="py-1.5 flex justify-between">
                      <dt className="text-slate-700">{a.name}</dt>
                      <dd className="font-mono tabular-nums text-slate-900">{formatINR(a.netBalance)}</dd>
                    </div>
                  ))}
                  <div className="py-2 flex justify-between font-bold text-slate-900 border-t border-slate-300">
                    <dt>Total Assets</dt>
                    <dd className="font-mono tabular-nums">{formatINR(totalAssets)}</dd>
                  </div>
                </dl>
              </div>

              <div>
                <div className="font-semibold text-slate-900 mb-1.5">Liabilities & Equity</div>
                <dl className="divide-y divide-slate-100">
                  {liabilityRows.map((l) => (
                    <div key={l.code} className="py-1.5 flex justify-between">
                      <dt className="text-slate-700">{l.name}</dt>
                      <dd className="font-mono tabular-nums text-slate-900">{formatINR(l.netBalance)}</dd>
                    </div>
                  ))}
                  <div className="py-1.5 flex justify-between">
                    <dt className="text-slate-700">Dealership Capital & Retained Earnings</dt>
                    <dd className="font-mono tabular-nums text-slate-900">{formatINR(equityBase)}</dd>
                  </div>
                  <div className="py-1.5 flex justify-between">
                    <dt className="text-slate-700">Current Period Net Profit</dt>
                    <dd className="font-mono tabular-nums text-emerald-700">{formatINR(financials.netProfit)}</dd>
                  </div>
                  <div className="py-2 flex justify-between font-bold text-slate-900 border-t border-slate-300">
                    <dt>Total Liabilities & Equity</dt>
                    <dd className="font-mono tabular-nums">{formatINR(totalLiabAndEquity)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DAILY CASH & BANK CLOSING */}
      {tab === 'cash_bank' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Daily Cash, UPI & Bank Collection Register
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Every collection is linked to its originating invoice, booking, or job card reference.
              </p>
            </div>
            <div className="font-mono text-xs text-slate-700">
              Closing Cash {formatINR(financials.cashBalance)} · Bank {formatINR(financials.bankBalance)}
            </div>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Receipt ID & Date</th>
                <th className="py-2.5 px-4 text-left font-medium">Department & Party</th>
                <th className="py-2.5 px-4 text-left font-medium">Source Document / Job Card</th>
                <th className="py-2.5 px-4 text-left font-medium">Mode & Reference</th>
                <th className="py-2.5 px-6 text-right font-medium">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono">
                    <div className="font-semibold text-slate-900">{p.id}</div>
                    <div className="text-slate-500">{p.date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{p.partyName}</div>
                    <div className="text-slate-500">{p.department}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    {p.sourceDocId}
                    {p.jobCardId ? ` · ${p.jobCardId}` : ''}
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {p.mode} · <span className="font-mono text-slate-500">{p.reference}</span>
                  </td>
                  <td
                    className={`py-3 px-6 text-right font-mono tabular-nums font-semibold ${
                      p.direction === 'Inflow' ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {p.direction === 'Inflow' ? '+' : '-'}
                    {formatINR(p.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4B: BANK RECONCILIATION & ACCOUNTING PERIOD LOCK */}
      {tab === 'bank_recon' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  HDFC Current Account Bank Reconciliation (A/c 1002)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Match bank statement UTR/NEFT lines against posted ledger vouchers.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-700">
                {state.bankReconEntries.filter((b) => b.reconciled).length} / {state.bankReconEntries.length} Reconciled
              </span>
            </div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Bank Ref & Date</th>
                  <th className="py-2.5 px-4 text-left font-medium">Statement Particulars</th>
                  <th className="py-2.5 px-4 text-left font-medium">Matched Voucher</th>
                  <th className="py-2.5 px-4 text-right font-medium">Amount (₹)</th>
                  <th className="py-2.5 px-6 text-right font-medium">Reconcile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.bankReconEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{entry.bankRef}</div>
                      <div className="text-slate-500">{entry.date}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{entry.description}</td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {entry.matchedVoucherId || 'Unmatched'}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        entry.direction === 'Credit' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {entry.direction === 'Credit' ? '+' : '-'}
                      {formatINR(entry.amount)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={store.currentPermissions.isReadOnly}
                        onClick={() => store.toggleBankReconciled(entry.id)}
                        className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors disabled:opacity-50 ${
                          entry.reconciled
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {entry.reconciled ? 'Matched ✓' : 'Mark Matched'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Accounting Period Lock Controls</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Locked months prevent backdated voucher edits or GST return discrepancies. Only Dealer Owner or Accounts Manager can lock/reopen periods.
              </p>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {[
                { period: '2026-10', label: 'October 2026 (GSTR-3B Filed)' },
                { period: '2026-11', label: 'November 2026 (GSTR-3B Filed)' },
                { period: '2026-12', label: 'December 2026 (Current Active Month)' },
              ].map((p) => {
                const isClosed = state.closedPeriods.includes(p.period);
                const canTogglePeriod =
                  store.currentUser.role === 'Dealer Owner' ||
                  store.currentUser.role === 'Accounts Manager';
                return (
                  <div key={p.period} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-mono font-semibold text-slate-900">{p.period}</div>
                      <div className="text-slate-500">{p.label}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canTogglePeriod}
                      onClick={() => store.toggleAccountingPeriodLock(p.period)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap disabled:opacity-50 ${
                        isClosed
                          ? 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                          : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      {isClosed ? 'Locked (Reopen)' : 'Open (Lock Period)'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: GST REGISTERS */}
      {tab === 'gst' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">GSTR-1 Outward Supplies (Output GST)</h3>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Vehicle Tax Invoices Output GST (18% ≤350cc / 40% &gt;350cc / 5% EV)</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(state.vehicleSales.reduce((s, v) => s + v.gstAmount, 0))}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Workshop & Spares OTC Output GST (18%)</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(Math.max(0, financials.outputGst - state.vehicleSales.reduce((s, v) => s + v.gstAmount, 0)))}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between font-bold text-slate-900 border-t border-slate-300">
                <dt>Total Output GST Liability (CGST + SGST)</dt>
                <dd className="font-mono tabular-nums">{formatINR(financials.outputGst)}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">GSTR-2B Input Tax Credit & Net Settlement</h3>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Eligible Input GST ITC (Vehicles & Genuine Spares)</dt>
                <dd className="font-mono tabular-nums font-medium text-emerald-700">
                  {formatINR(financials.inputGst)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Total Output GST Liability</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(financials.outputGst)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between font-bold text-slate-900 border-t border-slate-300">
                <dt>{financials.netGstPayable >= 0 ? 'Net Cash GST Payable' : 'Carry-Forward ITC Credit Balance'}</dt>
                <dd className="font-mono tabular-nums">{formatINR(Math.abs(financials.netGstPayable))}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* MODAL: POST EXPENSE VOUCHER */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleExpenseSubmit}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Post Operating Expense / Petty Cash Voucher</h3>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Expense Head</span>
                <select
                  value={expAccount}
                  onChange={(e) => setExpAccount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {expenseAccounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Amount (₹)</span>
                  <input
                    type="number"
                    min={10}
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Paid From</span>
                  <select
                    value={payAccount}
                    onChange={(e) => setPayAccount(e.target.value as '1001' | '1002')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    <option value="1001">1001 — Petty Cash</option>
                    <option value="1002">1002 — HDFC Bank</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Voucher Narration</span>
                <input
                  required
                  value={expNarration}
                  onChange={(e) => setExpNarration(e.target.value)}
                  placeholder="e.g., Test-drive petrol refill & showroom electricity bill"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Post Voucher
              </button>
            </div>
          </form>
        </div>
      )}
      {tab === 'credit_notes' && <GstCreditNotePanel store={store} />}
      {tab === 'imports_tally' && <DataExchangePanel store={store} />}
    </div>
  );
}
