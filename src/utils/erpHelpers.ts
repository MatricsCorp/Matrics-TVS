import { computeEffectivePermissions, getEffectiveUserRoles, ROLE_PERMISSION_MATRIX } from '../data/rbacData';
import {
  ApprovalLimitRule,
  ApprovalRequest,
  ErpState,
  MovementStream,
  UserRecord,
  UserRole,
  WorkflowMovement,
} from '../types/erp';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Returns live local ISO date YYYY-MM-DD. */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns live local display date e.g. 06 Dec 2026. */
export function formatDisplayDate(isoDate?: string): string {
  const src = isoDate || getTodayIsoDate();
  const [y, m, d] = src.split('-').map(Number);
  if (!y || !m || !d) return src;
  return `${String(d).padStart(2, '0')} ${MONTH_NAMES[m - 1] || 'Jan'} ${y}`;
}

/** Returns live local timestamp YYYY-MM-DD HH:mm. */
export function getNowTimestamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${getTodayIsoDate()} ${hh}:${mm}`;
}

/** Returns Indian Financial Year label e.g. FY 2026-27. */
export function getIndianFyLabel(isoDate?: string): string {
  const src = isoDate || getTodayIsoDate();
  const [y, m] = src.split('-').map(Number);
  if (!y || !m) return 'FY 2026–27';
  const startYear = m >= 4 ? y : y - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `FY ${startYear}–${endShort}`;
}

/** Checks whether an ISO date (YYYY-MM-DD) falls inside any locked accounting period. */
export function findLockedPeriodForDate(isoDate: string, closedPeriods: string[]): string | null {
  if (!isoDate || closedPeriods.length === 0) return null;
  const [yStr, mStr] = isoDate.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return null;
  const ymKey = `${yStr}-${mStr}`;
  const labelKey = `${MONTH_NAMES[m - 1]} ${y}`;
  for (const period of closedPeriods) {
    const trimmed = period.trim();
    if (trimmed === ymKey || trimmed.toLowerCase() === labelKey.toLowerCase()) {
      return period;
    }
  }
  return null;
}

export interface GuardResult {
  ok: boolean;
  reason?: string;
}

/**
 * Centralized store-level governance guard enforcing:
 * 1. Active status & multi-role / temporary acting role union
 * 2. Read-Only role block (Internal Auditor)
 * 3. Platform Super Administrator financial isolation
 * 4. Explicit role allowlist across all active roles held by user
 * 5. Locked accounting period check when posting financial vouchers
 */
export function evaluateStoreGuard(options: {
  user: UserRecord;
  allowedRoles?: UserRole[];
  requiresFinancialWrite?: boolean;
  postingDate?: string;
  closedPeriods?: string[];
  actionLabel: string;
}): GuardResult {
  const { user, allowedRoles, requiresFinancialWrite, postingDate, closedPeriods, actionLabel } = options;
  const effectiveRoles = getEffectiveUserRoles(user);
  const perms = computeEffectivePermissions(user);

  if (user.status !== 'Active') {
    return { ok: false, reason: `Blocked: User account ${user.fullName} is suspended.` };
  }
  if (perms.isReadOnly) {
    return {
      ok: false,
      reason: `Blocked (${user.role}): Read-only audit role cannot execute "${actionLabel}".`,
    };
  }
  if (perms.financialDataIsolated && requiresFinancialWrite) {
    return {
      ok: false,
      reason: `Blocked (${user.role}): Platform administrators are isolated from dealership financial transactions.`,
    };
  }
  if (allowedRoles && allowedRoles.length > 0 && !effectiveRoles.some((r) => allowedRoles.includes(r))) {
    return {
      ok: false,
      reason: `Blocked (${effectiveRoles.join(' + ')}): "${actionLabel}" requires ${allowedRoles.slice(0, 3).join(', ')}${allowedRoles.length > 3 ? ' or authorized manager' : ''}.`,
    };
  }
  if (requiresFinancialWrite && postingDate && closedPeriods) {
    const locked = findLockedPeriodForDate(postingDate, closedPeriods);
    if (locked) {
      return {
        ok: false,
        reason: `Blocked (Period Lock): Accounting period "${locked}" is closed. Reopen period via Owner/Accounts Manager before "${actionLabel}".`,
      };
    }
  }
  return { ok: true };
}

/**
 * Checks whether a Showroom Discount exceeds the active user's highest configured approval limit
 * across all held roles, unless a Maker-Checker approval for the VIN is already approved.
 */
export function checkDiscountAuthority(params: {
  role: UserRole;
  roles?: UserRole[];
  discount: number;
  vin: string;
  limits: ApprovalLimitRule[];
  approvals: ApprovalRequest[];
}): { allowed: boolean; maxAllowed: number; escalateTo: UserRole; approvedRef?: string } {
  const { role, roles, discount, vin, limits, approvals } = params;
  const allRoles = roles && roles.length > 0 ? roles : [role];
  if (discount <= 0 || allRoles.includes('Dealer Owner')) {
    return { allowed: true, maxAllowed: Number.MAX_SAFE_INTEGER, escalateTo: 'Dealer Owner' };
  }
  const existingApproved = approvals.find(
    (a) => a.type === 'Showroom Discount' && a.status === 'Approved' && a.refDocId === vin && a.amount >= discount
  );
  if (existingApproved) {
    return {
      allowed: true,
      maxAllowed: existingApproved.amount,
      escalateTo: 'Dealer Owner',
      approvedRef: existingApproved.id,
    };
  }

  let bestMax = 0;
  let escalateTo: UserRole = 'Sales Manager';
  for (const r of allRoles) {
    const rule = limits.find((l) => l.type === 'Showroom Discount' && l.role === r);
    const maxForRole = rule ? rule.maxAmount : r === 'General Manager' ? 5000 : r === 'Sales Manager' ? 2500 : 500;
    if (maxForRole >= bestMax) {
      bestMax = maxForRole;
      escalateTo = rule ? rule.escalateTo : r === 'Sales Manager' ? 'General Manager' : 'Sales Manager';
    }
  }
  void ROLE_PERMISSION_MATRIX;
  return {
    allowed: discount <= bestMax,
    maxAllowed: bestMax,
    escalateTo,
  };
}

/** Factory to construct a standardized auto-chained WorkflowMovement entry. */
export function createChainedMovement(params: {
  state: ErpState;
  fromUser: UserRecord;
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
  slaTargetMinutes?: number;
  status?: WorkflowMovement['status'];
}): WorkflowMovement {
  const seq = params.state.workflowMovements.length + 101;
  return {
    id: `MOV-2026-${String(seq).padStart(4, '0')}`,
    timestamp: getNowTimestamp(),
    stream: params.stream,
    stageLabel: params.stageLabel,
    eventCode: params.eventCode,
    docType: params.docType,
    refDocId: params.refDocId,
    vin: params.vin,
    jobCardId: params.jobCardId,
    fromUserId: params.fromUser.id,
    fromPerson: params.fromUser.fullName,
    fromRole: params.fromUser.role,
    toRole: params.toRole,
    toPerson: params.toPerson,
    physicalCustody: params.physicalCustody,
    gateRequirement: params.gateRequirement,
    accountingOrStockImpact: params.accountingOrStockImpact,
    status: params.status || 'Awaiting Acknowledgement',
    slaTargetMinutes: params.slaTargetMinutes ?? 120,
    notes: params.notes,
  };
}

/** Calculates minutes elapsed since a YYYY-MM-DD HH:mm timestamp for SLA tracking. */
export function getMinutesElapsed(timestamp: string): number {
  const normalized = timestamp.replace(' ', 'T');
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.round((Date.now() - parsed) / 60000));
}
