import { UserRecord } from '../types/erp';

const PIN_PEPPER = 'apex-tvs-3s-tablet-pin-v1';
const PBKDF2_ITERATIONS = 100_000;

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function fromHex(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(userId: string, pin: string, saltBytes: Uint8Array): Promise<string> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`${PIN_PEPPER}:${userId}:${pin}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(saltBytes),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return toHex(bits);
}

async function legacySha256V1(userId: string, pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${PIN_PEPPER}:${userId}:${pin}`));
  return `sha256:v1:${toHex(digest)}`;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

/**
 * Hashes a 4-6 digit staff PIN with PBKDF2-SHA256 (100,000 iterations + random 16-byte salt).
 * Plaintext PINs are never persisted to localStorage or Firestore.
 */
export async function hashStaffPin(userId: string, pin: string): Promise<string> {
  const normalized = pin.trim();
  if (!isValidPinFormat(normalized)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const derivedHex = await derivePbkdf2Hex(userId, normalized, salt);
  return `pbkdf2:v2:${toHex(salt)}:${derivedHex}`;
}

export async function verifyStaffPin(user: UserRecord, pin: string): Promise<boolean> {
  if (!user.pinHash) return false;
  const normalized = pin.trim();
  if (!isValidPinFormat(normalized)) return false;

  if (user.pinHash.startsWith('pbkdf2:v2:')) {
    const parts = user.pinHash.split(':');
    if (parts.length !== 4) return false;
    const salt = fromHex(parts[2]);
    if (!salt) return false;
    const candidateHex = await derivePbkdf2Hex(user.id, normalized, salt);
    return constantTimeEquals(candidateHex, parts[3]);
  }

  // Backward-compatible verification for existing v1 seeded/stored hashes
  const candidateLegacy = await legacySha256V1(user.id, normalized);
  return constantTimeEquals(candidateLegacy, user.pinHash);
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
      const randBytes = new Uint8Array(4);
      crypto.getRandomValues(randBytes);
      deviceId = `DEV-${toHex(randBytes).toUpperCase()}`;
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
