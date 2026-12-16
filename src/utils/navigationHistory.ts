import { useCallback, useEffect, useRef, useState } from 'react';
import { NavSection } from '../types/erp';

export const VALID_NAV_SECTIONS: readonly NavSection[] = [
  'workbench',
  'overview',
  'billing',
  'attendance',
  'movements',
  'showroom',
  'workshop',
  'ai_chat',
  'warranty',
  'spares',
  'crm',
  'accounts',
  'tvs_ledger',
  'reports',
  'users_rbac',
  'external_portals',
] as const;

export interface ParsedHashRoute {
  mode: 'showcase' | 'erp';
  tab: NavSection;
  subTab: string | null;
}

export interface ApexHistoryState {
  __apexNav?: true;
  __apexModal?: string;
  depth?: number;
  mode?: 'showcase' | 'erp';
  tab?: NavSection;
  subTab?: string | null;
}

function isValidNavSection(value: string): value is NavSection {
  return (VALID_NAV_SECTIONS as readonly string[]).includes(value);
}

export function parseHashRoute(hashStr?: string): ParsedHashRoute {
  const raw = (hashStr ?? (typeof window !== 'undefined' ? window.location.hash : ''))
    .replace(/^#\/?/, '')
    .trim();

  if (!raw || raw === 'showcase') {
    return { mode: 'showcase', tab: 'overview', subTab: null };
  }

  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'erp') {
    const tabCandidate = parts[1] || 'overview';
    const tab: NavSection = isValidNavSection(tabCandidate) ? tabCandidate : 'overview';
    const subTab = parts[2] ? decodeURIComponent(parts[2]) : null;
    return { mode: 'erp', tab, subTab };
  }

  if (isValidNavSection(parts[0])) {
    return {
      mode: 'erp',
      tab: parts[0],
      subTab: parts[1] ? decodeURIComponent(parts[1]) : null,
    };
  }

  return { mode: 'showcase', tab: 'overview', subTab: null };
}

export function buildHashRoute(
  mode: 'showcase' | 'erp',
  tab: NavSection,
  subTab?: string | null
): string {
  if (mode === 'showcase') return '#/showcase';
  if (subTab) return `#/erp/${tab}/${encodeURIComponent(subTab)}`;
  return `#/erp/${tab}`;
}

export function getCurrentHistoryDepth(): number {
  if (typeof window === 'undefined') return 0;
  const st = window.history.state as ApexHistoryState | null;
  return typeof st?.depth === 'number' && Number.isFinite(st.depth) ? st.depth : 0;
}

export function pushAppRoute(
  mode: 'showcase' | 'erp',
  tab: NavSection,
  subTab?: string | null
): number {
  if (typeof window === 'undefined') return 0;
  const targetHash = buildHashRoute(mode, tab, subTab);
  const currentHash = window.location.hash || '#/showcase';
  const curState = (window.history.state as ApexHistoryState | null) || {};
  const curDepth = getCurrentHistoryDepth();

  // If navigating to a new page from inside an open drawer/modal (e.g. mobile menu or search),
  // replace the temporary modal history entry so swiping back returns to the previous page.
  if (curState.__apexModal) {
    const nextState: ApexHistoryState = {
      __apexNav: true,
      depth: Math.max(1, curDepth),
      mode,
      tab,
      subTab: subTab ?? null,
    };
    try {
      window.history.replaceState(nextState, '', targetHash);
    } catch {
      window.location.hash = targetHash;
    }
    return nextState.depth ?? 1;
  }

  // Avoid pushing duplicate identical consecutive entries
  if (currentHash === targetHash && curState.__apexNav) {
    return curDepth;
  }

  const nextDepth = curDepth + 1;
  const nextState: ApexHistoryState = {
    __apexNav: true,
    depth: nextDepth,
    mode,
    tab,
    subTab: subTab ?? null,
  };
  try {
    window.history.pushState(nextState, '', targetHash);
  } catch {
    window.location.hash = targetHash;
  }
  return nextDepth;
}

