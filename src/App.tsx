import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  BarChart3,
  Bell,
  Bike,
  BookOpen,
  Building2,
  CheckCircle2,
  Cloud,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  Package,
  Receipt,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { ActiveDocument } from './components/DocumentModal';
import { EdgeSwipeBackOverlay } from './components/EdgeSwipeBackOverlay';
import { LandingStyleSwitcher, type LandingVariant } from './components/LandingStyleSwitcher';
import { OverviewModule } from './components/OverviewModule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { canUserAccessTab, computeEffectivePermissions } from './data/rbacData';
import { ADMIN_ALERT_ROLES } from './store/attendanceActions';
import { useErpStore } from './store/erpStore';
import { NavSection } from './types/erp';
import { formatDisplayDate, getIndianFyLabel } from './utils/erpHelpers';
import { lazyWithRetry } from './utils/lazyWithRetry';
import {
  getCurrentHistoryDepth,
  parseHashRoute,
  pushAppRoute,
  replaceAppRoute,
  useBackDismiss,
} from './utils/navigationHistory';

const LANDING_VARIANT_KEY = 'apex_tvs_landing_variant_v1';

// Lazy-load both landing variants so users only download the active showroom layout
const TvsRideNextLanding = lazyWithRetry(() =>
  import('./components/TvsRideNextLanding').then((m) => ({ default: m.TvsRideNextLanding }))
);
const TvsShowcaseExperience = lazyWithRetry(() =>
  import('./components/TvsShowcaseExperience').then((m) => ({ default: m.TvsShowcaseExperience }))
);

