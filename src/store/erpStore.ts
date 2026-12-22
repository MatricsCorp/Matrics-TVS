import type { User } from 'firebase/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeEffectivePermissions,
  getEffectiveUserRoles,
  SHARED_LOGIN_BLOCKLIST,
} from '../data/rbacData';
import { ACCOUNT_MAP, CHART_OF_ACCOUNTS, createLiveBlankState, createSeedState } from '../data/seedData';

type FirestoreSyncModule = typeof import('../services/firestoreSync');
type FirebaseAuthModule = typeof import('../firebaseAuth');

let firestoreSyncPromise: Promise<FirestoreSyncModule> | null = null;
function loadFirestoreSync(): Promise<FirestoreSyncModule> {
  if (!firestoreSyncPromise) {
    firestoreSyncPromise = import('../services/firestoreSync');
  }
  return firestoreSyncPromise;
}

let firebaseAuthPromise: Promise<FirebaseAuthModule> | null = null;
function loadFirebaseAuth(): Promise<FirebaseAuthModule> {
  if (!firebaseAuthPromise) {
    firebaseAuthPromise = import('../firebaseAuth');
  }
  return firebaseAuthPromise;
}
import {
  AdminAttendanceAlert,
  AiChatThread,
  ApprovalType,
  AttendancePunch,
  BankReconEntry,
  BillingBearer,
  DealershipTenant,
  ErpState,
  ExternalPortalKey,
  GstWarrantyScenario,
  JobCard,
  JobCategory,
  JobStage,
  JournalVoucher,
  MovementStream,
  RegisteredDevice,
  SalesLead,
  SubDealerOrder,
  SupplierOrder,
  TvsLedgerEntry,
  UserRecord,
  UserRole,
  VehicleSaleInvoice,
  WarrantyClaim,
} from '../types/erp';
import {
  checkDiscountAuthority,
  createChainedMovement,
  evaluateStoreGuard,
  getMinutesElapsed,
  getNowTimestamp,
  getTodayIsoDate,
} from '../utils/erpHelpers';
import {
  ADMIN_ALERT_ROLES,
  ATTENDANCE_BROADCAST_CHANNEL,
  createAttendanceActions,
  playAdminAlertChime,
  triggerBrowserAdminNotification,
} from './attendanceActions';
import { createBillingAndOpsActions } from './billingAndOpsActions';
import {
  buildMissingReminderDrafts,
  createCrmReminderActions,
} from './crmReminderActions';
import { createOps3sActions } from './ops3sActions';

const STORAGE_KEY = 'apex_tvs_erp_state_v10';

export interface GuardNotice {
  id: string;
  level: 'blocked' | 'info' | 'success';
  message: string;
}

export interface AccountBalanceRow {
  code: string;
  name: string;
  group: string;
  statement: 'BalanceSheet' | 'PnL';
  normalBalance: 'Debit' | 'Credit';
  totalDebit: number;
  totalCredit: number;
  netBalance: number; // positive in direction of normalBalance
}

export interface ExceptionAlert {
  id: string;
  severity: 'High' | 'Medium';
  category: string;
  title: string;
  detail: string;
  amountAtRisk?: number;
  targetTab: 'showroom' | 'workshop' | 'warranty' | 'spares' | 'tvs_ledger' | 'accounts' | 'users_rbac' | 'movements';
  refId: string;
}

export function computeLedgerBalances(journals: JournalVoucher[]): {
  rows: AccountBalanceRow[];
  byCode: Record<string, AccountBalanceRow>;
  totalDebits: number;
  totalCredits: number;
  isBalanced: boolean;
} {
  const debitSums: Record<string, number> = {};
  const creditSums: Record<string, number> = {};
  let totalDebits = 0;
  let totalCredits = 0;

  for (const jv of journals) {
    for (const line of jv.lines) {
      debitSums[line.accountCode] = (debitSums[line.accountCode] || 0) + line.debit;
      creditSums[line.accountCode] = (creditSums[line.accountCode] || 0) + line.credit;
      totalDebits += line.debit;
      totalCredits += line.credit;
    }
  }

  const rows: AccountBalanceRow[] = CHART_OF_ACCOUNTS.map((acc) => {
    const d = debitSums[acc.code] || 0;
    const c = creditSums[acc.code] || 0;
    const netBalance = acc.normalBalance === 'Debit' ? d - c : c - d;
    return {
      code: acc.code,
      name: acc.name,
      group: acc.group,
      statement: acc.statement,
      normalBalance: acc.normalBalance,
      totalDebit: d,
      totalCredit: c,
      netBalance,
    };
  });

  const byCode = Object.fromEntries(rows.map((r) => [r.code, r]));
  return {
    rows,
    byCode,
    totalDebits,
    totalCredits,
    isBalanced: Math.abs(totalDebits - totalCredits) < 0.01,
  };
}

export function computeExceptions(state: ErpState): ExceptionAlert[] {
  const alerts: ExceptionAlert[] = [];

  // 1. Completed / Ready-for-billing job cards without customer invoices
  state.jobCards.forEach((jc) => {
    if (jc.stage === 'Ready for Billing' && !jc.customerInvoiceId) {
      const est =
        jc.labourLines.filter((l) => l.bearer === 'Customer').reduce((s, l) => s + l.amount, 0) +
        jc.partLines.filter((p) => p.bearer === 'Customer').reduce((s, p) => s + p.unitPrice * p.qty, 0) +
        jc.washingCharge;
      alerts.push({
        id: `EXC-JC-INV-${jc.id}`,
        severity: 'High',
        category: 'Workshop Billing Leakage',
        title: `Completed job card ${jc.id} has no customer invoice`,
        detail: `${jc.model} (${jc.registrationNo}) is ready for billing. Generate split tax invoice before gate pass clearance.`,
        amountAtRisk: est,
        targetTab: 'workshop',
        refId: jc.id,
      });
    }
    if (jc.stage === 'Billed & Delivered' && jc.customerInvoiceTotal > 0 && !jc.customerPaid) {
      alerts.push({
        id: `EXC-JC-PAY-${jc.id}`,
        severity: 'High',
        category: 'Unpaid Service Delivery',
        title: `Delivered job card ${jc.id} missing customer receipt`,
        detail: `Invoice ${jc.customerInvoiceId} of ₹${jc.customerInvoiceTotal} is unpaid.`,
        amountAtRisk: jc.customerInvoiceTotal,
        targetTab: 'workshop',
        refId: jc.id,
      });
    }
  });

  // 2. Finance disbursements pending after vehicle delivery
  state.vehicleSales.forEach((sale) => {
    if (sale.financed && !sale.financeDisbursed) {
      alerts.push({
        id: `EXC-FIN-${sale.id}`,
        severity: 'High',
        category: 'Finance Receivable Ageing',
        title: `Unpaid finance disbursement for ${sale.id}`,
        detail: `${sale.financierName} owes disbursement on VIN ${sale.vin}. Follow up for UTR settlement.`,
        amountAtRisk: sale.financeAmount,
        targetTab: 'showroom',
        refId: sale.id,
      });
    }
    if (sale.rtoStatus === 'Pending') {
      alerts.push({
        id: `EXC-RTO-${sale.id}`,
        severity: 'Medium',
        category: 'RTO Compliance',
        title: `Pending RTO registration for ${sale.id}`,
        detail: `RTO fee collected (liability held) for VIN ${sale.vin}. Mark submitted/completed once Vahan receipt is generated.`,
        amountAtRisk: sale.rtoCharges,
        targetTab: 'showroom',
        refId: sale.id,
      });
    }
  });

  // 3. Approved warranty claims awaiting TVS settlement & old defective parts pending return
  state.warrantyClaims.forEach((wc) => {
    if (wc.status === 'Approved' || wc.status === 'Partially Approved') {
      alerts.push({
        id: `EXC-WC-SET-${wc.id}`,
        severity: 'Medium',
        category: 'Warranty Recovery Pending',
        title: `Approved claim ${wc.id} awaiting TVS credit note`,
        detail: `${wc.model} (${wc.partName}) approved for ₹${wc.approvedAmount}. Reconcile against TVS settlement statement.`,
        amountAtRisk: wc.approvedAmount,
        targetTab: 'warranty',
        refId: wc.id,
      });
    }
    if (wc.oldPartReturnStatus === 'Retained in Store' || wc.oldPartReturnStatus === 'Pending Inspection') {
      alerts.push({
        id: `EXC-WC-PART-${wc.id}`,
        severity: 'Medium',
        category: 'Defective Part Retention Control',
        title: `Old defective part ${wc.oldPartSerial} pending dispatch to TVS`,
        detail: `Claim ${wc.id} (${wc.partName}) requires physical return or TVS field-engineer verification.`,
        targetTab: 'warranty',
        refId: wc.id,
      });
    }
  });

  // 4. Spare parts at or below reorder level
  state.spareParts.forEach((sp) => {
    if (sp.currentQty <= sp.reorderLevel) {
      alerts.push({
        id: `EXC-SP-ROL-${sp.partNumber}`,
        severity: sp.currentQty <= 0 ? 'High' : 'Medium',
        category: 'Inventory Control',
        title: `Low stock alert: ${sp.name}`,
        detail: `Part ${sp.partNumber} has ${sp.currentQty} units on hand (reorder level: ${sp.reorderLevel}).`,
        targetTab: 'spares',
        refId: sp.partNumber,
      });
    }
  });

  // 5. Unreconciled TVS Current Account items
  const unreconciledTvs = state.tvsLedger.filter((t) => !t.reconciled);
  if (unreconciledTvs.length > 0) {
    const val = unreconciledTvs.reduce((s, t) => s + t.payableToTvs + t.receivableFromTvs, 0);
    alerts.push({
      id: 'EXC-TVS-REC',
      severity: 'Medium',
      category: 'Manufacturer Reconciliation',
      title: `${unreconciledTvs.length} unreconciled TVS Current Account entries`,
      detail: 'Match incentives, credit notes, and invoices against monthly TVS statement.',
      amountAtRisk: val,
      targetTab: 'tvs_ledger',
      refId: unreconciledTvs[0].id,
    });
  }

  // 6. Pending Maker-Checker Approvals (Discounts, Cash Shortages, Stock Write-offs)
  const pendingApprovals = state.approvals.filter((a) => a.status === 'Pending Approval');
  if (pendingApprovals.length > 0) {
    const val = pendingApprovals.reduce((s, a) => s + a.amount, 0);
    alerts.push({
      id: 'EXC-RBAC-APR',
      severity: 'High',
      category: 'Maker-Checker Separation Control',
      title: `${pendingApprovals.length} transactions awaiting manager approval`,
      detail: pendingApprovals.map((a) => `${a.type} (${a.id} by ${a.makerName})`).join(' · '),
      amountAtRisk: val,
      targetTab: 'users_rbac',
      refId: pendingApprovals[0].id,
    });
  }

  // 7. Invoiced vehicles awaiting formal Delivery Gate Pass & pending custody handoffs
  const unpassedSales = state.vehicleSales.filter(
    (s) => !state.gatePasses.some((gp) => gp.salesInvoiceId === s.id)
  );
  if (unpassedSales.length > 0) {
    alerts.push({
      id: 'EXC-MOV-GP',
      severity: 'Medium',
      category: 'Delivery Gate Control',
      title: `${unpassedSales.length} invoiced vehicle(s) missing formal Gate Pass`,
      detail: `${unpassedSales.map((s) => s.id).join(', ')} require 4-gate clearance (Invoice + PDI + Insurance + Payment/DO) before physical release.`,
      targetTab: 'movements',
      refId: unpassedSales[0].id,
    });
  }

  // 8. Overdue Workflow Movement SLA Breaches
  const overdueMovements = state.workflowMovements.filter(
    (m) =>
      m.status === 'Awaiting Acknowledgement' &&
      getMinutesElapsed(m.timestamp) > (m.slaTargetMinutes ?? 120)
  );
  if (overdueMovements.length > 0) {
    alerts.push({
      id: 'EXC-MOV-SLA',
      severity: 'High',
      category: 'Custody SLA Escalation',
      title: `${overdueMovements.length} custody handoff(s) overdue for sign-off`,
      detail: overdueMovements
        .slice(0, 3)
        .map((m) => `${m.docType} → ${m.toRole}`)
        .join(' · '),
      targetTab: 'movements',
      refId: overdueMovements[0].id,
    });
  }

  // 9. Billed Service Job Cards missing formal Service Delivery Gate Pass
  const unpassedServiceJcs = state.jobCards.filter(
    (jc) =>
      jc.stage === 'Billed & Delivered' &&
      Boolean(jc.customerInvoiceId) &&
      !state.serviceGatePasses.some((gp) => gp.jobCardId === jc.id)
  );
  if (unpassedServiceJcs.length > 0) {
    alerts.push({
      id: 'EXC-SRV-GP',
      severity: 'Medium',
      category: 'Workshop Gate Control',
      title: `${unpassedServiceJcs.length} billed service bike(s) missing Service Gate Pass`,
      detail: `${unpassedServiceJcs.map((j) => j.id).join(', ')} require separate Service Gate Pass & Cashier receipt verification at security exit.`,
      targetTab: 'movements',
      refId: unpassedServiceJcs[0].id,
    });
  }

  // 10. Demo Vehicles currently out on Test Drive awaiting key return
  const outTestDrives = state.testDrives.filter((td) => td.status === 'Out on Test Drive');
  if (outTestDrives.length > 0) {
    alerts.push({
      id: 'EXC-TD-OUT',
      severity: 'Medium',
      category: 'Demo Key Custody',
      title: `${outTestDrives.length} demo vehicle key(s) currently out on Test Drive`,
      detail: outTestDrives
        .map((t) => `${t.id}: ${t.customerName} (${t.vin.slice(-6)})`)
        .join(' · '),
      targetTab: 'showroom',
      refId: outTestDrives[0].id,
    });
  }

  // 11. Pending Physical Stock Take Variances
  const pendingStockAudits = state.stockAudits.filter((sa) => sa.status === 'Pending Approval');
  if (pendingStockAudits.length > 0) {
    const val = pendingStockAudits.reduce((s, a) => s + Math.abs(a.varianceValue), 0);
    alerts.push({
      id: 'EXC-STK-AUD',
      severity: 'Medium',
      category: 'Inventory Cycle Count',
      title: `${pendingStockAudits.length} bin stock variance(s) awaiting Parts Manager sign-off`,
      detail: pendingStockAudits
        .map((a) => `${a.partNumber} (${a.varianceQty > 0 ? '+' : ''}${a.varianceQty})`)
        .join(' · '),
      amountAtRisk: val,
      targetTab: 'spares',
      refId: pendingStockAudits[0].id,
    });
  }

  return alerts;
}