export function replaceAppRoute(
  mode: 'showcase' | 'erp',
  tab: NavSection,
  subTab?: string | null,
  depth = 0
): void {
  if (typeof window === 'undefined') return;
  const targetHash = buildHashRoute(mode, tab, subTab);
  const nextState: ApexHistoryState = {
    __apexNav: true,
    depth,
    mode,
    tab,
    subTab: subTab ?? null,
  };
  try {
    window.history.replaceState(nextState, '', targetHash);
  } catch {
    // Ignore restricted history API in strict sandboxes
  }
}

/**
 * Syncs a module's internal sub-tab state with browser history & URL hash (#/erp/<moduleId>/<subTab>)
 * so Android swipe-back, hardware Back, browser Back, and the ERP Back button step back cleanly.
 */
export function useHistorySubTab<T extends string>(
  moduleId: NavSection,
  defaultValue: T,
  validValues?: readonly T[]
): [T, (next: T) => void] {
  const resolveFromHash = useCallback((): T => {
    const parsed = parseHashRoute();
    if (parsed.mode === 'erp' && parsed.tab === moduleId && parsed.subTab) {
      if (!validValues || (validValues as readonly string[]).includes(parsed.subTab)) {
        return parsed.subTab as T;
      }
    }
    return defaultValue;
  }, [moduleId, defaultValue, validValues]);

  const [value, setValueState] = useState<T>(resolveFromHash);
  const valueRef = useRef<T>(value);
  valueRef.current = value;

  useEffect(() => {
    const syncFromHistory = () => {
      const next = resolveFromHash();
      if (next !== valueRef.current) {
        setValueState(next);
      }
    };
    window.addEventListener('popstate', syncFromHistory);
    window.addEventListener('hashchange', syncFromHistory);
    return () => {
      window.removeEventListener('popstate', syncFromHistory);
      window.removeEventListener('hashchange', syncFromHistory);
    };
  }, [resolveFromHash]);

  const setSubTab = useCallback(
    (next: T) => {
      if (next === valueRef.current) return;
      setValueState(next);
      pushAppRoute('erp', moduleId, next);
      window.dispatchEvent(new CustomEvent('apex-nav-depth-change'));
    },
    [moduleId]
  );

  return [value, setSubTab];
}

/**
 * Registers an open modal/drawer/menu with the browser history stack so that
 * Android back swipe or browser Back closes the overlay instead of leaving the page.
 */
export function useBackDismiss(isOpen: boolean, onClose: () => void, modalKey: string): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pushedRef = useRef(false);
  const closedByPopRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isOpen && !pushedRef.current) {
      pushedRef.current = true;
      closedByPopRef.current = false;
      const prevState = (window.history.state as ApexHistoryState | null) || {};
      const nextDepth = getCurrentHistoryDepth() + 1;
      const modalState: ApexHistoryState = {
        ...prevState,
        __apexNav: true,
        __apexModal: modalKey,
        depth: nextDepth,
      };
      try {
        window.history.pushState(modalState, '', window.location.hash || '#/showcase');
        window.dispatchEvent(new CustomEvent('apex-nav-depth-change'));
      } catch {
        // Ignore restricted history API
      }
    } else if (!isOpen && pushedRef.current) {
      pushedRef.current = false;
      if (!closedByPopRef.current) {
        const cur = window.history.state as ApexHistoryState | null;
        if (cur?.__apexModal === modalKey) {
          try {
            window.history.back();
          } catch {
            // Ignore
          }
        }
      }
      closedByPopRef.current = false;
    }
  }, [isOpen, modalKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePop = () => {
      if (!pushedRef.current) return;
      const cur = window.history.state as ApexHistoryState | null;
      if (cur?.__apexModal !== modalKey) {
        closedByPopRef.current = true;
        pushedRef.current = false;
        onCloseRef.current();
      }
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [isOpen, modalKey]);
}