// Route-level code splitting with automatic retry/recovery on transient chunk errors
const AccountsModule = lazyWithRetry(() =>
  import('./components/AccountsModule').then((m) => ({ default: m.AccountsModule }))
);
const ActionQueueDrawer = lazyWithRetry(() =>
  import('./components/ActionQueueDrawer').then((m) => ({ default: m.ActionQueueDrawer }))
);
const AiCopilotPanel = lazyWithRetry(() =>
  import('./components/AiCopilotPanel').then((m) => ({ default: m.AiCopilotPanel }))
);
const AttendanceModule = lazyWithRetry(() =>
  import('./components/AttendanceModule').then((m) => ({ default: m.AttendanceModule }))
);
const BillingDeskModule = lazyWithRetry(() =>
  import('./components/BillingDeskModule').then((m) => ({ default: m.BillingDeskModule }))
);
const CrmModule = lazyWithRetry(() =>
  import('./components/CrmModule').then((m) => ({ default: m.CrmModule }))
);
const DocumentModal = lazyWithRetry(() =>
  import('./components/DocumentModal').then((m) => ({ default: m.DocumentModal }))
);
const ExternalPortalsModule = lazyWithRetry(() =>
  import('./components/ExternalPortalsModule').then((m) => ({ default: m.ExternalPortalsModule }))
);
const GlobalSearchModal = lazyWithRetry(() =>
  import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const CashierWorkbench = lazyWithRetry(() =>
  import('./components/FrontlineWorkbenches').then((m) => ({ default: m.CashierWorkbench }))
);
const SalesExecutiveWorkbench = lazyWithRetry(() =>
  import('./components/FrontlineWorkbenches').then((m) => ({ default: m.SalesExecutiveWorkbench }))
);
const ServiceAdvisorWorkbench = lazyWithRetry(() =>
  import('./components/FrontlineWorkbenches').then((m) => ({ default: m.ServiceAdvisorWorkbench }))
);
const StorekeeperWorkbench = lazyWithRetry(() =>
  import('./components/FrontlineWorkbenches').then((m) => ({ default: m.StorekeeperWorkbench }))
);
const TechnicianWorkbench = lazyWithRetry(() =>
  import('./components/FrontlineWorkbenches').then((m) => ({ default: m.TechnicianWorkbench }))
);
const InternalAuditWorkspace = lazyWithRetry(() =>
  import('./components/ManagementWorkspaces').then((m) => ({ default: m.InternalAuditWorkspace }))
);
const ServiceManagerBoard = lazyWithRetry(() =>
  import('./components/ManagementWorkspaces').then((m) => ({ default: m.ServiceManagerBoard }))
);
const SuperAdminControlCentre = lazyWithRetry(() =>
  import('./components/ManagementWorkspaces').then((m) => ({ default: m.SuperAdminControlCentre }))
);
const MovementChainModule = lazyWithRetry(() =>
  import('./components/MovementChainModule').then((m) => ({ default: m.MovementChainModule }))
);
const ReportsModule = lazyWithRetry(() =>
  import('./components/ReportsModule').then((m) => ({ default: m.ReportsModule }))
);
const ShowroomModule = lazyWithRetry(() =>
  import('./components/ShowroomModule').then((m) => ({ default: m.ShowroomModule }))
);
const SparesModule = lazyWithRetry(() =>
  import('./components/SparesModule').then((m) => ({ default: m.SparesModule }))
);
const TabletPinModal = lazyWithRetry(() =>
  import('./components/TabletPinModal').then((m) => ({ default: m.TabletPinModal }))
);
const TvsLedgerModule = lazyWithRetry(() =>
  import('./components/TvsLedgerModule').then((m) => ({ default: m.TvsLedgerModule }))
);
const UsersRbacModule = lazyWithRetry(() =>
  import('./components/UsersRbacModule').then((m) => ({ default: m.UsersRbacModule }))
);
const WarrantyModule = lazyWithRetry(() =>
  import('./components/WarrantyModule').then((m) => ({ default: m.WarrantyModule }))
);
const WorkshopModule = lazyWithRetry(() =>
  import('./components/WorkshopModule').then((m) => ({ default: m.WorkshopModule }))
);

const prefetchedTabs = new Set<string>();
const TAB_PREFETCHERS: Partial<Record<NavSection, () => Promise<unknown>>> = {
  accounts: () => import('./components/AccountsModule'),
  ai_chat: () => import('./components/AiCopilotPanel'),
  attendance: () => import('./components/AttendanceModule'),
  billing: () => import('./components/BillingDeskModule'),
  crm: () => import('./components/CrmModule'),
  external_portals: () => import('./components/ExternalPortalsModule'),
  movements: () => import('./components/MovementChainModule'),
  reports: () => import('./components/ReportsModule'),
  showroom: () => import('./components/ShowroomModule'),
  spares: () => import('./components/SparesModule'),
  tvs_ledger: () => import('./components/TvsLedgerModule'),
  users_rbac: () => import('./components/UsersRbacModule'),
  warranty: () => import('./components/WarrantyModule'),
  workshop: () => import('./components/WorkshopModule'),
};

function prefetchTabChunk(id: NavSection): void {
  if (prefetchedTabs.has(id)) return;
  const loader = TAB_PREFETCHERS[id];
  if (!loader) return;
  prefetchedTabs.add(id);
  void loader().catch(() => {
    prefetchedTabs.delete(id);
  });
}

function ModuleLoadingFallback() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
      Loading module...
    </div>
  );
}

