import type { Dispatch, SetStateAction } from 'react';
import type { User } from 'firebase/auth';

const loadFirestoreSync = () => import('../services/firestoreSync');
import {
  AdminAttendanceAlert,
  AttendancePunch,
  ErpState,
  GeofenceConfig,
  UserRecord,
  UserRole,
} from '../types/erp';
import {
  evaluateStoreGuard,
  getNowTimestamp,
  getTodayIsoDate,
} from '../utils/erpHelpers';

export const ADMIN_ALERT_ROLES: UserRole[] = [
  'Dealer Owner',
  'General Manager',
  'Sales Manager',
  'Service Manager',
  'Parts Manager',
  'Accounts Manager',
];

export const ATTENDANCE_BROADCAST_CHANNEL = 'apex_tvs_attendance_live';

/** Computes great-circle distance in meters using the Haversine formula. */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/** Formats worked minutes as e.g. "4h 18m". */
export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/** Plays a subtle 2-tone Web Audio alert chime for admins when enabled. */
export function playAdminAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.11);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  } catch {
    // AudioContext may be blocked prior to user gesture
  }
}

/** Triggers a native OS browser notification when permission has been granted. */
export function triggerBrowserAdminNotification(alert: AdminAttendanceAlert): void {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const title =
        alert.eventType === 'OUTSIDE_FENCE'
          ? `Outside Geofence Alert — ${alert.employeeName}`
          : alert.eventType === 'CHECK_OUT'
          ? `Staff Checked Out — ${alert.employeeName}`
          : `Live Check-In — ${alert.employeeName}`;
      new Notification(title, {
        body: alert.message,
        tag: alert.id,
      });
    }
  } catch {
    // Ignore in restricted iframe contexts
  }
}

interface AttendanceActionDeps {
  state: ErpState;
  setState: Dispatch<SetStateAction<ErpState>>;
  currentUser: UserRecord;
  authUser: User | null;
  cloudTenantId: string | null;
  cloudReady: boolean;
  notify: (level: 'blocked' | 'info' | 'success', message: string) => void;
  appendAudit: (
    prev: ErpState,
    action: string,
    module: string,
    outcome: string
  ) => ErpState['auditLogs'];
  onAdminAlertTriggered: (alert: AdminAttendanceAlert) => void;
}

