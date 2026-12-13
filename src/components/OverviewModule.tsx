import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { NavSection } from '../types/erp';
import { formatINR, formatPct } from '../utils/format';

interface OverviewModuleProps {
  store: ErpStore;
  onNavigate: (tab: NavSection) => void;
}

export function OverviewModule({ store, onNavigate }: OverviewModuleProps) {
  const { state, financials, exceptions, ledger, currentUser, currentPermissions } = store;
  const [approvalFeedback, setApprovalFeedback] = useState<string | null>(null);

  const vehiclesInStock = state.vehicles.filter((v) => v.status === 'In Stock' || v.status === 'Booked').length;
  const openJobCards = state.jobCards.filter((j) => j.stage !== 'Billed & Delivered').length;
  const highAlerts = exceptions.filter((e) => e.severity === 'High');
  const pendingApprovals = state.approvals.filter((a) => a.status === 'Pending Approval');
  const latestCashHandover = state.cashHandovers[0];

  const revenueStreams = [
    { label: 'Vehicle Sales (Net Taxable)', value: financials.vehicleSalesNet, color: '#d91b38' },
    { label: 'Workshop Labour & Recovery', value: financials.workshopRevenue, color: '#0f1f4b' },
    { label: 'Spare Parts, Oil & Accessories', value: financials.partsRevenue, color: '#1d4ed8' },
    { label: 'Incentives, Finance & Ins. Comm.', value: financials.otherIncome, color: '#0f766e' },
  ];
  const maxStream = Math.max(...revenueStreams.map((r) => r.value), 1);

  return (
    <div className="space-y-8">
      {/* Primary Executive KPI Strip — Single-elevation flat bordered grid */}
      <section aria-label="Key financial and operational metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Vehicle Gross Margin</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(financials.vehicleGrossMargin)}
            </div>
            <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
              <span>Net Sales {formatINR(financials.vehicleSalesNet)}</span>
              <span aria-hidden="true">·</span>
              <span>{vehiclesInStock} VINs in stock</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Workshop & Spares Contribution</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatINR(financials.workshopRevenue + financials.partsGrossMargin)}
            </div>
            <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
              <span>{openJobCards} open job cards</span>
              <span aria-hidden="true">·</span>
              <span>Parts GM {formatINR(financials.partsGrossMargin)}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="text-xs font-medium text-slate-500">Warranty Recovery Ratio</div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatPct(financials.warrantyRecoveryRatio)}
            </div>
            <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
              <span>TVS Receivables {formatINR(financials.pendingTvsReceivables)}</span>
              <span aria-hidden="true">·</span>
              <span>{state.warrantyClaims.length} claims</span>
            </div>
          </div>

          <div className="tvs-navy-card border border-[#1d2f5e] rounded-lg p-5 text-white">
            <div className="text-xs font-medium text-slate-300">Dealership Net Profit (Live P&L)</div>
            <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${financials.netProfit >= 0 ? 'text-white' : 'text-red-400'}`}>
              {formatINR(financials.netProfit)}
            </div>
            <div className="mt-2 text-xs text-slate-300 flex items-center gap-1.5">
              <span>Cash & Bank {formatINR(financials.cashBalance + financials.bankBalance)}</span>
              <span aria-hidden="true">·</span>
              <span className={ledger.isBalanced ? 'text-emerald-400 font-medium' : 'text-red-400 font-medium'}>
                {ledger.isBalanced ? 'Books Balanced' : 'Out of Balance'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Owner 1-Tap Approvals & GM Department Targets vs Actuals */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Pending Approvals Queue ({pendingApprovals.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                One-tap executive sign-off respecting Maker ≠ Checker and configured rupee ceilings
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('users_rbac')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Manage Limits →
            </button>
          </div>
          {approvalFeedback && (
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-800">
              {approvalFeedback}
            </div>
          )}
          {pendingApprovals.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">All Maker-Checker approval requests are cleared.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingApprovals.slice(0, 4).map((apr) => {
                const canDecide =
                  !currentPermissions.isReadOnly &&
                  apr.makerUserId !== currentUser.id &&
                  apr.requiredApproverRoles.includes(currentUser.role);
                return (
                  <div key={apr.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono text-slate-500">
                        {apr.id} · {apr.type} · Raised by {apr.makerName}
                      </div>
                      <div className="font-medium text-slate-900 mt-0.5 truncate max-w-md">
                        {apr.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {formatINR(apr.amount)}
                      </span>
                      {canDecide ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const res = store.decideApprovalRequest(
                                apr.id,
                                'Approved',
                                `1-tap approved from Executive Dashboard by ${currentUser.fullName}`
                              );
                              setApprovalFeedback(
                                res.ok
                                  ? `Approved ${apr.id} (${formatINR(apr.amount)}).`
                                  : res.error || 'Blocked by policy.'
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = store.decideApprovalRequest(
                                apr.id,
                                'Rejected',
                                `Rejected by ${currentUser.fullName}`
                              );
                              setApprovalFeedback(
                                res.ok ? `Rejected ${apr.id}.` : res.error || 'Blocked by policy.'
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Requires {apr.requiredApproverRoles[0]}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* GM Department Targets vs Actuals & Daily Operations Summary */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Department Targets vs. Actuals (MTD)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live departmental execution across Showroom, Workshop, Spares & Cash Counter
            </p>
          </div>
          {[
            {
              dept: 'Showroom Deliveries',
              actual: state.vehicleSales.length,
              target: 10,
              unit: 'units',
              pct: Math.min(100, Math.round((state.vehicleSales.length / 10) * 100)),
            },
            {
              dept: 'Workshop Job Throughput',
              actual: state.jobCards.length,
              target: 8,
              unit: 'jobs',
              pct: Math.min(100, Math.round((state.jobCards.length / 8) * 100)),
            },
            {
              dept: 'Active Sales Enquiries',
              actual: state.salesLeads.length + state.bookings.length,
              target: 10,
              unit: 'leads',
              pct: Math.min(
                100,
                Math.round(((state.salesLeads.length + state.bookings.length) / 10) * 100)
              ),
            },
          ].map((row) => (
            <div key={row.dept} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-slate-700">{row.dept}</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {row.actual} / {row.target} {row.unit} ({row.pct}%)
                </span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-blue-700 rounded-full" style={{ width: `${row.pct}%` }} />
              </div>
            </div>
          ))}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>Latest Shift Cash Closing</span>
            <span className="font-mono font-medium text-slate-900">
              {latestCashHandover
                ? `${formatINR(latestCashHandover.countedCash)} · ${latestCashHandover.status}`
                : 'Not closed today'}
            </span>
          </div>
        </div>
      </section>

      {/* Main Split: Daily Leakage & Control Exception Dashboard (Focal Anchor) + Live Revenue Streams */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Daily Leakage & Control Exceptions (§14) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Daily Financial Leakage & Control Exceptions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Automated reconciliation checks across Showroom, Workshop, Warranty, Spares, and TVS Current Account
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
              {highAlerts.length} high priority · {exceptions.length} total
            </div>
          </div>

          {exceptions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <div className="text-sm font-medium text-slate-900">All dealership controls reconciled</div>
              <p className="text-xs text-slate-500">
                Zero unbilled job cards, overdue finance disbursements, or stock alerts detected.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {exceptions.map((exc) => (
                <div
                  key={exc.id}
                  className="px-6 py-4 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      {exc.severity === 'High' ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span
                        className={`font-medium ${
                          exc.severity === 'High' ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {exc.severity} Priority
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500">{exc.category}</span>
                      {exc.amountAtRisk !== undefined && exc.amountAtRisk > 0 && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums font-medium text-slate-800">
                            {formatINR(exc.amountAtRisk)} at risk
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-medium text-slate-900">{exc.title}</div>
                    <p className="text-xs text-slate-600">{exc.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(exc.targetTab)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0 mt-1"
                  >
                    Resolve
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Segregated Revenue & Recovery Streams + Balance Highlights */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-baseline justify-between mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Segregated Revenue & Recovery Streams
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pass-through RTO & Insurance premiums excluded from turnover
                </p>
              </div>
              <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                {formatINR(financials.totalRevenue)}
              </span>
            </div>

            <div className="space-y-4">
              {revenueStreams.map((stream) => {
                const widthPct = Math.max(4, Math.round((stream.value / maxStream) * 100));
                return (
                  <div key={stream.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">{stream.label}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(stream.value)}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{ width: `${widthPct}%`, backgroundColor: stream.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Working Capital & Pass-Through Balances
            </h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Finance Co. Receivables Pending</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(financials.financeReceivable)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Customer Booking Advances (Liability)</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(financials.customerAdvances)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">RTO & Insurance Pass-Through Held</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(financials.rtoLiability + financials.insuranceLiability)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">TVS Motor Co. Creditor Payable</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {formatINR(financials.tvsCreditorBalance)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Net GST Position (Output − Input ITC)</dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900">
                  {financials.netGstPayable >= 0
                    ? `${formatINR(financials.netGstPayable)} Payable`
                    : `${formatINR(Math.abs(financials.netGstPayable))} ITC Credit`}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      {/* Quick Operational Snapshot Table: Recent Unified Ledger Postings */}
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Recent Cross-Department Ledger Postings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every operational event automatically generates a balanced double-entry voucher linked to its source document
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('accounts')}
            className="text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
          >
            Open General Ledger →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Voucher ID</th>
                <th className="py-2.5 px-4 text-left font-medium">Date</th>
                <th className="py-2.5 px-4 text-left font-medium">Dept / Type</th>
                <th className="py-2.5 px-4 text-left font-medium">Transaction Narration</th>
                <th className="py-2.5 px-6 text-right font-medium">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.journals.slice(0, 6).map((jv) => {
                const total = jv.lines.reduce((s, l) => s + l.debit, 0);
                return (
                  <tr key={jv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {jv.id}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {jv.date}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {jv.department} · {jv.voucherType}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-800 max-w-md truncate">
                      {jv.narration}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {formatINR(total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