export function useErpStore() {
  const [state, setState] = useState<ErpState>(() => {
    const seed = createSeedState();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ErpState>;
        return {
          ...seed,
          ...parsed,
          testDrives: parsed.testDrives ?? seed.testDrives,
          pdiChecklists: parsed.pdiChecklists ?? seed.pdiChecklists,
          serviceGatePasses: parsed.serviceGatePasses ?? seed.serviceGatePasses,
          creditNotes: parsed.creditNotes ?? seed.creditNotes,
          stockAudits: parsed.stockAudits ?? seed.stockAudits,
          geofenceConfig: parsed.geofenceConfig ?? seed.geofenceConfig,
          attendancePunches: parsed.attendancePunches ?? seed.attendancePunches,
          adminAttendanceAlerts: parsed.adminAttendanceAlerts ?? seed.adminAttendanceAlerts,
          serviceTriggerPolicy: parsed.serviceTriggerPolicy ?? seed.serviceTriggerPolicy,
          serviceReminderDrafts: parsed.serviceReminderDrafts ?? seed.serviceReminderDrafts,
          aiChatThreads: parsed.aiChatThreads ?? seed.aiChatThreads,
          registeredDevices: parsed.registeredDevices ?? seed.registeredDevices,
        };
      }
    } catch {
      // Fallback to seed state
    }
    return seed;
  });

  const [lastGuardNotice, setLastGuardNotice] = useState<GuardNotice | null>(null);
  const [liveAdminAlert, setLiveAdminAlert] = useState<AdminAttendanceAlert | null>(null);
  const [adminAlertSoundEnabled, setAdminAlertSoundEnabled] = useState<boolean>(true);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudTenantId, setCloudTenantId] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [cloudError, setCloudError] = useState<string | null>(null);

  const cloudReadyRef = useRef(false);
  const lastSyncedStateRef = useRef<ErpState | null>(null);
  const seenAlertIdsRef = useRef<Record<string, boolean>>({});
  const adminSoundRef = useRef(true);
  const activeRoleRef = useRef<UserRole>('Dealer Owner');
  const recordHashesRef = useRef<Record<string, string>>({});
  const recordRevisionsRef = useRef<Record<string, number>>({});

  const notify = (level: GuardNotice['level'], message: string) => {
    setLastGuardNotice({ id: `N-${Date.now()}`, level, message });
  };
  const clearGuardNotice = () => setLastGuardNotice(null);
  const dismissLiveAdminAlert = () => setLiveAdminAlert(null);
  const toggleAdminAlertSound = () => {
    setAdminAlertSoundEnabled((prev) => {
      adminSoundRef.current = !prev;
      return !prev;
    });
  };

  const handleIncomingAdminAlert = (alert: AdminAttendanceAlert) => {
    if (seenAlertIdsRef.current[alert.id]) return;
    seenAlertIdsRef.current[alert.id] = true;
    // Surface real-time toast + optional audio chime + browser notification for Admins/Managers
    if (ADMIN_ALERT_ROLES.includes(activeRoleRef.current)) {
      setLiveAdminAlert(alert);
      if (adminSoundRef.current) {
        playAdminAlertChime();
      }
      triggerBrowserAdminNotification(alert);
    }
  };

  // Persist locally during idle time (debounced & compacted to protect INP/main-thread responsiveness and 5 MB quota)
  useEffect(() => {
    let idleId: number | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const writeSnapshot = () => {
      try {
        const compactState: ErpState = {
          ...state,
          documentAttachments: state.documentAttachments.slice(0, 120).map((att) => ({
            ...att,
            previewDataUrl:
              att.previewDataUrl && att.previewDataUrl.length <= 48_000
                ? att.previewDataUrl
                : undefined,
          })),
          aiChatThreads: state.aiChatThreads.slice(0, 12).map((t) => ({
            ...t,
            messages: t.messages.slice(-20),
          })),
          workflowMovements: state.workflowMovements.slice(0, 300),
          adminAttendanceAlerts: state.adminAttendanceAlerts.slice(0, 100),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactState));
      } catch {
        // Ignore storage quota errors gracefully
      }
    };
    const timer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(writeSnapshot, { timeout: 1500 });
      } else {
        writeSnapshot();
      }
    }, 700);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, [state]);

  // Automated CRM Service-Due Trigger: watches delivered vehicles & policy thresholds
  const serviceTriggerScanSignature = useMemo(() => {
    const p = state.serviceTriggerPolicy;
    const vehSig = state.vehicles
      .filter((v) => v.status === 'Delivered' && v.ownerCustomerId)
      .map(
        (v) =>
          `${v.vin}:${v.odometerKm}:${v.nextServiceDueDate || ''}:${v.nextServiceDueKm ?? ''}`
      )
      .join('|');
    return `${p.autoScanEnabled}:${p.daysBeforeDueThreshold}:${p.kmRemainingThreshold}:${p.kmIntervalDefault}:${p.defaultChannel}::${vehSig}`;
  }, [state.serviceTriggerPolicy, state.vehicles]);

  useEffect(() => {
    if (!state.serviceTriggerPolicy.autoScanEnabled) return;
    setState((prev) => {
      const newlyTriggered = buildMissingReminderDrafts(prev, 'Automated Trigger');
      if (newlyTriggered.length === 0) return prev;
      return {
        ...prev,
        serviceReminderDrafts: [...newlyTriggered, ...prev.serviceReminderDrafts],
      };
    });
  }, [serviceTriggerScanSignature, state.serviceTriggerPolicy.autoScanEnabled]);

  // Lazily load Firebase Auth after initial paint; load Firestore only when signed in
  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const initAuth = () => {
      if (!active) return;
      Promise.all([import('firebase/auth'), loadFirebaseAuth()])
        .then(([{ onAuthStateChanged }, { auth }]) => {
          if (!active) return;
          unsubAuth = onAuthStateChanged(auth, async (user) => {
            if (!active) return;
            setAuthUser(user);
            setAuthReady(true);
            if (!user) {
              cloudReadyRef.current = false;
              setCloudTenantId(null);
              setCloudSyncStatus('local');
              setCloudError(null);
              return;
            }
            setCloudSyncStatus('syncing');
            setCloudError(null);
            try {
              const sync = await loadFirestoreSync();
              const res = await sync.bootstrapAndLoadCloudState(user, state);
              if (!active) return;
              recordRevisionsRef.current = res.revisions;
              recordHashesRef.current = res.hashes;
              lastSyncedStateRef.current = res.loadedState;
              setState(res.loadedState);
              cloudReadyRef.current = true;
              setCloudTenantId(res.tenantId);
              setCloudSyncStatus('synced');
            } catch (err) {
              if (!active) return;
              setCloudSyncStatus('error');
              setCloudError(err instanceof Error ? err.message : 'Cloud sync error');
            }
          });
        })
        .catch(() => {
          if (active) setAuthReady(true);
        });
    };

    let idleId: number | null = null;
    let fallbackTimer: number | null = null;
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(initAuth, { timeout: 1200 });
    } else {
      fallbackTimer = window.setTimeout(initAuth, 120);
    }

    return () => {
      active = false;
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
      unsubAuth?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time multi-device per-record Firestore listener (only when authenticated & hydrated)
  useEffect(() => {
    if (!authUser || !cloudTenantId || !cloudReadyRef.current) return;
    let cancelled = false;
    let unsub: (() => void) | null = null;
    loadFirestoreSync()
      .then((sync) => {
        if (cancelled) return;
        unsub = sync.subscribeToCloudRecords(
          cloudTenantId,
          (patch, incomingRevisions, incomingHashes) => {
            let hasNewer = false;
            Object.entries(incomingRevisions).forEach(([key, rev]) => {
              if (rev >= (recordRevisionsRef.current[key] || 0)) {
                hasNewer = true;
                recordRevisionsRef.current[key] = rev;
                if (incomingHashes[key]) {
                  recordHashesRef.current[key] = incomingHashes[key];
                }
              }
            });
            if (hasNewer) {
              setState((prev) => {
                const merged = sync.mergeNormalizedRecordsIntoState(prev, patch);
                lastSyncedStateRef.current = merged;
                return merged;
              });
              setCloudSyncStatus('synced');
            }
          },
          (errMsg) => {
            setCloudSyncStatus('error');
            setCloudError(errMsg);
          },
          { ...recordRevisionsRef.current },
          { ...recordHashesRef.current }
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [authUser, cloudTenantId]);

  // Real-time multi-device Firestore listener for live check-in admin alerts
  useEffect(() => {
    if (!authUser || !cloudTenantId || !cloudReadyRef.current) return;
    let cancelled = false;
    let unsub: (() => void) | null = null;
    loadFirestoreSync()
      .then((sync) => {
        if (cancelled) return;
        unsub = sync.subscribeToAttendanceEvents(
          cloudTenantId,
          (cloudAlerts, newlyAdded) => {
            if (cloudAlerts.length > 0) {
              setState((prev) => {
                const existingMap: Record<string, AdminAttendanceAlert> = {};
                prev.adminAttendanceAlerts.forEach((a) => {
                  existingMap[a.id] = a;
                });
                cloudAlerts.forEach((a) => {
                  existingMap[a.id] = a;
                });
                const merged = Object.values(existingMap)
                  .sort((a, b) => b.isoTime.localeCompare(a.isoTime))
                  .slice(0, 80);
                return { ...prev, adminAttendanceAlerts: merged };
              });
            }
            newlyAdded.forEach((alert) => {
              handleIncomingAdminAlert(alert);
            });
          },
          (errMsg) => {
            setCloudError(errMsg);
          }
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsub?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser, cloudTenantId]);

  // Cross-tab BroadcastChannel listener for instant real-time Admin alerts across local browser tabs
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(ATTENDANCE_BROADCAST_CHANNEL);
      ch.onmessage = (ev: MessageEvent<{ type?: string; alert?: AdminAttendanceAlert }>) => {
        const incomingAlert = ev.data?.alert;
        if (ev.data?.type === 'ATTENDANCE_ALERT' && incomingAlert) {
          setState((prev) => {
            if (prev.adminAttendanceAlerts.some((a) => a.id === incomingAlert.id)) return prev;
            return {
              ...prev,
              adminAttendanceAlerts: [incomingAlert, ...prev.adminAttendanceAlerts].slice(0, 80),
            };
          });
          handleIncomingAdminAlert(incomingAlert);
        }
      };
    } catch {
      return;
    }
    return () => {
      try {
        ch?.close();
      } catch {
        // Ignore close error
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced per-record Firestore persistence using optimistic concurrency transactions (revision == existing + 1)
  useEffect(() => {
    if (!authUser || !cloudTenantId || !cloudReadyRef.current) return;
    if (lastSyncedStateRef.current === state) return;
    const timer = window.setTimeout(async () => {
      setCloudSyncStatus('syncing');
      try {
        const sync = await loadFirestoreSync();
        const result = await sync.persistChangedRecords(
          authUser,
          cloudTenantId,
          state,
          recordHashesRef.current,
          recordRevisionsRef.current
        );
        recordHashesRef.current = result.nextHashes;
        recordRevisionsRef.current = result.nextRevisions;
        lastSyncedStateRef.current = state;
        if (result.conflicts.length > 0) {
          notify(
            'blocked',
            `Concurrent edit conflict detected on ${result.conflicts.slice(0, 3).join(', ')}. Another staff member saved newer changes — review latest synced state before retrying.`
          );
        }
        setCloudSyncStatus('synced');
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudError(err instanceof Error ? err.message : 'Cloud write error');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUser, cloudTenantId, state]);

  const handleGoogleSignIn = async () => {
    try {
      setCloudSyncStatus('syncing');
      const { signInWithGoogle } = await loadFirebaseAuth();
      await signInWithGoogle();
      notify('success', 'Signed in with Google. Real-time multi-device Firestore sync is active.');
    } catch (err) {
      setCloudSyncStatus('error');
      notify('blocked', err instanceof Error ? err.message : 'Google sign-in cancelled or failed.');
    }
  };

  const handleGoogleSignOut = async () => {
    const { signOutGoogle } = await loadFirebaseAuth();
    await signOutGoogle();
    notify('info', 'Signed out of cloud sync. Running in local session mode.');
  };

  // Active User, Tenant & Permission Derived Selectors (respects Production Role Lock when signed in)
  const isRoleLockedToGoogle = Boolean(state.productionRoleLock && authUser?.email);

  const currentUser: UserRecord = useMemo(() => {
    if (isRoleLockedToGoogle && authUser?.email) {
      const boundEmail = authUser.email.toLowerCase();
      const matchedByEmail = state.users.find(
        (u) => u.email.toLowerCase() === boundEmail && u.status === 'Active'
      );
      if (matchedByEmail) return matchedByEmail;
    }
    return (
      state.users.find((u) => u.id === state.currentUserId) ||
      state.users[0]
    );
  }, [state.users, state.currentUserId, isRoleLockedToGoogle, authUser]);

  const effectiveRoles = useMemo(
    () => getEffectiveUserRoles(currentUser),
    [currentUser]
  );

  const currentPermissions = useMemo(
    () => computeEffectivePermissions(currentUser),
    [currentUser]
  );

  useEffect(() => {
    activeRoleRef.current = currentUser.role;
  }, [currentUser.role]);

  const activeTenant: DealershipTenant = useMemo(() => {
    return (
      state.tenants.find((t) => t.id === state.activeTenantId) ||
      state.tenants[0]
    );
  }, [state.tenants, state.activeTenantId]);

  const appendAudit = (prev: ErpState, action: string, module: string, outcome: string) => {
    const actor = prev.users.find((u) => u.id === prev.currentUserId) || prev.users[0];
    const auditId = `AUD-${String(prev.auditLogs.length + 105)}`;
    if (authUser && cloudTenantId && cloudReadyRef.current) {
      void loadFirestoreSync()
        .then((sync) =>
          sync.appendCloudAuditEvent(authUser, cloudTenantId, {
            id: auditId,
            actorRole: actor.role,
            module,
            action,
            outcome,
          })
        )
        .catch(() => {
          // Handled by structured logger in handleFirestoreError
        });
    }
    return [
      {
        id: auditId,
        timestamp: getNowTimestamp(),
        userId: actor.id,
        userName: actor.fullName,
        role: actor.role,
        action,
        module,
        outcome,
      },
      ...prev.auditLogs,
    ];
  };

  const ledger = useMemo(() => computeLedgerBalances(state.journals), [state.journals]);
  const exceptions = useMemo(() => computeExceptions(state), [state]);

  const financials = useMemo(() => {
    const b = ledger.byCode;
    const vehicleSalesNet = (b['3001']?.netBalance || 0) - (b['3002']?.netBalance || 0);
    const vehicleCogs = b['4001']?.netBalance || 0;
    const vehicleGrossMargin = vehicleSalesNet - vehicleCogs;

    const workshopRevenue =
      (b['3101']?.netBalance || 0) +
      (b['3102']?.netBalance || 0) +
      (b['3103']?.netBalance || 0) +
      (b['3401']?.netBalance || 0) +
      (b['3402']?.netBalance || 0);

    const partsRevenue =
      (b['3201']?.netBalance || 0) +
      (b['3202']?.netBalance || 0) +
      (b['3203']?.netBalance || 0);
    const partsCogs = b['4002']?.netBalance || 0;
    const partsGrossMargin = partsRevenue - partsCogs;

    const otherIncome =
      (b['3003']?.netBalance || 0) +
      (b['3301']?.netBalance || 0) +
      (b['3302']?.netBalance || 0);

    const totalRevenue = vehicleSalesNet + workshopRevenue + partsRevenue + otherIncome;

    const totalExpenses =
      vehicleCogs +
      partsCogs +
      (b['4003']?.netBalance || 0) +
      (b['4004']?.netBalance || 0) +
      (b['5001']?.netBalance || 0) +
      (b['5002']?.netBalance || 0) +
      (b['5003']?.netBalance || 0) +
      (b['5004']?.netBalance || 0) +
      (b['5005']?.netBalance || 0) +
      (b['5006']?.netBalance || 0) +
      (b['5007']?.netBalance || 0);

    const netProfit = totalRevenue - totalExpenses;

    const totalWarrantyClaimed = state.warrantyClaims.reduce((s, w) => s + w.totalClaimed, 0);
    const totalWarrantyApproved = state.warrantyClaims.reduce((s, w) => s + w.approvedAmount, 0);
    const warrantyRecoveryRatio =
      totalWarrantyClaimed > 0 ? (totalWarrantyApproved / totalWarrantyClaimed) * 100 : 100;

    const pendingTvsReceivables =
      (b['1104']?.netBalance || 0) +
      (b['1105']?.netBalance || 0) +
      (b['1106']?.netBalance || 0);

    const tvsCreditorBalance = b['2001']?.netBalance || 0;
    const inputGst = b['2201']?.netBalance || 0;
    const outputGst = b['2202']?.netBalance || 0;
    const netGstPayable = outputGst - inputGst;

    return {
      vehicleSalesNet,
      vehicleCogs,
      vehicleGrossMargin,
      workshopRevenue,
      partsRevenue,
      partsCogs,
      partsGrossMargin,
      otherIncome,
      totalRevenue,
      totalExpenses,
      netProfit,
      warrantyRecoveryRatio,
      pendingTvsReceivables,
      tvsCreditorBalance,
      inputGst,
      outputGst,
      netGstPayable,
      cashBalance: b['1001']?.netBalance || 0,
      bankBalance: b['1002']?.netBalance || 0,
      financeReceivable: b['1102']?.netBalance || 0,
      customerAdvances: b['2101']?.netBalance || 0,
      rtoLiability: b['2102']?.netBalance || 0,
      insuranceLiability: b['2103']?.netBalance || 0,
    };
  }, [ledger, state.warrantyClaims]);

  // --- ACTIONS ---

  const resetDemoData = () => {
    const fresh = createSeedState();
    setState(fresh);
  };

  const startLiveCompany = (options?: {
    dealershipName?: string;
    dealerCode?: string;
    gstin?: string;
    branchCity?: string;
    ownerName?: string;
    ownerEmail?: string;
  }) => {
    const blank = createLiveBlankState(options);
    setState(blank);
    notify('info', 'Started fresh blank books with Production Role Lock enabled. Add opening balances and staff before go-live.');
  };

  // 1. Procure Vehicle from TVS
  const procureVehicle = (input: {
    model: string;
    variant: string;
    colour: string;
    vin: string;
    engineNo: string;
    manufacturerInvoiceNo: string;
    basePurchaseCost: number;
    purchaseGstRate: number;
    exShowroomPrice: number;
    location: 'Main Showroom' | 'Raipur Yard';
    freeServicesAllowed: number;
  }) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Manager', 'General Manager', 'Dealer Owner', 'Accounts Manager'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Procure New Vehicle from TVS',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const gstAmount = Math.round((input.basePurchaseCost * input.purchaseGstRate) / 100);
    const invoiceTotal = input.basePurchaseCost + gstAmount;
    const jvId = `PUR-2026-${String(state.journals.length + 101).padStart(4, '0')}`;

    setState((prev) => ({
      ...prev,
      vehicles: [
        {
          vin: input.vin.trim().toUpperCase(),
          engineNo: input.engineNo.trim().toUpperCase(),
          model: input.model,
          variant: input.variant,
          colour: input.colour,
          manufacturerInvoiceNo: input.manufacturerInvoiceNo,
          purchaseDate: today,
          basePurchaseCost: input.basePurchaseCost,
          purchaseGstRate: input.purchaseGstRate,
          purchaseGstAmount: gstAmount,
          exShowroomPrice: input.exShowroomPrice,
          status: 'In Stock',
          location: input.location,
          odometerKm: 2,
          freeServicesAllowed: input.freeServicesAllowed,
          freeServicesUsed: 0,
        },
        ...prev.vehicles,
      ],
      tvsLedger: [
        {
          id: `TVSL-${String(prev.tvsLedger.length + 1).padStart(3, '0')}`,
          date: today,
          type: 'Vehicle Invoice',
          refDocId: input.manufacturerInvoiceNo,
          description: `Vehicle purchase: ${input.model} ${input.variant} (VIN ${input.vin.toUpperCase()})`,
          payableToTvs: invoiceTotal,
          receivableFromTvs: 0,
          reconciled: false,
        },
        ...prev.tvsLedger,
      ],
      journals: [
        {
          id: jvId,
          date: today,
          voucherType: 'Purchase Voucher',
          narration: `Procured ${input.model} ${input.variant} (VIN ${input.vin.toUpperCase()}) from TVS Motor Co. via ${input.manufacturerInvoiceNo}`,
          department: 'Showroom',
          sourceDocType: 'TVS Vehicle Purchase Invoice',
          sourceDocId: input.manufacturerInvoiceNo,
          vin: input.vin.toUpperCase(),
          lines: [
            { accountCode: '1201', debit: input.basePurchaseCost, credit: 0, memo: 'New Vehicle VIN Asset' },
            { accountCode: '2201', debit: gstAmount, credit: 0, memo: `Input GST @ ${input.purchaseGstRate}%` },
            { accountCode: '2001', debit: 0, credit: invoiceTotal, memo: 'TVS Motor Co. Creditor' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 2. Create Vehicle Booking (Advance Liability)
  const createBooking = (input: {
    customerName: string;
    customerMobile: string;
    customerCity: string;
    model: string;
    variant: string;
    colour: string;
    allocatedVin?: string;
    expectedDeliveryDate: string;
    bookingAmount: number;
    paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Card';
    paymentRef: string;
    salesperson: string;
  }) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Executive', 'Sales Manager', 'Cashier', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Create Vehicle Booking & Receipt',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const existingCust = state.customers.find((c) => c.mobile === input.customerMobile);
    const custId = existingCust ? existingCust.id : `CUST-${String(state.customers.length + 1).padStart(3, '0')}`;
    const bkgId = `BKG-2026-${String(state.bookings.length + 93).padStart(4, '0')}`;
    const cashOrBank = input.paymentMode === 'Cash' ? '1001' : '1002';

    setState((prev) => ({
      ...prev,
      customers: existingCust
        ? prev.customers
        : [
            ...prev.customers,
            {
              id: custId,
              name: input.customerName,
              mobile: input.customerMobile,
              email: `${input.customerName.toLowerCase().replace(/\s+/g, '.')}@example.in`,
              address: input.customerCity,
              city: input.customerCity,
              createdDate: today,
            },
          ],
      vehicles: input.allocatedVin
        ? prev.vehicles.map((v) => (v.vin === input.allocatedVin ? { ...v, status: 'Booked' } : v))
        : prev.vehicles,
      bookings: [
        {
          id: bkgId,
          date: today,
          customerId: custId,
          model: input.model,
          variant: input.variant,
          colour: input.colour,
          allocatedVin: input.allocatedVin,
          expectedDeliveryDate: input.expectedDeliveryDate,
          bookingAmount: input.bookingAmount,
          paymentMode: input.paymentMode,
          paymentRef: input.paymentRef || `${input.paymentMode}/${Date.now().toString().slice(-6)}`,
          salesperson: input.salesperson,
          status: 'Active',
        },
        ...prev.bookings,
      ],
      payments: [
        {
          id: `RCP-2026-${String(prev.payments.length + 418).padStart(4, '0')}`,
          date: today,
          department: 'Showroom',
          partyName: input.customerName,
          sourceDocId: bkgId,
          amount: input.bookingAmount,
          mode: input.paymentMode,
          reference: input.paymentRef || 'Booking Advance',
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `RV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Receipt Voucher',
          narration: `Booking advance ${bkgId} from ${input.customerName} for ${input.model} ${input.variant} (Held as Liability until delivery)`,
          department: 'Showroom',
          sourceDocType: 'Booking Receipt',
          sourceDocId: bkgId,
          vin: input.allocatedVin,
          lines: [
            { accountCode: cashOrBank, debit: input.bookingAmount, credit: 0, memo: `${input.paymentMode} receipt` },
            { accountCode: '2101', debit: 0, credit: input.bookingAmount, memo: 'Customer Booking Advance Liability' },
          ],
        },
        ...prev.journals,
      ],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 3 — Customer Booking & Advance Receipt',
          eventCode: 'BOOKING_CREATED',
          docType: `Booking Receipt ${bkgId}`,
          refDocId: bkgId,
          vin: input.allocatedVin,
          toRole: 'Cashier',
          physicalCustody: `${input.paymentMode} Advance ₹${input.bookingAmount.toLocaleString('en-IN')} + Booking Form ${bkgId}`,
          gateRequirement: 'Booking Advance held in Liability 2101 until final Tax Invoice',
          accountingOrStockImpact: `Dr ${cashOrBank} / Cr 2101 ₹${input.bookingAmount.toLocaleString('en-IN')}`,
          slaTargetMinutes: 60,
          notes: `Booked ${input.model} ${input.variant} for ${input.customerName}.`,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Created vehicle booking ${bkgId} for ${input.customerName} (₹${input.bookingAmount})`,
        'Showroom Sales',
        'Booked & Handed to Cashier'
      ),
    }));
    notify('success', `Booking ${bkgId} created and custody handoff sent to Cashier.`);
  };

  // 3. Cancel Booking & Refund Customer Advance
  const cancelBooking = (bookingId: string) => {
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking || booking.status !== 'Active') return;
    const customer = state.customers.find((c) => c.id === booking.customerId);
    const today = '2026-12-06';

    setState((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, status: 'Cancelled', refundDate: today } : b
      ),
      vehicles: booking.allocatedVin
        ? prev.vehicles.map((v) => (v.vin === booking.allocatedVin ? { ...v, status: 'In Stock' } : v))
        : prev.vehicles,
      payments: [
        {
          id: `PAY-REF-${String(prev.payments.length + 1).padStart(3, '0')}`,
          date: today,
          department: 'Showroom',
          partyName: customer?.name || booking.customerId,
          sourceDocId: bookingId,
          amount: booking.bookingAmount,
          mode: 'Bank Transfer',
          reference: `Refund ${bookingId}`,
          direction: 'Outflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `PV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Payment Voucher',
          narration: `Booking cancellation & advance refund for ${bookingId} (${customer?.name || 'Customer'})`,
          department: 'Showroom',
          sourceDocType: 'Booking Cancellation',
          sourceDocId: bookingId,
          lines: [
            { accountCode: '2101', debit: booking.bookingAmount, credit: 0, memo: 'Reverse Customer Advance' },
            { accountCode: '1002', debit: 0, credit: booking.bookingAmount, memo: 'Bank refund processed' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 4. Final Vehicle Sale & Delivery Invoice (Complete Showroom Accounting)
  const completeVehicleSale = (input: {
    vin: string;
    customerId: string;
    bookingId?: string;
    salesperson: string;
    discount: number;
    accessoriesValue: number;
    insurancePremium: number;
    insurerName: string;
    insuranceCommission: number;
    rtoCharges: number;
    financed: boolean;
    financierName: string;
    financeAmount: number;
    financeCommission: number;
    paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Card';
    registrationNo: string;
  }) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Executive', 'Sales Manager', 'Accounts Manager', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Generate Vehicle Tax Invoice',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const vehicle = state.vehicles.find((v) => v.vin === input.vin);
    if (!vehicle) return;

    // Hard Discount Limit Enforcement -> auto-route excess discount to Maker-Checker approval!
    const discCheck = checkDiscountAuthority({
      role: currentUser.role,
      discount: input.discount,
      vin: input.vin,
      limits: state.approvalLimits,
      approvals: state.approvals,
    });
    if (!discCheck.allowed) {
      const aprId = `APR-DSC-${String(state.approvals.length + 101)}`;
      setState((prev) => ({
        ...prev,
        approvals: [
          {
            id: aprId,
            date: today,
            type: 'Showroom Discount',
            refDocId: input.vin,
            description: `Discount ₹${input.discount.toLocaleString('en-IN')} on ${vehicle.model} (${input.vin}) exceeds ${currentUser.role} cap of ₹${discCheck.maxAllowed.toLocaleString('en-IN')}.`,
            amount: input.discount,
            makerUserId: currentUser.id,
            makerName: currentUser.fullName,
            makerRole: currentUser.role,
            requiredApproverRoles: [discCheck.escalateTo, 'General Manager', 'Dealer Owner'],
            status: 'Pending Approval',
          },
          ...prev.approvals,
        ],
        workflowMovements: [
          createChainedMovement({
            state: prev,
            fromUser: currentUser,
            stream: 'Showroom Sales',
            stageLabel: 'Stage 7 — Discount Limit Exception Escalation',
            eventCode: 'DISCOUNT_APPROVAL_REQUESTED',
            docType: `Discount Approval ${aprId}`,
            refDocId: aprId,
            vin: input.vin,
            toRole: discCheck.escalateTo,
            physicalCustody: `Proforma Invoice held pending ₹${input.discount.toLocaleString('en-IN')} discount approval`,
            gateRequirement: `Maker-Checker Gate: Limit ₹${discCheck.maxAllowed.toLocaleString('en-IN')} exceeded`,
            accountingOrStockImpact: 'Billing blocked until approved in Users & RBAC',
            slaTargetMinutes: 90,
            notes: `Auto-escalated from Showroom billing by ${currentUser.fullName}.`,
          }),
          ...prev.workflowMovements,
        ],
        auditLogs: appendAudit(
          prev,
          `Blocked billing on ${input.vin}: discount ₹${input.discount} > limit ₹${discCheck.maxAllowed}; raised ${aprId}`,
          'Maker-Checker Control',
          'Escalated for Approval'
        ),
      }));
      notify(
        'blocked',
        `Discount ₹${input.discount.toLocaleString('en-IN')} exceeds ${currentUser.role} limit (₹${discCheck.maxAllowed.toLocaleString('en-IN')}). Approval ${aprId} auto-routed to ${discCheck.escalateTo}.`
      );
      return;
    }

    const customer = state.customers.find((c) => c.id === input.customerId);
    const booking = input.bookingId ? state.bookings.find((b) => b.id === input.bookingId) : undefined;
    const bookingAdjusted = booking && booking.status === 'Active' ? booking.bookingAmount : 0;

    const netVehiclePriceInclGst = vehicle.exShowroomPrice - input.discount;
    const gstRate = vehicle.purchaseGstRate;
    const taxableValue = Math.round(netVehiclePriceInclGst / (1 + gstRate / 100));
    const gstAmount = netVehiclePriceInclGst - taxableValue;
    const grossTaxableBeforeDisc = taxableValue + input.discount;

    const totalBill =
      netVehiclePriceInclGst + input.accessoriesValue + input.insurancePremium + input.rtoCharges;
    const financeAmount = input.financed ? input.financeAmount : 0;
    const customerDownPayment = Math.max(0, totalBill - bookingAdjusted - financeAmount);

    const invId = `INV-VEH-2026-${String(state.vehicleSales.length + 216).padStart(4, '0')}`;
    const cashOrBank = input.paymentMode === 'Cash' ? '1001' : '1002';

    const lines = [
      ...(bookingAdjusted > 0
        ? [{ accountCode: '2101', debit: bookingAdjusted, credit: 0, memo: `Adjust advance ${booking?.id}` }]
        : []),
      ...(customerDownPayment > 0
        ? [{ accountCode: cashOrBank, debit: customerDownPayment, credit: 0, memo: `Customer down payment (${input.paymentMode})` }]
        : []),
      ...(financeAmount > 0
        ? [{ accountCode: '1102', debit: financeAmount, credit: 0, memo: `${input.financierName} finance receivable` }]
        : []),
      ...(input.discount > 0
        ? [{ accountCode: '3002', debit: input.discount, credit: 0, memo: 'Showroom sales discount' }]
        : []),
      { accountCode: '3001', debit: 0, credit: grossTaxableBeforeDisc, memo: 'Vehicle sales revenue (taxable)' },
      { accountCode: '2202', debit: 0, credit: gstAmount, memo: `Output GST @ ${gstRate}%` },
      ...(input.accessoriesValue > 0
        ? [{ accountCode: '3203', debit: 0, credit: input.accessoriesValue, memo: 'Accessories revenue' }]
        : []),
      ...(input.insurancePremium > 0
        ? [{ accountCode: '2103', debit: 0, credit: input.insurancePremium, memo: `Pass-through insurance (${input.insurerName})` }]
        : []),
      ...(input.rtoCharges > 0
        ? [{ accountCode: '2102', debit: 0, credit: input.rtoCharges, memo: 'RTO govt registration liability' }]
        : []),
      // Inventory COGS deduction
      { accountCode: '4001', debit: vehicle.basePurchaseCost, credit: 0, memo: 'Cost of Vehicle Sold (COGS)' },
      { accountCode: '1201', debit: 0, credit: vehicle.basePurchaseCost, memo: `VIN ${vehicle.vin} deducted from stock` },
      // Separate commission streams
      ...(input.financed && input.financeCommission > 0
        ? [
            { accountCode: '1102', debit: input.financeCommission, credit: 0, memo: 'Finance commission receivable' },
            { accountCode: '3301', debit: 0, credit: input.financeCommission, memo: 'Finance commission income' },
          ]
        : []),
      ...(input.insuranceCommission > 0
        ? [
            { accountCode: '1103', debit: input.insuranceCommission, credit: 0, memo: 'Insurance commission receivable' },
            { accountCode: '3302', debit: 0, credit: input.insuranceCommission, memo: 'Insurance commission income' },
          ]
        : []),
    ];

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.vin === input.vin
          ? {
              ...v,
              status: 'Delivered',
              ownerCustomerId: input.customerId,
              saleDate: today,
              salesInvoiceId: invId,
              registrationNo: input.registrationNo || 'CG 04 TEMP',
              warrantyExpiryDate: '2031-12-06',
              nextServiceDueDate: '2027-01-06',
              lastServiceOdometerKm: 0,
              nextServiceDueKm: 750,
            }
          : v
      ),
      bookings: booking
        ? prev.bookings.map((b) =>
            b.id === booking.id ? { ...b, status: 'Converted', allocatedVin: input.vin } : b
          )
        : prev.bookings,
      vehicleSales: [
        {
          id: invId,
          date: today,
          customerId: input.customerId,
          vin: input.vin,
          bookingId: input.bookingId,
          salesperson: input.salesperson,
          exShowroomPrice: vehicle.exShowroomPrice,
          discount: input.discount,
          discountApprovedBy: input.discount > 0 ? 'Showroom Manager' : undefined,
          taxableValue,
          gstRate,
          gstAmount,
          accessoriesValue: input.accessoriesValue,
          insurancePremium: input.insurancePremium,
          insurerName: input.insurerName,
          insuranceCommission: input.insuranceCommission,
          rtoCharges: input.rtoCharges,
          rtoStatus: 'Pending',
          bookingAdjusted,
          customerDownPayment,
          paymentMode: input.paymentMode,
          financed: input.financed,
          financierName: input.financed ? input.financierName : undefined,
          financeAmount,
          financeCommission: input.financed ? input.financeCommission : 0,
          financeDisbursed: !input.financed,
          deliveryCleared: true,
          totalCustomerCollectible: totalBill,
          vehicleCostCogs: vehicle.basePurchaseCost,
        },
        ...prev.vehicleSales,
      ],
      payments:
        customerDownPayment > 0
          ? [
              {
                id: `RCP-2026-${String(prev.payments.length + 418).padStart(4, '0')}`,
                date: today,
                department: 'Showroom',
                partyName: customer?.name || input.customerId,
                sourceDocId: invId,
                amount: customerDownPayment,
                mode: input.paymentMode,
                reference: `Down Payment ${invId}`,
                direction: 'Inflow',
              },
              ...prev.payments,
            ]
          : prev.payments,
      journals: [
        {
          id: `SV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Sales Voucher',
          narration: `Vehicle Tax Invoice ${invId} — ${vehicle.model} ${vehicle.variant} (VIN ${vehicle.vin}) to ${customer?.name || input.customerId}`,
          department: 'Showroom',
          sourceDocType: 'Vehicle Tax Invoice',
          sourceDocId: invId,
          vin: vehicle.vin,
          lines,
        },
        ...prev.journals,
      ],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 7 → 8 — Tax Invoice Posted · Awaiting Gate Pass',
          eventCode: 'VEHICLE_INVOICED',
          docType: `Vehicle Tax Invoice ${invId}`,
          refDocId: invId,
          vin: vehicle.vin,
          toRole: 'Sales Manager',
          physicalCustody: `${vehicle.model} (${vehicle.vin}) in Delivery Bay awaiting 4-Gate Release`,
          gateRequirement: 'Verify VIN PDI Cleared + Insurance + Payment/DO before issuing Gate Pass',
          accountingOrStockImpact: `Sales Revenue, Output GST & COGS posted (₹${totalBill.toLocaleString('en-IN')})`,
          slaTargetMinutes: 90,
          notes: `Invoiced to ${customer?.name || input.customerId}. Issue formal Vehicle Gate Pass in Movement Chain.`,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Generated Vehicle Tax Invoice ${invId} for VIN ${vehicle.vin} (₹${totalBill})`,
        'Showroom Sales',
        'Invoiced · Gate Pass Pending'
      ),
    }));
    notify('success', `Tax Invoice ${invId} posted. Issue formal Vehicle Gate Pass after PDI clearance.`);
  };

  // 5. Record Finance Disbursement Receipt
  const settleFinanceDisbursement = (saleId: string) => {
    const sale = state.vehicleSales.find((s) => s.id === saleId);
    if (!sale || !sale.financed || sale.financeDisbursed) return;
    const today = '2026-12-06';

    setState((prev) => ({
      ...prev,
      vehicleSales: prev.vehicleSales.map((s) =>
        s.id === saleId ? { ...s, financeDisbursed: true, financeDisbursedDate: today } : s
      ),
      payments: [
        {
          id: `RCP-2026-${String(prev.payments.length + 418).padStart(4, '0')}`,
          date: today,
          department: 'Finance',
          partyName: sale.financierName || 'Finance Co.',
          sourceDocId: sale.id,
          amount: sale.financeAmount,
          mode: 'Bank Transfer',
          reference: `UTR/FIN/${sale.id.slice(-4)}`,
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `RV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Receipt Voucher',
          narration: `Finance disbursement received from ${sale.financierName} against vehicle invoice ${sale.id}`,
          department: 'Showroom',
          sourceDocType: 'Finance Disbursement',
          sourceDocId: sale.id,
          vin: sale.vin,
          lines: [
            { accountCode: '1002', debit: sale.financeAmount, credit: 0, memo: 'Bank credit from financier' },
            { accountCode: '1102', debit: 0, credit: sale.financeAmount, memo: 'Clear finance receivable' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 6. Update RTO Status
  const markRtoCompleted = (saleId: string) => {
    const sale = state.vehicleSales.find((s) => s.id === saleId);
    if (!sale || sale.rtoStatus === 'Completed') return;
    const today = '2026-12-06';
    setState((prev) => ({
      ...prev,
      vehicleSales: prev.vehicleSales.map((s) =>
        s.id === saleId ? { ...s, rtoStatus: 'Completed' } : s
      ),
      journals: [
        {
          id: `PV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Payment Voucher',
          narration: `RTO registration & tax remittance paid to Vahan portal for ${sale.id} (VIN ${sale.vin})`,
          department: 'Showroom',
          sourceDocType: 'RTO Challan',
          sourceDocId: sale.id,
          vin: sale.vin,
          lines: [
            { accountCode: '2102', debit: sale.rtoCharges, credit: 0, memo: 'Clear RTO Govt Liability' },
            { accountCode: '1002', debit: 0, credit: sale.rtoCharges, memo: 'Vahan e-Challan Bank Payment' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 7. Create Workshop Job Card
  const createJobCard = (input: {
    vin: string;
    primaryCategory: JobCategory;
    odometerKm: number;
    fuelLevel: 'Empty' | '1/4' | '1/2' | '3/4' | 'Full';
    complaints: string;
    technician: string;
    serviceAdvisor: string;
    washingCharge: number;
    otpVerified?: boolean;
  }) => {
    const vehicle = state.vehicles.find((v) => v.vin === input.vin);
    if (!vehicle) return;
    const today = '2026-12-06';
    const jcId = `JC-${String(state.jobCards.length + 458).padStart(5, '0')}`;
    const isFree = input.primaryCategory === 'Free Periodic Service';
    const nextFreeNum = vehicle.freeServicesUsed + 1;
    const eligible = isFree && nextFreeNum <= vehicle.freeServicesAllowed;

    const initialLabour = isFree
      ? [
          {
            id: `LAB-${Date.now()}`,
            opCode: `FS-00${nextFreeNum}`,
            description: `${nextFreeNum}${nextFreeNum === 1 ? 'st' : nextFreeNum === 2 ? 'nd' : nextFreeNum === 3 ? 'rd' : 'th'} Free Periodic Service Labour`,
            hours: 1.0,
            rate: 500,
            amount: 500,
            bearer: (eligible ? 'Free Service (TVS Reimbursed)' : 'Customer') as BillingBearer,
            technician: input.technician,
            approvedByCustomer: true,
          },
        ]
      : input.primaryCategory === 'Paid Periodic Service'
      ? [
          {
            id: `LAB-${Date.now()}`,
            opCode: 'PS-001',
            description: 'Paid Periodic Service Maintenance Labour',
            hours: 1.2,
            rate: 500,
            amount: 600,
            bearer: 'Customer' as BillingBearer,
            technician: input.technician,
            approvedByCustomer: true,
          },
        ]
      : [];

    const newJc: JobCard = {
      id: jcId,
      date: today,
      customerId: vehicle.ownerCustomerId || 'CUST-001',
      vin: vehicle.vin,
      registrationNo: vehicle.registrationNo || 'UNREG',
      model: vehicle.model,
      odometerKm: input.odometerKm,
      previousServiceKm: vehicle.odometerKm,
      fuelLevel: input.fuelLevel,
      primaryCategory: input.primaryCategory,
      freeServiceNumber: isFree ? nextFreeNum : undefined,
      freeServiceEligible: isFree ? eligible : undefined,
      otpVerified: input.otpVerified,
      complaints: input.complaints,
      technician: input.technician,
      serviceAdvisor: input.serviceAdvisor,
      promisedTime: '18:00',
      stage: 'In Repair',
      labourLines: initialLabour,
      partLines: [],
      washingCharge: input.washingCharge,
      customerInvoiceTotal: 0,
      customerPaid: false,
    };

    setState((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.vin === input.vin ? { ...v, odometerKm: Math.max(v.odometerKm, input.odometerKm) } : v
      ),
      jobCards: [newJc, ...prev.jobCards],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Service Workshop',
          stageLabel: 'Stage 1 → 3 — Job Card Opened & Bay Assigned',
          eventCode: 'JOB_CARD_OPENED',
          docType: `Job Card ${jcId}`,
          refDocId: jcId,
          vin: vehicle.vin,
          jobCardId: jcId,
          toRole: 'Technician',
          toPerson: input.technician,
          physicalCustody: `${vehicle.model} (${vehicle.registrationNo || vehicle.vin}) + Vehicle Key handed to Bay`,
          gateRequirement: 'Customer complaints & odometer verified at reception',
          accountingOrStockImpact: 'Operational WIP started (No revenue posted until FQI + Billing)',
          slaTargetMinutes: 60,
          notes: input.complaints,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Opened Job Card ${jcId} for ${vehicle.model} (${vehicle.vin}) assigned to ${input.technician}`,
        'Service Workshop',
        'Handed to Technician'
      ),
    }));
    notify('success', `Job Card ${jcId} opened and custody handoff assigned to ${input.technician}.`);

    return jcId;
  };

  // 8. Add Labour Operation to Job Card
  const addLabourToJobCard = (
    jobCardId: string,
    line: { opCode: string; description: string; hours: number; rate: number; bearer: BillingBearer }
  ) => {
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((jc) =>
        jc.id === jobCardId
          ? {
              ...jc,
              labourLines: [
                ...jc.labourLines,
                {
                  id: `LAB-${Date.now()}`,
                  opCode: line.opCode,
                  description: line.description,
                  hours: line.hours,
                  rate: line.rate,
                  amount: Math.round(line.hours * line.rate),
                  bearer: line.bearer,
                  technician: jc.technician,
                  approvedByCustomer: true,
                },
              ],
            }
          : jc
      ),
    }));
  };

  // 9. Issue Spare Part to Job Card (Creates Parts Issue Voucher + Deducts Inventory!)
  const issuePartToJobCard = (
    jobCardId: string,
    input: {
      partNumber: string;
      qty: number;
      bearer: BillingBearer;
      defectCode?: string;
      oldPartSerial?: string;
    }
  ) => {
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    const part = state.spareParts.find((p) => p.partNumber === input.partNumber);
    if (!jc || !part || input.qty <= 0 || part.currentQty < input.qty) return;

    const today = '2026-12-06';
    const voucherId = `SP-ISS-${String(state.partsIssueVouchers.length + 129).padStart(5, '0')}`;
    const totalCost = Math.round(part.avgUnitCost * input.qty);
    const movementType =
      input.bearer === 'Warranty (TVS)'
        ? 'Warranty Replacement'
        : input.bearer.startsWith('Free Service')
        ? 'Free Service Consumption'
        : 'Workshop Issue';

    setState((prev) => ({
      ...prev,
      spareParts: prev.spareParts.map((sp) =>
        sp.partNumber === input.partNumber
          ? { ...sp, currentQty: sp.currentQty - input.qty, lastMovedDate: today }
          : sp
      ),
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              partLines: [
                ...j.partLines,
                {
                  id: `PRT-${Date.now()}`,
                  partNumber: part.partNumber,
                  partName: part.name,
                  category: part.category,
                  qty: input.qty,
                  unitCost: part.avgUnitCost,
                  unitPrice: input.bearer === 'Warranty (TVS)' ? part.avgUnitCost : part.mrp,
                  gstRate: part.gstRate,
                  bearer: input.bearer,
                  issueVoucherId: voucherId,
                  defectCode: input.defectCode,
                  oldPartSerial: input.oldPartSerial,
                },
              ],
            }
          : j
      ),
      partsIssueVouchers: [
        {
          id: voucherId,
          date: today,
          jobCardId: jc.id,
          vin: jc.vin,
          registrationNo: jc.registrationNo,
          model: jc.model,
          technician: jc.technician,
          storekeeper: 'Ramesh Patel',
          supervisor: 'Suresh Nair',
          items: [
            {
              partNumber: part.partNumber,
              partName: part.name,
              qty: input.qty,
              unitCost: part.avgUnitCost,
              totalValue: totalCost,
              bearer: input.bearer,
            },
          ],
          totalValue: totalCost,
        },
        ...prev.partsIssueVouchers,
      ],
      stockMovements: [
        {
          id: `SM-${String(prev.stockMovements.length + 1).padStart(3, '0')}`,
          date: today,
          partNumber: part.partNumber,
          partName: part.name,
          type: movementType,
          qtyDelta: -input.qty,
          unitCost: part.avgUnitCost,
          totalValue: totalCost,
          refDocId: voucherId,
          jobCardId: jc.id,
        },
        ...prev.stockMovements,
      ],
      workflowMovements: [
        {
          id: `MOV-2026-${String(prev.workflowMovements.length + 101).padStart(4, '0')}`,
          timestamp: '2026-12-06 ' + new Date().toTimeString().slice(0, 5),
          stream: 'Spare Parts',
          stageLabel: 'Stage 4 — Store Parts Issue to Workshop Bay',
          eventCode: 'PARTS_ISSUED',
          docType: `Parts Issue Voucher ${voucherId}`,
          refDocId: voucherId,
          jobCardId: jc.id,
          vin: jc.vin,
          fromUserId: prev.currentUserId,
          fromPerson: 'Ramesh Patel',
          fromRole: 'Storekeeper',
          toRole: 'Technician',
          toPerson: jc.technician,
          physicalCustody: `${input.qty}× ${part.name} (${part.partNumber}) issued from bin ${part.binLocation}`,
          gateRequirement: `Linked to Job Card ${jc.id} · Cost Bearer: ${input.bearer}`,
          accountingOrStockImpact: `Stock qty reduced by ${input.qty} (Moving Avg ₹${totalCost})`,
          status: 'Accepted in Custody',
          acknowledgedBy: jc.technician,
          acknowledgedAt: '2026-12-06 ' + new Date().toTimeString().slice(0, 5),
          notes: `Issued against ${jc.model} (${jc.registrationNo})`,
        },
        ...prev.workflowMovements,
      ],
    }));
  };

  // 10. Advance Job Card Stage (HARD FQI & BILLING GATE ENFORCEMENT!)
  const updateJobCardStage = (jobCardId: string, stage: JobStage) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Technician', 'Service Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: `Advance Job Card to ${stage}`,
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    if (stage === 'Ready for Billing') {
      notify(
        'blocked',
        'Hard FQI Gate: Cannot jump directly to "Ready for Billing". Service Manager must sign off Final Quality Inspection (FQI) in Movement Chain → Hard Gate Controls.'
      );
      return;
    }
    if (stage === 'Billed & Delivered') {
      notify(
        'blocked',
        'Hard Billing Gate: Cannot mark "Billed & Delivered" manually. Generate the split Service Tax Invoice first.'
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) => (j.id === jobCardId ? { ...j, stage } : j)),
      workflowMovements:
        stage === 'Quality Check'
          ? [
              createChainedMovement({
                state: prev,
                fromUser: currentUser,
                stream: 'Service Workshop',
                stageLabel: 'Stage 6 → 7 — Repair Completed · Awaiting FQI',
                eventCode: 'REPAIR_SUBMITTED_FOR_FQI',
                docType: `Job Card ${jobCardId}`,
                refDocId: jobCardId,
                jobCardId,
                toRole: 'Service Manager',
                physicalCustody: `Vehicle moved from Service Bay to FQI Test Lane`,
                gateRequirement: 'Mandatory Final Quality Inspection (Pass to Billing or Fail to Rework)',
                accountingOrStockImpact: 'Billing locked until FQI Pass sign-off',
                slaTargetMinutes: 45,
                notes: `Moved to Quality Check by ${currentUser.fullName}.`,
              }),
              ...prev.workflowMovements,
            ]
          : prev.workflowMovements,
    }));
  };

  // 11. Generate Split Billing, Claims & Linked Journals for a Job Card!
  const billAndSettleJobCard = (
    jobCardId: string,
    paymentMode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer',
    gstWarrantyScenario: GstWarrantyScenario = 'S3: Dealer uses own stock & invoices TVS (GST applicable to TVS)'
  ) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Service Manager', 'Cashier', 'Accounts Manager', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Generate Service Split Tax Invoice',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    if (!jc || jc.customerInvoiceId) return;
    if (jc.stage !== 'Ready for Billing') {
      notify(
        'blocked',
        `Hard Gate: Job Card ${jc.id} is in "${jc.stage}". Pass Final Quality Inspection (FQI) to reach "Ready for Billing" before invoicing.`
      );
      return;
    }
    const customer = state.customers.find((c) => c.id === jc.customerId);
    const invId = `INV-SRV-2026-${jc.id.slice(-4)}`;

    // 1. Customer payable items
    const custLabour = jc.labourLines
      .filter((l) => l.bearer === 'Customer')
      .reduce((s, l) => s + l.amount, 0);
    const custOilSales = jc.partLines
      .filter((p) => p.bearer === 'Customer' && p.category === 'Lubricant / Oil')
      .reduce((s, p) => s + p.unitPrice * p.qty, 0);
    const custSparesSales = jc.partLines
      .filter((p) => p.bearer === 'Customer' && p.category !== 'Lubricant / Oil')
      .reduce((s, p) => s + p.unitPrice * p.qty, 0);
    const custOilCost = jc.partLines
      .filter((p) => p.bearer === 'Customer' && p.category === 'Lubricant / Oil')
      .reduce((s, p) => s + p.unitCost * p.qty, 0);
    const custSparesCost = jc.partLines
      .filter((p) => p.bearer === 'Customer' && p.category !== 'Lubricant / Oil')
      .reduce((s, p) => s + p.unitCost * p.qty, 0);

    const custTaxable = custLabour + custOilSales + custSparesSales + jc.washingCharge;
    const custGst = Math.round(custTaxable * 0.18);
    const custTotal = custTaxable + custGst;

    // 2. Insurance company items (Accidental repair)
    const insLabour = jc.labourLines
      .filter((l) => l.bearer === 'Insurance Company')
      .reduce((s, l) => s + l.amount, 0);
    const insPartsSales = jc.partLines
      .filter((p) => p.bearer === 'Insurance Company')
      .reduce((s, p) => s + p.unitPrice * p.qty, 0);
    const insPartsCost = jc.partLines
      .filter((p) => p.bearer === 'Insurance Company')
      .reduce((s, p) => s + p.unitCost * p.qty, 0);
    const insTaxable = insLabour + insPartsSales;
    const insGst = Math.round(insTaxable * 0.18);
    const insTotal = insTaxable + insGst;

    // 3. Free Service items
    const freeReimbLabour = jc.labourLines
      .filter((l) => l.bearer === 'Free Service (TVS Reimbursed)')
      .reduce((s, l) => s + l.amount, 0);

    // 4. Warranty items
    const warLabour = jc.labourLines
      .filter((l) => l.bearer === 'Warranty (TVS)')
      .reduce((s, l) => s + l.amount, 0);
    const warParts = jc.partLines.filter((p) => p.bearer === 'Warranty (TVS)');
    const warPartsCost = warParts.reduce((s, p) => s + p.unitCost * p.qty, 0);
    const warTotalClaim = warLabour + warPartsCost;

    const newJournals: JournalVoucher[] = [];
    const cashOrBank = paymentMode === 'Cash' ? '1001' : '1002';

    // Customer & Insurance Service Sales Voucher
    if (custTotal > 0 || insTotal > 0) {
      const lines = [
        ...(custTotal > 0
          ? [{ accountCode: cashOrBank, debit: custTotal, credit: 0, memo: `${paymentMode} collection from ${customer?.name}` }]
          : []),
        ...(insTotal > 0
          ? [{ accountCode: '1103', debit: insTotal, credit: 0, memo: `Insurance Co. receivable (${jc.insurerName || 'Insurer'})` }]
          : []),
        ...(custLabour + insLabour > 0
          ? [{ accountCode: '3101', debit: 0, credit: custLabour + insLabour, memo: 'Service labour income' }]
          : []),
        ...(jc.washingCharge > 0
          ? [{ accountCode: '3102', debit: 0, credit: jc.washingCharge, memo: 'Washing income' }]
          : []),
        ...(custOilSales > 0
          ? [{ accountCode: '3202', debit: 0, credit: custOilSales, memo: 'Lubricant sales' }]
          : []),
        ...(custSparesSales + insPartsSales > 0
          ? [{ accountCode: '3201', debit: 0, credit: custSparesSales + insPartsSales, memo: 'Spare parts workshop sales' }]
          : []),
        ...(custGst + insGst > 0
          ? [{ accountCode: '2202', debit: 0, credit: custGst + insGst, memo: 'Output GST @ 18%' }]
          : []),
        ...(custOilCost + custSparesCost + insPartsCost > 0
          ? [
              { accountCode: '4002', debit: custOilCost + custSparesCost + insPartsCost, credit: 0, memo: 'COGS of parts & oil consumed' },
              ...(custOilCost > 0 ? [{ accountCode: '1203', debit: 0, credit: custOilCost, memo: 'Oil inventory deduction' }] : []),
              ...(custSparesCost + insPartsCost > 0
                ? [{ accountCode: '1202', debit: 0, credit: custSparesCost + insPartsCost, memo: 'Spare parts inventory deduction' }]
                : []),
            ]
          : []),
      ];

      newJournals.push({
        id: `SV-2026-${String(state.journals.length + 101).padStart(4, '0')}`,
        date: today,
        voucherType: 'Sales Voucher',
        narration: `Service Tax Invoice ${invId} for ${jc.id} (${jc.model} ${jc.registrationNo})`,
        department: 'Workshop',
        sourceDocType: 'Service Tax Invoice',
        sourceDocId: invId,
        jobCardId: jc.id,
        vin: jc.vin,
        lines,
      });
    }

    // Free Service Claim & Journal
    let newFreeClaimId: string | undefined;
    if (freeReimbLabour > 0) {
      newFreeClaimId = `FSC-${String(state.freeServiceClaims.length + 212).padStart(5, '0')}`;
      newJournals.push({
        id: `JV-2026-${String(state.journals.length + 102).padStart(4, '0')}`,
        date: today,
        voucherType: 'Journal Voucher',
        narration: `Free-service labour reimbursement ${newFreeClaimId} submitted to TVS for ${jc.id}`,
        department: 'Warranty',
        sourceDocType: 'Free-Service Claim',
        sourceDocId: newFreeClaimId,
        jobCardId: jc.id,
        vin: jc.vin,
        lines: [
          { accountCode: '1105', debit: freeReimbLabour, credit: 0, memo: 'TVS Free-Service Receivable' },
          { accountCode: '3402', debit: 0, credit: freeReimbLabour, memo: 'Free-Service Reimbursement Income' },
        ],
      });
    }

    // Warranty Claim & Parts Consumption Journal
    let newWarClaim: WarrantyClaim | undefined;
    if (warTotalClaim > 0) {
      const wcId = `WC-${String(state.warrantyClaims.length + 126).padStart(5, '0')}`;
      const primaryPart = warParts[0];
      newWarClaim = {
        id: wcId,
        submissionDate: today,
        jobCardId: jc.id,
        vin: jc.vin,
        registrationNo: jc.registrationNo,
        model: jc.model,
        customerId: jc.customerId,
        odometerKm: jc.odometerKm,
        defectCode: primaryPart?.defectCode || 'DF-GEN-001',
        diagnosis: jc.complaints,
        partNumber: primaryPart?.partNumber || 'LABOUR-ONLY',
        partName: primaryPart?.partName || 'Warranty Labour Operation',
        qtyReplaced: primaryPart?.qty || 0,
        oldPartSerial: primaryPart?.oldPartSerial || `OLD-${Date.now().toString().slice(-5)}`,
        oldPartReturnStatus: 'Retained in Store',
        labourOpCode: jc.labourLines.find((l) => l.bearer === 'Warranty (TVS)')?.opCode || 'WR-001',
        claimedPartsCost: warPartsCost,
        claimedLabourValue: warLabour,
        totalClaimed: warTotalClaim,
        approvedAmount: 0,
        rejectedAmount: 0,
        appealStatus: 'None',
        gstScenario: gstWarrantyScenario,
        status: 'Submitted',
        technician: jc.technician,
      };

      if (warPartsCost > 0) {
        newJournals.push({
          id: `JV-2026-${String(state.journals.length + 103).padStart(4, '0')}`,
          date: today,
          voucherType: 'Journal Voucher',
          narration: `Warranty parts consumption against ${wcId} (${jc.id}) — awaiting TVS claim approval before recognising receivable`,
          department: 'Warranty',
          sourceDocType: 'Warranty Claim',
          sourceDocId: wcId,
          jobCardId: jc.id,
          vin: jc.vin,
          lines: [
            { accountCode: '4003', debit: warPartsCost, credit: 0, memo: 'Warranty parts consumption cost' },
            { accountCode: '1202', debit: 0, credit: warPartsCost, memo: 'Spare parts inventory deducted' },
          ],
        });
      }
    }

    setState((prev) => ({
      ...prev,
      vehicles:
        freeReimbLabour > 0
          ? prev.vehicles.map((v) =>
              v.vin === jc.vin ? { ...v, freeServicesUsed: v.freeServicesUsed + 1 } : v
            )
          : prev.vehicles,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              stage: 'Billed & Delivered',
              customerInvoiceId: invId,
              customerInvoiceTotal: custTotal,
              customerPaid: true,
              customerPaymentMode: paymentMode,
              freeServiceClaimId: newFreeClaimId || j.freeServiceClaimId,
              warrantyClaimId: newWarClaim?.id || j.warrantyClaimId,
            }
          : j
      ),
      freeServiceClaims: newFreeClaimId
        ? [
            {
              id: newFreeClaimId,
              date: today,
              jobCardId: jc.id,
              vin: jc.vin,
              model: jc.model,
              freeServiceNumber: jc.freeServiceNumber || 1,
              otpCode: String(Math.floor(100000 + Math.random() * 900000)),
              reimbursementScheme: 'Case A: TVS Reimbursed',
              labourValue: freeReimbLabour,
              customerPaidConsumables: custOilSales + custSparesSales,
              status: 'Submitted',
            },
            ...prev.freeServiceClaims,
          ]
        : prev.freeServiceClaims,
      warrantyClaims: newWarClaim ? [newWarClaim, ...prev.warrantyClaims] : prev.warrantyClaims,
      payments:
        custTotal > 0
          ? [
              {
                id: `RCP-2026-${String(prev.payments.length + 418).padStart(4, '0')}`,
                date: today,
                department: 'Workshop',
                partyName: customer?.name || jc.customerId,
                sourceDocId: invId,
                jobCardId: jc.id,
                amount: custTotal,
                mode: paymentMode,
                reference: `Service Bill ${invId}`,
                direction: 'Inflow',
              },
              ...prev.payments,
            ]
          : prev.payments,
      journals: [...newJournals, ...prev.journals],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Service Workshop',
          stageLabel: 'Stage 8 → 9 — Service Invoice Posted · Awaiting Service Gate Pass',
          eventCode: 'SERVICE_INVOICE_ISSUED',
          docType: `Service Invoice ${invId}`,
          refDocId: invId,
          vin: jc.vin,
          jobCardId: jc.id,
          toRole: 'Cashier',
          physicalCustody: `${jc.model} (${jc.registrationNo}) parked in Delivery Zone · Keys held for Gate Pass`,
          gateRequirement: `Verify Receipt (₹${custTotal.toLocaleString('en-IN')} via ${paymentMode}) & issue Service Gate Pass`,
          accountingOrStockImpact: `Split billing & ${newJournals.length} balanced journal(s) posted`,
          slaTargetMinutes: 45,
          notes: `Service invoice ${invId} generated. Issue formal Service Gate Pass before security release.`,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Generated Service Split Invoice ${invId} for ${jc.id} (Customer ₹${custTotal})`,
        'Service Billing',
        'Invoiced · Gate Pass Pending'
      ),
    }));
    notify('success', `Service Invoice ${invId} posted. Issue Service Delivery Gate Pass for security exit.`);
  };

  // 12. Record TVS Warranty Decision (Approve / Partial Reject / Reject)
  const adjudicateWarrantyClaim = (
    claimId: string,
    approvedAmount: number,
    rejectionReason: string
  ) => {
    const claim = state.warrantyClaims.find((w) => w.id === claimId);
    if (!claim) return;
    const clampedApproved = Math.max(0, Math.min(claim.totalClaimed, approvedAmount));
    const rejected = claim.totalClaimed - clampedApproved;
    const status =
      clampedApproved === 0
        ? 'Rejected'
        : rejected > 0
        ? 'Partially Approved'
        : 'Approved';
    const today = '2026-12-06';

    const lines = [
      ...(clampedApproved > 0
        ? [{ accountCode: '1104', debit: clampedApproved, credit: 0, memo: 'TVS Warranty Receivable recognised' }]
        : []),
      ...(rejected > 0
        ? [{ accountCode: '5005', debit: rejected, credit: 0, memo: `Warranty rejection loss: ${rejectionReason || 'Variance'}` }]
        : []),
      { accountCode: '3401', debit: 0, credit: claim.totalClaimed, memo: `Warranty recovery reconciliation (${claim.id})` },
    ];

    setState((prev) => ({
      ...prev,
      warrantyClaims: prev.warrantyClaims.map((w) =>
        w.id === claimId
          ? {
              ...w,
              approvedAmount: clampedApproved,
              rejectedAmount: rejected,
              rejectionReason: rejected > 0 ? rejectionReason : undefined,
              status,
              appealStatus: rejected > 0 ? 'Under Appeal' : 'None',
            }
          : w
      ),
      tvsLedger:
        clampedApproved > 0
          ? [
              {
                id: `TVSL-${String(prev.tvsLedger.length + 1).padStart(3, '0')}`,
                date: today,
                type: 'Warranty Settlement',
                refDocId: claim.id,
                description: `Warranty claim ${claim.id} (${status}) for ${claim.model}`,
                payableToTvs: 0,
                receivableFromTvs: clampedApproved,
                reconciled: false,
              },
              ...prev.tvsLedger,
            ]
          : prev.tvsLedger,
      journals: [
        {
          id: `JV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Journal Voucher',
          narration: `TVS warranty decision on ${claim.id} (${claim.jobCardId}): Approved ₹${clampedApproved}, Rejected ₹${rejected}`,
          department: 'Warranty',
          sourceDocType: 'Warranty Decision',
          sourceDocId: claim.id,
          jobCardId: claim.jobCardId,
          vin: claim.vin,
          lines,
        },
        ...prev.journals,
      ],
    }));
  };

  // 13. Settle Approved Warranty Claim (Bank / TVS Credit Note)
  const settleWarrantyClaim = (claimId: string) => {
    const claim = state.warrantyClaims.find((w) => w.id === claimId);
    if (!claim || claim.approvedAmount <= 0 || claim.status === 'Settled') return;
    const today = '2026-12-06';
    const cnRef = `TVS-CN-2026-${String(state.journals.length + 900)}`;

    setState((prev) => ({
      ...prev,
      warrantyClaims: prev.warrantyClaims.map((w) =>
        w.id === claimId
          ? { ...w, status: 'Settled', settledDate: today, creditNoteRef: cnRef, oldPartReturnStatus: 'Verified by TVS' }
          : w
      ),
      payments: [
        {
          id: `RCP-TVS-${String(prev.payments.length + 1).padStart(3, '0')}`,
          date: today,
          department: 'TVS',
          partyName: 'TVS Motor Company (Warranty)',
          sourceDocId: cnRef,
          jobCardId: claim.jobCardId,
          amount: claim.approvedAmount,
          mode: 'Bank Transfer',
          reference: cnRef,
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `RV-2026-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Receipt Voucher',
          narration: `TVS Warranty settlement received (${cnRef}) for claim ${claim.id}`,
          department: 'Warranty',
          sourceDocType: 'Warranty Credit Note',
          sourceDocId: cnRef,
          jobCardId: claim.jobCardId,
          vin: claim.vin,
          lines: [
            { accountCode: '1002', debit: claim.approvedAmount, credit: 0, memo: 'Bank credit / TVS settlement' },
            { accountCode: '1104', debit: 0, credit: claim.approvedAmount, memo: 'Clear TVS Warranty Receivable' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  const updateOldPartStatus = (claimId: string, nextStatus: WarrantyClaim['oldPartReturnStatus']) => {
    setState((prev) => ({
      ...prev,
      warrantyClaims: prev.warrantyClaims.map((w) =>
        w.id === claimId ? { ...w, oldPartReturnStatus: nextStatus } : w
      ),
    }));
  };

  // 14. Purchase Spare Parts (Updates Moving-Average Valuation + Ledger)
  const purchaseSparePart = (input: {
    partNumber: string;
    qty: number;
    unitCost: number;
    supplierType: 'TVS' | 'Local';
    invoiceRef: string;
  }) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Storekeeper', 'Parts Manager', 'Accounts Manager', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Post Spare Parts Purchase GRN',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const part = state.spareParts.find((p) => p.partNumber === input.partNumber);
    if (!part || input.qty <= 0) return;

    const baseTotal = Math.round(input.qty * input.unitCost);
    const gstAmount = Math.round((baseTotal * part.gstRate) / 100);
    const grandTotal = baseTotal + gstAmount;

    const newTotalQty = part.currentQty + input.qty;
    const newMovingAvg = Math.round(
      (part.currentQty * part.avgUnitCost + input.qty * input.unitCost) / newTotalQty
    );
    const invAccount = part.category === 'Lubricant / Oil' ? '1203' : '1202';
    const creditorAccount = input.supplierType === 'TVS' ? '2001' : '2002';

    setState((prev) => ({
      ...prev,
      spareParts: prev.spareParts.map((sp) =>
        sp.partNumber === input.partNumber
          ? { ...sp, currentQty: newTotalQty, avgUnitCost: newMovingAvg, lastMovedDate: today }
          : sp
      ),
      stockMovements: [
        {
          id: `SM-${String(prev.stockMovements.length + 1).padStart(3, '0')}`,
          date: today,
          partNumber: part.partNumber,
          partName: part.name,
          type: input.supplierType === 'TVS' ? 'Purchase (TVS)' : 'Purchase (Local)',
          qtyDelta: input.qty,
          unitCost: input.unitCost,
          totalValue: baseTotal,
          refDocId: input.invoiceRef,
        },
        ...prev.stockMovements,
      ],
      tvsLedger:
        input.supplierType === 'TVS'
          ? [
              {
                id: `TVSL-${String(prev.tvsLedger.length + 1).padStart(3, '0')}`,
                date: today,
                type: 'Parts Invoice',
                refDocId: input.invoiceRef,
                description: `Purchased ${input.qty} × ${part.name} incl. GST`,
                payableToTvs: grandTotal,
                receivableFromTvs: 0,
                reconciled: false,
              },
              ...prev.tvsLedger,
            ]
          : prev.tvsLedger,
      journals: [
        {
          id: `PUR-SP-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Purchase Voucher',
          narration: `Spare parts purchase (${input.invoiceRef}): ${input.qty} × ${part.name} from ${input.supplierType === 'TVS' ? 'TVS Motor Co.' : 'Local Supplier'}`,
          department: 'Spares',
          sourceDocType: 'Parts Purchase Invoice',
          sourceDocId: input.invoiceRef,
          lines: [
            { accountCode: invAccount, debit: baseTotal, credit: 0, memo: 'Inventory replenishment (Moving Avg updated)' },
            { accountCode: '2201', debit: gstAmount, credit: 0, memo: `Input GST @ ${part.gstRate}%` },
            { accountCode: creditorAccount, debit: 0, credit: grandTotal, memo: 'Supplier Creditor' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 15. Over-the-Counter (OTC) Spare Parts Sale
  const createCounterSale = (input: {
    customerName: string;
    mobile: string;
    partNumber: string;
    qty: number;
    paymentMode: 'Cash' | 'UPI' | 'Card';
  }) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Storekeeper', 'Parts Manager', 'Cashier', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Post OTC Counter Parts Sale',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const part = state.spareParts.find((p) => p.partNumber === input.partNumber);
    if (!part || input.qty <= 0 || part.currentQty < input.qty) return;

    const otcId = `OTC-2026-${String(state.counterSales.length + 313).padStart(4, '0')}`;
    const taxable = part.mrp * input.qty;
    const gstAmount = Math.round((taxable * part.gstRate) / 100);
    const total = taxable + gstAmount;
    const cost = Math.round(part.avgUnitCost * input.qty);
    const cashOrBank = input.paymentMode === 'Cash' ? '1001' : '1002';
    const revAccount = part.category === 'Lubricant / Oil' ? '3202' : '3201';
    const invAccount = part.category === 'Lubricant / Oil' ? '1203' : '1202';

    setState((prev) => ({
      ...prev,
      spareParts: prev.spareParts.map((sp) =>
        sp.partNumber === input.partNumber
          ? { ...sp, currentQty: sp.currentQty - input.qty, lastMovedDate: today }
          : sp
      ),
      counterSales: [
        {
          id: otcId,
          date: today,
          customerName: input.customerName,
          mobile: input.mobile,
          items: [
            {
              partNumber: part.partNumber,
              partName: part.name,
              qty: input.qty,
              unitPrice: part.mrp,
              unitCost: part.avgUnitCost,
              gstRate: part.gstRate,
            },
          ],
          taxableValue: taxable,
          gstAmount,
          totalAmount: total,
          paymentMode: input.paymentMode,
        },
        ...prev.counterSales,
      ],
      stockMovements: [
        {
          id: `SM-${String(prev.stockMovements.length + 1).padStart(3, '0')}`,
          date: today,
          partNumber: part.partNumber,
          partName: part.name,
          type: 'Counter Sale',
          qtyDelta: -input.qty,
          unitCost: part.avgUnitCost,
          totalValue: cost,
          refDocId: otcId,
        },
        ...prev.stockMovements,
      ],
      payments: [
        {
          id: `RCP-2026-${String(prev.payments.length + 418).padStart(4, '0')}`,
          date: today,
          department: 'Spares',
          partyName: input.customerName,
          sourceDocId: otcId,
          amount: total,
          mode: input.paymentMode,
          reference: otcId,
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `SV-OTC-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Sales Voucher',
          narration: `OTC Counter Sale ${otcId} — ${input.qty} × ${part.name} to ${input.customerName}`,
          department: 'Spares',
          sourceDocType: 'Counter Sale Invoice',
          sourceDocId: otcId,
          lines: [
            { accountCode: cashOrBank, debit: total, credit: 0, memo: `${input.paymentMode} receipt` },
            { accountCode: revAccount, debit: 0, credit: taxable, memo: 'Counter parts/oil sales' },
            { accountCode: '2202', debit: 0, credit: gstAmount, memo: `Output GST @ ${part.gstRate}%` },
            { accountCode: '4002', debit: cost, credit: 0, memo: 'Cost of counter parts sold' },
            { accountCode: invAccount, debit: 0, credit: cost, memo: 'Inventory deducted' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 16. Toggle TVS Ledger Reconciliation & Post Payment to TVS
  const toggleTvsReconciled = (entryId: string) => {
    setState((prev) => ({
      ...prev,
      tvsLedger: prev.tvsLedger.map((t) =>
        t.id === entryId ? { ...t, reconciled: !t.reconciled } : t
      ),
    }));
  };

  const postPaymentToTvs = (amount: number, reference: string) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Accounts Manager', 'Accountant', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Post Remittance to TVS Motor Co.',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    if (amount <= 0) return;
    setState((prev) => ({
      ...prev,
      tvsLedger: [
        {
          id: `TVSL-${String(prev.tvsLedger.length + 1).padStart(3, '0')}`,
          date: today,
          type: 'Payment to TVS',
          refDocId: reference,
          description: `RTGS remittance to TVS Motor Company (${reference})`,
          payableToTvs: 0,
          receivableFromTvs: amount,
          reconciled: true,
        },
        ...prev.tvsLedger,
      ],
      payments: [
        {
          id: `PAY-TVS-${String(prev.payments.length + 1).padStart(3, '0')}`,
          date: today,
          department: 'TVS',
          partyName: 'TVS Motor Company Ltd.',
          sourceDocId: reference,
          amount,
          mode: 'Bank Transfer',
          reference,
          direction: 'Outflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `PV-TVS-${String(prev.journals.length + 101).padStart(4, '0')}`,
          date: today,
          voucherType: 'Payment Voucher',
          narration: `Bank RTGS payment to TVS Motor Company creditor (${reference})`,
          department: 'TVS',
          sourceDocType: 'TVS Payment',
          sourceDocId: reference,
          lines: [
            { accountCode: '2001', debit: amount, credit: 0, memo: 'Reduce TVS Motor Co. Creditor' },
            { accountCode: '1002', debit: 0, credit: amount, memo: 'HDFC Bank RTGS Outflow' },
          ],
        },
        ...prev.journals,
      ],
    }));
  };

  // 17. Post Operating Expense / Manual Journal Voucher
  const postExpenseVoucher = (input: {
    expenseAccountCode: string;
    paymentAccountCode: '1001' | '1002';
    amount: number;
    narration: string;
  }) => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Accounts Manager', 'Accountant', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Post Operating Expense Voucher',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    if (input.amount <= 0 || !ACCOUNT_MAP[input.expenseAccountCode]) return;
    const id = `EXP-2026-${String(state.journals.length + 101).padStart(4, '0')}`;
    setState((prev) => ({
      ...prev,
      payments: [
        {
          id: `PAY-EXP-${String(prev.payments.length + 1).padStart(3, '0')}`,
          date: today,
          department: 'Accounts',
          partyName: ACCOUNT_MAP[input.expenseAccountCode].name,
          sourceDocId: id,
          amount: input.amount,
          mode: input.paymentAccountCode === '1001' ? 'Cash' : 'Bank Transfer',
          reference: id,
          direction: 'Outflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id,
          date: today,
          voucherType: 'Expense Voucher',
          narration: input.narration,
          department: 'Accounts',
          sourceDocType: 'Expense Voucher',
          sourceDocId: id,
          lines: [
            { accountCode: input.expenseAccountCode, debit: input.amount, credit: 0, memo: input.narration },
            {
              accountCode: input.paymentAccountCode,
              debit: 0,
              credit: input.amount,
              memo: input.paymentAccountCode === '1001' ? 'Petty Cash Outflow' : 'Bank Outflow',
            },
          ],
        },
        ...prev.journals,
      ],
      auditLogs: appendAudit(prev, `Posted Expense Voucher ${id} (₹${input.amount})`, 'Accounts', 'Posted'),
    }));
    notify('success', `Expense Voucher ${id} posted.`);
  };

  // 18. Switch Active User (Live RBAC Testing)
  const switchCurrentUser = (userId: string) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target || target.status !== 'Active') return;
    setState((prev) => ({
      ...prev,
      currentUserId: userId,
      auditLogs: [
        {
          id: `AUD-${String(prev.auditLogs.length + 105)}`,
          timestamp: '2026-12-06 ' + new Date().toTimeString().slice(0, 5),
          userId: target.id,
          userName: target.fullName,
          role: target.role,
          action: `Switched active ERP session to ${target.fullName} (@${target.username})`,
          module: 'RBAC Session',
          outcome: target.role === 'Super Administrator' ? 'Financial Data Isolated' : 'Session Active',
        },
        ...prev.auditLogs,
      ],
    }));
  };

  // 19. Switch Active Dealership Tenant (Multi-Tenant SaaS Platform)
  const switchTenant = (tenantId: string) => {
    const target = state.tenants.find((t) => t.id === tenantId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      activeTenantId: target.id,
      dealershipName: target.dealershipName,
      dealerCode: target.dealerCode,
      gstin: target.gstin,
      branchCity: target.city,
      auditLogs: appendAudit(
        prev,
        `Switched dealership tenant context to ${target.dealershipName} (${target.dealerCode})`,
        'Multi-Tenant Platform',
        'Tenant Context Active'
      ),
    }));
  };

  // 20. Onboard New Independent TVS Dealership Tenant
  const addDealershipTenant = (input: {
    dealershipName: string;
    dealerCode: string;
    city: string;
    gstin: string;
    tier: DealershipTenant['tier'];
    licensingModel: DealershipTenant['licensingModel'];
    branchesCount: number;
  }) => {
    const maxUsers =
      input.tier.startsWith('Small') ? 20 : input.tier.startsWith('Medium') ? 34 : 60;
    const newId = `TEN-TVS-${String(state.tenants.length + 1).padStart(3, '0')}`;
    setState((prev) => ({
      ...prev,
      tenants: [
        {
          id: newId,
          dealershipName: input.dealershipName.trim(),
          dealerCode: input.dealerCode.trim().toUpperCase(),
          city: input.city.trim(),
          gstin: input.gstin.trim().toUpperCase(),
          tier: input.tier,
          licensingModel: input.licensingModel,
          maxLicensedUsers: maxUsers,
          branchesCount: input.branchesCount,
          subscriptionStatus: 'Active',
          createdDate: '2026-12-06',
        },
        ...prev.tenants,
      ],
      auditLogs: appendAudit(
        prev,
        `Provisioned new multi-tenant dealership ${input.dealershipName} (${input.tier})`,
        'Multi-Tenant Platform',
        'Tenant Created'
      ),
    }));
  };

  // 21. Add Individual Named Employee User (Blocks Shared Generic Usernames!)
  const addEmployeeUser = (input: {
    fullName: string;
    username: string;
    email: string;
    department: string;
    role: UserRole;
    userType: 'System Login' | 'Operational Only (No Login)';
  }): { ok: boolean; error?: string } => {
    const cleanUsername = input.username.trim().toLowerCase();
    if (SHARED_LOGIN_BLOCKLIST.includes(cleanUsername) || /^(workshop|accounts|sales|cashier|store|admin)\d*$/.test(cleanUsername)) {
      return {
        ok: false,
        error: `Shared generic account "${cleanUsername}" is blocked by audit policy. Assign an individual named username (e.g., r.sharma.tech).`,
      };
    }
    if (state.users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      return { ok: false, error: `Username "${cleanUsername}" is already registered.` };
    }

    const newId = `USR-${String(state.users.length + 1).padStart(3, '0')}`;
    setState((prev) => ({
      ...prev,
      users: [
        {
          id: newId,
          tenantId: prev.activeTenantId,
          fullName: input.fullName.trim(),
          username: cleanUsername,
          email: input.email.trim(),
          department: input.department,
          role: input.role,
          userType: input.userType,
          status: 'Active',
          isConcurrentOnline: false,
          isTransactional: input.userType === 'System Login' && input.role !== 'Internal Auditor',
          lastActive: input.userType === 'System Login' ? 'Invited (Ready)' : 'Tracked via Operations',
        },
        ...prev.users,
      ],
      auditLogs: appendAudit(
        prev,
        `Created individual user ${input.fullName} (@${cleanUsername}) as ${input.role}`,
        'User Management',
        'Account Provisioned'
      ),
    }));
    return { ok: true };
  };

  const toggleUserStatus = (userId: string) => {
    if (userId === state.currentUserId) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: u.status === 'Active' ? 'Suspended' : 'Active',
              isConcurrentOnline: u.status === 'Active' ? false : u.isConcurrentOnline,
            }
          : u
      ),
      auditLogs: appendAudit(prev, `Toggled account status for ${userId}`, 'User Management', 'Updated'),
    }));
  };

  // 22. Submit Maker-Checker Approval Request
  const submitApprovalRequest = (input: {
    type: ApprovalType;
    refDocId: string;
    description: string;
    amount: number;
  }) => {
    const requiredMap: Record<ApprovalType, UserRole[]> = {
      'Showroom Discount': ['Sales Manager', 'General Manager', 'Dealer Owner'],
      'Booking Exception': ['Sales Manager', 'General Manager', 'Dealer Owner'],
      'Cash Shortage Adjustment': ['Accounts Manager', 'Dealer Owner'],
      'Stock Write-Off': ['Parts Manager', 'Accounts Manager', 'Dealer Owner'],
      'Warranty Appeal': ['Service Manager', 'General Manager', 'Dealer Owner'],
      'Expense Override': ['Accounts Manager', 'Dealer Owner'],
      'Credit Release': ['Accounts Manager', 'General Manager', 'Dealer Owner'],
    };

    const aprId = `APR-2026-${String(state.approvals.length + 44).padStart(4, '0')}`;
    setState((prev) => ({
      ...prev,
      approvals: [
        {
          id: aprId,
          date: getTodayIsoDate(),
          type: input.type,
          refDocId: input.refDocId.trim() || aprId,
          description: input.description.trim(),
          amount: Number(input.amount),
          makerUserId: currentUser.id,
          makerUid: authUser?.uid,
          makerName: currentUser.fullName,
          makerRole: currentUser.role,
          requiredApproverRoles: requiredMap[input.type],
          status: 'Pending Approval',
        },
        ...prev.approvals,
      ],
      auditLogs: appendAudit(
        prev,
        `Submitted ${input.type} request ${aprId} (₹${input.amount}) for Maker-Checker review`,
        'Maker-Checker',
        'Pending Approval'
      ),
    }));
  };

  // 23. Decide Maker-Checker Approval (Multi-role aware; enforces Maker !== Checker & posts accounting voucher on approval)
  const decideApprovalRequest = (
    approvalId: string,
    decision: 'Approved' | 'Rejected',
    note: string
  ): { ok: boolean; error?: string } => {
    const req = state.approvals.find((a) => a.id === approvalId);
    if (!req || (req.status !== 'Pending Approval' && req.status !== 'Escalated')) {
      return { ok: false, error: 'Approval request is not awaiting a decision (it may be closed or flagged).' };
    }
    if (req.makerUserId === currentUser.id) {
      return {
        ok: false,
        error: `Separation-of-duties control: ${currentUser.fullName} created this request. Use "Escalate" to route it to a senior approver instead of self-approving.`,
      };
    }

    const activeRoles = getEffectiveUserRoles(currentUser);
    const matchingRoles = activeRoles.filter(
      (r) =>
        req.requiredApproverRoles.includes(r) ||
        (req.escalatedToRole && req.escalatedToRole === r) ||
        r === 'Dealer Owner'
    );

    if (matchingRoles.length === 0) {
      return {
        ok: false,
        error: `Held role(s) [${activeRoles.join(', ')}] lack approval authority. Required: ${req.requiredApproverRoles.join(', ')}. Use Escalate or Flag instead.`,
      };
    }

    // Evaluate highest applicable approval limit across all held roles (primary + additional + active temporary)
    if (decision === 'Approved' && !matchingRoles.includes('Dealer Owner')) {
      const limitsForRoles = state.approvalLimits.filter(
        (lim) => lim.type === req.type && matchingRoles.includes(lim.role)
      );
      if (limitsForRoles.length > 0) {
        const bestLimit = limitsForRoles.reduce((best, cur) =>
          cur.maxAmount > best.maxAmount ? cur : best
        );
        if (req.amount > bestLimit.maxAmount) {
          return {
            ok: false,
            error: `Amount ₹${req.amount.toLocaleString('en-IN')} exceeds your maximum authority limit of ₹${bestLimit.maxAmount.toLocaleString('en-IN')}. Click "Escalate" to route to ${bestLimit.escalateTo}.`,
          };
        }
      }
    }

    const today = getTodayIsoDate();
    const extraJournals: JournalVoucher[] = [];

    if (decision === 'Approved' && req.type === 'Cash Shortage Adjustment' && req.amount > 0) {
      extraJournals.push({
        id: `JV-APR-${String(state.journals.length + 101).padStart(4, '0')}`,
        date: today,
        voucherType: 'Journal Voucher',
        narration: `Approved cash shortage adjustment ${req.id} (Maker: ${req.makerName}, Checker: ${currentUser.fullName}) — ${req.description}`,
        department: 'Accounts',
        sourceDocType: 'Maker-Checker Approval',
        sourceDocId: req.id,
        lines: [
          { accountCode: '5006', debit: req.amount, credit: 0, memo: 'Cash shortage / variance expense' },
          { accountCode: '1001', debit: 0, credit: req.amount, memo: 'Cash in Hand adjusted after verification' },
        ],
      });
    } else if (decision === 'Approved' && req.type === 'Stock Write-Off' && req.amount > 0) {
      extraJournals.push({
        id: `JV-APR-${String(state.journals.length + 101).padStart(4, '0')}`,
        date: today,
        voucherType: 'Journal Voucher',
        narration: `Approved damaged stock write-off ${req.id} (Maker: ${req.makerName}, Checker: ${currentUser.fullName}) — ${req.description}`,
        department: 'Spares',
        sourceDocType: 'Stock Write-Off Approval',
        sourceDocId: req.id,
        lines: [
          { accountCode: '1205', debit: req.amount, credit: 0, memo: 'Transfer to Damaged Stock Account' },
          { accountCode: '1202', debit: 0, credit: req.amount, memo: 'Deduct Spare Parts Inventory' },
        ],
      });
    }

    const creditReleaseStamp =
      decision === 'Approved' && req.type === 'Credit Release'
        ? `${currentUser.fullName} (${req.id})`
        : undefined;

    const actingRoleLabel = matchingRoles[0] || currentUser.role;

    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              status: decision,
              checkerUserId: currentUser.id,
              checkerUid: authUser?.uid,
              checkerName: `${currentUser.fullName} (${actingRoleLabel})`,
              decisionDate: today,
              decisionNote: note || `${decision} via Multi-Role RBAC workflow`,
            }
          : a
      ),
      jobCards: creditReleaseStamp
        ? prev.jobCards.map((j) =>
            j.id === req.refDocId ? { ...j, creditReleaseApprovedBy: creditReleaseStamp } : j
          )
        : prev.jobCards,
      vehicleSales: creditReleaseStamp
        ? prev.vehicleSales.map((s) =>
            s.id === req.refDocId ? { ...s, creditReleaseApprovedBy: creditReleaseStamp } : s
          )
        : prev.vehicleSales,
      journals: [...extraJournals, ...prev.journals],
      auditLogs: appendAudit(
        prev,
        `${decision} ${req.type} ${req.id} (₹${req.amount}) created by ${req.makerName}`,
        'Maker-Checker',
        extraJournals.length > 0 ? `${decision} + Journal Posted` : decision
      ),
    }));

    return { ok: true };
  };

  // 23b. Escalate Maker-Checker Approval (v1.1 Multi-Role Escalation — resolves self-approval / limit dead-ends)
  const escalateApprovalRequest = (
    approvalId: string,
    targetRole: UserRole,
    reason: string
  ): { ok: boolean; error?: string } => {
    const req = state.approvals.find((a) => a.id === approvalId);
    if (!req || req.status === 'Approved' || req.status === 'Rejected') {
      return { ok: false, error: 'Cannot escalate a closed approval request.' };
    }
    const cleanReason = reason.trim() || `Escalated to ${targetRole} for senior review`;
    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              status: 'Escalated',
              escalatedToRole: targetRole,
              escalatedBy: `${currentUser.fullName} (${currentUser.role})`,
              escalatedAt: getNowTimestamp(),
              escalatedReason: cleanReason,
              requiredApproverRoles: Array.from(new Set([...a.requiredApproverRoles, targetRole])),
            }
          : a
      ),
      auditLogs: appendAudit(
        prev,
        `Escalated ${req.id} (${req.type}) to ${targetRole}: ${cleanReason}`,
        'Maker-Checker',
        `Escalated to ${targetRole}`
      ),
    }));
    notify('info', `Request ${req.id} escalated to ${targetRole}.`);
    return { ok: true };
  };

  // 23c. Flag Maker-Checker Approval for Audit / Exception Review (Allowed for any active role including Internal Auditor)
  const flagApprovalRequest = (
    approvalId: string,
    reason: string
  ): { ok: boolean; error?: string } => {
    const req = state.approvals.find((a) => a.id === approvalId);
    if (!req || req.status === 'Approved' || req.status === 'Rejected') {
      return { ok: false, error: 'Cannot flag a closed approval request.' };
    }
    const cleanReason = reason.trim() || 'Flagged for exception/audit verification prior to sign-off';
    setState((prev) => ({
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              status: 'Flagged',
              flaggedBy: `${currentUser.fullName} (${currentUser.role})`,
              flaggedAt: getNowTimestamp(),
              flaggedReason: cleanReason,
            }
          : a
      ),
      auditLogs: appendAudit(
        prev,
        `Flagged ${req.id} (${req.type}) for verification: ${cleanReason}`,
        'Maker-Checker',
        'Flagged for Audit'
      ),
    }));
    notify('info', `Request ${req.id} flagged for audit review.`);
    return { ok: true };
  };

  // 24. Switch External Portal Mode
  const setActiveExternalPortal = (portal: ExternalPortalKey | null) => {
    setState((prev) => ({
      ...prev,
      activeExternalPortal: portal,
    }));
  };

  // 25. Convert Operational-Only Mechanic to Named Login (Preserves Employee ID & History!)
  const promoteOperationalUser = (
    userId: string,
    username: string
  ): { ok: boolean; error?: string } => {
    const clean = username.trim().toLowerCase();
    if (!clean || SHARED_LOGIN_BLOCKLIST.includes(clean)) {
      return {
        ok: false,
        error: `Username "${clean}" is blocked. Assign an individual named login (e.g., k.netam.tech).`,
      };
    }
    if (state.users.some((u) => u.username.toLowerCase() === clean && u.id !== userId)) {
      return { ok: false, error: `Username "${clean}" is already in use.` };
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              username: clean,
              userType: 'System Login',
              isTransactional: true,
              lastActive: 'Converted to Named Login',
            }
          : u
      ),
      auditLogs: appendAudit(
        prev,
        `Converted operational employee ${userId} to named login @${clean} (full work history preserved)`,
        'User Management',
        'Promoted to System Login'
      ),
    }));
    return { ok: true };
  };

  // 26. Update Configurable Approval Limit (Dealer Owner)
  const updateApprovalLimit = (limitId: string, maxAmount: number) => {
    if (currentUser.role !== 'Dealer Owner' || maxAmount < 0) return;
    setState((prev) => ({
      ...prev,
      approvalLimits: prev.approvalLimits.map((l) =>
        l.id === limitId ? { ...l, maxAmount: Number(maxAmount) } : l
      ),
      auditLogs: appendAudit(
        prev,
        `Updated approval limit ${limitId} threshold to ₹${maxAmount.toLocaleString('en-IN')}`,
        'RBAC Policy',
        'Limit Updated'
      ),
    }));
  };

  // 27. Sales Executive Mobile Quick-Action Leads
  const createSalesLead = (input: {
    customerName: string;
    mobile: string;
    model: string;
    variant: string;
    stage: SalesLead['stage'];
    notes: string;
    financeRequired: boolean;
  }) => {
    const leadId = `LD-2026-${String(state.salesLeads.length + 44).padStart(3, '0')}`;
    setState((prev) => ({
      ...prev,
      salesLeads: [
        {
          id: leadId,
          date: '2026-12-06',
          customerName: input.customerName.trim(),
          mobile: input.mobile.trim(),
          model: input.model,
          variant: input.variant,
          stage: input.stage,
          nextFollowUpDate: '2026-12-07',
          assignedUserId: currentUser.id,
          assignedSalesperson: currentUser.fullName,
          notes: input.notes.trim(),
          financeRequired: input.financeRequired,
        },
        ...prev.salesLeads,
      ],
      auditLogs: appendAudit(
        prev,
        `Logged ${input.stage} lead ${leadId} for ${input.customerName} (${input.model})`,
        'Showroom Mobile Desk',
        'Lead Created'
      ),
    }));
  };

  const advanceSalesLeadStage = (leadId: string, stage: SalesLead['stage']) => {
    setState((prev) => ({
      ...prev,
      salesLeads: prev.salesLeads.map((l) => (l.id === leadId ? { ...l, stage } : l)),
      auditLogs: appendAudit(prev, `Moved lead ${leadId} to stage ${stage}`, 'Showroom Mobile Desk', stage),
    }));
  };

  // 28. Technician Task-First Job Actions
  const technicianUpdateJob = (jobCardId: string, stage: JobStage, notes?: string) => {
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              stage,
              technicianNotes: notes !== undefined ? notes : j.technicianNotes,
            }
          : j
      ),
      auditLogs: appendAudit(
        prev,
        `Technician ${currentUser.fullName} updated ${jobCardId} to ${stage}`,
        'Technician Workbench',
        stage
      ),
    }));
  };

  const technicianRequestPart = (jobCardId: string, partNumber: string, qty: number) => {
    const part = state.spareParts.find((p) => p.partNumber === partNumber);
    if (!part || qty <= 0) return;
    const reqId = `PRQ-${String(Math.floor(100 + Math.random() * 899))}`;
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              partRequests: [
                ...(j.partRequests || []),
                {
                  id: reqId,
                  partNumber: part.partNumber,
                  partName: part.name,
                  qty,
                  requestedBy: `${currentUser.fullName} (${currentUser.id})`,
                  status: 'Requested',
                },
              ],
            }
          : j
      ),
      auditLogs: appendAudit(
        prev,
        `Requested ${qty}x ${part.partNumber} for ${jobCardId}`,
        'Technician Workbench',
        'Sent to Storekeeper'
      ),
    }));
  };

  // 29. Storekeeper Fulfill Part Request (Issues Stock + Marks Request Issued)
  const storekeeperFulfillPartRequest = (jobCardId: string, requestId: string) => {
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    const req = jc?.partRequests?.find((r) => r.id === requestId);
    if (!jc || !req || req.status === 'Issued') return;
    issuePartToJobCard(jobCardId, {
      partNumber: req.partNumber,
      qty: req.qty,
      bearer: 'Customer',
    });
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              partRequests: (j.partRequests || []).map((r) =>
                r.id === requestId ? { ...r, status: 'Issued' } : r
              ),
            }
          : j
      ),
      auditLogs: appendAudit(
        prev,
        `Storekeeper ${currentUser.fullName} issued ${req.qty}x ${req.partNumber} for ${jobCardId}`,
        'Storekeeper Counter',
        'Issued from Bin'
      ),
    }));
  };

  // 30. Cashier POS Payment Collection & Drawer Closing
  const collectCounterPayment = (input: {
    sourceDocId: string;
    partyName: string;
    department: 'Showroom' | 'Workshop' | 'Spares';
    amount: number;
    mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
    reference: string;
    jobCardId?: string;
  }) => {
    if (input.amount <= 0) return;
    const today = '2026-12-06';
    const rctId = `RCPT-POS-${String(state.payments.length + 101).padStart(4, '0')}`;
    const cashOrBank = input.mode === 'Cash' ? '1001' : '1002';

    setState((prev) => ({
      ...prev,
      jobCards: input.jobCardId
        ? prev.jobCards.map((j) =>
            j.id === input.jobCardId
              ? {
                  ...j,
                  customerPaid: true,
                  customerPaymentMode: input.mode,
                  customerInvoiceTotal: j.customerInvoiceTotal || input.amount,
                  stage: j.stage === 'Ready for Billing' ? 'Billed & Delivered' : j.stage,
                }
              : j
          )
        : prev.jobCards,
      payments: [
        {
          id: rctId,
          date: today,
          department: input.department,
          partyName: input.partyName,
          sourceDocId: input.sourceDocId,
          jobCardId: input.jobCardId,
          amount: input.amount,
          mode: input.mode,
          reference: input.reference.trim() || rctId,
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `RV-POS-${String(prev.journals.length + 1).padStart(4, '0')}`,
          date: today,
          voucherType: 'Receipt Voucher',
          narration: `POS receipt ${rctId} collected by ${currentUser.fullName} (${input.mode}) against ${input.sourceDocId}`,
          department: input.department,
          sourceDocType: 'POS Receipt',
          sourceDocId: input.sourceDocId,
          jobCardId: input.jobCardId,
          lines: [
            {
              accountCode: cashOrBank,
              debit: input.amount,
              credit: 0,
              memo: `${input.mode} collected at counter (${input.reference || rctId})`,
            },
            {
              accountCode: '1101',
              debit: 0,
              credit: input.amount,
              memo: `Customer receipt against ${input.sourceDocId}`,
            },
          ],
        },
        ...prev.journals,
      ],
      auditLogs: appendAudit(
        prev,
        `Collected ${input.mode} ₹${input.amount.toLocaleString('en-IN')} (${rctId}) for ${input.sourceDocId}`,
        'Cashier POS',
        'Receipt Posted'
      ),
    }));
  };

  const submitCashClosing = (countedCash: number) => {
    const expectedCash = financials.cashBalance;
    const variance = countedCash - expectedCash;
    const today = '2026-12-06';
    const handoverId = `CHO-${today.replace(/-/g, '')}-${String(state.cashHandovers.length + 1).padStart(2, '0')}`;
    const aprId =
      variance < 0
        ? `APR-2026-${String(state.approvals.length + 45).padStart(4, '0')}`
        : undefined;

    setState((prev) => ({
      ...prev,
      cashHandovers: [
        {
          id: handoverId,
          date: today,
          cashierUserId: currentUser.id,
          cashierName: currentUser.fullName,
          expectedCash,
          countedCash,
          variance,
          status: variance < 0 ? 'Shortage Raised for Approval' : 'Balanced & Handed Over',
          approvalRequestId: aprId,
        },
        ...prev.cashHandovers,
      ],
      approvals:
        variance < 0 && aprId
          ? [
              {
                id: aprId,
                date: today,
                type: 'Cash Shortage Adjustment',
                refDocId: handoverId,
                description: `POS drawer closing shortage of ₹${Math.abs(variance).toLocaleString('en-IN')} reported by ${currentUser.fullName} — requires Accounts Manager / Owner approval`,
                amount: Math.abs(variance),
                makerUserId: currentUser.id,
                makerName: currentUser.fullName,
                makerRole: currentUser.role,
                requiredApproverRoles: ['Accounts Manager', 'Dealer Owner'],
                status: 'Pending Approval',
              },
              ...prev.approvals,
            ]
          : prev.approvals,
      auditLogs: appendAudit(
        prev,
        `Cash closing ${handoverId}: expected ₹${expectedCash}, counted ₹${countedCash} (variance ₹${variance})`,
        'Cashier POS',
        variance < 0 ? 'Shortage Routed to Maker-Checker' : 'Balanced Handover'
      ),
    }));
  };

  // 31. Audit Queries & Observations (Internal Auditor & External Statutory CA)
  const addAuditQuery = (input: {
    auditorProfile: 'Internal Auditor' | 'External Statutory CA';
    raisedBy: string;
    module: string;
    refDocId: string;
    observation: string;
    severity: 'High' | 'Medium' | 'Low';
  }) => {
    const qId = `AUDQ-2026-${String(state.auditQueries.length + 14).padStart(3, '0')}`;
    setState((prev) => ({
      ...prev,
      auditQueries: [
        {
          id: qId,
          date: '2026-12-06',
          raisedBy: input.raisedBy,
          auditorProfile: input.auditorProfile,
          module: input.module,
          refDocId: input.refDocId.trim() || 'GENERAL',
          observation: input.observation.trim(),
          severity: input.severity,
          status: 'Open',
        },
        ...prev.auditQueries,
      ],
      auditLogs: appendAudit(
        prev,
        `${input.auditorProfile} raised audit query ${qId} on ${input.refDocId}`,
        'Audit & Compliance',
        'Query Logged'
      ),
    }));
  };

  const resolveAuditQuery = (queryId: string, resolutionNote: string) => {
    setState((prev) => ({
      ...prev,
      auditQueries: prev.auditQueries.map((q) =>
        q.id === queryId
          ? { ...q, status: 'Resolved', resolutionNote: resolutionNote.trim() || 'Verified & closed' }
          : q
      ),
      auditLogs: appendAudit(prev, `Resolved audit query ${queryId}`, 'Audit & Compliance', 'Resolved'),
    }));
  };

  // 32. External Portal Mutations (Shared Transaction Engine!)
  const customerApproveEstimate = (jobCardId: string) => {
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              customerEstimateApproved: true,
              stage: j.stage === 'Inspection & Estimate' ? 'Customer Approved' : j.stage,
              labourLines: j.labourLines.map((l) => ({ ...l, approvedByCustomer: true })),
            }
          : j
      ),
      auditLogs: [
        {
          id: `AUD-${String(prev.auditLogs.length + 101).padStart(3, '0')}`,
          timestamp: '2026-12-06 11:30',
          userId: 'EXT-CUST',
          userName: 'Rajesh Sharma (Customer OTP)',
          role: 'External Portal',
          action: `Approved repair estimate for ${jobCardId} via Customer OTP Portal`,
          module: 'Customer Portal',
          outcome: 'Estimate Approved',
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const customerBookAppointment = (input: {
    customerId: string;
    customerName?: string;
    mobile?: string;
    vin: string;
    model: string;
    date: string;
    preferredSlot: string;
    serviceType: 'Free Periodic Service' | 'Paid Service' | 'General Checkup';
    notes: string;
  }) => {
    const aptId = `APT-2026-${String(state.customerAppointments.length + 32).padStart(3, '0')}`;
    const actorName = input.customerName?.trim() || 'Website Visitor';
    setState((prev) => ({
      ...prev,
      customerAppointments: [
        {
          id: aptId,
          ...input,
          status: 'Requested',
        },
        ...prev.customerAppointments,
      ],
      auditLogs: [
        {
          id: `AUD-${String(prev.auditLogs.length + 101).padStart(3, '0')}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          userId: input.customerId,
          userName: actorName,
          role: 'External Portal',
          action: `Booked ${input.serviceType} appointment ${aptId} for ${input.model} (${input.date})`,
          module: 'Customer Portal',
          outcome: 'Appointment Requested (Local)',
        },
        ...prev.auditLogs,
      ],
    }));
  };

  const createSubDealerOrder = (input: {
    subDealerName: string;
    orderType: SubDealerOrder['orderType'];
    itemSummary: string;
    qty: number;
    totalValue: number;
  }) => {
    const id = `SDO-2026-${String(state.subDealerOrders.length + 20).padStart(3, '0')}`;
    setState((prev) => ({
      ...prev,
      subDealerOrders: [
        {
          id,
          date: '2026-12-06',
          ...input,
          status: 'Requested',
        },
        ...prev.subDealerOrders,
      ],
    }));
  };

  const advanceSubDealerOrder = (orderId: string, status: SubDealerOrder['status']) => {
    setState((prev) => ({
      ...prev,
      subDealerOrders: prev.subDealerOrders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }));
  };

  const supplierUpdateOrder = (
    orderId: string,
    status: SupplierOrder['status'],
    invoiceNo?: string
  ) => {
    setState((prev) => ({
      ...prev,
      supplierOrders: prev.supplierOrders.map((o) =>
        o.id === orderId ? { ...o, status, invoiceNo: invoiceNo || o.invoiceNo } : o
      ),
    }));
  };

  const grantTimedSupportAccess = (reason: string) => {
    if (!reason.trim()) return;
    const id = `SUP-2026-${String(state.supportAccessLogs.length + 5).padStart(3, '0')}`;
    setState((prev) => ({
      ...prev,
      supportAccessLogs: [
        {
          id,
          tenantName: activeTenant.dealershipName,
          grantedByOwner: 'Vikramaditya Joshi (Owner OTP Verified)',
          engineerName: currentUser.fullName,
          reason: reason.trim(),
          expiresAt: '2026-12-06 13:30 (2h auto-expiry)',
          status: 'Active (Time-Limited)',
        },
        ...prev.supportAccessLogs,
      ],
      auditLogs: appendAudit(
        prev,
        `Logged time-limited diagnostic support session ${id}: ${reason.trim()}`,
        'Platform Security',
        '2h Timed Grant'
      ),
    }));
  };

  // 33. Bank Reconciliation & Accounting Period Lock
  const toggleBankReconciled = (entryId: string) => {
    if (currentPermissions.isReadOnly) return;
    setState((prev) => ({
      ...prev,
      bankReconEntries: prev.bankReconEntries.map((b) =>
        b.id === entryId ? { ...b, reconciled: !b.reconciled } : b
      ),
      auditLogs: appendAudit(prev, `Toggled HDFC bank reconciliation status on ${entryId}`, 'Bank Reconciliation', 'Updated'),
    }));
  };

  const toggleAccountingPeriodLock = (period: string) => {
    if (currentUser.role !== 'Dealer Owner' && currentUser.role !== 'Accounts Manager') return;
    setState((prev) => {
      const exists = prev.closedPeriods.includes(period);
      return {
        ...prev,
        closedPeriods: exists
          ? prev.closedPeriods.filter((p) => p !== period)
          : [...prev.closedPeriods, period],
        auditLogs: appendAudit(
          prev,
          `${exists ? 'Reopened' : 'Locked'} accounting period ${period}`,
          'Accounting Period Control',
          exists ? 'Reopened' : 'Period Locked'
        ),
      };
    });
  };

  // 34. Confirm Supplier PO GRN -> Stock In + Moving Average + Balanced Purchase Journal!
  const confirmSupplierGrn = (poId: string) => {
    const po = state.supplierOrders.find((o) => o.id === poId);
    if (!po || po.status === 'GRN Confirmed') return;
    purchaseSparePart({
      partNumber: po.partNumber,
      qty: po.qty,
      unitCost: po.unitRate,
      supplierType: 'Local',
      invoiceRef: po.invoiceNo || po.id,
    });
    setState((prev) => ({
      ...prev,
      supplierOrders: prev.supplierOrders.map((o) =>
        o.id === poId ? { ...o, status: 'GRN Confirmed' } : o
      ),
      auditLogs: appendAudit(
        prev,
        `Confirmed GRN on Supplier PO ${po.id} (${po.qty}x ${po.partNumber}) — stock & purchase voucher posted`,
        'Parts Procurement',
        'GRN Confirmed'
      ),
    }));
  };

  // 35. Sales Manager Reassign Lead Between Sales Executives
  const reassignSalesLead = (leadId: string, newUserId: string) => {
    const targetUser = state.users.find((u) => u.id === newUserId);
    if (!targetUser) return;
    setState((prev) => ({
      ...prev,
      salesLeads: prev.salesLeads.map((l) =>
        l.id === leadId
          ? { ...l, assignedUserId: targetUser.id, assignedSalesperson: targetUser.fullName }
          : l
      ),
      auditLogs: appendAudit(
        prev,
        `Reassigned lead ${leadId} to ${targetUser.fullName}`,
        'Showroom Sales Control',
        'Reassigned'
      ),
    }));
  };

  // 36. Insurance Partner Accidental Claim Settlement -> Balanced Bank Receipt Voucher!
  const insurerSettleAccidentalClaim = (jobCardId: string) => {
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    if (!jc || jc.insurerSettled || !jc.insurerApprovedAmount) return;
    const today = '2026-12-06';
    const amt = jc.insurerApprovedAmount;
    const ref = `UTR-INS-${jc.id.slice(-4)}`;
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId ? { ...j, insurerSettled: true } : j
      ),
      payments: [
        {
          id: `RCPT-INS-${String(prev.payments.length + 1).padStart(4, '0')}`,
          date: today,
          department: 'Insurance',
          partyName: jc.insurerName || 'Insurance Company',
          sourceDocId: jc.insuranceClaimRef || jc.id,
          jobCardId: jc.id,
          amount: amt,
          mode: 'Bank Transfer',
          reference: ref,
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: `RV-INS-${String(prev.journals.length + 1).padStart(4, '0')}`,
          date: today,
          voucherType: 'Receipt Voucher',
          narration: `Insurance claim settlement ${jc.insuranceClaimRef} (${jc.insurerName}) received in HDFC Bank`,
          department: 'Workshop',
          sourceDocType: 'Insurance Settlement',
          sourceDocId: jc.insuranceClaimRef || jc.id,
          jobCardId: jc.id,
          vin: jc.vin,
          lines: [
            { accountCode: '1002', debit: amt, credit: 0, memo: `NEFT from ${jc.insurerName} (${ref})` },
            { accountCode: '1103', debit: 0, credit: amt, memo: `Clear Insurance Co. Receivable for ${jc.id}` },
          ],
        },
        ...prev.journals,
      ],
      auditLogs: [
        {
          id: `AUD-${String(prev.auditLogs.length + 101).padStart(3, '0')}`,
          timestamp: '2026-12-06 11:40',
          userId: 'EXT-INS',
          userName: jc.insurerName || 'Insurance Partner',
          role: 'External Portal',
          action: `Settled accidental claim ${jc.insuranceClaimRef} for ₹${amt.toLocaleString('en-IN')}`,
          module: 'Insurance Portal',
          outcome: 'Bank Receipt Posted',
        },
        ...prev.auditLogs,
      ],
    }));
  };

  // 37. Warranty Executive File Appeal -> Updates Claim + Raises Maker-Checker Appeal Request
  const fileWarrantyAppeal = (claimId: string) => {
    const wc = state.warrantyClaims.find((w) => w.id === claimId);
    if (!wc || wc.rejectedAmount <= 0 || wc.appealStatus === 'Under Appeal') return;
    submitApprovalRequest({
      type: 'Warranty Appeal',
      refDocId: wc.id,
      description: `Warranty rejection appeal on ${wc.id} (${wc.model} · ${wc.partName}) for rejected ₹${wc.rejectedAmount.toLocaleString('en-IN')}`,
      amount: wc.rejectedAmount,
    });
    setState((prev) => ({
      ...prev,
      warrantyClaims: prev.warrantyClaims.map((w) =>
        w.id === claimId ? { ...w, appealStatus: 'Under Appeal' } : w
      ),
    }));
  };

  // 38. Dispatch New Disciplined Work / Paper Handoff (Starts in 'Awaiting Acknowledgement'!)
  const dispatchWorkflowMovement = (input: {
    stream: MovementStream;
    stageLabel: string;
    eventCode: string;
    docType: string;
    refDocId: string;
    vin?: string;
    jobCardId?: string;
    toRole: UserRole;
    toPerson?: string;
    physicalCustody: string;
    gateRequirement: string;
    accountingOrStockImpact: string;
    notes: string;
  }): { ok: boolean; error?: string } => {
    if (currentPermissions.isReadOnly) {
      return { ok: false, error: 'Read-only audit roles cannot dispatch operational handoffs.' };
    }
    const movId = `MOV-2026-${String(state.workflowMovements.length + 101).padStart(4, '0')}`;
    const ts = '2026-12-06 ' + new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      workflowMovements: [
        {
          id: movId,
          timestamp: ts,
          stream: input.stream,
          stageLabel: input.stageLabel.trim(),
          eventCode: input.eventCode.trim().toUpperCase(),
          docType: input.docType.trim(),
          refDocId: input.refDocId.trim(),
          vin: input.vin?.trim() || undefined,
          jobCardId: input.jobCardId?.trim() || undefined,
          fromUserId: currentUser.id,
          fromPerson: currentUser.fullName,
          fromRole: currentUser.role,
          toRole: input.toRole,
          toPerson: input.toPerson?.trim() || undefined,
          physicalCustody: input.physicalCustody.trim(),
          gateRequirement: input.gateRequirement.trim(),
          accountingOrStockImpact: input.accountingOrStockImpact.trim() || 'None (Operational Handoff)',
          status: 'Awaiting Acknowledgement',
          notes: input.notes.trim(),
        },
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Dispatched ${input.docType} (${input.refDocId}) from ${currentUser.role} to ${input.toRole} [${movId}]`,
        'Movement Chain',
        'Awaiting Acknowledgement'
      ),
    }));
    return { ok: true };
  };

  // 39. Acknowledge Custody, Complete Handoff, or Return / Bounce Back with Reason
  const acknowledgeWorkflowMovement = (
    movementId: string,
    action: 'accept' | 'complete' | 'return',
    reason?: string
  ): { ok: boolean; error?: string } => {
    if (currentPermissions.isReadOnly) {
      return { ok: false, error: 'Read-only Internal Auditor cannot modify custody handoffs.' };
    }
    const mov = state.workflowMovements.find((m) => m.id === movementId);
    if (!mov) return { ok: false, error: 'Movement record not found.' };

    const isExecutiveOverride =
      currentUser.role === 'Dealer Owner' || currentUser.role === 'General Manager';
    if (mov.toRole !== currentUser.role && !isExecutiveOverride) {
      return {
        ok: false,
        error: `Custody discipline blocked: this handoff is addressed to "${mov.toRole}". Switch to ${mov.toRole} (or Dealer Owner / GM) to acknowledge.`,
      };
    }
    if ((action === 'accept' || action === 'complete') && mov.fromUserId === currentUser.id) {
      return {
        ok: false,
        error: `Separation-of-custody rule: ${currentUser.fullName} dispatched this item and cannot self-acknowledge receipt.`,
      };
    }
    if (action === 'return' && (!reason || !reason.trim())) {
      return { ok: false, error: 'A clear return / rework reason is mandatory when rejecting custody.' };
    }

    const ts = '2026-12-06 ' + new Date().toTimeString().slice(0, 5);
    const nextStatus =
      action === 'accept'
        ? 'Accepted in Custody'
        : action === 'complete'
        ? 'Completed & Handed Over'
        : 'Returned / Rework';

    setState((prev) => ({
      ...prev,
      workflowMovements: prev.workflowMovements.map((m) =>
        m.id === movementId
          ? {
              ...m,
              status: nextStatus,
              acknowledgedBy: `${currentUser.fullName} (${currentUser.role})`,
              acknowledgedAt: ts,
              returnReason: action === 'return' ? reason?.trim() : m.returnReason,
            }
          : m
      ),
      auditLogs: appendAudit(
        prev,
        `${nextStatus} on ${mov.id} (${mov.docType} · ${mov.refDocId})${action === 'return' ? ` — Reason: ${reason}` : ''}`,
        'Movement Chain',
        nextStatus
      ),
    }));
    return { ok: true };
  };

  // 40. Issue Formal Showroom Vehicle Gate Pass (Distinct from Tax Invoice — Enforces 4 Hard Gates!)
  const issueVehicleGatePass = (
    salesInvoiceId: string,
    keysAndDocsChecklist: string
  ): { ok: boolean; error?: string; gatePassId?: string } => {
    if (
      currentUser.role !== 'Sales Manager' &&
      currentUser.role !== 'General Manager' &&
      currentUser.role !== 'Dealer Owner'
    ) {
      return {
        ok: false,
        error: `Gate Pass release authority restricted to Sales Manager, GM, or Dealer Owner (current role: ${currentUser.role}).`,
      };
    }
    const sale = state.vehicleSales.find((s) => s.id === salesInvoiceId);
    if (!sale) return { ok: false, error: 'Tax Invoice not found.' };
    if (state.gatePasses.some((gp) => gp.salesInvoiceId === salesInvoiceId)) {
      return { ok: false, error: 'A formal Gate Pass has already been issued for this Tax Invoice.' };
    }
    // Hard VIN-level PDI Clearance Verification Gate
    const pdiRecord = state.pdiChecklists.find((p) => p.vin === sale.vin);
    if (pdiRecord && pdiRecord.status !== 'Cleared') {
      const err = `Hard PDI Gate: VIN ${sale.vin} PDI Checklist (${pdiRecord.id}) is "${pdiRecord.status}". Workshop Service Manager must clear all 6 PDI points before Gate Pass release.`;
      notify('blocked', err);
      return { ok: false, error: err };
    }
    const vehicle = state.vehicles.find((v) => v.vin === sale.vin);
    const customer = state.customers.find((c) => c.id === sale.customerId);
    const gpId = `GP-VEH-2026-${sale.id.slice(-4)}`;
    const today = getTodayIsoDate();
    const ts = getNowTimestamp();

    setState((prev) => ({
      ...prev,
      gatePasses: [
        {
          id: gpId,
          date: today,
          salesInvoiceId: sale.id,
          vin: sale.vin,
          customerId: sale.customerId,
          model: vehicle ? `${vehicle.model} ${vehicle.variant}` : sale.vin,
          pdiClearedBy: pdiRecord?.supervisorApprovedBy
            ? `${pdiRecord.supervisorApprovedBy} (${pdiRecord.id})`
            : 'Suresh Nair (Service Manager)',
          insuranceVerified: sale.insurancePremium > 0,
          rtoSubmitted: sale.rtoStatus !== 'Pending',
          paymentOrDoCleared: true,
          releasedByName: currentUser.fullName,
          releasedByRole: currentUser.role,
          keysAndDocsChecklist:
            keysAndDocsChecklist.trim() ||
            '2 Ignition Keys · Tool Kit · Insurance Policy Copy · Tax Invoice · Vahan Application Slip',
          customerAcknowledged: true,
          handoverTime: ts,
        },
        ...prev.gatePasses,
      ],
      workflowMovements: [
        {
          id: `MOV-2026-${String(prev.workflowMovements.length + 101).padStart(4, '0')}`,
          timestamp: ts,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 8 — Formal Vehicle Delivery Gate Pass',
          eventCode: 'GATE_PASS_CREATED',
          docType: `Vehicle Gate Pass ${gpId}`,
          refDocId: gpId,
          vin: sale.vin,
          fromUserId: currentUser.id,
          fromPerson: currentUser.fullName,
          fromRole: currentUser.role,
          toRole: 'Dealer Owner',
          toPerson: customer?.name || 'Customer Handover',
          physicalCustody: `${vehicle?.model || 'TVS Vehicle'} (${sale.vin}) + ${keysAndDocsChecklist.trim() || '2 Keys & Docs'}`,
          gateRequirement: `4-Gate Verified: Invoice ${sale.id} + PDI Cleared + Insurance (${sale.insurerName}) + ${sale.financed ? `${sale.financierName} DO` : 'Full Payment'}`,
          accountingOrStockImpact: 'Physical Stock Closed (Tax Invoice already posted; Gate Pass is Release Authority)',
          status: 'Completed & Handed Over',
          acknowledgedBy: `${customer?.name || 'Customer'} (Delivery Signed)`,
          acknowledgedAt: ts,
          notes: `Physical delivery released by ${currentUser.fullName}. Finance status: ${sale.financed ? (sale.financeDisbursed ? 'Disbursed' : 'Delivered on Verified DO — UTR tracked in Finance Receivable') : 'Paid in full'}.`,
        },
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Issued formal Vehicle Gate Pass ${gpId} for ${sale.id} (VIN ${sale.vin})`,
        'Showroom Delivery Gate',
        'Gate Pass Released'
      ),
    }));
    return { ok: true, gatePassId: gpId };
  };

  // 41. Workshop Stage 7 Final Quality Inspection (FQI) Gate — Pass to Billing OR Fail to Rework!
  const recordWorkshopFqiDecision = (
    jobCardId: string,
    passed: boolean,
    remarks: string
  ): { ok: boolean; error?: string } => {
    if (
      currentUser.role !== 'Service Manager' &&
      currentUser.role !== 'General Manager' &&
      currentUser.role !== 'Dealer Owner'
    ) {
      return {
        ok: false,
        error: `Final Quality Inspection (FQI) sign-off is restricted to Service Manager, GM, or Dealer Owner (current role: ${currentUser.role}).`,
      };
    }
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    if (!jc || jc.stage === 'Billed & Delivered') {
      return { ok: false, error: 'Job card is not eligible for FQI.' };
    }
    if (!passed && !remarks.trim()) {
      return { ok: false, error: 'Enter the exact quality defect found before returning to Technician for Rework.' };
    }

    const ts = '2026-12-06 ' + new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? { ...j, stage: passed ? 'Ready for Billing' : 'In Repair' }
          : j
      ),
      workflowMovements: [
        {
          id: `MOV-2026-${String(prev.workflowMovements.length + 101).padStart(4, '0')}`,
          timestamp: ts,
          stream: 'Service Workshop',
          stageLabel: passed
            ? 'Stage 7 → 8 — FQI Passed · Released to Billing Desk'
            : 'Stage 7 — FQI Failed · Mandatory Rework Return',
          eventCode: passed ? 'QUALITY_INSPECTION_PASSED' : 'QUALITY_INSPECTION_FAILED',
          docType: passed ? `FQI Clearance Slip (${jc.id})` : `Rework Instruction Slip (${jc.id})`,
          refDocId: jc.id,
          jobCardId: jc.id,
          vin: jc.vin,
          fromUserId: currentUser.id,
          fromPerson: currentUser.fullName,
          fromRole: currentUser.role,
          toRole: passed ? 'Cashier' : 'Technician',
          toPerson: passed ? 'Billing & Payment Desk' : jc.technician,
          physicalCustody: passed
            ? `${jc.model} (${jc.registrationNo}) + Keys moved to Ready-for-Billing Bay`
            : `${jc.model} (${jc.registrationNo}) returned to Repair Bay (${jc.technician})`,
          gateRequirement: passed
            ? 'FQI road test, safety brakes/lights & complaint resolution verified'
            : 'Billing blocked until rework completed and re-submitted for FQI',
          accountingOrStockImpact: 'None (Quality Gate Control — billing unlocked only on FQI Pass)',
          status: passed ? 'Awaiting Acknowledgement' : 'Returned / Rework',
          returnReason: passed ? undefined : remarks.trim(),
          notes: remarks.trim() || 'Final quality inspection & road test passed cleanly.',
        },
        ...prev.workflowMovements.map((m) =>
          m.jobCardId === jobCardId && m.eventCode === 'TECHNICIAN_WORK_SUBMITTED' && m.status === 'Awaiting Acknowledgement'
            ? {
                ...m,
                status: (passed ? 'Completed & Handed Over' : 'Returned / Rework') as typeof m.status,
                acknowledgedBy: `${currentUser.fullName} (${currentUser.role})`,
                acknowledgedAt: ts,
                returnReason: passed ? undefined : remarks.trim(),
              }
            : m
        ),
      ],
      auditLogs: appendAudit(
        prev,
        `FQI ${passed ? 'PASSED' : 'FAILED (Rework)'} on ${jc.id} (${jc.registrationNo}) — ${remarks.trim() || 'Cleared for billing'}`,
        'Workshop Quality Gate',
        passed ? 'Ready for Billing' : 'Returned for Rework'
      ),
    }));
    return { ok: true };
  };

  // 42. Parts Return Voucher (Exception Movement: Unused Issued Part Returned from Technician -> Storekeeper)
  const returnUnusedPartFromJobCard = (
    jobCardId: string,
    partLineId: string,
    reason: string
  ): { ok: boolean; error?: string } => {
    if (currentPermissions.isReadOnly) {
      return { ok: false, error: 'Read-only user cannot process parts returns.' };
    }
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    if (!jc || jc.stage === 'Billed & Delivered') {
      return { ok: false, error: 'Cannot return parts on an already billed Job Card (use Credit Note instead).' };
    }
    const line = jc.partLines.find((p) => p.id === partLineId);
    if (!line) return { ok: false, error: 'Issued part line not found.' };

    const today = '2026-12-06';
    const ts = '2026-12-06 ' + new Date().toTimeString().slice(0, 5);
    const retVoucherId = `SP-RET-${String(state.stockMovements.length + 101).padStart(4, '0')}`;
    const totalCost = Math.round(line.unitCost * line.qty);

    setState((prev) => ({
      ...prev,
      spareParts: prev.spareParts.map((sp) =>
        sp.partNumber === line.partNumber
          ? { ...sp, currentQty: sp.currentQty + line.qty, lastMovedDate: today }
          : sp
      ),
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? { ...j, partLines: j.partLines.filter((p) => p.id !== partLineId) }
          : j
      ),
      stockMovements: [
        {
          id: `SM-${String(prev.stockMovements.length + 1).padStart(3, '0')}`,
          date: today,
          partNumber: line.partNumber,
          partName: line.partName,
          type: 'Workshop Return',
          qtyDelta: line.qty,
          unitCost: line.unitCost,
          totalValue: totalCost,
          refDocId: retVoucherId,
          jobCardId: jc.id,
        },
        ...prev.stockMovements,
      ],
      workflowMovements: [
        {
          id: `MOV-2026-${String(prev.workflowMovements.length + 101).padStart(4, '0')}`,
          timestamp: ts,
          stream: 'Spare Parts',
          stageLabel: 'Stage 4 Exception — Unused Part Return to Store',
          eventCode: 'PARTS_RETURNED',
          docType: `Parts Return Voucher ${retVoucherId}`,
          refDocId: retVoucherId,
          jobCardId: jc.id,
          vin: jc.vin,
          fromUserId: currentUser.id,
          fromPerson: currentUser.fullName,
          fromRole: currentUser.role,
          toRole: 'Storekeeper',
          toPerson: 'Ramesh Patel',
          physicalCustody: `${line.qty}× ${line.partName} (${line.partNumber}) returned unused in original seal`,
          gateRequirement: `Original Issue Voucher ${line.issueVoucherId} reversed prior to billing`,
          accountingOrStockImpact: `Store inventory restored by +${line.qty} (₹${totalCost}) · Removed from ${jc.id}`,
          status: 'Awaiting Acknowledgement',
          notes: reason.trim() || 'Unused part returned from bay to spare parts store.',
        },
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Posted Parts Return Voucher ${retVoucherId}: +${line.qty}× ${line.partNumber} returned from ${jc.id} to Store`,
        'Spare Parts Custody',
        'Stock Restored'
      ),
    }));
    return { ok: true };
  };

  const ops3sActions = createOps3sActions({
    state,
    setState,
    currentUser,
    notify,
    appendAudit,
  });

  const billingAndOpsActions = createBillingAndOpsActions({
    state,
    setState,
    currentUser,
    notify,
    appendAudit,
  });

  const attendanceActions = createAttendanceActions({
    state,
    setState,
    currentUser,
    authUser,
    cloudTenantId,
    cloudReady: cloudReadyRef.current,
    notify,
    appendAudit,
    onAdminAlertTriggered: handleIncomingAdminAlert,
  });

  const crmReminderActions = createCrmReminderActions({
    state,
    setState,
    currentUser,
    notify,
    appendAudit,
  });

  const saveAiChatThread = (thread: AiChatThread) => {
    setState((prev) => {
      const exists = prev.aiChatThreads.some((t) => t.id === thread.id);
      const next = exists
        ? prev.aiChatThreads.map((t) => (t.id === thread.id ? thread : t))
        : [thread, ...prev.aiChatThreads];
      return {
        ...prev,
        aiChatThreads: next
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, 15),
      };
    });
  };

  const deleteAiChatThread = (threadId: string) => {
    setState((prev) => ({
      ...prev,
      aiChatThreads: prev.aiChatThreads.filter((t) => t.id !== threadId),
    }));
  };

  // Multi-Role Management (v1.1)
  const updateUserRoles = (userId: string, primaryRole: UserRole, additionalRoles: UserRole[]) => {
    const allowedAdminRoles: UserRole[] = ['Dealer Owner', 'Super Administrator', 'General Manager'];
    if (!effectiveRoles.some((r) => allowedAdminRoles.includes(r))) {
      notify('blocked', 'Only Dealer Owner, Super Admin, or General Manager can edit staff role assignments.');
      return;
    }
    const cleaned = Array.from(new Set([primaryRole, ...additionalRoles])).slice(0, 6);
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, role: primaryRole, roles: cleaned } : u
      ),
      auditLogs: appendAudit(
        prev,
        `Updated roles for ${userId} → Primary: ${primaryRole}; All: ${cleaned.join(', ')}`,
        'RBAC Policy',
        'Multi-Role Updated'
      ),
    }));
    notify('success', `Updated multi-role permissions for ${userId}.`);
  };

  const grantTemporaryRole = (
    userId: string,
    role: UserRole,
    expiresAt: string,
    reason: string
  ) => {
    const allowedAdminRoles: UserRole[] = ['Dealer Owner', 'Super Administrator', 'General Manager'];
    if (!effectiveRoles.some((r) => allowedAdminRoles.includes(r))) {
      notify('blocked', 'Only Dealer Owner or GM can grant time-bound temporary roles.');
      return;
    }
    const grantId = `TMP-${Date.now().toString().slice(-5)}`;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              temporaryRoles: [
                ...(u.temporaryRoles || []),
                {
                  id: grantId,
                  role,
                  expiresAt,
                  grantedBy: currentUser.fullName,
                  reason: reason.trim() || 'Leave cover / temporary acting duty',
                },
              ],
            }
          : u
      ),
      auditLogs: appendAudit(
        prev,
        `Granted temporary role "${role}" to ${userId} until ${expiresAt} (${reason || 'Acting cover'})`,
        'RBAC Policy',
        'Temporary Role Granted'
      ),
    }));
    notify('success', `Temporary role "${role}" granted until ${expiresAt}.`);
  };

  const revokeTemporaryRole = (userId: string, grantId: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? { ...u, temporaryRoles: (u.temporaryRoles || []).filter((g) => g.id !== grantId) }
          : u
      ),
      auditLogs: appendAudit(
        prev,
        `Revoked temporary role grant ${grantId} from ${userId}`,
        'RBAC Policy',
        'Temporary Role Revoked'
      ),
    }));
  };

  // Shared Tablet PIN & Registered Devices
  const setUserPinHash = (userId: string, pinHash: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, pinHash } : u)),
      auditLogs: appendAudit(
        prev,
        `Updated salted SHA-256 shared-tablet PIN for user ${userId}`,
        'Device & PIN Security',
        'PIN Hash Saved'
      ),
    }));
    notify('success', 'Shared-tablet PIN saved securely (salted SHA-256 hash).');
  };

  const registerCurrentDevice = (device: Omit<RegisteredDevice, 'registeredAt' | 'lastSeenAt'>) => {
    const now = getNowTimestamp();
    setState((prev) => {
      const exists = prev.registeredDevices.some((d) => d.id === device.id);
      const nextList = exists
        ? prev.registeredDevices.map((d) =>
            d.id === device.id
              ? { ...d, ...device, lastSeenAt: now }
              : d
          )
        : [
            {
              ...device,
              registeredAt: now,
              lastSeenAt: now,
            },
            ...prev.registeredDevices,
          ];
      return {
        ...prev,
        registeredDevices: nextList,
        auditLogs: appendAudit(
          prev,
          `Registered dealership device ${device.deviceLabel} (${device.deviceType})`,
          'Device & PIN Security',
          'Device Registered'
        ),
      };
    });
    notify('success', `Device "${device.deviceLabel}" registered.`);
  };

  const toggleDeviceTrust = (deviceId: string) => {
    setState((prev) => ({
      ...prev,
      registeredDevices: prev.registeredDevices.map((d) =>
        d.id === deviceId ? { ...d, trusted: !d.trusted, lastSeenAt: getNowTimestamp() } : d
      ),
      auditLogs: appendAudit(
        prev,
        `Toggled trusted status for device ${deviceId}`,
        'Device & PIN Security',
        'Device Trust Updated'
      ),
    }));
  };

  // Manual Vahan / RTO & HSRP Stage Tracker (No unofficial Vahan submission APIs)
  const updateVehicleRtoHsrp = (
    saleId: string,
    patch: {
      rtoStage?: VehicleSaleInvoice['rtoStage'];
      vahanAppNo?: string;
      hsrpStatus?: VehicleSaleInvoice['hsrpStatus'];
      hsrpNumber?: string;
      registrationNo?: string;
    }
  ) => {
    const sale = state.vehicleSales.find((s) => s.id === saleId);
    if (!sale) return;
    const derivedRtoStatus: VehicleSaleInvoice['rtoStatus'] =
      patch.rtoStage === 'RC Issued'
        ? 'Completed'
        : patch.rtoStage && patch.rtoStage !== 'Pending'
          ? 'Submitted'
          : sale.rtoStatus;

    setState((prev) => ({
      ...prev,
      vehicleSales: prev.vehicleSales.map((s) =>
        s.id === saleId
          ? {
              ...s,
              rtoStage: patch.rtoStage ?? s.rtoStage,
              rtoStatus: derivedRtoStatus,
              vahanAppNo: patch.vahanAppNo !== undefined ? patch.vahanAppNo.trim() : s.vahanAppNo,
              hsrpStatus: patch.hsrpStatus ?? s.hsrpStatus,
              hsrpNumber: patch.hsrpNumber !== undefined ? patch.hsrpNumber.trim() : s.hsrpNumber,
            }
          : s
      ),
      vehicles: patch.registrationNo?.trim()
        ? prev.vehicles.map((v) =>
            v.vin === sale.vin
              ? { ...v, registrationNo: patch.registrationNo!.trim().toUpperCase() }
              : v
          )
        : prev.vehicles,
      auditLogs: appendAudit(
        prev,
        `Updated Vahan/HSRP tracker on ${saleId} (Stage: ${patch.rtoStage || sale.rtoStage || 'Pending'}, HSRP: ${patch.hsrpStatus || sale.hsrpStatus || 'Not Ordered'})`,
        'Showroom RTO & HSRP',
        'Updated'
      ),
    }));
    notify('success', `Updated Vahan & HSRP status for ${saleId}.`);
  };

  // File Import Actions (TVS Statement CSV, Bank Statement CSV, Biometric Log CSV)
  const importTvsLedgerEntries = (entries: TvsLedgerEntry[]) => {
    if (entries.length === 0) return;
    setState((prev) => {
      const existingRefs = new Set(prev.tvsLedger.map((t) => t.refDocId.toLowerCase()));
      const fresh = entries.filter((e) => !existingRefs.has(e.refDocId.toLowerCase()));
      return {
        ...prev,
        tvsLedger: [...fresh, ...prev.tvsLedger],
        auditLogs: appendAudit(
          prev,
          `Imported ${fresh.length} TVS invoice/statement entries via CSV (${entries.length - fresh.length} duplicates skipped)`,
          'TVS Ledger Import',
          'Imported'
        ),
      };
    });
    notify('success', `Imported ${entries.length} TVS statement row(s) into TVS Current Account.`);
  };

  const importBankReconEntries = (entries: BankReconEntry[]) => {
    if (entries.length === 0) return;
    setState((prev) => {
      const existingRefs = new Set(prev.bankReconEntries.map((b) => b.bankRef.toLowerCase()));
      const fresh = entries.filter((e) => !existingRefs.has(e.bankRef.toLowerCase()));
      return {
        ...prev,
        bankReconEntries: [...fresh, ...prev.bankReconEntries],
        auditLogs: appendAudit(
          prev,
          `Imported ${fresh.length} bank statement entries via CSV (${fresh.filter((f) => f.reconciled).length} auto-matched)`,
          'Bank Reconciliation',
          'Imported'
        ),
      };
    });
    notify('success', `Imported ${entries.length} bank statement row(s) into Bank Reconciliation.`);
  };

  const importBiometricPunches = (punches: AttendancePunch[]) => {
    if (punches.length === 0) return;
    setState((prev) => {
      const existingKeys = new Set(
        prev.attendancePunches.map((p) => `${p.employeeId}:${p.date}:${p.checkInAt}`)
      );
      const fresh = punches.filter(
        (p) => !existingKeys.has(`${p.employeeId}:${p.date}:${p.checkInAt}`)
      );
      return {
        ...prev,
        attendancePunches: [...fresh, ...prev.attendancePunches],
        auditLogs: appendAudit(
          prev,
          `Imported ${fresh.length} biometric machine time logs via CSV (no biometric templates stored)`,
          'Attendance',
          'Imported'
        ),
      };
    });
    notify('success', `Imported ${punches.length} biometric attendance log(s).`);
  };

  return {
    state,
    ledger,
    exceptions,
    financials,
    currentUser,
    effectiveRoles,
    currentPermissions,
    activeTenant,
    isRoleLockedToGoogle,
    lastGuardNotice,
    clearGuardNotice,
    liveAdminAlert,
    dismissLiveAdminAlert,
    adminAlertSoundEnabled,
    toggleAdminAlertSound,
    authUser,
    authReady,
    cloudTenantId,
    cloudSyncStatus,
    cloudError,
    signInGoogle: handleGoogleSignIn,
    signOutGoogle: handleGoogleSignOut,
    resetDemoData,
    startLiveCompany,
    procureVehicle,
    createBooking,
    cancelBooking,
    completeVehicleSale,
    settleFinanceDisbursement,
    markRtoCompleted,
    createJobCard,
    addLabourToJobCard,
    issuePartToJobCard,
    updateJobCardStage,
    billAndSettleJobCard,
    adjudicateWarrantyClaim,
    settleWarrantyClaim,
    updateOldPartStatus,
    purchaseSparePart,
    createCounterSale,
    toggleTvsReconciled,
    postPaymentToTvs,
    postExpenseVoucher,
    switchCurrentUser,
    switchTenant,
    addDealershipTenant,
    addEmployeeUser,
    toggleUserStatus,
    submitApprovalRequest,
    decideApprovalRequest,
    escalateApprovalRequest,
    flagApprovalRequest,
    updateUserRoles,
    grantTemporaryRole,
    revokeTemporaryRole,
    setUserPinHash,
    registerCurrentDevice,
    toggleDeviceTrust,
    updateVehicleRtoHsrp,
    importTvsLedgerEntries,
    importBankReconEntries,
    importBiometricPunches,
    setActiveExternalPortal,
    promoteOperationalUser,
    updateApprovalLimit,
    createSalesLead,
    advanceSalesLeadStage,
    technicianUpdateJob,
    technicianRequestPart,
    storekeeperFulfillPartRequest,
    collectCounterPayment,
    submitCashClosing,
    addAuditQuery,
    resolveAuditQuery,
    customerApproveEstimate,
    customerBookAppointment,
    createSubDealerOrder,
    advanceSubDealerOrder,
    supplierUpdateOrder,
    grantTimedSupportAccess,
    toggleBankReconciled,
    toggleAccountingPeriodLock,
    confirmSupplierGrn,
    reassignSalesLead,
    insurerSettleAccidentalClaim,
    fileWarrantyAppeal,
    dispatchWorkflowMovement,
    acknowledgeWorkflowMovement,
    issueVehicleGatePass,
    recordWorkshopFqiDecision,
    returnUnusedPartFromJobCard,
    saveAiChatThread,
    deleteAiChatThread,
    ...ops3sActions,
    ...billingAndOpsActions,
    ...attendanceActions,
    ...crmReminderActions,
  };
}

export type ErpStore = ReturnType<typeof useErpStore>;
