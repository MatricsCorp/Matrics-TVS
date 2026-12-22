import { useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Flag,
  KeyRound,
  Lock,
  Plus,
  Search,
  Shield,
  Tablet,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { getEffectiveUserRoles, ROLE_PERMISSION_MATRIX } from '../data/rbacData';
import { ErpStore } from '../store/erpStore';
import { ApprovalType, DealershipTenant, UserRecord, UserRole } from '../types/erp';
import { formatINR } from '../utils/format';
import { useBackDismiss, useHistorySubTab } from '../utils/navigationHistory';
import { getDeviceFingerprintSummary, hashStaffPin, isValidPinFormat } from '../utils/pinAuth';

interface UsersRbacModuleProps {
  store: ErpStore;
}

type RbacTab = 'directory' | 'approvals' | 'devices' | 'matrix' | 'tenants' | 'external';

const ALL_ROLES = Object.keys(ROLE_PERMISSION_MATRIX) as UserRole[];

const APPROVAL_TYPES: ApprovalType[] = [
  'Showroom Discount',
  'Booking Exception',
  'Cash Shortage Adjustment',
  'Stock Write-Off',
  'Warranty Appeal',
  'Expense Override',
  'Credit Release',
];

export function UsersRbacModule({ store }: UsersRbacModuleProps) {
  const { state, currentUser, currentPermissions, activeTenant } = store;
  const [tab, setTab] = useHistorySubTab<RbacTab>(
    'users_rbac',
    currentUser.role === 'Super Administrator' ? 'tenants' : 'directory'
  );
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  // Modals
  const [showAddUser, setShowAddUser] = useState(false);
  const [showAddApproval, setShowAddApproval] = useState(false);
  const [showAddTenant, setShowAddTenant] = useState(false);

  useBackDismiss(showAddUser, () => setShowAddUser(false), 'rbac-add-user');
  useBackDismiss(showAddApproval, () => setShowAddApproval(false), 'rbac-add-approval');
  useBackDismiss(showAddTenant, () => setShowAddTenant(false), 'rbac-add-tenant');

  // Add Employee form
  const [uName, setUName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uDept, setUDept] = useState('Service Workshop');
  const [uRole, setURole] = useState<UserRole>('Technician');
  const [uType, setUType] = useState<'System Login' | 'Operational Only (No Login)'>('System Login');
  const [uError, setUError] = useState('');

  // Submit Approval form
  const [aType, setAType] = useState<ApprovalType>('Cash Shortage Adjustment');
  const [aRef, setARef] = useState('CASH-CLOSE-0612-B');
  const [aAmount, setAAmount] = useState(600);
  const [aDesc, setADesc] = useState('');

  // Add Tenant form
  const [tName, setTName] = useState('');
  const [tCode, setTCode] = useState('TVS-CG-DRG-1402');
  const [tCity, setTCity] = useState('Durg, Chhattisgarh');
  const [tGstin, setTGstin] = useState('22AABCT1402K1Z1');
  const [tTier, setTTier] = useState<DealershipTenant['tier']>('Medium (24–34 Users)');
  const [tLic, setTLic] = useState<DealershipTenant['licensingModel']>('Individual Named Logins');
  const [tBranches, setTBranches] = useState(1);

  // Multi-role & temporary role editor state
  const [editingRolesUser, setEditingRolesUser] = useState<UserRecord | null>(null);
  const [editPrimaryRole, setEditPrimaryRole] = useState<UserRole>('Sales Executive');
  const [editExtraRoles, setEditExtraRoles] = useState<UserRole[]>([]);
  const [tempGrantRole, setTempGrantRole] = useState<UserRole>('Sales Manager');
  const [tempGrantExpires, setTempGrantExpires] = useState('2026-12-31');
  const [tempGrantReason, setTempGrantReason] = useState('Leave cover / acting manager');

  // Escalate / Flag inline state
  const [escalateTargetId, setEscalateTargetId] = useState<string | null>(null);
  const [escalateToRole, setEscalateToRole] = useState<UserRole>('Dealer Owner');
  const [escalateNote, setEscalateNote] = useState('');
  const [flagTargetId, setFlagTargetId] = useState<string | null>(null);
  const [flagNote, setFlagNote] = useState('');

  // PIN manager state
  const [pinUserId, setPinUserId] = useState<string>(currentUser.id);
  const [pinValue, setPinValue] = useState('');

  const dealershipUsers = state.users.filter((u) => u.role !== 'Super Administrator');
  const systemLogins = dealershipUsers.filter((u) => u.userType === 'System Login');
  const operationalOnly = dealershipUsers.filter((u) => u.userType !== 'System Login');
  const concurrentOnline = dealershipUsers.filter((u) => u.isConcurrentOnline && u.status === 'Active');
  const transactionalUsers = dealershipUsers.filter((u) => u.isTransactional && u.status === 'Active');
  const pendingApprovals = state.approvals.filter(
    (a) => a.status === 'Pending Approval' || a.status === 'Escalated' || a.status === 'Flagged'
  );
  const canManageRoles = store.effectiveRoles.some((r) =>
    ['Dealer Owner', 'Super Administrator', 'General Manager'].includes(r)
  );

  const departments = ['All', ...Array.from(new Set(state.users.map((u) => u.department)))];

  const filteredUsers = state.users.filter((u) => {
    const matchesDept = deptFilter === 'All' || u.department === deptFilter;
    const q = search.toLowerCase();
    const matchesQ =
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q);
    return matchesDept && matchesQ;
  });

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    setUError('');
    if (!uName.trim() || !uUsername.trim()) return;
    const res = store.addEmployeeUser({
      fullName: uName,
      username: uUsername,
      email: uEmail || `${uUsername.trim().toLowerCase()}@apextvs.in`,
      department: uDept,
      role: uRole,
      userType: uType,
    });
    if (!res.ok) {
      setUError(res.error || 'Could not create user');
      return;
    }
    setUName('');
    setUUsername('');
    setUEmail('');
    setShowAddUser(false);
    setFeedback({ kind: 'success', text: 'Named individual user provisioned and logged to Audit Trail.' });
  };

  const handleSubmitApproval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aDesc.trim() || aAmount <= 0) return;
    store.submitApprovalRequest({
      type: aType,
      refDocId: aRef,
      description: aDesc,
      amount: Number(aAmount),
    });
    setADesc('');
    setShowAddApproval(false);
    setTab('approvals');
    setFeedback({
      kind: 'success',
      text: 'Approval request queued. A different authorised manager must approve it (Maker-Checker enforced).',
    });
  };

  const handleDecideApproval = (id: string, decision: 'Approved' | 'Rejected') => {
    const res = store.decideApprovalRequest(id, decision, `${decision} by ${currentUser.fullName}`);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error || 'Action blocked by RBAC policy.' });
    } else {
      setFeedback({
        kind: 'success',
        text: `Request ${id} ${decision.toLowerCase()} by ${currentUser.fullName} (${currentUser.role}) and recorded in Audit Trail.`,
      });
    }
  };

  const handleAddTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || !tCode.trim()) return;
    store.addDealershipTenant({
      dealershipName: tName,
      dealerCode: tCode,
      city: tCity,
      gstin: tGstin,
      tier: tTier,
      licensingModel: tLic,
      branchesCount: Number(tBranches) || 1,
    });
    setTName('');
    setShowAddTenant(false);
    setFeedback({ kind: 'success', text: 'New independent TVS dealership tenant onboarded.' });
  };

  return (
    <div className="space-y-6">
      {/* Named vs Active vs Concurrent vs Transactional User Telemetry Strip (§5 & §6) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Registered Named Dealership Users</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {dealershipUsers.length} / {activeTenant.maxLicensedUsers}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {systemLogins.length} System Logins · {operationalOnly.length} Operational Only
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Concurrent Online vs Transactional</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-700">
            {concurrentOnline.length} online now
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {transactionalUsers.length} transactional users · Zero shared logins
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Maker-Checker Approval Queue</div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${pendingApprovals.length > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {pendingApprovals.length} pending
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Enforces Maker ≠ Checker separation of duties
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Multi-Tenant Platform Scope</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {state.tenants.length} dealerships
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {activeTenant.tier} · {activeTenant.licensingModel}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs flex items-center justify-between gap-4 ${
            feedback.kind === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs & Primary Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'directory', label: `Named Users (${state.users.length})` },
              { id: 'approvals', label: `Maker-Checker & Audit (${pendingApprovals.length})` },
              { id: 'devices', label: `Devices & Tablet PIN (${state.registeredDevices.length})` },
              { id: 'matrix', label: 'RBAC Hierarchy & Matrix' },
              { id: 'tenants', label: `Multi-Tenant Dealerships (${state.tenants.length})` },
              { id: 'external', label: `External Portals (${state.externalParticipants.length})` },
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

        <div className="flex items-center gap-2">
          {!currentPermissions.isReadOnly && (
            <>
              <button
                type="button"
                onClick={() => setShowAddApproval(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Submit Approval Request
              </button>
              <button
                type="button"
                onClick={() => {
                  setUError('');
                  setShowAddUser(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Named User
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: NAMED EMPLOYEE DIRECTORY */}
      {tab === 'directory' && (
        <div className="space-y-4">
          {/* Production Role Lock & Google Email Binding Control */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-blue-700" />
                Production Identity Lock & Multi-Device Cloud Sync
              </div>
              <div className="text-slate-600">
                {state.productionRoleLock
                  ? 'Active: Signed-in Google users are locked to their bound staff email profile (sidebar demo role switcher disabled).'
                  : 'Demo Mode: Sidebar role switcher is open for testing all 15 roles. Enable lock before rolling out to staff.'}
              </div>
            </div>
            {(currentUser.role === 'Dealer Owner' || currentUser.role === 'Super Administrator') && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => store.startLiveCompany({ ownerEmail: store.authUser?.email || '' })}
                  className="px-3.5 py-1.5 font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  title="Clear all demo entries and start blank books with Production Role Lock enabled"
                >
                  Start Live Company (Blank Books)
                </button>
                <button
                  type="button"
                  onClick={store.toggleProductionRoleLock}
                  className={`px-3.5 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    state.productionRoleLock
                      ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {state.productionRoleLock ? 'Unlock Demo Role Switcher' : 'Enable Production Role Lock'}
                </button>
              </div>
            )}
          </div>

        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee, @username, role..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {departments.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDeptFilter(d)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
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
                  <th className="py-2.5 px-6 text-left font-medium">Individual Employee & Login</th>
                  <th className="py-2.5 px-4 text-left font-medium">Department & Role</th>
                  <th className="py-2.5 px-4 text-left font-medium">Account Classification</th>
                  <th className="py-2.5 px-4 text-left font-medium">Session & Activity</th>
                  <th className="py-2.5 px-6 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredUsers.map((u) => {
                  const isCurrent = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className={isCurrent ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'}>
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">
                          {u.fullName}{' '}
                          {isCurrent && (
                            <span className="text-blue-700 font-semibold">(Active Session)</span>
                          )}
                        </div>
                        <div className="font-mono text-slate-500 flex flex-wrap items-center gap-1.5">
                          <span>@{u.username}</span>
                          <span>·</span>
                          {(currentUser.role === 'Dealer Owner' ||
                            currentUser.role === 'General Manager' ||
                            currentUser.role === 'Super Administrator') ? (
                            <input
                              type="email"
                              defaultValue={u.email}
                              onBlur={(e) => {
                                if (e.target.value.trim() && e.target.value.trim() !== u.email) {
                                  store.bindUserGoogleEmail(u.id, e.target.value);
                                }
                              }}
                              title="Bind real Google account email for Production Role Lock"
                              className="px-1.5 py-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded font-mono text-slate-700 w-48"
                            />
                          ) : (
                            <span>{u.email}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{u.role}</div>
                        <div className="text-slate-500">{u.department}</div>
                        {getEffectiveUserRoles(u).length > 1 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {getEffectiveUserRoles(u)
                              .filter((r) => r !== u.role)
                              .map((extra) => (
                                <span
                                  key={extra}
                                  className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-medium text-blue-700"
                                >
                                  +{extra}
                                </span>
                              ))}
                          </div>
                        )}
                        {(u.temporaryRoles || []).length > 0 && (
                          <div className="mt-1 space-y-0.5">
                            {(u.temporaryRoles || []).map((grant) => (
                              <div
                                key={grant.id}
                                className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] text-amber-800 mr-1"
                              >
                                <Clock className="w-2.5 h-2.5" />
                                Acting {grant.role} till {grant.expiresAt}
                                {canManageRoles && (
                                  <button
                                    type="button"
                                    onClick={() => store.revokeTemporaryRole(u.id, grant.id)}
                                    className="ml-1 text-red-700 hover:underline font-semibold"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">{u.userType}</div>
                        <div className="text-slate-500">
                          {u.isTransactional ? 'Transactional' : 'Non-Transactional / Oversight'}
                          {u.pinHash ? ' · PIN Set' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div
                          className={`font-medium ${
                            u.status === 'Suspended'
                              ? 'text-red-700'
                              : u.isConcurrentOnline
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {u.status === 'Suspended'
                            ? 'Suspended'
                            : u.isConcurrentOnline
                            ? 'Concurrent Online'
                            : 'Active (Offline)'}
                        </div>
                        <div className="font-mono text-slate-500">{u.lastActive}</div>
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {canManageRoles && u.role !== 'Super Administrator' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRolesUser(u);
                                setEditPrimaryRole(u.role);
                                setEditExtraRoles((u.roles || []).filter((r) => r !== u.role));
                              }}
                              className="font-medium text-slate-700 hover:text-blue-700"
                            >
                              Roles
                            </button>
                          )}
                          {!isCurrent && u.status === 'Active' && u.userType === 'System Login' && (
                            <button
                              type="button"
                              onClick={() => store.switchCurrentUser(u.id)}
                              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Test Role
                            </button>
                          )}
                          {u.userType === 'Operational Only (No Login)' && !currentPermissions.isReadOnly && (
                            <button
                              type="button"
                              onClick={() => {
                                const slug = u.fullName
                                  .toLowerCase()
                                  .replace(/[^a-z]+/g, '.')
                                  .replace(/^\.|\.$/g, '');
                                const res = store.promoteOperationalUser(u.id, `${slug}.tech`);
                                if (res.ok) {
                                  setFeedback({
                                    kind: 'success',
                                    text: `Converted ${u.fullName} (${u.id}) to named login @${slug}.tech — full workshop history preserved.`,
                                  });
                                } else {
                                  setFeedback({ kind: 'error', text: res.error || 'Could not convert user.' });
                                }
                              }}
                              className="font-medium text-emerald-700 hover:underline"
                            >
                              Convert to Named Login
                            </button>
                          )}
                          {!isCurrent && !currentPermissions.isReadOnly && (
                            <button
                              type="button"
                              onClick={() => store.toggleUserStatus(u.id)}
                              className="font-medium text-slate-600 hover:text-slate-900"
                            >
                              {u.status === 'Active' ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* TAB 2: MAKER-CHECKER APPROVAL QUEUE & AUDIT TRAIL */}
      {tab === 'approvals' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Maker-Checker Financial & Operational Approval Queue
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Acting as <span className="font-semibold text-slate-900">{currentUser.fullName} ({currentUser.role})</span>. Transactions created by you cannot be self-approved; approved Cash Shortages & Stock Write-Offs auto-post balanced Journal Vouchers.
                </p>
              </div>
            </div>

            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Request & Type</th>
                  <th className="py-2.5 px-4 text-left font-medium">Maker (Creator)</th>
                  <th className="py-2.5 px-4 text-left font-medium">Details & Authorised Roles</th>
                  <th className="py-2.5 px-4 text-right font-medium">Amount</th>
                  <th className="py-2.5 px-6 text-right font-medium">Checker Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.approvals.map((apr) => {
                  const isSelfMaker = apr.makerUserId === currentUser.id;
                  const isOpen =
                    apr.status === 'Pending Approval' ||
                    apr.status === 'Escalated' ||
                    apr.status === 'Flagged';
                  const canApproveOrReject =
                    !isSelfMaker &&
                    (apr.status === 'Pending Approval' || apr.status === 'Escalated') &&
                    store.effectiveRoles.some(
                      (r) =>
                        apr.requiredApproverRoles.includes(r) ||
                        (apr.escalatedToRole && apr.escalatedToRole === r) ||
                        r === 'Dealer Owner'
                    );

                  return (
                    <tr key={apr.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">{apr.id}</div>
                        <div className="font-medium text-slate-700">{apr.type}</div>
                        <div className="font-mono text-slate-500">{apr.date} · {apr.refDocId}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{apr.makerName}</div>
                        <div className="text-slate-500">{apr.makerRole}</div>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="text-slate-800">{apr.description}</div>
                        <div className="text-slate-500 mt-0.5">
                          Approvers: {apr.requiredApproverRoles.join(' / ')}
                        </div>
                        {apr.status === 'Escalated' && (
                          <div className="mt-1 rounded bg-blue-50 border border-blue-200 px-2 py-1 text-[11px] text-blue-800">
                            Escalated to <strong>{apr.escalatedToRole}</strong> by {apr.escalatedBy}:{' '}
                            {apr.escalatedReason}
                          </div>
                        )}
                        {apr.status === 'Flagged' && (
                          <div className="mt-1 rounded bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] text-amber-900">
                            Flagged by {apr.flaggedBy}: {apr.flaggedReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {formatINR(apr.amount)}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        {isOpen ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {canApproveOrReject && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDecideApproval(apr.id, 'Approved')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDecideApproval(apr.id, 'Rejected')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Reject
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEscalateTargetId(apr.id);
                                setEscalateToRole(
                                  apr.escalatedToRole === 'General Manager'
                                    ? 'Dealer Owner'
                                    : 'General Manager'
                                );
                                setEscalateNote(
                                  isSelfMaker
                                    ? 'Creator cannot self-approve — escalating to senior approver'
                                    : 'Escalating above role limit'
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200 bg-blue-50/70 rounded hover:bg-blue-100"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              Escalate
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFlagTargetId(apr.id);
                                setFlagNote('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-800 border border-amber-200 bg-amber-50/70 rounded hover:bg-amber-100"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Flag
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div
                              className={`font-semibold ${
                                apr.status === 'Approved' ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {apr.status}
                            </div>
                            <div className="text-slate-500">{apr.checkerName}</div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Immutable User Activity Audit Log */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Individual Named-User Audit Trail ({state.auditLogs.length} events)
              </h3>
              <span className="text-xs text-slate-500">Every action attributed to a unique employee ID</span>
            </div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2 px-6 text-left font-medium">Timestamp & ID</th>
                  <th className="py-2 px-4 text-left font-medium">Named User & Role</th>
                  <th className="py-2 px-4 text-left font-medium">Module</th>
                  <th className="py-2 px-4 text-left font-medium">Action Recorded</th>
                  <th className="py-2 px-6 text-right font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.auditLogs.slice(0, 12).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-6 font-mono text-slate-600 whitespace-nowrap">
                      {log.timestamp} · {log.id}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{log.userName}</span>{' '}
                      <span className="text-slate-500">({log.role})</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{log.module}</td>
                    <td className="py-2.5 px-4 text-slate-800">{log.action}</td>
                    <td className="py-2.5 px-6 text-right font-medium text-slate-700 whitespace-nowrap">
                      {log.outcome}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: RBAC PERMISSION MATRIX & HIERARCHY */}
      {tab === 'matrix' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200 flex items-start gap-3">
            <Shield className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dealership RBAC Hierarchy & Separation-of-Duties Matrix
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enforces strict separation between software provider Super Administrators (no automatic access to dealership P&L/books), dealership management, operational staff, and read-only auditors.
              </p>
            </div>
          </div>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Role & Hierarchy Tier</th>
                <th className="py-2.5 px-4 text-left font-medium">Create Permissions</th>
                <th className="py-2.5 px-4 text-left font-medium">View Scope</th>
                <th className="py-2.5 px-6 text-left font-medium">Approval Authority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {ALL_ROLES.map((rKey) => {
                const rule = ROLE_PERMISSION_MATRIX[rKey];
                return (
                  <tr
                    key={rule.role}
                    className={currentUser.role === rule.role ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-3 px-6 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{rule.role}</div>
                      <div className="text-slate-500">
                        L{rule.hierarchyLevel} · {rule.primaryDevice} · {rule.workbenchTitle}
                        {rule.financialDataIsolated ? ' · Business Data Isolated' : ''}
                        {rule.isReadOnly ? ' · Read-Only' : ''}
                        {rule.hideCostAndMargin ? ' · Costs Masked' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{rule.canCreate}</td>
                    <td className="py-3 px-4 text-slate-700">{rule.canView}</td>
                    <td className="py-3 px-6 text-slate-800 font-medium">{rule.canApprove}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Configurable Rupee Approval Limits (Owner Editable) */}
          <div className="border-t border-slate-200 px-6 py-4 bg-slate-50/50">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Configurable Rupee Approval Limits & Escalation Rules
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Approval ceilings are dealership-configurable (not hardcoded). Amounts exceeding a role&apos;s limit automatically require escalation.
                {currentUser.role === 'Dealer Owner'
                  ? ' You are signed in as Dealer Owner and can adjust ceilings live.'
                  : ' Switch to Dealer Owner to modify rupee thresholds.'}
              </p>
            </div>
            <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-2 px-4 text-left font-medium">Transaction Type</th>
                    <th className="py-2 px-4 text-left font-medium">Approver Role</th>
                    <th className="py-2 px-4 text-left font-medium">Branch Scope</th>
                    <th className="py-2 px-4 text-right font-medium">Max Limit (₹)</th>
                    <th className="py-2 px-4 text-left font-medium">Escalate Above Limit To</th>
                    <th className="py-2 px-4 text-left font-medium">2-Person Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.approvalLimits.map((lim) => (
                    <tr key={lim.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{lim.type}</td>
                      <td className="py-2.5 px-4 text-slate-700">{lim.role}</td>
                      <td className="py-2.5 px-4 text-slate-600">{lim.branchScope}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {currentUser.role === 'Dealer Owner' ? (
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={lim.maxAmount}
                            onChange={(e) => store.updateApprovalLimit(lim.id, Number(e.target.value))}
                            className="w-28 text-right border border-slate-300 rounded px-2 py-1 font-mono text-xs bg-white"
                          />
                        ) : (
                          <span className="font-semibold text-slate-900">{formatINR(lim.maxAmount)}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-blue-700">{lim.escalateTo}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {lim.requiresTwoPerson ? 'Maker ≠ Checker' : 'Single Sign-off'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MULTI-TENANT DEALERSHIPS & LICENSING */}
      {tab === 'tenants' && (
        <div className="space-y-6">
          {/* Deployment Size Bands (§5) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                name: 'Small Dealership',
                band: '12–20 named internal users',
                desc: 'Small showroom, compact service workshop, and single spare parts counter.',
              },
              {
                name: 'Medium 3S Dealership (Recommended Baseline)',
                band: '24–34 named internal users',
                desc: 'Full 3S dealership with dedicated Sales, Workshop, Warranty, Parts, Accounts & CRM teams.',
              },
              {
                name: 'Large Multi-Branch Dealership',
                band: '35–60+ named internal users',
                desc: 'High-volume workshop bays, multiple counters, branches, and dedicated audit/admin teams.',
              },
            ].map((tier) => (
              <div key={tier.name} className="bg-white border border-slate-200 rounded-lg p-5">
                <div className="text-xs font-medium text-slate-500">{tier.name}</div>
                <div className="mt-1 text-base font-bold font-mono text-slate-900">{tier.band}</div>
                <p className="mt-1.5 text-xs text-slate-600">{tier.desc}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Building2 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Multi-Tenant TVS Dealership Registry & Subscriptions
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Platform-ready multi-tenant architecture supporting independent TVS dealerships with isolated ledgers and dealership-level subscriptions.
                  </p>
                </div>
              </div>
              {!currentPermissions.isReadOnly && (
                <button
                  type="button"
                  onClick={() => setShowAddTenant(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Onboard Dealership Tenant
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                    <th className="py-2.5 px-6 text-left font-medium">Dealership Tenant & Dealer Code</th>
                    <th className="py-2.5 px-4 text-left font-medium">Location & GSTIN</th>
                    <th className="py-2.5 px-4 text-left font-medium">Deployment Band & Licensing</th>
                    <th className="py-2.5 px-4 text-right font-medium">Branches / Seat Cap</th>
                    <th className="py-2.5 px-6 text-right font-medium">Tenant Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {state.tenants.map((t) => {
                    const isActive = t.id === state.activeTenantId;
                    return (
                      <tr key={t.id} className={isActive ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'}>
                        <td className="py-3 px-6">
                          <div className="font-semibold text-slate-900">{t.dealershipName}</div>
                          <div className="font-mono text-slate-500">{t.id} · {t.dealerCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">{t.city}</div>
                          <div className="font-mono text-slate-500">{t.gstin}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{t.tier}</div>
                          <div className="text-slate-500">{t.licensingModel}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {t.branchesCount} branch · {t.maxLicensedUsers} seats
                        </td>
                        <td className="py-3 px-6 text-right whitespace-nowrap">
                          {isActive ? (
                            <span className="font-semibold text-emerald-700">Active Tenant</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => store.switchTenant(t.id)}
                              className="font-medium text-blue-700 hover:underline"
                            >
                              Switch Context →
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: EXTERNAL PARTICIPANTS PORTAL ACCESS (§4) */}
      {tab === 'external' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              External Participants — Scoped Non-Employee Access Channels
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customers, Finance companies, Insurers, TVS Motor Co., Auditors, Sub-dealers, and Suppliers use isolated external mechanisms — never dealership employee logins.
            </p>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Participant Category</th>
                <th className="py-2.5 px-4 text-left font-medium">Connected Organisations</th>
                <th className="py-2.5 px-4 text-left font-medium">Access Mechanism</th>
                <th className="py-2.5 px-4 text-left font-medium">Scoped Access Boundary</th>
                <th className="py-2.5 px-6 text-right font-medium">Isolation Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.externalParticipants.map((ep) => (
                <tr key={ep.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-semibold text-slate-900 whitespace-nowrap">
                    {ep.category}
                  </td>
                  <td className="py-3 px-4 text-slate-800">{ep.organisationName}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{ep.accessChannel}</td>
                  <td className="py-3 px-4 text-slate-700 max-w-md">{ep.scopedPermissions}</td>
                  <td className="py-3 px-6 text-right font-medium text-emerald-700 whitespace-nowrap">
                    {ep.status} · Isolated
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 6: SHARED TABLET PIN & REGISTERED DEVICES */}
      {tab === 'devices' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Tablet className="w-4 h-4 text-blue-700" />
                  Registered Dealership Devices (Replaces Brittle IP Whitelisting)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Indian broadband &amp; mobile IPs rotate frequently. Register trusted showroom counters, cashier POS, and workshop tablets instead.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const dev = getDeviceFingerprintSummary();
                  store.registerCurrentDevice({
                    id: dev.deviceId,
                    deviceLabel: dev.label,
                    deviceType: 'Shared Workshop Tablet',
                    fingerprintSummary: dev.fingerprint,
                    registeredBy: currentUser.fullName,
                    lastActiveUser: currentUser.fullName,
                    trusted: true,
                  });
                }}
                className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Register This Device
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {state.registeredDevices.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {d.deviceLabel}{' '}
                      <span className="font-normal text-slate-500">({d.deviceType})</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {d.id} · {d.fingerprintSummary}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Last active: {d.lastActiveUser} · {d.lastSeenAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={currentPermissions.isReadOnly}
                    onClick={() => store.toggleDeviceTrust(d.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      d.trusted
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {d.trusted ? 'Trusted' : 'Revoked'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-blue-700" />
                Staff Shared-Tablet PIN Provisioning
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Set or reset a staff member&apos;s 4–6 digit PIN for fast switching on shared bay tablets. Only a salted SHA-256 hash is stored.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!isValidPinFormat(pinValue)) {
                  setFeedback({ kind: 'error', text: 'PIN must be 4 to 6 numeric digits.' });
                  return;
                }
                const hash = await hashStaffPin(pinUserId, pinValue);
                store.setUserPinHash(pinUserId, hash);
                setPinValue('');
                setFeedback({
                  kind: 'success',
                  text: `Saved salted SHA-256 PIN hash for ${pinUserId}. Plaintext PIN was discarded.`,
                });
              }}
              className="space-y-3 text-xs"
            >
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Staff Member</span>
                <select
                  value={pinUserId}
                  onChange={(e) => setPinUserId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 bg-white"
                >
                  {systemLogins.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.role}) — {u.pinHash ? 'PIN Set' : 'No PIN'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">New 4–6 Digit PIN</span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 4–6 digits"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono tracking-widest"
                />
              </label>
              <button
                type="submit"
                disabled={currentPermissions.isReadOnly || pinValue.length < 4}
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Save Hashed PIN
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MULTI-ROLE & TEMPORARY ACTING ROLE EDITOR */}
      {editingRolesUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Multi-Role &amp; Temporary Acting Cover — {editingRolesUser.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRolesUser(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Primary Role</span>
                <select
                  value={editPrimaryRole}
                  onChange={(e) => setEditPrimaryRole(e.target.value as UserRole)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 bg-white"
                >
                  {ALL_ROLES.filter((r) => r !== 'Super Administrator').map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>

              <div>
                <div className="font-medium text-slate-700 mb-1.5">Additional Permanent Roles (Multi-Role v1.1)</div>
                <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-md p-2.5 bg-slate-50">
                  {ALL_ROLES.filter((r) => r !== 'Super Administrator' && r !== editPrimaryRole).map((r) => {
                    const checked = editExtraRoles.includes(r);
                    return (
                      <label key={r} className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEditExtraRoles((prev) =>
                              checked ? prev.filter((x) => x !== r) : [...prev, r]
                            )
                          }
                        />
                        <span>{r}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  store.updateUserRoles(editingRolesUser.id, editPrimaryRole, editExtraRoles);
                  setEditingRolesUser(null);
                }}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Save Multi-Role Assignment
              </button>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="font-semibold text-slate-900">Grant Time-Bound Temporary Acting Role</div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={tempGrantRole}
                    onChange={(e) => setTempGrantRole(e.target.value as UserRole)}
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 bg-white"
                  >
                    {ALL_ROLES.filter((r) => r !== 'Super Administrator').map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={tempGrantExpires}
                    onChange={(e) => setTempGrantExpires(e.target.value)}
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <input
                  value={tempGrantReason}
                  onChange={(e) => setTempGrantReason(e.target.value)}
                  placeholder="Reason (e.g., Service Manager on annual leave)"
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    store.grantTemporaryRole(
                      editingRolesUser.id,
                      tempGrantRole,
                      tempGrantExpires,
                      tempGrantReason
                    );
                    setEditingRolesUser(null);
                  }}
                  className="rounded-md bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  Grant Temporary Role
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ESCALATE APPROVAL */}
      {escalateTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Escalate Approval Request {escalateTargetId}
            </h3>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Escalate To Senior Role</span>
              <select
                value={escalateToRole}
                onChange={(e) => setEscalateToRole(e.target.value as UserRole)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 bg-white"
              >
                {(['General Manager', 'Dealer Owner', 'Accounts Manager', 'Sales Manager', 'Service Manager'] as UserRole[]).map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Escalation Reason</span>
              <textarea
                rows={2}
                value={escalateNote}
                onChange={(e) => setEscalateNote(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEscalateTargetId(null)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  store.escalateApprovalRequest(escalateTargetId, escalateToRole, escalateNote);
                  setEscalateTargetId(null);
                }}
                className="rounded-md bg-blue-700 px-3.5 py-1.5 font-semibold text-white hover:bg-blue-800"
              >
                Confirm Escalation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: FLAG APPROVAL FOR AUDIT */}
      {flagTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Flag Request {flagTargetId} for Exception / Audit Review
            </h3>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Audit / Exception Reason</span>
              <textarea
                rows={3}
                value={flagNote}
                onChange={(e) => setFlagNote(e.target.value)}
                placeholder="Describe discrepancy, missing proof, or policy question..."
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFlagTargetId(null)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  store.flagApprovalRequest(flagTargetId, flagNote);
                  setFlagTargetId(null);
                }}
                className="rounded-md bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-700"
              >
                Flag Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD INDIVIDUAL NAMED USER */}
      {showAddUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAddUser}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Provision Individual Named Employee Account
            </h3>
            <p className="text-xs text-slate-500">
              Audit policy requires individual named logins for every employee (including technicians). Generic shared usernames such as <span className="font-mono">workshop1</span> or <span className="font-mono">accounts1</span> are blocked automatically.
            </p>
            {uError && (
              <div className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md">
                {uError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Employee Full Name</span>
                <input
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="e.g., Hemant Sahu"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Unique Individual Username</span>
                <input
                  required
                  value={uUsername}
                  onChange={(e) => setUUsername(e.target.value)}
                  placeholder="e.g., h.sahu.tech05"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Department</span>
                <select
                  value={uDept}
                  onChange={(e) => setUDept(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Management">Management</option>
                  <option value="Showroom Sales">Showroom Sales</option>
                  <option value="Service Workshop">Service Workshop</option>
                  <option value="Warranty & Claims">Warranty & Claims</option>
                  <option value="Spare Parts">Spare Parts</option>
                  <option value="Accounts & GST">Accounts & GST</option>
                  <option value="CRM & HR">CRM & HR</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">RBAC Role</span>
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {ALL_ROLES.filter((r) => r !== 'Super Administrator').map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Work Email</span>
                <input
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="hemant.s@apextvs.in"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">User Type</span>
                <select
                  value={uType}
                  onChange={(e) =>
                    setUType(e.target.value as 'System Login' | 'Operational Only (No Login)')
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="System Login">System Login (Named Credential)</option>
                  <option value="Operational Only (No Login)">Operational Only (No Login)</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Create Employee Account
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: SUBMIT MAKER-CHECKER APPROVAL REQUEST */}
      {showAddApproval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmitApproval}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Submit Transaction for Maker-Checker Approval
            </h3>
            <p className="text-xs text-slate-500">
              Created by <span className="font-medium text-slate-900">{currentUser.fullName} ({currentUser.role})</span>. A separate authorised approver will be required to review and approve.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Exception / Approval Category</span>
                <select
                  value={aType}
                  onChange={(e) => setAType(e.target.value as ApprovalType)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {APPROVAL_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Source Reference</span>
                  <input
                    required
                    value={aRef}
                    onChange={(e) => setARef(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Amount (₹)</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={aAmount}
                    onChange={(e) => setAAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">Justification / Reason</span>
                <textarea
                  required
                  rows={2}
                  value={aDesc}
                  onChange={(e) => setADesc(e.target.value)}
                  placeholder="Describe the reason for discount, cash shortage variance, or stock adjustment..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddApproval(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Submit for Approval
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ONBOARD NEW DEALERSHIP TENANT */}
      {showAddTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAddTenant}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Onboard New Independent TVS Dealership Tenant
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Dealership Legal Name</span>
                <input
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="e.g., Mahakoshal TVS Motors Pvt. Ltd."
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">TVS Dealer Code</span>
                <input
                  required
                  value={tCode}
                  onChange={(e) => setTCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">GSTIN</span>
                <input
                  required
                  value={tGstin}
                  onChange={(e) => setTGstin(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">City & State</span>
                <input
                  required
                  value={tCity}
                  onChange={(e) => setTCity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Branches</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={tBranches}
                  onChange={(e) => setTBranches(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Deployment Size Band</span>
                <select
                  value={tTier}
                  onChange={(e) => setTTier(e.target.value as DealershipTenant['tier'])}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Small (12–20 Users)">Small (12–20 Users)</option>
                  <option value="Medium (24–34 Users)">Medium (24–34 Users)</option>
                  <option value="Large (35–60+ Users)">Large (35–60+ Users)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Licensing Model</span>
                <select
                  value={tLic}
                  onChange={(e) => setTLic(e.target.value as DealershipTenant['licensingModel'])}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Individual Named Logins">Individual Named Logins</option>
                  <option value="Concurrent-User Licensing">Concurrent-User Licensing</option>
                  <option value="Unlimited Dealership Subscription">Unlimited Dealership Subscription</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddTenant(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Provision Tenant
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