interface NavItem {
  id: NavSection;
  label: string;
  sectionTitle: string;
  group:
    | 'Role Workspace'
    | 'Operations'
    | 'Claims & Inventory'
    | 'Bookkeeping & Reports'
    | 'Governance & Portals';
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'workbench',
    label: 'My Workbench',
    sectionTitle: 'Role-Specific Task Workbench',
    group: 'Role Workspace',
    icon: Smartphone,
  },
  {
    id: 'overview',
    label: 'Command Center',
    sectionTitle: 'Executive Overview & Leakage Controls',
    group: 'Operations',
    icon: LayoutDashboard,
  },
  {
    id: 'billing',
    label: 'Billing & Cashier',
    sectionTitle: 'Unified Billing Desk, Payment Counter & QR Invoices',
    group: 'Operations',
    icon: Receipt,
  },
  {
    id: 'attendance',
    label: 'Geo-Attendance',
    sectionTitle: 'Geo-Fenced Staff Attendance & Real-Time Admin Alerts',
    group: 'Operations',
    icon: MapPin,
  },
  {
    id: 'movements',
    label: 'Movement Chain',
    sectionTitle: 'Work & Paper Movement Chain (Custody & Gate Controls)',
    group: 'Operations',
    icon: ArrowRightLeft,
  },
  {
    id: 'showroom',
    label: 'Showroom & VINs',
    sectionTitle: 'Showroom Sales, Bookings, Finance, Vahan & HSRP',
    group: 'Operations',
    icon: Bike,
  },
  {
    id: 'workshop',
    label: 'Service Workshop',
    sectionTitle: 'Workshop Job Cards & Split Billing',
    group: 'Operations',
    icon: Wrench,
  },
  {
    id: 'ai_chat',
    label: 'AI Copilot',
    sectionTitle: 'Multi-Turn Gemini Dealership AI Copilot',
    group: 'Operations',
    icon: MessageSquareText,
  },
  {
    id: 'warranty',
    label: 'Warranty & Free Svc',
    sectionTitle: 'Warranty Claims, Free Service & GST Compliance',
    group: 'Claims & Inventory',
    icon: ShieldCheck,
  },
  {
    id: 'spares',
    label: 'Spare Parts Store',
    sectionTitle: 'Spare Parts Inventory, Vouchers & OTC Sales',
    group: 'Claims & Inventory',
    icon: Package,
  },
  {
    id: 'crm',
    label: 'CRM & VIN History',
    sectionTitle: 'Customers & Permanent Vehicle Service History',
    group: 'Claims & Inventory',
    icon: Users,
  },
  {
    id: 'accounts',
    label: 'Bookkeeping & GST',
    sectionTitle: 'General Ledger, Trial Balance, P&L, GSTR-1/2B & Tally XML',
    group: 'Bookkeeping & Reports',
    icon: BookOpen,
  },
  {
    id: 'tvs_ledger',
    label: 'TVS Current Account',
    sectionTitle: 'TVS Motor Company Reconciliation Ledger',
    group: 'Bookkeeping & Reports',
    icon: Building2,
  },
  {
    id: 'reports',
    label: 'Reports Engine',
    sectionTitle: '8-Category Dealership Analytics & CSV Export',
    group: 'Bookkeeping & Reports',
    icon: BarChart3,
  },
  {
    id: 'users_rbac',
    label: 'Users & RBAC',
    sectionTitle: 'Multi-Role RBAC, Approval Limits, Devices & PIN Security',
    group: 'Governance & Portals',
    icon: Shield,
  },
  {
    id: 'external_portals',
    label: 'External Portals (7)',
    sectionTitle: 'Scoped External Customer & Partner Portals',
    group: 'Governance & Portals',
    icon: Globe,
  },
];

const NAV_GROUPS: NavItem['group'][] = [
  'Role Workspace',
  'Operations',
  'Claims & Inventory',
  'Bookkeeping & Reports',
  'Governance & Portals',
];

