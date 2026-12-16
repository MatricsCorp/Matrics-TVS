import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { DISCIPLINED_ROUTING_RULES } from '../data/rbacData';
import { ErpStore } from '../store/erpStore';
import { MovementStream, UserRole } from '../types/erp';
import { getMinutesElapsed } from '../utils/erpHelpers';
import { formatINR } from '../utils/format';
import { useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';
import { ServiceGatePassPanel } from './Ops3sPanels';

interface MovementChainModuleProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}

type ChainTab = 'inbox' | 'gates' | 'sop';

const TARGET_ROLES: UserRole[] = [
  'Sales Manager',
  'Sales Executive',
  'Service Manager',
  'Service Advisor',
  'Technician',
  'Storekeeper',
  'Parts Manager',
  'Warranty Executive',
  'Cashier',
  'Accountant',
  'Accounts Manager',
  'General Manager',
  'Dealer Owner',
];

const HANDOFF_PRESETS: {
  label: string;
  stream: MovementStream;
  stageLabel: string;
  eventCode: string;
  docType: string;
  toRole: UserRole;
  physicalCustody: string;
  gateRequirement: string;
  accountingOrStockImpact: string;
}[] = [
  {
    label: 'Showroom Booking Dossier → Sales Manager',
    stream: 'Showroom Sales',
    stageLabel: 'Stage 3 — Booking Verification & VIN Allocation',
    eventCode: 'BOOKING_SUBMITTED',
    docType: 'Vehicle Booking Form + KYC Dossier',
    toRole: 'Sales Manager',
    physicalCustody: 'Signed Booking Form + Customer KYC + Advance Receipt Copy',
    gateRequirement: 'Booking Advance Receipt verified before VIN lock',
    accountingOrStockImpact: 'Advance held in Liability A/c 2101 until invoicing',
  },
  {
    label: 'VIN for PDI Inspection → Service Manager',
    stream: 'Showroom Sales',
    stageLabel: 'Stage 6 — Pre-Delivery Inspection (PDI) Request',
    eventCode: 'PDI_STARTED',
    docType: 'PDI Job Request & Vehicle Key Slip',
    toRole: 'Service Manager',
    physicalCustody: 'Physical Vehicle + 2 Ignition Keys moved from Stock Yard to PDI Bay',
    gateRequirement: 'Zero critical PDI defects permitted before Gate Pass',
    accountingOrStockImpact: 'None (Operational Custody Transfer)',
  },
  {
    label: 'Completed Repair for FQI → Service Manager',
    stream: 'Service Workshop',
    stageLabel: 'Stage 7 — Final Quality Inspection (FQI)',
    eventCode: 'TECHNICIAN_WORK_SUBMITTED',
    docType: 'Job Card Completion & Road-Test Slip',
    toRole: 'Service Manager',
    physicalCustody: 'Repaired Vehicle + Keys parked at FQI Inspection Bay',
    gateRequirement: 'Mandatory FQI Pass required before billing desk release',
    accountingOrStockImpact: 'None (Invoice blocked until FQI clearance)',
  },
  {
    label: 'Defective Warranty Part → Warranty Executive',
    stream: 'Warranty & Claims',
    stageLabel: 'Stage 6B — Defective Part Custody Transfer',
    eventCode: 'OLD_PART_TAGGED',
    docType: 'Defective Part Retention Tag + Job Card Copy',
    toRole: 'Warranty Executive',
    physicalCustody: 'Sealed Defective Part with Serial Tag + Failure Photos',
    gateRequirement: 'Serial must match Job Card & TVS Claim before dispatch',
    accountingOrStockImpact: 'Protects Warranty Recovery (Prevents Rejection Loss A/c 5005)',
  },
  {
    label: 'Daily Shift Cash Closing → Accounts Manager',
    stream: 'Accounts & Cash',
    stageLabel: 'Daily Cash Drawer Handover & Audit Verification',
    eventCode: 'CASH_CLOSING_SUBMITTED',
    docType: 'Cash Handover Slip + POS Batch Summary',
    toRole: 'Accounts Manager',
    physicalCustody: 'Sealed Cash Bag + UPI/Card Settlement Batch Prints',
    gateRequirement: 'Maker-Checker verification; shortage locks adjustment approval',
    accountingOrStockImpact: 'Verified against Cash in Hand Ledger A/c 1001',
  },
];