export function createAttendanceActions({
  state,
  setState,
  currentUser,
  authUser,
  cloudTenantId,
  cloudReady,
  notify,
  appendAudit,
  onAdminAlertTriggered,
}: AttendanceActionDeps) {
  const publishLiveAlert = (alert: AdminAttendanceAlert) => {
    onAdminAlertTriggered(alert);
    // Broadcast across same-origin browser tabs for instant admin alerts even in local mode
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(ATTENDANCE_BROADCAST_CHANNEL);
        ch.postMessage({ type: 'ATTENDANCE_ALERT', alert });
        ch.close();
      }
    } catch {
      // Ignore if BroadcastChannel unsupported
    }
    // Publish directly to Firestore subcollection for true multi-device real-time admin alerts
    if (authUser && cloudTenantId && cloudReady) {
      void loadFirestoreSync()
        .then((sync) => sync.publishCloudAttendanceEvent(authUser, cloudTenantId, alert))
        .catch(() => {
        // Structured logger in handleFirestoreError handles telemetry
      });
    }
  };

  const checkInWithGeo = (input: {
    lat: number;
    lng: number;
    accuracyMeters: number;
    note?: string;
    locationConsentGranted: boolean;
    deviceInfo?: string;
  }): { ok: boolean; error?: string; punch?: AttendancePunch; alert?: AdminAttendanceAlert } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      actionLabel: 'Geo-Location Check-In',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    if (!input.locationConsentGranted) {
      const msg = 'Explicit GPS location consent is required before recording a geo-fenced check-in.';
      notify('blocked', msg);
      return { ok: false, error: msg };
    }

    const today = getTodayIsoDate();
    const existingActive = state.attendancePunches.find(
      (p) => p.employeeId === currentUser.id && p.date === today && p.status === 'Checked In'
    );
    if (existingActive) {
      const msg = `${currentUser.fullName} is already checked in today (${existingActive.checkInAt}). Check out first before starting a new shift.`;
      notify('blocked', msg);
      return { ok: false, error: msg };
    }

    const cfg = state.geofenceConfig;
    const distanceMeters = calculateDistanceMeters(cfg.lat, cfg.lng, input.lat, input.lng);
    const withinGeofence = distanceMeters <= cfg.radiusMeters;

    if (!withinGeofence && !cfg.allowRemoteWithReason) {
      const msg = `Blocked: You are ${distanceMeters} m away from ${cfg.siteName} (allowed geofence radius: ${cfg.radiusMeters} m).`;
      notify('blocked', msg);
      return { ok: false, error: msg };
    }
    if (!withinGeofence && !(input.note && input.note.trim().length >= 5)) {
      const msg = `Outside geofence (${distanceMeters} m away). Enter a brief field-duty or reason note (min 5 chars) so Admin is notified.`;
      notify('blocked', msg);
      return { ok: false, error: msg };
    }

    const now = new Date();
    const nowTs = getNowTimestamp();
    const nowIso = now.toISOString();

    // Evaluate shift punctuality
    const [shiftH, shiftM] = cfg.shiftStartTime.split(':').map((n) => Number(n) || 0);
    const shiftMinutes = shiftH * 60 + shiftM + cfg.lateGraceMinutes;
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const punctuality: AttendancePunch['punctuality'] = !withinGeofence
      ? 'Outside Fence'
      : currentMinutes > shiftMinutes
      ? 'Late'
      : 'On Time';

    const punchId = `PUNCH-${Date.now()}`;
    const punch: AttendancePunch = {
      id: punchId,
      date: today,
      employeeId: currentUser.id,
      employeeName: currentUser.fullName,
      role: currentUser.role,
      department: currentUser.department,
      checkInAt: nowTs,
      checkInIso: nowIso,
      lat: Number(input.lat.toFixed(6)),
      lng: Number(input.lng.toFixed(6)),
      accuracyMeters: Math.max(1, Math.round(input.accuracyMeters)),
      distanceMeters,
      withinGeofence,
      punctuality,
      note: input.note?.trim() || undefined,
      status: 'Checked In',
      deviceInfo: input.deviceInfo || 'Web Browser GPS',
      locationConsentGranted: true,
    };

    const alertId = `ALT-${Date.now()}`;
    const timeOnly = nowTs.slice(11, 16);
    const alert: AdminAttendanceAlert = {
      id: alertId,
      timestamp: nowTs,
      isoTime: nowIso,
      employeeId: currentUser.id,
      employeeName: currentUser.fullName,
      role: currentUser.role,
      department: currentUser.department,
      eventType: withinGeofence ? 'CHECK_IN' : 'OUTSIDE_FENCE',
      lat: punch.lat,
      lng: punch.lng,
      distanceMeters,
      withinGeofence,
      message: withinGeofence
        ? `${currentUser.fullName} (${currentUser.role}) checked in at ${timeOnly} · ${distanceMeters} m inside geofence (${punctuality}).`
        : `${currentUser.fullName} (${currentUser.role}) checked in OUTSIDE geofence (${distanceMeters} m away) at ${timeOnly}${punch.note ? ` — "${punch.note}"` : ''}.`,
      acknowledged: false,
    };

    setState((prev) => ({
      ...prev,
      attendancePunches: [punch, ...prev.attendancePunches],
      adminAttendanceAlerts: [alert, ...prev.adminAttendanceAlerts],
      auditLogs: appendAudit(
        prev,
        `Geo Check-In (${punctuality}): ${currentUser.fullName} at (${punch.lat}, ${punch.lng}) — ${distanceMeters} m from ${cfg.siteName}`,
        'Geo-Attendance & Time Tracking',
        withinGeofence ? 'Inside Geofence' : 'Outside Geofence Alert Sent'
      ),
    }));

    publishLiveAlert(alert);

    notify(
      withinGeofence ? 'success' : 'info',
      withinGeofence
        ? `Checked in at ${timeOnly} (${distanceMeters} m from campus). Admin notified in real time.`
        : `Field check-in logged (${distanceMeters} m outside geofence). Real-time alert sent to Admin.`
    );
    return { ok: true, punch, alert };
  };

  const checkOutWithGeo = (input: {
    lat: number;
    lng: number;
    accuracyMeters: number;
    note?: string;
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      actionLabel: 'Geo-Location Check-Out',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }

    const activePunch = state.attendancePunches.find(
      (p) => p.employeeId === currentUser.id && p.status === 'Checked In'
    );
    if (!activePunch) {
      const msg = `No active check-in found for ${currentUser.fullName}.`;
      notify('blocked', msg);
      return { ok: false, error: msg };
    }

    const now = new Date();
    const nowTs = getNowTimestamp();
    const nowIso = now.toISOString();
    const startMs = Date.parse(activePunch.checkInIso);
    const durationMinutes = Number.isNaN(startMs)
      ? 1
      : Math.max(1, Math.round((now.getTime() - startMs) / 60000));

    const cfg = state.geofenceConfig;
    const distanceMeters = calculateDistanceMeters(cfg.lat, cfg.lng, input.lat, input.lng);
    const withinGeofence = distanceMeters <= cfg.radiusMeters;
    const timeOnly = nowTs.slice(11, 16);

    const alert: AdminAttendanceAlert = {
      id: `ALT-${Date.now()}`,
      timestamp: nowTs,
      isoTime: nowIso,
      employeeId: currentUser.id,
      employeeName: currentUser.fullName,
      role: currentUser.role,
      department: currentUser.department,
      eventType: 'CHECK_OUT',
      lat: Number(input.lat.toFixed(6)),
      lng: Number(input.lng.toFixed(6)),
      distanceMeters,
      withinGeofence,
      message: `${currentUser.fullName} (${currentUser.role}) checked out at ${timeOnly} · Worked ${formatDurationMinutes(durationMinutes)} (${distanceMeters} m from campus).`,
      acknowledged: false,
    };

    setState((prev) => ({
      ...prev,
      attendancePunches: prev.attendancePunches.map((p) =>
        p.id === activePunch.id
          ? {
              ...p,
              checkOutAt: nowTs,
              checkOutIso: nowIso,
              durationMinutes,
              status: 'Checked Out',
              note: input.note?.trim()
                ? p.note
                  ? `${p.note} | Out: ${input.note.trim()}`
                  : input.note.trim()
                : p.note,
            }
          : p
      ),
      adminAttendanceAlerts: [alert, ...prev.adminAttendanceAlerts],
      auditLogs: appendAudit(
        prev,
        `Geo Check-Out: ${currentUser.fullName} worked ${formatDurationMinutes(durationMinutes)} (${distanceMeters} m from ${cfg.siteName})`,
        'Geo-Attendance & Time Tracking',
        'Shift Completed'
      ),
    }));

    publishLiveAlert(alert);

    notify(
      'success',
      `Checked out at ${timeOnly} · Shift duration ${formatDurationMinutes(durationMinutes)}. Admin notified.`
    );
    return { ok: true };
  };

  const acknowledgeAttendanceAlert = (alertId: string) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ADMIN_ALERT_ROLES,
      actionLabel: 'Acknowledge Attendance Alert',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }

    setState((prev) => ({
      ...prev,
      adminAttendanceAlerts: prev.adminAttendanceAlerts.map((a) =>
        a.id === alertId
          ? { ...a, acknowledged: true, acknowledgedBy: currentUser.fullName }
          : a
      ),
    }));

    if (authUser && cloudTenantId && cloudReady) {
      void loadFirestoreSync()
        .then((sync) => sync.acknowledgeCloudAttendanceEvent(cloudTenantId, alertId, currentUser.fullName))
        .catch(() => {});
    }
  };

  const acknowledgeAllAttendanceAlerts = () => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ADMIN_ALERT_ROLES,
      actionLabel: 'Acknowledge All Attendance Alerts',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }

    const unacked = state.adminAttendanceAlerts.filter((a) => !a.acknowledged);
    setState((prev) => ({
      ...prev,
      adminAttendanceAlerts: prev.adminAttendanceAlerts.map((a) =>
        a.acknowledged ? a : { ...a, acknowledged: true, acknowledgedBy: currentUser.fullName }
      ),
    }));

    if (authUser && cloudTenantId && cloudReady) {
      unacked.forEach((a) => {
        void loadFirestoreSync()
          .then((sync) => sync.acknowledgeCloudAttendanceEvent(cloudTenantId, a.id, currentUser.fullName))
          .catch(() => {});
      });
    }
    notify('success', `Acknowledged ${unacked.length} attendance alert(s).`);
  };

  const updateGeofenceConfig = (patch: Partial<GeofenceConfig>): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Dealer Owner', 'General Manager', 'Sales Manager', 'Service Manager'],
      actionLabel: 'Update Dealership Geofence Configuration',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }

    const nextConfig: GeofenceConfig = {
      ...state.geofenceConfig,
      ...patch,
      radiusMeters: Math.max(50, Math.min(5000, Math.round(patch.radiusMeters ?? state.geofenceConfig.radiusMeters))),
      lateGraceMinutes: Math.max(0, Math.min(120, Math.round(patch.lateGraceMinutes ?? state.geofenceConfig.lateGraceMinutes))),
    };

    setState((prev) => ({
      ...prev,
      geofenceConfig: nextConfig,
      auditLogs: appendAudit(
        prev,
        `Updated Geofence "${nextConfig.siteName}" → (${nextConfig.lat.toFixed(5)}, ${nextConfig.lng.toFixed(5)}), radius ${nextConfig.radiusMeters} m, shift ${nextConfig.shiftStartTime}`,
        'Geo-Attendance Governance',
        'Policy Updated'
      ),
    }));
    notify('success', `Geofence updated: ${nextConfig.siteName} (${nextConfig.radiusMeters} m radius).`);
    return { ok: true };
  };

  return {
    checkInWithGeo,
    checkOutWithGeo,
    acknowledgeAttendanceAlert,
    acknowledgeAllAttendanceAlerts,
    updateGeofenceConfig,
  };
}