export default function App() {
  const store = useErpStore();
  const initialRoute = parseHashRoute();
  const [appMode, setAppMode] = useState<'showcase' | 'erp'>(initialRoute.mode);
  const [landingVariant, setLandingVariant] = useState<LandingVariant>(() => {
    try {
      const saved = window.localStorage.getItem(LANDING_VARIANT_KEY);
      if (saved === 'classic' || saved === 'ride_next') return saved;
    } catch {
      // Ignore storage read error
    }
    return 'ride_next';
  });
  const [activeTab, setActiveTab] = useState<NavSection>(initialRoute.tab);
  const [historyDepth, setHistoryDepth] = useState<number>(() => getCurrentHistoryDepth());
  const [activeDoc, setActiveDoc] = useState<ActiveDocument>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const handleChangeLandingVariant = useCallback((next: LandingVariant) => {
    setLandingVariant(next);
    try {
      window.localStorage.setItem(LANDING_VARIANT_KEY, next);
    } catch {
      // Ignore storage write error
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Register initial route in browser history and listen for Android/browser Back & Forward
  useEffect(() => {
    const parsed = parseHashRoute();
    const curDepth = getCurrentHistoryDepth();
    replaceAppRoute(parsed.mode, parsed.tab, parsed.subTab, curDepth);
    setHistoryDepth(curDepth);

    const syncFromHistory = () => {
      const next = parseHashRoute();
      setAppMode(next.mode);
      setActiveTab(next.tab);
      setHistoryDepth(getCurrentHistoryDepth());
    };
    const syncDepthOnly = () => {
      setHistoryDepth(getCurrentHistoryDepth());
    };

    window.addEventListener('popstate', syncFromHistory);
    window.addEventListener('hashchange', syncFromHistory);
    window.addEventListener('apex-nav-depth-change', syncDepthOnly);
    return () => {
      window.removeEventListener('popstate', syncFromHistory);
      window.removeEventListener('hashchange', syncFromHistory);
      window.removeEventListener('apex-nav-depth-change', syncDepthOnly);
    };
  }, []);

  // Let Android swipe-back / browser Back close open modals & drawers before navigating pages
  useBackDismiss(Boolean(activeDoc), () => setActiveDoc(null), 'document-modal');
  useBackDismiss(searchOpen, () => setSearchOpen(false), 'global-search');
  useBackDismiss(queueOpen, () => setQueueOpen(false), 'action-queue');
  useBackDismiss(aiDrawerOpen, () => setAiDrawerOpen(false), 'ai-drawer');
  useBackDismiss(pinModalOpen, () => setPinModalOpen(false), 'tablet-pin');
  useBackDismiss(mobileMenuOpen, () => setMobileMenuOpen(false), 'mobile-menu');

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const allowedNavItems = NAV_ITEMS.filter((item) =>
    canUserAccessTab(store.currentUser, item.id)
  );
  const effectiveTab: NavSection = canUserAccessTab(store.currentUser, activeTab)
    ? activeTab
    : (allowedNavItems[0]?.id ?? 'users_rbac');

  const baseNav = NAV_ITEMS.find((n) => n.id === effectiveTab) || NAV_ITEMS[0];
  const currentTitle =
    effectiveTab === 'workbench' ? store.currentPermissions.workbenchTitle : baseNav.sectionTitle;

  const highExceptionCount = store.exceptions.filter((e) => e.severity === 'High').length;
  const pendingApprovalsCount = store.state.approvals.filter(
    (a) => a.status === 'Pending Approval' || a.status === 'Escalated'
  ).length;
  const myPendingMovementsCount = store.state.workflowMovements.filter(
    (m) =>
      m.status === 'Awaiting Acknowledgement' &&
      (store.effectiveRoles.includes(m.toRole) ||
        store.effectiveRoles.includes('Dealer Owner') ||
        store.effectiveRoles.includes('General Manager'))
  ).length;
  const unreadAttendanceAlertsCount = store.effectiveRoles.some((r) =>
    ADMIN_ALERT_ROLES.includes(r)
  )
    ? store.state.adminAttendanceAlerts.filter((a) => !a.acknowledged).length
    : 0;
  const switchableUsers = store.state.users.filter(
    (u) => u.userType === 'System Login' && u.status === 'Active'
  );

  const handleSelectNav = useCallback(
    (id: NavSection) => {
      if (!canUserAccessTab(store.currentUser, id)) return;
      setMobileMenuOpen(false);
      setAppMode('erp');
      setActiveTab(id);
      const depth = pushAppRoute('erp', id);
      setHistoryDepth(depth);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [store.currentUser]
  );

  const handleSwitchUser = (userId: string) => {
    const target = store.state.users.find((u) => u.id === userId);
    store.switchCurrentUser(userId);
    if (target) {
      const firstAllowed = computeEffectivePermissions(target).allowedTabs[0];
      if (firstAllowed) {
        setActiveTab(firstAllowed);
        const depth = pushAppRoute('erp', firstAllowed);
        setHistoryDepth(depth);
      }
    }
  };

  const handleEnterErp = useCallback(
    (targetTab?: NavSection) => {
      const resolvedTab =
        targetTab && canUserAccessTab(store.currentUser, targetTab) ? targetTab : effectiveTab;
      setActiveTab(resolvedTab);
      setAppMode('erp');
      const depth = pushAppRoute('erp', resolvedTab);
      setHistoryDepth(depth);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [effectiveTab, store.currentUser]
  );

  const handleExitToShowcase = useCallback(() => {
    setMobileMenuOpen(false);
    setAppMode('showcase');
    const depth = pushAppRoute('showcase', activeTab);
    setHistoryDepth(depth);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  const handleGoBack = useCallback(() => {
    if (getCurrentHistoryDepth() > 0) {
      window.history.back();
      return;
    }
    // Graceful fallback if user landed directly on an ERP URL without prior in-app history
    if (activeDoc) {
      setActiveDoc(null);
      return;
    }
    if (searchOpen) {
      setSearchOpen(false);
      return;
    }
    if (queueOpen) {
      setQueueOpen(false);
      return;
    }
    if (aiDrawerOpen) {
      setAiDrawerOpen(false);
      return;
    }
    if (pinModalOpen) {
      setPinModalOpen(false);
      return;
    }
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
      return;
    }
    if (appMode === 'erp') {
      const parsed = parseHashRoute();
      if (parsed.subTab) {
        replaceAppRoute('erp', effectiveTab, null, 0);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        return;
      }
      const fallbackTab = allowedNavItems[0]?.id ?? 'overview';
      if (effectiveTab !== fallbackTab && canUserAccessTab(store.currentUser, fallbackTab)) {
        setActiveTab(fallbackTab);
        replaceAppRoute('erp', fallbackTab, null, 0);
        return;
      }
      setAppMode('showcase');
      replaceAppRoute('showcase', effectiveTab, null, 0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [
    activeDoc,
    aiDrawerOpen,
    allowedNavItems,
    appMode,
    effectiveTab,
    mobileMenuOpen,
    pinModalOpen,
    queueOpen,
    searchOpen,
    store.currentUser,
  ]);

  const hasOpenOverlay =
    Boolean(activeDoc) ||
    searchOpen ||
    queueOpen ||
    aiDrawerOpen ||
    pinModalOpen ||
    mobileMenuOpen;
  const canSwipeBack = appMode === 'erp' || historyDepth > 0 || hasOpenOverlay;

  if (appMode === 'showcase') {
    return (
      <>
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#07143a] text-white flex items-center justify-center text-sm font-medium">
              Loading Apex TVS Showroom...
            </div>
          }
        >
          {landingVariant === 'ride_next' ? (
            <TvsRideNextLanding store={store} onEnterErp={handleEnterErp} />
          ) : (
            <TvsShowcaseExperience store={store} onEnterErp={handleEnterErp} />
          )}
        </Suspense>
        <LandingStyleSwitcher
          variant={landingVariant}
          onChangeVariant={handleChangeLandingVariant}
          onOpenErp={() => handleEnterErp('overview')}
        />
        <EdgeSwipeBackOverlay enabled={canSwipeBack} onBack={handleGoBack} label="Back" />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Enterprise Sidebar (252px fixed on desktop) — TVS Midnight Navy Rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[252px] tvs-navy-rail text-slate-100 flex flex-col border-r border-white/10 transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={handleExitToShowcase}
            className="flex items-center gap-2.5 min-w-0 text-left group"
            title="Return to Apex TVS Showroom Experience"
          >
            <span
              className="w-6 h-6 rounded-md bg-[#d91b38] flex items-center justify-center text-[11px] font-display font-bold text-white shadow-[0_0_16px_rgba(217,27,56,0.45)] shrink-0"
              aria-hidden="true"
            >
              T
            </span>
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 group-hover:text-[#fda4b6] transition-colors">
              Apex TVS ERP
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Dealership modules">
          {NAV_GROUPS.map((group) => {
            const groupItems = allowedNavItems.filter((i) => i.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group} className="space-y-1">
                <div className="px-3 text-[11px] font-medium text-slate-400 tracking-wide">
                  {group}
                </div>
                {groupItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = effectiveTab === item.id;
                  const displayLabel =
                    item.id === 'workbench' ? store.currentPermissions.workbenchTitle : item.label;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => prefetchTabChunk(item.id)}
                      onFocus={() => prefetchTabChunk(item.id)}
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#d91b38] text-white shadow-[0_0_20px_rgba(217,27,56,0.3)]'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span className="truncate">{displayLabel}</span>
                      </span>
                      {item.id === 'overview' && highExceptionCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? 'text-rose-100' : 'text-[#fda4b6]'
                          }`}
                        >
                          {highExceptionCount}
                        </span>
                      )}
                      {item.id === 'attendance' && unreadAttendanceAlertsCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? 'text-rose-100' : 'text-[#fda4b6]'
                          }`}
                        >
                          {unreadAttendanceAlertsCount}
                        </span>
                      )}
                      {item.id === 'movements' && myPendingMovementsCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? 'text-rose-100' : 'text-[#fda4b6]'
                          }`}
                        >
                          {myPendingMovementsCount}
                        </span>
                      )}
                      {item.id === 'users_rbac' && pendingApprovalsCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? 'text-rose-100' : 'text-[#fda4b6]'
                          }`}
                        >
                          {pendingApprovalsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Active Named Login & Live RBAC Role Switcher (Locked in Production Role Lock mode) */}
        <div className="px-4 py-3 border-t border-white/10 bg-black/25 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-400">
              {store.isRoleLockedToGoogle ? 'Bound Staff Identity' : 'Active Role Session'}
            </span>
            <span className="font-mono text-[10px] text-slate-500 truncate">
              @{store.currentUser.username}
            </span>
          </div>
          {store.isRoleLockedToGoogle ? (
            <div className="w-full bg-white/[0.06] border border-white/15 rounded-md px-2.5 py-1.5 text-xs text-slate-100 flex items-center justify-between gap-2">
              <span className="truncate">
                {store.currentUser.role} — {store.currentUser.fullName}
              </span>
              <Lock className="w-3 h-3 text-[#fda4b6] shrink-0" />
            </div>
          ) : (
            <select
              aria-label="Switch active named user and RBAC role"
              value={store.currentUser.id}
              onChange={(e) => handleSwitchUser(e.target.value)}
              className="w-full bg-[#101e44] border border-white/15 rounded-md px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-[#d91b38]"
            >
              {switchableUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.role} — {u.fullName}
                </option>
              ))}
            </select>
          )}
          <div className="text-[11px] text-slate-400 truncate">
            {store.effectiveRoles.length > 1
              ? `${store.effectiveRoles.length} active roles · `
              : ''}
            {store.currentPermissions.primaryDevice} · {allowedNavItems.length} view
            {allowedNavItems.length === 1 ? '' : 's'}
          </div>
        </div>

        {/* Cloud Persistence & Google Auth Account Control */}
        <div className="px-4 py-3 border-t border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Cloud className="w-3.5 h-3.5 text-[#fda4b6] shrink-0" />
              Cloud Sync
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {store.authUser
                ? store.cloudSyncStatus === 'syncing'
                  ? 'Syncing...'
                  : store.cloudSyncStatus === 'error'
                  ? 'Retry needed'
                  : 'Per-Record Synced'
                : 'Local Mode'}
            </span>
          </div>
          {store.authUser ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300 truncate">
                {store.authUser.displayName || store.authUser.email}
              </span>
              <button
                type="button"
                onClick={store.signOutGoogle}
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-slate-200 bg-white/[0.08] hover:bg-white/[0.14] rounded whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3 h-3" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={store.signInGoogle}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-md transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In with Google
            </button>
          )}
        </div>

        {/* Quiet Dealership Tenant Identity Footer */}
        <div className="px-4 py-3 border-t border-white/10 text-[11px] text-slate-400 space-y-0.5">
          <div className="font-medium text-white truncate">
            {store.activeTenant.dealershipName}
          </div>
          <div className="font-mono text-slate-300 truncate">
            {store.activeTenant.dealerCode} · {store.activeTenant.tier}
          </div>
          <div className="font-mono text-slate-500 truncate">GSTIN {store.activeTenant.gstin}</div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-[2px] w-full tvs-racing-bar shrink-0 no-print" aria-hidden="true" />
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Top Bar */}
        <header className="h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 lg:hidden"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleGoBack}
              aria-label="Go back to previous page"
              title="Go back to previous page (or swipe from screen edge on mobile)"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100/90 hover:bg-slate-200/80 hover:text-slate-900 border border-slate-200/80 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0 hidden md:inline">
                {store.currentUser.role}
              </span>
              <span className="text-slate-300 hidden md:inline" aria-hidden="true">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden xl:inline font-mono text-xs text-slate-500 whitespace-nowrap">
              {getIndianFyLabel()} · {formatDisplayDate()}
            </span>
            <button
              type="button"
              onClick={handleExitToShowcase}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0f1f4b] bg-white border border-slate-300 rounded-md hover:border-[#d91b38] hover:text-[#d91b38] transition-colors whitespace-nowrap shrink-0"
              title="Switch to Customer TVS Showroom Showcase"
            >
              <Bike className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Showroom</span>
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Shared Tablet PIN Lock & Quick Staff Switch"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Tablet PIN</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Search VIN, Reg No, Job Card, Customer, or Part (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Search</span>
              <span className="hidden md:inline font-mono text-[10px] text-slate-400">⌘K</span>
            </button>
            <button
              type="button"
              onClick={() => setQueueOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Open Role Action Queue (Custody Sign-Offs & Approvals)"
            >
              <Bell className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Queue</span>
              {myPendingMovementsCount + pendingApprovalsCount > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-700">
                  {myPendingMovementsCount + pendingApprovalsCount}
                </span>
              )}
            </button>
            {canUserAccessTab(store.currentUser, 'ai_chat') && effectiveTab !== 'ai_chat' && (
              <button
                type="button"
                onClick={() => setAiDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0f1f4b] hover:bg-[#17274d] border border-[#d91b38]/40 rounded-md transition-colors whitespace-nowrap shrink-0"
                title="Open Apex TVS Gemini AI Copilot"
              >
                <MessageSquareText className="w-3.5 h-3.5 text-[#fda4b6]" />
                <span className="hidden sm:inline">AI Copilot</span>
              </button>
            )}
            <button
              type="button"
              onClick={store.resetDemoData}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Restore initial balanced dealership dataset"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Reset</span>
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {store.lastGuardNotice && (
            <div
              className={`mb-5 bg-white border rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                store.lastGuardNotice.level === 'blocked'
                  ? 'border-red-300 text-red-800'
                  : store.lastGuardNotice.level === 'success'
                  ? 'border-emerald-300 text-emerald-800'
                  : 'border-amber-300 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {store.lastGuardNotice.level === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      store.lastGuardNotice.level === 'blocked' ? 'text-red-600' : 'text-amber-600'
                    }`}
                  />
                )}
                <span>{store.lastGuardNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={store.clearGuardNotice}
                aria-label="Dismiss notice"
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {store.currentPermissions.isReadOnly && (
            <div className="mb-5 bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                <strong className="font-semibold text-slate-900">Read-Only Internal Audit Mode</strong> ·
                Signed in as {store.currentUser.fullName} ({store.currentUser.role}). Ledgers, GST
                returns, TVS statements, and audit trails are inspectable; transaction writes are locked
                (Flagging exceptions for audit review remains enabled).
              </span>
            </div>
          )}

          {store.currentPermissions.financialDataIsolated && (
            <div className="mb-5 bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
              <Shield className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <span>
                <strong className="font-semibold text-slate-900">
                  Platform Super Administrator Isolation
                </strong>{' '}
                · Dealership financial statements, sales invoices, and cashbooks are strictly
                isolated from platform staff. Access is restricted to tenant provisioning,
                licensing, and timed diagnostic grants.
              </span>
            </div>
          )}

          <Suspense fallback={<ModuleLoadingFallback />}>
            {/* Role-Specific Task-First Workbenches on Shared Engine */}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Technician' && (
              <TechnicianWorkbench store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Cashier' && (
              <CashierWorkbench store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Storekeeper' && (
              <StorekeeperWorkbench store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Sales Executive' && (
              <SalesExecutiveWorkbench store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Service Advisor' && (
              <ServiceAdvisorWorkbench store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Service Manager' && (
              <ServiceManagerBoard store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Internal Auditor' && (
              <InternalAuditWorkspace store={store} />
            )}
            {effectiveTab === 'workbench' && store.currentUser.role === 'Super Administrator' && (
              <SuperAdminControlCentre store={store} />
            )}

            {/* Full Dealership ERP Modules (Permission-Scoped & Lazy-Loaded) */}
            {effectiveTab === 'overview' && (
              <OverviewModule store={store} onNavigate={handleSelectNav} />
            )}
            {effectiveTab === 'billing' && (
              <BillingDeskModule
                store={store}
                onOpenDocument={setActiveDoc}
                onNavigate={handleSelectNav}
              />
            )}
            {effectiveTab === 'attendance' && <AttendanceModule store={store} />}
            {effectiveTab === 'movements' && (
              <MovementChainModule store={store} onOpenDocument={setActiveDoc} />
            )}
            {effectiveTab === 'showroom' && (
              <ShowroomModule store={store} onOpenDocument={setActiveDoc} />
            )}
            {effectiveTab === 'workshop' && (
              <WorkshopModule store={store} onOpenDocument={setActiveDoc} />
            )}
            {effectiveTab === 'ai_chat' && <AiCopilotPanel store={store} mode="page" />}
            {effectiveTab === 'warranty' && <WarrantyModule store={store} />}
            {effectiveTab === 'spares' && (
              <SparesModule store={store} onOpenDocument={setActiveDoc} />
            )}
            {effectiveTab === 'accounts' && (
              <AccountsModule store={store} onOpenDocument={setActiveDoc} />
            )}
            {effectiveTab === 'tvs_ledger' && <TvsLedgerModule store={store} />}
            {effectiveTab === 'crm' && <CrmModule store={store} />}
            {effectiveTab === 'reports' && <ReportsModule store={store} />}
            {effectiveTab === 'users_rbac' && <UsersRbacModule store={store} />}
            {effectiveTab === 'external_portals' && (
              <ExternalPortalsModule store={store} onOpenDocument={setActiveDoc} />
            )}
          </Suspense>
        </main>
      </div>

      {/* Lazy-Loaded Modals & Drawers */}
      <Suspense fallback={null}>
        {activeDoc && (
          <DocumentModal doc={activeDoc} store={store} onClose={() => setActiveDoc(null)} />
        )}

        {searchOpen && (
          <GlobalSearchModal
            open={searchOpen}
            store={store}
            onClose={() => setSearchOpen(false)}
            onNavigate={handleSelectNav}
            onOpenDocument={setActiveDoc}
          />
        )}

        {queueOpen && (
          <ActionQueueDrawer
            open={queueOpen}
            store={store}
            onClose={() => setQueueOpen(false)}
            onNavigate={handleSelectNav}
          />
        )}

        {aiDrawerOpen && (
          <AiCopilotPanel
            store={store}
            mode="drawer"
            open={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
          />
        )}

        {pinModalOpen && (
          <TabletPinModal
            open={pinModalOpen}
            store={store}
            onClose={() => setPinModalOpen(false)}
            onSwitchedUser={(uid) => {
              const target = store.state.users.find((u) => u.id === uid);
              if (target) {
                const firstAllowed = computeEffectivePermissions(target).allowedTabs[0];
                if (firstAllowed) setActiveTab(firstAllowed);
              }
            }}
          />
        )}
      </Suspense>

      <EdgeSwipeBackOverlay enabled={canSwipeBack} onBack={handleGoBack} label="Back" />
      <OfflineIndicator />

      {/* Real-Time Admin Check-In Notification Toast */}
      {store.liveAdminAlert &&
        store.effectiveRoles.some((r) => ADMIN_ALERT_ROLES.includes(r)) && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 w-[360px] max-w-[calc(100vw-2rem)] bg-white border border-slate-300 rounded-lg shadow-lg p-4 space-y-2.5 no-print"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin
                  className={`w-4 h-4 shrink-0 ${
                    store.liveAdminAlert.eventType === 'OUTSIDE_FENCE'
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }`}
                />
                <span className="text-xs font-semibold text-slate-900 truncate">
                  {store.liveAdminAlert.eventType === 'OUTSIDE_FENCE'
                    ? 'Outside Geofence Check-In'
                    : store.liveAdminAlert.eventType === 'CHECK_OUT'
                    ? 'Live Staff Check-Out'
                    : 'Real-Time Staff Check-In'}
                </span>
              </div>
              <button
                type="button"
                onClick={store.dismissLiveAdminAlert}
                aria-label="Dismiss live attendance alert"
                className="p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{store.liveAdminAlert.message}</p>
            <div className="font-mono text-[11px] text-slate-500">
              {store.liveAdminAlert.timestamp} · {store.liveAdminAlert.distanceMeters} m from campus
            </div>
            <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  handleSelectNav('attendance');
                  store.dismissLiveAdminAlert();
                }}
                className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md whitespace-nowrap"
              >
                View on Map
              </button>
              <button
                type="button"
                onClick={() => {
                  store.acknowledgeAttendanceAlert(store.liveAdminAlert!.id);
                  store.dismissLiveAdminAlert();
                }}
                className="px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
              >
                Acknowledge
              </button>
            </div>
          </div>
        )}
    </div>
  );
}