export function MovementChainModule({ store, onOpenDocument }: MovementChainModuleProps) {
  const { state, currentUser, currentPermissions } = store;
  const [tab, setTab] = useHistorySubTab<ChainTab>('movements', 'inbox');
  const [streamFilter, setStreamFilter] = useState<'All' | MovementStream>('All');
  const [search, setSearch] = useState('');
  const [sopStream, setSopStream] = useState<'Showroom Sales' | 'Service Workshop'>('Showroom Sales');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Return / bounce-back inline state
  const [returningId, setReturningId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');

  // FQI remarks per job card
  const [fqiRemarks, setFqiRemarks] = useState<Record<string, string>>({});

  // Gate pass checklist input per invoice
  const [gpChecklist, setGpChecklist] = useState<Record<string, string>>({});

  // Dispatch modal state
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [dStream, setDStream] = useState<MovementStream>('Showroom Sales');
  const [dStage, setDStage] = useState(HANDOFF_PRESETS[0].stageLabel);
  const [dEvent, setDEvent] = useState(HANDOFF_PRESETS[0].eventCode);
  const [dDocType, setDDocType] = useState(HANDOFF_PRESETS[0].docType);
  const [dRefDoc, setDRefDoc] = useState('BKG-2026-0091');
  const [dVin, setDVin] = useState('');
  const [dJcId, setDJcId] = useState('');
  const [dToRole, setDToRole] = useState<UserRole>(HANDOFF_PRESETS[0].toRole);
  const [dToPerson, setDToPerson] = useState('');
  const [dPhysical, setDPhysical] = useState(HANDOFF_PRESETS[0].physicalCustody);
  const [dGate, setDGate] = useState(HANDOFF_PRESETS[0].gateRequirement);
  const [dImpact, setDImpact] = useState(HANDOFF_PRESETS[0].accountingOrStockImpact);
  const [dNotes, setDNotes] = useState('');

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const isExecutive =
    currentUser.role === 'Dealer Owner' || currentUser.role === 'General Manager';

  const myPendingInbox = state.workflowMovements.filter(
    (m) =>
      m.status === 'Awaiting Acknowledgement' &&
      (m.toRole === currentUser.role || isExecutive)
  );
  const totalPending = state.workflowMovements.filter(
    (m) => m.status === 'Awaiting Acknowledgement'
  ).length;
  const totalReturned = state.workflowMovements.filter(
    (m) => m.status === 'Returned / Rework'
  ).length;

  const filteredMovements = state.workflowMovements.filter((m) => {
    if (streamFilter !== 'All' && m.stream !== streamFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.id.toLowerCase().includes(q) ||
      m.refDocId.toLowerCase().includes(q) ||
      m.docType.toLowerCase().includes(q) ||
      m.eventCode.toLowerCase().includes(q) ||
      (m.vin && m.vin.toLowerCase().includes(q)) ||
      (m.jobCardId && m.jobCardId.toLowerCase().includes(q)) ||
      m.fromPerson.toLowerCase().includes(q) ||
      m.toRole.toLowerCase().includes(q)
    );
  });

  const openFqiJobs = state.jobCards.filter((j) => j.stage !== 'Billed & Delivered');
  const jobsWithReturnableParts = state.jobCards.filter(
    (j) => j.stage !== 'Billed & Delivered' && j.partLines.length > 0
  );

  const applyPreset = (idx: number) => {
    const p = HANDOFF_PRESETS[idx];
    if (!p) return;
    setDStream(p.stream);
    setDStage(p.stageLabel);
    setDEvent(p.eventCode);
    setDDocType(p.docType);
    setDToRole(p.toRole);
    setDPhysical(p.physicalCustody);
    setDGate(p.gateRequirement);
    setDImpact(p.accountingOrStockImpact);
  };

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dRefDoc.trim() || !dPhysical.trim()) return;
    const res = store.dispatchWorkflowMovement({
      stream: dStream,
      stageLabel: dStage,
      eventCode: dEvent,
      docType: dDocType,
      refDocId: dRefDoc,
      vin: dVin,
      jobCardId: dJcId,
      toRole: dToRole,
      toPerson: dToPerson,
      physicalCustody: dPhysical,
      gateRequirement: dGate,
      accountingOrStockImpact: dImpact,
      notes: dNotes || `Dispatched by ${currentUser.fullName} for ${dToRole} action.`,
    });
    if (!res.ok) {
      showMsg('err', res.error || 'Could not dispatch handoff.');
      return;
    }
    setShowDispatchModal(false);
    setDNotes('');
    showMsg('ok', `Handoff dispatched to ${dToRole} — awaiting explicit receiver acknowledgement.`);
  };

  const handleAcknowledge = (
    movId: string,
    action: 'accept' | 'complete' | 'return',
    reason?: string
  ) => {
    const res = store.acknowledgeWorkflowMovement(movId, action, reason);
    if (!res.ok) {
      showMsg('err', res.error || 'Action blocked by custody discipline.');
      return;
    }
    if (action === 'return') {
      setReturningId(null);
      setReturnReason('');
      showMsg('ok', `Handoff ${movId} returned to sender with rework/correction reason logged.`);
    } else if (action === 'accept') {
      showMsg('ok', `Custody formally accepted on ${movId} by ${currentUser.fullName}.`);
    } else {
      showMsg('ok', `Handoff ${movId} marked Completed & Handed Over.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Control Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">
            Awaiting {isExecutive ? 'Dealership' : currentUser.role} Sign-Off
          </div>
          <div
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              myPendingInbox.length > 0 ? 'text-blue-700' : 'text-emerald-700'
            }`}
          >
            {myPendingInbox.length} handoffs
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Explicit receiver acknowledgement required
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Active Pending Chain Transfers</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {totalPending} open
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Out of {state.workflowMovements.length} logged movements
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Returned / Rework Exceptions</div>
          <div
            className={`mt-1 text-xl font-bold font-mono tabular-nums ${
              totalReturned > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {totalReturned} bounced
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Failed FQI, incomplete KYC, or part returns
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Formal Vehicle Gate Passes</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {state.gatePasses.length} / {state.vehicleSales.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            4-Gate physical release distinct from invoice
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`bg-white border rounded-lg px-4 py-3 text-xs flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 text-emerald-800'
              : 'border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Sub-navigation + Dispatch CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'inbox', label: `Custody Inbox & Chain (${totalPending} Pending)` },
              {
                id: 'gates',
                label: `Gate Passes, FQI & Returns (${state.vehicleSales.length - state.gatePasses.length + openFqiJobs.length})`,
              },
              { id: 'sop', label: 'Disciplined Routing Matrix (SOP)' },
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

        {!currentPermissions.isReadOnly && (
          <button
            type="button"
            onClick={() => setShowDispatchModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Dispatch Work / Paper Handoff
          </button>
        )}
      </div>

      {/* TAB 1: CUSTODY INBOX & MOVEMENT CHAIN */}
      {tab === 'inbox' && (
        <div className="space-y-6">
          {/* Active Role Custody Inbox */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Custody Acknowledgement Inbox — {currentUser.fullName} ({currentUser.role})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  No handoff is silently accepted. Receivers must formally take custody or return work with a recorded defect/correction reason; makers cannot self-acknowledge.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-600">
                {myPendingInbox.length} awaiting action
              </span>
            </div>

            {myPendingInbox.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500">
                No pending paper or vehicle handoffs waiting for {currentUser.role}. Switch roles in the left sidebar (e.g., Sales Manager, Service Manager, Storekeeper, or Warranty Executive) to inspect and accept department handoffs.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myPendingInbox.map((m) => (
                  <div key={m.id} className="px-6 py-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">{m.id}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-blue-700 font-medium">{m.eventCode}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">{m.stream}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-slate-500">{m.timestamp}</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900">
                          {m.docType} ({m.refDocId}) — {m.stageLabel}
                        </div>
                        <div className="text-xs text-slate-700 flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900">
                            {m.fromPerson} ({m.fromRole})
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-medium text-blue-700">
                            {m.toRole}
                            {m.toPerson ? ` — ${m.toPerson}` : ''}
                          </span>
                        </div>
                      </div>

                      {!currentPermissions.isReadOnly && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAcknowledge(m.id, 'accept')}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                          >
                            Accept Custody
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAcknowledge(m.id, 'complete')}
                            className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                          >
                            Verify & Close
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReturningId(returningId === m.id ? null : m.id);
                              setReturnReason('');
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap"
                          >
                            Return / Reject
                          </button>
                          {!m.escalatedTo && getMinutesElapsed(m.timestamp) > (m.slaTargetMinutes ?? 120) && (
                            <button
                              type="button"
                              onClick={() => store.escalateOverdueMovement(m.id)}
                              className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 whitespace-nowrap"
                            >
                              Escalate SLA
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-md p-3">
                      <div>
                        <div className="text-slate-500">Physical Item / Paper Moving</div>
                        <div className="text-slate-900 font-medium mt-0.5">{m.physicalCustody}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Prerequisite Gate Control</div>
                        <div className="text-slate-800 mt-0.5">{m.gateRequirement}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Accounting / Stock Impact</div>
                        <div className="text-slate-800 mt-0.5">{m.accountingOrStockImpact}</div>
                      </div>
                    </div>

                    {returningId === m.id && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          value={returnReason}
                          onChange={(e) => setReturnReason(e.target.value)}
                          placeholder="Mandatory reason for returning to sender (e.g., Missing PAN copy / Brake noise on road test)..."
                          className="flex-1 min-w-[260px] px-3 py-1.5 text-xs border border-red-300 rounded-md bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleAcknowledge(m.id, 'return', returnReason)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 whitespace-nowrap"
                        >
                          Confirm Return to {m.fromRole}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Complete Chronological Movement & Custody Ledger */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by VIN, Job Card, Ref Doc, Event..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    'All',
                    'Showroom Sales',
                    'Service Workshop',
                    'Spare Parts',
                    'Warranty & Claims',
                    'Accounts & Cash',
                  ] as const
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStreamFilter(st)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                      streamFilter === st
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                    <th className="py-2.5 px-6 text-left font-medium">Event & Timestamp</th>
                    <th className="py-2.5 px-4 text-left font-medium">Document & Asset</th>
                    <th className="py-2.5 px-4 text-left font-medium">From → To Authority</th>
                    <th className="py-2.5 px-4 text-left font-medium">Physical Custody & Impact</th>
                    <th className="py-2.5 px-6 text-right font-medium">Custody Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-6 font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{m.eventCode}</div>
                        <div className="text-slate-500">
                          {m.id} · {m.timestamp}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{m.docType}</div>
                        <div className="font-mono text-slate-500">
                          {m.refDocId}
                          {m.jobCardId ? ` · ${m.jobCardId}` : ''}
                          {m.vin ? ` · ${m.vin.slice(-8)}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900 font-medium">
                          {m.fromRole} → {m.toRole}
                        </div>
                        <div className="text-slate-500">
                          Sent by {m.fromPerson}
                          {m.acknowledgedBy ? ` · Ack: ${m.acknowledgedBy}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="text-slate-800">{m.physicalCustody}</div>
                        <div className="text-slate-500 mt-0.5">{m.accountingOrStockImpact}</div>
                        {m.returnReason && (
                          <div className="text-red-700 font-medium mt-1">
                            Return Reason: {m.returnReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div
                          className={`font-medium ${
                            m.status === 'Completed & Handed Over'
                              ? 'text-emerald-700'
                              : m.status === 'Returned / Rework'
                              ? 'text-red-700'
                              : m.status === 'Accepted in Custody'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {m.status}
                        </div>
                        {m.acknowledgedAt && (
                          <div className="font-mono text-slate-400">{m.acknowledgedAt}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONTROLLED GATE PASSES, WORKSHOP FQI & PARTS RETURN VOUCHERS */}
      {tab === 'gates' && (
        <div className="space-y-6">
          {/* 1. Showroom 4-Gate Vehicle Gate Pass Release */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  Showroom Stage 8 — Formal Vehicle Delivery Gate Pass (Distinct from Tax Invoice)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  A Tax Invoice is an accounting document; the Gate Pass is the physical release authorisation requiring 4 verified gates (Invoice + PDI + Insurance + Payment/DO).
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600">
                Authority: Sales Manager / GM / Owner
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {state.vehicleSales.map((sale) => {
                const customer = state.customers.find((c) => c.id === sale.customerId);
                const vehicle = state.vehicles.find((v) => v.vin === sale.vin);
                const existingGp = state.gatePasses.find((gp) => gp.salesInvoiceId === sale.id);
                return (
                  <div key={sale.id} className="px-6 py-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="font-mono text-xs text-slate-500">
                          Invoice {sale.id} · VIN {sale.vin} · {sale.date}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-0.5">
                          {customer?.name} — {vehicle?.model} ({vehicle?.variant})
                        </div>
                        <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono">
                          <span className="text-emerald-700">1. Tax Invoice ✓</span>
                          <span className="text-emerald-700">2. PDI Cleared ✓</span>
                          <span className="text-emerald-700">
                            3. Insurance ({sale.insurerName}) ✓
                          </span>
                          <span className="text-emerald-700">
                            4. {sale.financed ? `${sale.financierName} DO` : 'Full Payment'} ✓
                          </span>
                          <span
                            className={
                              sale.rtoStatus === 'Pending' ? 'text-amber-700' : 'text-emerald-700'
                            }
                          >
                            RTO: {sale.rtoStatus}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {existingGp ? (
                          <button
                            type="button"
                            onClick={() => onOpenDocument({ kind: 'gate_pass', data: existingGp })}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Print Gate Pass ({existingGp.id})
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const res = store.issueVehicleGatePass(
                                sale.id,
                                gpChecklist[sale.id] ||
                                  '2 Ignition Keys · Tool Kit · Insurance Policy Copy · Tax Invoice · Vahan Application Slip'
                              );
                              if (!res.ok) {
                                showMsg('err', res.error || 'Gate pass blocked.');
                              } else {
                                showMsg(
                                  'ok',
                                  `Formal Gate Pass ${res.gatePassId} issued for ${sale.id} — logged in Movement Chain.`
                                );
                              }
                            }}
                            className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                          >
                            Authorize & Issue Gate Pass
                          </button>
                        )}
                      </div>
                    </div>

                    {!existingGp && !currentPermissions.isReadOnly && (
                      <input
                        value={gpChecklist[sale.id] || ''}
                        onChange={(e) =>
                          setGpChecklist((prev) => ({ ...prev, [sale.id]: e.target.value }))
                        }
                        placeholder="Keys & handover checklist (default: 2 Ignition Keys · Tool Kit · Insurance Policy · Tax Invoice · Vahan Slip)"
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Workshop Stage 7 FQI Gate (Pass to Billing OR Mandatory Rework Bounce) */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Workshop Stage 7 — Final Quality Inspection (FQI) & Rework Gate
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Technician completion does not automatically unlock billing. Service Manager must pass FQI to release to Billing, or fail FQI to bounce the bike back for mandatory rework.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600">
                Authority: Service Manager / GM / Owner
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {openFqiJobs.map((jc) => (
                <div key={jc.id} className="px-6 py-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="font-mono text-xs text-slate-500">
                        {jc.id} · {jc.registrationNo} · Stage:{' '}
                        <span className="font-semibold text-slate-900">{jc.stage}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">
                        {jc.model} — {jc.primaryCategory} (Tech: {jc.technician})
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">{jc.complaints}</div>
                    </div>

                    {!currentPermissions.isReadOnly && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const res = store.recordWorkshopFqiDecision(
                              jc.id,
                              true,
                              fqiRemarks[jc.id] || 'Road test, brakes, lights & complaint verified OK.'
                            );
                            if (!res.ok) showMsg('err', res.error || 'FQI authority blocked.');
                            else showMsg('ok', `FQI PASSED on ${jc.id} — released to Billing Desk.`);
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
                        >
                          Pass FQI → Release to Billing
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = store.recordWorkshopFqiDecision(
                              jc.id,
                              false,
                              fqiRemarks[jc.id] || ''
                            );
                            if (!res.ok) showMsg('err', res.error || 'Enter defect remarks first.');
                            else
                              showMsg(
                                'ok',
                                `FQI FAILED on ${jc.id} — returned to ${jc.technician} for mandatory rework.`
                              );
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Fail FQI → Return Rework
                        </button>
                      </div>
                    )}
                  </div>

                  {!currentPermissions.isReadOnly && (
                    <input
                      value={fqiRemarks[jc.id] || ''}
                      onChange={(e) =>
                        setFqiRemarks((prev) => ({ ...prev, [jc.id]: e.target.value }))
                      }
                      placeholder="FQI road-test notes or mandatory defect reason if failing inspection..."
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 2B. Separate Workshop Service Delivery Gate Pass */}
          <ServiceGatePassPanel store={store} onOpenDocument={onOpenDocument} />

          {/* 3. Parts Return Voucher Exception Control */}
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Workshop Stage 4 Exception — Unused Spare Parts Return to Store
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Parts issued against an open Job Card that remain unused must be returned via a formal Parts Return Voucher (SP-RET) — restoring store stock and logging custody transfer back to Storekeeper.
              </p>
            </div>
            {jobsWithReturnableParts.length === 0 ? (
              <div className="px-6 py-6 text-center text-xs text-slate-500">
                No unbilled job cards currently hold issued parts eligible for return.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {jobsWithReturnableParts.map((jc) =>
                  jc.partLines.map((line) => (
                    <div
                      key={line.id}
                      className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-mono text-slate-500">
                          {jc.id} ({jc.registrationNo}) · Issue Voucher {line.issueVoucherId} ·{' '}
                          {line.bearer}
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {line.qty}× {line.partName} ({line.partNumber}) · Store Cost{' '}
                          <span className="font-mono">{formatINR(line.unitCost * line.qty)}</span>
                        </div>
                      </div>
                      {!currentPermissions.isReadOnly && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = store.returnUnusedPartFromJobCard(
                              jc.id,
                              line.id,
                              'Unused part returned in original pack prior to billing'
                            );
                            if (!res.ok) showMsg('err', res.error || 'Return blocked.');
                            else
                              showMsg(
                                'ok',
                                `Parts Return Voucher posted: +${line.qty}× ${line.partName} restored to Store & handoff dispatched to Storekeeper.`
                              );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          Return Unused Part to Store
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DISCIPLINED ROUTING MATRIX (SOP) */}
      {tab === 'sop' && (
        <div className="space-y-6">
          {/* 4 Core Handoff Discipline Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                title: '1. Single Active Custodian',
                detail:
                  'Every vehicle, key, part, or paper dossier has one named responsible role at any moment. No unowned gaps between departments.',
              },
              {
                title: '2. Explicit Two-Step Handoff',
                detail:
                  'Dispatching work puts it in Awaiting Acknowledgement. The receiver must accept custody or return it with a logged reason—makers cannot self-accept.',
              },
              {
                title: '3. Document ≠ Event ≠ Posting',
                detail:
                  'Quotes, estimates, requisitions, and FQI slips emit operational events without corrupting the General Ledger; stock and GL post only at gated vouchers.',
              },
              {
                title: '4. Hard Gate Blockers',
                detail:
                  'Showroom Gate Passes enforce 4 gates (Invoice + PDI + Insurance + Payment/DO). Workshop Billing enforces FQI Pass; failures force Rework.',
              },
            ].map((rule) => (
              <div key={rule.title} className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-slate-900">{rule.title}</div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{rule.detail}</p>
              </div>
            ))}
          </div>

          {/* Stage-by-Stage Routing Matrix */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Authorised Sender → Receiver Paper & Physical Movement Matrix
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Defines exactly who creates each paper, who takes custody next, what physical item moves, what gate blocks premature release, and whether accounting fires.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                {(['Showroom Sales', 'Service Workshop'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSopStream(s)}
                    className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap ${
                      sopStream === s ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Stage & Document</th>
                  <th className="py-2.5 px-4 text-left font-medium">Sender → Receiver Authority</th>
                  <th className="py-2.5 px-4 text-left font-medium">Physical Movement</th>
                  <th className="py-2.5 px-4 text-left font-medium">Hard Gate Blocker</th>
                  <th className="py-2.5 px-6 text-left font-medium">Event & Financial Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {DISCIPLINED_ROUTING_RULES.filter((r) => r.stream === sopStream).map((rule) => (
                  <tr key={rule.stage} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-6 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{rule.stage}</div>
                      <div className="text-slate-600 mt-0.5">{rule.document}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{rule.fromRole}</div>
                      <div className="text-blue-700 font-medium mt-0.5">→ {rule.toRole}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-xs">{rule.physicalMovement}</td>
                    <td className="py-3 px-4 text-slate-800 max-w-xs">{rule.hardGate}</td>
                    <td className="py-3 px-6 max-w-xs">
                      <div className="font-mono text-slate-900 font-medium">{rule.eventCode}</div>
                      <div className="text-slate-500 mt-0.5">{rule.financialEffect}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: DISPATCH NEW WORK / PAPER HANDOFF */}
      {showDispatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleDispatch}
            className="w-full max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Dispatch Disciplined Work / Paper Handoff
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sending as <strong className="text-slate-900">{currentUser.fullName}</strong> ({currentUser.role}). Record starts in <span className="font-medium text-amber-700">Awaiting Acknowledgement</span> until the target authority accepts custody.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Quick Standard Dealership Handoff Preset</span>
                <select
                  onChange={(e) => applyPreset(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md bg-slate-50"
                >
                  {HANDOFF_PRESETS.map((p, idx) => (
                    <option key={p.label} value={idx}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Operational Stream</span>
                  <select
                    value={dStream}
                    onChange={(e) => setDStream(e.target.value as MovementStream)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    <option value="Showroom Sales">Showroom Sales</option>
                    <option value="Service Workshop">Service Workshop</option>
                    <option value="Spare Parts">Spare Parts</option>
                    <option value="Warranty & Claims">Warranty & Claims</option>
                    <option value="Accounts & Cash">Accounts & Cash</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Assign To Authority Role</span>
                  <select
                    value={dToRole}
                    onChange={(e) => setDToRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white"
                  >
                    {TARGET_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Document Type</span>
                  <input
                    required
                    value={dDocType}
                    onChange={(e) => setDDocType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Document Ref ID</span>
                  <input
                    required
                    value={dRefDoc}
                    onChange={(e) => setDRefDoc(e.target.value)}
                    placeholder="e.g., BKG-2026-0091 / JC-00460"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Event Code</span>
                  <input
                    required
                    value={dEvent}
                    onChange={(e) => setDEvent(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">VIN (Optional)</span>
                  <input
                    value={dVin}
                    onChange={(e) => setDVin(e.target.value)}
                    placeholder="MD634..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Target Person (Optional)</span>
                  <input
                    value={dToPerson}
                    onChange={(e) => setDToPerson(e.target.value)}
                    placeholder="e.g., Rajeev Tiwari"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Physical Custody Item / Paper Handed Over</span>
                <input
                  required
                  value={dPhysical}
                  onChange={(e) => setDPhysical(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Prerequisite Gate Requirement</span>
                <input
                  required
                  value={dGate}
                  onChange={(e) => setDGate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Handoff Notes / Instructions</span>
                <textarea
                  rows={2}
                  value={dNotes}
                  onChange={(e) => setDNotes(e.target.value)}
                  placeholder="Any special instruction, promised time, or discrepancy note..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDispatchModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Dispatch for Acknowledgement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
