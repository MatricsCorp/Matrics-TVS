import { UserRecord } from '../types/erp';

const PIN_PEPPER = 'apex-tvs-3s-tablet-pin-v1';

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

/**
 * Hashes a 4-6 digit staff PIN with a per-user salt using Web Crypto SHA-256.
 * Plaintext PINs are never persisted to localStorage or Firestore.
 */
export async function hashStaffPin(userId: string, pin: string): Promise<string> {
  const normalized = pin.trim();
  if (!isValidPinFormat(normalized)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const payload = `${PIN_PEPPER}:${userId}:${normalized}`;
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(payload));
  return `sha256:v1:${toHex(digest)}`;
}

export async function verifyStaffPin(user: UserRecord, pin: string): Promise<boolean> {
  if (!user.pinHash) return false;
  if (!isValidPinFormat(pin)) return false;
  const candidate = await hashStaffPin(user.id, pin);
  // Constant-time string comparison
  if (candidate.length !== user.pinHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ user.pinHash.charCodeAt(i);
  }
  return diff === 0;
}

export function getDeviceFingerprintSummary(): {
  deviceId: string;
  label: string;
  platform: string;
  fingerprint: string;
} {
  const storageKey = 'apex_tvs_device_id_v1';
  let deviceId = '';
  try {
    deviceId = window.localStorage.getItem(storageKey) || '';
    if (!deviceId) {
      deviceId = `DEV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      window.localStorage.setItem(storageKey, deviceId);
    }
  } catch {
    deviceId = 'DEV-SESSION';
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isTablet = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua);
  const platform = isAndroid
    ? isTablet
      ? 'Android Tablet'
      : 'Android Mobile'
    : isIOS
      ? isTablet
        ? 'iPadOS'
        : 'iOS'
      : 'Desktop Browser';

  const screenInfo =
    typeof window !== 'undefined' ? `${window.screen?.width || 0}x${window.screen?.height || 0}` : '0x0';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

  return {
    deviceId,
    label: `${platform} (${deviceId.slice(-4)})`,
    platform,
    fingerprint: `${platform} · ${screenInfo} · ${tz}`,
  };
}
