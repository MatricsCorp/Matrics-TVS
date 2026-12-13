import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Lock,
  Plus,
  Server,
  Shield,
  Wrench,
} from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { JobStage } from '../types/erp';
import { formatINR } from '../utils/format';

interface WorkspaceProps {
  store: ErpStore;
}

/* ============================================================================
 * 1. SERVICE MANAGER — Visual Workshop Operations Board (Kanban + Bay Load)
 * ============================================================================ */
const BOARD_COLUMNS: { title: string; stages: JobStage[]; nextStage?: JobStage; nextLabel?: string }[] = [
  {
    title: 'Received & Estimate',
    stages: ['Reception', 'Inspection & Estimate', 'Customer Approved'],
    nextStage: 'In Repair',
    nextLabel: 'Move to Repair',
  },
  {
    title: 'Under Repair',
    stages: ['In Repair'],
    nextStage: 'Quality Check',
    nextLabel: 'Send to QC',
  },
  {
    title: 'Quality Check',
    stages: ['Quality Check'],
    nextStage: 'Ready for Billing',
    nextLabel: 'Approve QC',
  },
  {
    title: 'Ready for Billing',
    stages: ['Ready for Billing'],
  },
];

export function ServiceManagerBoard({ store }: WorkspaceProps) {
  const { state } = store;

  const openJobs = state.jobCards.filter((j) => j.stage !== 'Billed & Delivered');
  const pendingPartReqs = openJobs.reduce(
    (sum, jc) => sum + (jc.partRequests || []).filter((r) => r.status === 'Requested').length,
    0
  );
  const warrantyOpen = state.warrantyClaims.filter(
    (w) => w.status === 'Draft' || w.status === 'Submitted'
  ).length;

  // Technician bay workload
  const techCounts: Record<string, number> = {};
  openJobs.forEach((jc) => {
    techCounts[jc.technician] = (techCounts[jc.technician] || 0) + 1;
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Active Workshop Bays</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {openJobs.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Across Reception, Repair & QC</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Waiting on Store Parts</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {pendingPartReqs}
          </div>
          <div className="mt-1 text-xs text-slate-500">Open mechanic requisitions</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Ready for Billing / Delivery</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {openJobs.filter((j) => j.stage === 'Ready for Billing').length}
          </div>
          <div className="mt-1 text-xs text-slate-500">QC cleared & ready at Cashier</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Active Warranty Claims</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {warrantyOpen}
          </div>
          <div className="mt-1 text-xs text-slate-500">In Draft / Submitted to TVS</div>
        </div>
      </div>

      {/* 4-Column Visual Workshop Job Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {BOARD_COLUMNS.map((col) => {
          const cards = openJobs.filter((j) => col.stages.includes(j.stage));
          return (
            <div key={col.title} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">{col.title}</span>
                <span className="font-mono text-xs font-bold tabular-nums text-blue-700">
                  {cards.length}
                </span>
              </div>
              <div className="p-3 space-y-3">
                {cards.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">No vehicles in stage</div>
                ) : (
                  cards.map((jc) => {
                    const cust = state.customers.find((c) => c.id === jc.customerId);
                    const waitingParts = (jc.partRequests || []).filter(
                      (r) => r.status === 'Requested'
                    ).length;
                    return (
                      <div
                        key={jc.id}
                        className="border border-slate-200 rounded-md p-3 space-y-2 bg-white hover:border-slate-300 transition-colors"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                          <span>{jc.id}</span>
                          <span>{jc.promisedTime}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900">
                          {jc.model} · {jc.registrationNo}
                        </div>
                        <div className="text-[11px] text-slate-600 line-clamp-2">{jc.complaints}</div>
                        <div className="text-[11px] text-slate-500">
                          {cust?.name} · {jc.technician.replace(/^Technician \d+ — /, '')}
                        </div>
                        {waitingParts > 0 && (
                          <div className="text-[11px] font-medium text-amber-700">
                            Waiting on {waitingParts} spare part(s)
                          </div>
                        )}
                        {jc.customerEstimateApproved === false && (
                          <div className="text-[11px] font-medium text-amber-700">
                            Awaiting Customer Estimate Approval
                          </div>
                        )}
                        {col.nextStage && (
                          <button
                            type="button"
                            onClick={() => store.updateJobCardStage(jc.id, col.nextStage!)}
                            className="w-full mt-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors"
                          >
                            <span>{col.nextLabel}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Technician Allocation Summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-slate-600" />
          Live Technician Bay Allocation
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(techCounts).map(([tech, count]) => (
            <div key={tech} className="border border-slate-200 rounded-md p-3 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 truncate">{tech}</span>
              <span className="font-mono font-bold tabular-nums text-blue-700 shrink-0 ml-2">
                {count} active
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. INTERNAL AUDITOR — Read-Only Audit & Compliance Workspace + Query Log
 * ============================================================================ */
export function InternalAuditWorkspace({ store }: WorkspaceProps) {
  const { state, ledger, financials, exceptions, currentUser } = store;
  const [module, setModule] = useState('Accounts & GST');
  const [refDoc, setRefDoc] = useState('');
  const [observation, setObservation] = useState('');
  const [severity, setSeverity] = useState<'High' | 'Medium' | 'Low'>('Medium');

  const handleRaiseQuery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!observation.trim()) return;
    store.addAuditQuery({
      auditorProfile: 'Internal Auditor',
      raisedBy: currentUser.fullName,
      module,
      refDocId: refDoc || 'GENERAL',
      observation,
      severity,
    });
    setRefDoc('');
    setObservation('');
  };

  return (
    <div className="space-y-6">
      {/* Audit Integrity Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Trial Balance Integrity</div>
          <div className={`mt-1 text-xl font-bold font-mono ${ledger.isBalanced ? 'text-emerald-700' : 'text-red-700'}`}>
            {ledger.isBalanced ? 'Balanced (Dr = Cr)' : 'Imbalance'}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">{formatINR(ledger.totalDebits)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Open Audit Queries</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {state.auditQueries.filter((q) => q.status === 'Open').length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Internal + External Statutory CA</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Leakage Exceptions Flagged</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {exceptions.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Active automated control checks</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Net GST Position</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(Math.abs(financials.netGstPayable))}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {financials.netGstPayable >= 0 ? 'Net Payable' : 'Net ITC Credit'}
          </div>
        </div>
      </div>

      {/* Audit Observations & Document Query Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Audit Observations & Document Queries Register
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Internal Auditor & External Statutory CA queries tracked separately from editable vouchers.
              </p>
            </div>
            <Lock className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="divide-y divide-slate-100">
            {state.auditQueries.map((q) => (
              <div key={q.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-500">
                    {q.id} · {q.date} · {q.module} · Ref {q.refDocId}
                  </span>
                  <span
                    className={`font-medium ${
                      q.status === 'Resolved'
                        ? 'text-emerald-700'
                        : q.severity === 'High'
                        ? 'text-red-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {q.status} · {q.severity} Severity
                  </span>
                </div>
                <p className="text-xs text-slate-800 leading-relaxed">{q.observation}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Raised by {q.raisedBy} ({q.auditorProfile})
                  </span>
                  {q.status === 'Open' ? (
                    <button
                      type="button"
                      onClick={() =>
                        store.resolveAuditQuery(
                          q.id,
                          `Verified with supporting voucher & closed by ${currentUser.fullName}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Verified & Resolved
                    </button>
                  ) : (
                    <span className="text-emerald-700">{q.resolutionNote}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Log New Internal Audit Observation */}
        <form onSubmit={handleRaiseQuery} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-blue-700" />
            Log Audit Observation / Query
          </h3>
          <p className="text-xs text-slate-500">
            Auditors cannot alter vouchers or inventory, but can log immutable observations for management response.
          </p>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Area / Module</label>
            <select
              value={module}
              onChange={(e) => setModule(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
            >
              <option>Accounts & GST</option>
              <option>TVS Current Account</option>
              <option>Showroom Finance</option>
              <option>Warranty & GST</option>
              <option>Spare Parts Stock</option>
              <option>Maker-Checker Controls</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Ref Voucher / Doc</label>
              <input
                type="text"
                value={refDoc}
                onChange={(e) => setRefDoc(e.target.value)}
                placeholder="e.g. JV-2026-0079"
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as typeof severity)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Observation & Supporting Doc Request</label>
            <textarea
              rows={3}
              required
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Describe variance, missing attachment, or compliance question..."
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Record Audit Query
          </button>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. SUPER ADMINISTRATOR — Platform Technical Control Centre (Financials Isolated)
 * ============================================================================ */
export function SuperAdminControlCentre({ store }: WorkspaceProps) {
  const { state } = store;
  const [supportReason, setSupportReason] = useState('');

  const handleSupportGrant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportReason.trim()) return;
    store.grantTimedSupportAccess(supportReason);
    setSupportReason('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Active Dealership Tenants</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {state.tenants.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Isolated per-tenant data schemas</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Platform API & Sync Health</div>
          <div className="mt-1 text-2xl font-bold font-mono text-emerald-700">Operational</div>
          <div className="mt-1 text-xs text-slate-500">NIC E-Invoice · TVS DMS · UPI</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Licensed Named Accounts</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {state.users.filter((u) => u.userType === 'System Login').length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Zero shared generic accounts</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Business Data Isolation</div>
          <div className="mt-1 text-2xl font-bold font-mono text-slate-900">Enforced</div>
          <div className="mt-1 text-xs text-slate-500">Bank, P&L & customer books masked</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tenant Subscriptions Overview */}
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-600" />
              Tenant Subscriptions & Licensing
            </h3>
            <span className="text-xs text-slate-500">Technical metadata only</span>
          </div>
          <div className="divide-y divide-slate-100">
            {state.tenants.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{t.dealershipName}</div>
                  <div className="font-mono text-slate-500 mt-0.5">
                    {t.id} · {t.dealerCode} · {t.branchesCount} branch(es)
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {t.tier} · {t.licensingModel}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-medium text-emerald-700">{t.subscriptionStatus}</div>
                  <div className="font-mono text-slate-500">Max {t.maxLicensedUsers} seats</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Time-Limited Audited Support Access Protocol */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-700" />
              Time-Limited Support Access Protocol
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Platform engineers never see dealership financials by default. Exceptional diagnostics require owner OTP approval and auto-expire in 2 hours.
            </p>
          </div>
          <form onSubmit={handleSupportGrant} className="flex gap-2">
            <input
              type="text"
              value={supportReason}
              onChange={(e) => setSupportReason(e.target.value)}
              placeholder="Diagnostic reason (e.g., GST webhook retry inspection)"
              className="flex-1 border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              Log 2h Grant
            </button>
          </form>
          <div className="divide-y divide-slate-100">
            {state.supportAccessLogs.map((log) => (
              <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                <div className="flex justify-between font-mono text-slate-500">
                  <span>{log.id} · {log.tenantName}</span>
                  <span className={log.status.startsWith('Active') ? 'text-amber-700 font-medium' : 'text-slate-500'}>
                    {log.status}
                  </span>
                </div>
                <div className="text-slate-800">{log.reason}</div>
                <div className="text-[11px] text-slate-500">
                  Approved by {log.grantedByOwner} · {log.expiresAt}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 flex items-center gap-2">
            <Server className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              Integrations: NIC E-Invoice (Active) · TVS OEM Warranty Sync (Active) · SMS/OTP Gateway (Active)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
