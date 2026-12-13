import { AlertTriangle, ArrowRight, CheckCircle2, Clock, ShieldCheck, X } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { NavSection } from '../types/erp';
import { getMinutesElapsed } from '../utils/erpHelpers';

interface ActionQueueDrawerProps {
  open: boolean;
  store: ErpStore;
  onClose: () => void;
  onNavigate: (tab: NavSection) => void;
}

export function ActionQueueDrawer({ open, store, onClose, onNavigate }: ActionQueueDrawerProps) {
  if (!open) return null;

  const role = store.currentUser.role;
  const isExecutive = role === 'Dealer Owner' || role === 'General Manager';

  const pendingMovements = store.state.workflowMovements.filter(
    (m) => m.status === 'Awaiting Acknowledgement' && (m.toRole === role || isExecutive)
  );

  const pendingApprovals = store.state.approvals.filter(
    (a) =>
      a.status === 'Pending Approval' &&
      (a.requiredApproverRoles.includes(role) || isExecutive)
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Action Queue · {role}
            </h2>
            <p className="text-[11px] text-slate-500">
              {pendingMovements.length} custody sign-offs · {pendingApprovals.length} approvals waiting
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close action queue"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Pending Custody Sign-Offs */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Pending Custody Acknowledgements ({pendingMovements.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  onNavigate('movements');
                  onClose();
                }}
                className="text-[11px] font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                Full Ledger <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {pendingMovements.length === 0 ? (
              <div className="p-4 border border-slate-200 rounded-md text-xs text-slate-500">
                No custody handoffs waiting on {role}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingMovements.map((m) => {
                  const elapsed = getMinutesElapsed(m.timestamp);
                  const sla = m.slaTargetMinutes ?? 120;
                  const overdue = elapsed > sla;
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 border border-slate-200 rounded-md space-y-2 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {m.docType}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            From {m.fromPerson} ({m.fromRole}) → {m.toRole}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-mono tabular-nums whitespace-nowrap ${
                            overdue ? 'text-red-700 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {overdue ? `SLA +${elapsed - sla}m` : `${elapsed}m / ${sla}m`}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{m.physicalCustody}</p>
                      {m.escalatedTo && (
                        <div className="text-[11px] text-amber-700 font-medium">
                          Escalated to {m.escalatedTo}
                        </div>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => store.acknowledgeWorkflowMovement(m.id, 'accept')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Accept Custody
                        </button>
                        <button
                          type="button"
                          onClick={() => store.acknowledgeWorkflowMovement(m.id, 'complete')}
                          className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-200 rounded hover:bg-emerald-50 whitespace-nowrap"
                        >
                          Verify & Close
                        </button>
                        {overdue && !m.escalatedTo && (
                          <button
                            type="button"
                            onClick={() => store.escalateOverdueMovement(m.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                          >
                            <Clock className="w-3 h-3" />
                            Escalate
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pending Maker-Checker Approvals */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Maker-Checker Approvals ({pendingApprovals.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  onNavigate('users_rbac');
                  onClose();
                }}
                className="text-[11px] font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                Approvals Desk <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {pendingApprovals.length === 0 ? (
              <div className="p-4 border border-slate-200 rounded-md text-xs text-slate-500">
                No Maker-Checker approvals pending for {role}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingApprovals.map((ap) => {
                  const isSelf = ap.makerUserId === store.currentUser.id;
                  return (
                    <div
                      key={ap.id}
                      className="p-3.5 border border-slate-200 rounded-md space-y-2 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            {ap.type} · {ap.id}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Maker: {ap.makerName} ({ap.makerRole})
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                          ₹{ap.amount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">{ap.description}</p>
                      {isSelf ? (
                        <div className="flex items-center gap-1.5 text-[11px] text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Maker cannot self-approve; awaiting independent Checker.
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              store.decideApprovalRequest(ap.id, 'Approved', 'Approved via Action Queue')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 whitespace-nowrap"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              store.decideApprovalRequest(ap.id, 'Rejected', 'Rejected via Action Queue')
                            }
                            className="px-2.5 py-1 text-[11px] font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
