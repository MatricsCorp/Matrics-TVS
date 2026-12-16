import { ComponentType, lazy, LazyExoticComponent } from 'react';

const RELOAD_GUARD_KEY = 'apex_tvs_chunk_reload_ts';
const RELOAD_COOLDOWN_MS = 25_000;

export function isChunkLoadError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Loading chunk [\d\w-]+ failed/i.test(msg) ||
    /ChunkLoadError/i.test(msg) ||
    /Outdated Optimize Dep/i.test(msg)
  );
}

/**
 * Triggers a single safe page reload (at most once per 25s) to recover from stale
 * Vite dev-server dep hashes or newly deployed chunk filenames without reload loops.
 */
export function triggerSafeChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastTs = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    const now = Date.now();
    if (!Number.isFinite(lastTs) || now - lastTs > RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // sessionStorage unavailable (e.g. restricted iframe storage); skip auto-reload
  }
  return false;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Resilient React.lazy wrapper that retries transient dynamic import failures and
 * falls back to a safe single reload when Vite optimized deps or chunks change.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 2
): LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (!isChunkLoadError(err)) {
          throw err;
        }
        if (attempt < retries) {
          await wait(350 * (attempt + 1));
        }
      }
    }

    if (isChunkLoadError(lastError) && triggerSafeChunkReload()) {
      // Hold Suspense fallback while the browser reloads fresh module assets
      return new Promise<{ default: T }>(() => {});
    }
    throw lastError;
  });
}
