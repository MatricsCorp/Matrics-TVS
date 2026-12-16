import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  Clock,
  Crosshair,
  Download,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Settings2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ADMIN_ALERT_ROLES,
  calculateDistanceMeters,
  formatDurationMinutes,
} from '../store/attendanceActions';
import { ErpStore } from '../store/erpStore';
import {
  BIOMETRIC_SAMPLE_CSV,
  downloadTextFile,
  parseBiometricAttendanceCsv,
} from '../utils/importExportEngine';
import { useHistorySubTab } from '../utils/navigationHistory';
import { AttendanceGeoMap } from './AttendanceGeoMap';

interface AttendanceModuleProps {
  store: ErpStore;
}

type AttendanceTab = 'log' | 'alerts' | 'biometric' | 'settings';

export function AttendanceModule({ store }: AttendanceModuleProps) {
  const { state, currentUser } = store;
  const geofence = state.geofenceConfig;
  const isAdminViewer = ADMIN_ALERT_ROLES.includes(currentUser.role);
  const canEditGeofence = ['Dealer Owner', 'General Manager', 'Sales Manager', 'Service Manager'].includes(
    currentUser.role
  );

  const [activeTab, setActiveTab] = useHistorySubTab<AttendanceTab>('attendance', 'log');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // GPS state & explicit end-user location consent
  const [locationConsent, setLocationConsent] = useState<boolean>(true);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [userPosition, setUserPosition] = useState<{
    lat: number;
    lng: number;
    accuracyMeters: number;
  } | null>(null);
  const [note, setNote] = useState<string>('');
  const [pickSiteMode, setPickSiteMode] = useState<boolean>(false);
  const [focusedCoords, setFocusedCoords] = useState<{ lat: number; lng: number; key: number } | null>(
    null
  );
  const [browserNotifPermission, setBrowserNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [bioCsvText, setBioCsvText] = useState('');
  const bioParsed = useMemo(
    () =>
      bioCsvText.trim()
        ? parseBiometricAttendanceCsv(bioCsvText, state.users, geofence)
        : { punches: [], warnings: [] },
    [bioCsvText, state.users, geofence]
  );

  // Geofence config editor draft
  const [siteNameDraft, setSiteNameDraft] = useState(geofence.siteName);
  const [addressDraft, setAddressDraft] = useState(geofence.address);
  const [latDraft, setLatDraft] = useState(String(geofence.lat));
  const [lngDraft, setLngDraft] = useState(String(geofence.lng));
  const [radiusDraft, setRadiusDraft] = useState(String(geofence.radiusMeters));
  const [shiftStartDraft, setShiftStartDraft] = useState(geofence.shiftStartTime);
  const [graceDraft, setGraceDraft] = useState(String(geofence.lateGraceMinutes));
  const [allowRemoteDraft, setAllowRemoteDraft] = useState(geofence.allowRemoteWithReason);

  useEffect(() => {
    setSiteNameDraft(geofence.siteName);
    setAddressDraft(geofence.address);
    setLatDraft(String(geofence.lat));
    setLngDraft(String(geofence.lng));
    setRadiusDraft(String(geofence.radiusMeters));
    setShiftStartDraft(geofence.shiftStartTime);
    setGraceDraft(String(geofence.lateGraceMinutes));
    setAllowRemoteDraft(geofence.allowRemoteWithReason);
  }, [
    geofence.siteName,
    geofence.address,
    geofence.lat,
    geofence.lng,
    geofence.radiusMeters,
    geofence.shiftStartTime,
    geofence.lateGraceMinutes,
    geofence.allowRemoteWithReason,
  ]);

  // Live 1-second clock & active shift duration ticker
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const currentClockStr = useMemo(() => {
    const dt = new Date(nowMs);
    return dt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }, [nowMs]);

  const activeUserPunch = useMemo(
    () =>
      state.attendancePunches.find(
        (p) => p.employeeId === currentUser.id && p.status === 'Checked In'
      ) || null,
    [state.attendancePunches, currentUser.id]
  );

  const liveDistanceMeters = useMemo(() => {
    if (!userPosition) return null;
    return calculateDistanceMeters(geofence.lat, geofence.lng, userPosition.lat, userPosition.lng);
  }, [userPosition, geofence.lat, geofence.lng]);

  const liveWithinFence =
    liveDistanceMeters !== null ? liveDistanceMeters <= geofence.radiusMeters : null;

  const activeCount = state.attendancePunches.filter((p) => p.status === 'Checked In').length;
  const insideCount = state.attendancePunches.filter((p) => p.withinGeofence).length;
  const exceptionCount = state.attendancePunches.filter(
    (p) => !p.withinGeofence || p.punctuality === 'Late'
  ).length;
  const unreadAlertsCount = state.adminAttendanceAlerts.filter((a) => !a.acknowledged).length;

  const requestLiveGps = () => {
    if (!locationConsent) {
      setGpsError('Please tick the GPS location consent box before locating your device.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Browser Geolocation API is unavailable on this device.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.max(1, Math.round(pos.coords.accuracy || 15)),
        };
        setUserPosition(coords);
        setFocusedCoords({ lat: coords.lat, lng: coords.lng, key: Date.now() });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow location access in your browser site settings to punch in.'
            : err.code === err.POSITION_UNAVAILABLE
            ? 'GPS signal unavailable. Retry near a window or enable device location services.'
            : 'GPS lookup timed out. Please retry.';
        setGpsError(reason);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const handleCheckIn = () => {
    if (!userPosition) {
      setGpsError('Locate your live GPS position first before checking in.');
      return;
    }
    const res = store.checkInWithGeo({
      lat: userPosition.lat,
      lng: userPosition.lng,
      accuracyMeters: userPosition.accuracyMeters,
      note,
      locationConsentGranted: locationConsent,
      deviceInfo: /Mobi|Android/i.test(navigator.userAgent)
        ? 'Mobile Browser GPS'
        : 'Desktop Browser GPS',
    });
    if (res.ok) {
      setNote('');
      setFocusedCoords({ lat: userPosition.lat, lng: userPosition.lng, key: Date.now() });
    }
  };

  const handleCheckOut = () => {
    const coords = userPosition || {
      lat: activeUserPunch?.lat ?? geofence.lat,
      lng: activeUserPunch?.lng ?? geofence.lng,
      accuracyMeters: activeUserPunch?.accuracyMeters ?? 20,
    };
    const res = store.checkOutWithGeo({
      lat: coords.lat,
      lng: coords.lng,
      accuracyMeters: coords.accuracyMeters,
      note,
    });
    if (res.ok) {
      setNote('');
    }
  };

  const handleEnableBrowserNotif = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserNotifPermission(perm);
    } catch {
      // Ignore in restricted iframe
    }
  };

  const handleCalibrateCampusToMyGps = () => {
    if (!userPosition) return;
    store.updateGeofenceConfig({
      lat: userPosition.lat,
      lng: userPosition.lng,
    });
    setFocusedCoords({ lat: userPosition.lat, lng: userPosition.lng, key: Date.now() });
  };

  const handleSaveGeofence = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLat = Number(latDraft);
    const parsedLng = Number(lngDraft);
    const parsedRadius = Number(radiusDraft);
    const parsedGrace = Number(graceDraft);
    if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) return;
    store.updateGeofenceConfig({
      siteName: siteNameDraft.trim() || geofence.siteName,
      address: addressDraft.trim() || geofence.address,
      lat: Number(parsedLat.toFixed(6)),
      lng: Number(parsedLng.toFixed(6)),
      radiusMeters: Number.isNaN(parsedRadius) ? 250 : parsedRadius,
      shiftStartTime: shiftStartDraft || '09:30',
      lateGraceMinutes: Number.isNaN(parsedGrace) ? 15 : parsedGrace,
      allowRemoteWithReason: allowRemoteDraft,
    });
    setFocusedCoords({ lat: parsedLat, lng: parsedLng, key: Date.now() });
  };

  const handleExportCsv = () => {
    const headers = [
      'Punch ID',
      'Date',
      'Employee ID',
      'Employee Name',
      'Role',
      'Department',
      'Check-In',
      'Check-Out',
      'Worked Minutes',
      'Distance (m)',
      'Within Geofence',
      'Punctuality',
      'Latitude',
      'Longitude',
      'Note',
    ];
    const rows = state.attendancePunches.map((p) => {
      const workedMins =
        p.durationMinutes ??
        (p.status === 'Checked In'
          ? Math.max(1, Math.round((nowMs - Date.parse(p.checkInIso)) / 60000))
          : 0);
      return [
        p.id,
        p.date,
        p.employeeId,
        p.employeeName,
        p.role,
        p.department,
        p.checkInAt,
        p.checkOutAt || 'Active',
        String(workedMins),
        String(p.distanceMeters),
        p.withinGeofence ? 'Yes' : 'No',
        p.punctuality,
        String(p.lat),
        String(p.lng),
        (p.note || '').replace(/,/g, ';'),
      ];
    });
    const csv = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `apex-tvs-geo-attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeElapsedMinutes = activeUserPunch
    ? Math.max(0, Math.round((nowMs - Date.parse(activeUserPunch.checkInIso)) / 60000))
    : 0;

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Checked In Now</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {activeCount}
            </span>
            <span className="text-xs text-slate-500">
              of {state.attendancePunches.length} punches
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Verified Inside Geofence</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {insideCount}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              ≤ {geofence.radiusMeters} m radius
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Outside Fence / Late</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {exceptionCount}
            </span>
            <span className="text-xs text-slate-500">
              Shift {geofence.shiftStartTime} (+{geofence.lateGraceMinutes}m)
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Unread Admin Alerts</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
              {unreadAlertsCount}
            </span>
            <span className="text-xs text-slate-500">
              {store.authUser ? 'Live Cloud Stream' : 'Instant Tab Stream'}
            </span>
          </div>
        </div>
      </div>

      {/* Primary 2-Column Split: Live Punch Console + Interactive Google Geofence Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Check-In / Check-Out Geo Console */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Geo-Fenced Attendance & Time Punch
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {currentUser.fullName} · {currentUser.role} · {currentUser.department}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {currentClockStr}
                </div>
                <div className="text-[11px] text-slate-500">Live Shift Clock</div>
              </div>
            </div>

            {/* Explicit GPS Consent Checkbox (Google Maps End User Terms Compliance) */}
            <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={locationConsent}
                onChange={(e) => {
                  setLocationConsent(e.target.checked);
                  if (!e.target.checked) setUserPosition(null);
                }}
                className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>
                I consent to capture my live GPS coordinates for attendance verification and real-time
                admin time tracking (revocable anytime).
              </span>
            </label>

            {/* GPS Capture Controls */}
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-800">Device GPS Telemetry</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={requestLiveGps}
                    disabled={gpsLoading || !locationConsent}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-blue-700" />
                    {gpsLoading ? 'Locating...' : userPosition ? 'Refresh GPS' : 'Locate My GPS'}
                  </button>
                  {canEditGeofence && userPosition && (
                    <button
                      type="button"
                      onClick={handleCalibrateCampusToMyGps}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap shrink-0"
                      title="Set Dealership Geofence Center to your current GPS position"
                    >
                      Set Campus Here
                    </button>
                  )}
                </div>
              </div>

              {gpsError && (
                <div className="text-xs text-red-700 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{gpsError}</span>
                </div>
              )}

              {userPosition ? (
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-mono text-slate-700">
                    <span>
                      {userPosition.lat.toFixed(5)}, {userPosition.lng.toFixed(5)}
                    </span>
                    <span className="text-slate-500">Accuracy ±{userPosition.accuracyMeters} m</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-600">Distance to {geofence.siteName}</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        liveWithinFence ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {liveDistanceMeters} m · {liveWithinFence ? 'Inside Geofence' : 'Outside Fence'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Click <strong>Locate My GPS</strong> to verify your distance against{' '}
                  {geofence.siteName} ({geofence.radiusMeters} m perimeter).
                </div>
              )}
            </div>

            {/* Active Shift Banner or Optional Field Reason Input */}
            {activeUserPunch && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-md p-3 text-xs space-y-1">
                <div className="flex items-center justify-between font-medium text-emerald-900">
                  <span>Active Shift Running</span>
                  <span className="font-mono tabular-nums">
                    {formatDurationMinutes(activeElapsedMinutes)} elapsed
                  </span>
                </div>
                <div className="text-emerald-800 font-mono text-[11px]">
                  In at {activeUserPunch.checkInAt} · {activeUserPunch.distanceMeters} m from campus
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="att-note" className="text-xs font-medium text-slate-700">
                {liveWithinFence === false
                  ? 'Field Duty / Outside-Fence Reason (Required for Admin Alert)'
                  : 'Optional Shift / Field Duty Note'}
              </label>
              <input
                id="att-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  liveWithinFence === false
                    ? 'e.g. Doorstep test-drive / RTO office filing / customer breakdown'
                    : 'e.g. Morning showroom shift / Bay 2 duty'
                }
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500">
              Admin notified instantly on punch
            </div>
            {activeUserPunch ? (
              <button
                type="button"
                onClick={handleCheckOut}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Check Out Now
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCheckIn}
                disabled={!userPosition || !locationConsent}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Check In & Notify Admin
              </button>
            )}
          </div>
        </div>

        {/* Right: Interactive Google Map with Geofence Perimeter & Staff Markers */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Live Dealership Geofence & Staff Check-In Map
              </h2>
              <p className="text-xs text-slate-500">
                {geofence.siteName} · {geofence.radiusMeters} m verified radius · Click any pin for GPS telemetry
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setFocusedCoords({ lat: geofence.lat, lng: geofence.lng, key: Date.now() })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 text-blue-700" />
                Campus
              </button>
              {userPosition && (
                <button
                  type="button"
                  onClick={() =>
                    setFocusedCoords({
                      lat: userPosition.lat,
                      lng: userPosition.lng,
                      key: Date.now(),
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5 text-sky-600" />
                  My GPS
                </button>
              )}
              {canEditGeofence && (
                <button
                  type="button"
                  onClick={() => setPickSiteMode((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
                    pickSiteMode
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  {pickSiteMode ? 'Cancel Pick' : 'Pick Site'}
                </button>
              )}
            </div>
          </div>

          <AttendanceGeoMap
            geofence={geofence}
            punches={state.attendancePunches}
            userPosition={userPosition}
            focusedCoords={focusedCoords}
            pickSiteMode={pickSiteMode}
            onPickSiteCoords={(lat, lng) => {
              store.updateGeofenceConfig({
                lat: Number(lat.toFixed(6)),
                lng: Number(lng.toFixed(6)),
              });
              setPickSiteMode(false);
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Red Pin: Dealership Campus · Green Pin: Inside Fence · Amber Pin: Outside Fence · Slate Pin: Checked Out
            </span>
            <span className="font-mono">
              {geofence.lat.toFixed(4)}, {geofence.lng.toFixed(4)}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'log'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Today&apos;s Time Log ({state.attendancePunches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'alerts'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            Real-Time Admin Alerts
            {unreadAlertsCount > 0 && (
              <span className="font-mono font-semibold text-amber-700 tabular-nums">
                ({unreadAlertsCount})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('biometric')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'biometric'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Biometric CSV Import
          </button>
          {canEditGeofence && (
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Geofence & Shift Policy
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isAdminViewer && (
            <>
              <button
                type="button"
                onClick={store.toggleAdminAlertSound}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {store.adminAlertSoundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-blue-700" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
                {store.adminAlertSoundEnabled ? 'Chime On' : 'Chime Muted'}
              </button>
              {browserNotifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleEnableBrowserNotif}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Enable Push Alerts
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Timesheet CSV
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE ATTENDANCE & TIME LOG */}
      {activeTab === 'log' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600 font-medium">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Check-In</th>
                <th className="py-3 px-4">Check-Out</th>
                <th className="py-3 px-4">Worked Time</th>
                <th className="py-3 px-4">GPS Verification</th>
                <th className="py-3 px-4">Status & Notes</th>
                <th className="py-3 px-4 text-right">Map</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.attendancePunches.map((p) => {
                const mins =
                  p.durationMinutes ??
                  (p.status === 'Checked In'
                    ? Math.max(1, Math.round((nowMs - Date.parse(p.checkInIso)) / 60000))
                    : 0);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{p.employeeName}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.role} · {p.department}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                      {p.checkInAt}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {p.checkOutAt || 'In Shift'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900">
                      {formatDurationMinutes(mins)}
                    </td>
                    <td className="py-3 px-4">
                      <div
                        className={`font-mono tabular-nums font-medium ${
                          p.withinGeofence ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {p.distanceMeters} m · {p.withinGeofence ? 'Inside Fence' : 'Outside Fence'}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.lat.toFixed(5)}, {p.lng.toFixed(5)} (±{p.accuracyMeters} m)
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-medium text-slate-800">
                        {p.status} · {p.punctuality}
                      </div>
                      {p.note && <div className="text-[11px] text-slate-500 truncate">{p.note}</div>}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setFocusedCoords({ lat: p.lat, lng: p.lng, key: Date.now() })
                        }
                        className="font-medium text-blue-700 hover:underline"
                      >
                        Locate Pin
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: REAL-TIME ADMIN ALERTS FEED */}
      {activeTab === 'alerts' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Real-Time Check-In & Geofence Exception Feed
              </h3>
              <p className="text-xs text-slate-500">
                Every employee check-in and check-out streams live to Dealer Owner, GM, and Department Managers.
              </p>
            </div>
            {isAdminViewer && unreadAlertsCount > 0 && (
              <button
                type="button"
                onClick={store.acknowledgeAllAttendanceAlerts}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-700" />
                Acknowledge All ({unreadAlertsCount})
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {state.adminAttendanceAlerts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No check-in notifications recorded yet.
              </div>
            ) : (
              state.adminAttendanceAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`px-5 py-3.5 flex flex-wrap items-start justify-between gap-4 text-xs ${
                    !alert.acknowledged ? 'bg-blue-50/30' : 'bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{alert.employeeName}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">
                        {alert.role} ({alert.department})
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-medium ${
                          alert.eventType === 'OUTSIDE_FENCE'
                            ? 'text-amber-700'
                            : alert.eventType === 'CHECK_OUT'
                            ? 'text-slate-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {alert.eventType === 'OUTSIDE_FENCE'
                          ? 'Outside Geofence Check-In'
                          : alert.eventType === 'CHECK_OUT'
                          ? 'Shift Check-Out'
                          : 'Verified Check-In'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {alert.timestamp}
                      </span>
                    </div>
                    <p className="text-slate-700">{alert.message}</p>
                    <div className="font-mono text-[11px] text-slate-500">
                      GPS {alert.lat.toFixed(5)}, {alert.lng.toFixed(5)} · {alert.distanceMeters} m from site
                      {alert.acknowledged && alert.acknowledgedBy
                        ? ` · Acknowledged by ${alert.acknowledgedBy}`
                        : ' · Unread'}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setFocusedCoords({ lat: alert.lat, lng: alert.lng, key: Date.now() })
                      }
                      className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                    >
                      View on Map
                    </button>
                    {isAdminViewer && !alert.acknowledged && (
                      <button
                        type="button"
                        onClick={() => store.acknowledgeAttendanceAlert(alert.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                      >
                        <Check className="w-3 h-3" />
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GEOFENCE & SHIFT POLICY SETTINGS */}
      {activeTab === 'settings' && canEditGeofence && (
        <form
          onSubmit={handleSaveGeofence}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 max-w-3xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Dealership Geofence & Shift Punctuality Policy
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure your showroom & workshop campus perimeter, or click &ldquo;Pick Site&rdquo; on the map above.
              </p>
            </div>
            {userPosition && (
              <button
                type="button"
                onClick={handleCalibrateCampusToMyGps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap shrink-0"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Use My Current GPS
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-slate-700">Dealership Site Name</label>
              <input
                value={siteNameDraft}
                onChange={(e) => setSiteNameDraft(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-slate-700">Campus Address</label>
              <input
                value={addressDraft}
                onChange={(e) => setAddressDraft(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-slate-700">Latitude</label>
              <input
                type="number"
                step="0.000001"
                value={latDraft}
                onChange={(e) => setLatDraft(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-slate-200 rounded-md"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-slate-700">Longitude</label>
              <input
                type="number"
                step="0.000001"
                value={lngDraft}
                onChange={(e) => setLngDraft(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-slate-200 rounded-md"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-slate-700">
                Geofence Radius (meters: 50 – 5000)
              </label>
              <input
                type="number"
                min={50}
                max={5000}
                value={radiusDraft}
                onChange={(e) => setRadiusDraft(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-slate-200 rounded-md"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium text-slate-700">Shift Start (24h)</label>
                <input
                  type="time"
                  value={shiftStartDraft}
                  onChange={(e) => setShiftStartDraft(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-200 rounded-md"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium text-slate-700">Late Grace (min)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={graceDraft}
                  onChange={(e) => setGraceDraft(e.target.value)}
                  className="w-full px-3 py-2 font-mono border border-slate-200 rounded-md"
                  required
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={allowRemoteDraft}
              onChange={(e) => setAllowRemoteDraft(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            <span>
              Allow field staff (test-drive / RTO / breakdown) to check in outside geofence with mandatory reason & instant Admin exception alert
            </span>
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
            >
              Save Geofence Policy
            </button>
          </div>
        </form>
      )}

      {/* TAB: BIOMETRIC MACHINE LOG CSV IMPORT (ZERO FINGERPRINT DATA) */}
      {activeTab === 'biometric' && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Import Biometric Terminal Attendance Logs (CSV)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Import punch-in and punch-out timestamps exported by your biometric terminal software (eSSL / ZKTeco / Realtime). Only Employee ID &amp; timestamps are imported — fingerprint templates are never collected or stored.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBioCsvText(BIOMETRIC_SAMPLE_CSV)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Load Sample Log
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('biometric-attendance-template.csv', BIOMETRIC_SAMPLE_CSV, 'text/csv')
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Template
              </button>
              <label className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload CSV
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setBioCsvText(String(reader.result || ''));
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <textarea
            value={bioCsvText}
            onChange={(e) => setBioCsvText(e.target.value)}
            rows={4}
            placeholder="Paste CSV rows (EmployeeId,Date,InTime,OutTime,DeviceName)..."
            className="w-full rounded-md border border-slate-200 p-2.5 font-mono text-xs text-slate-800"
          />

          {bioParsed.warnings.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 space-y-0.5">
              {bioParsed.warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}

          {bioParsed.punches.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Staff</th>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">In / Out</th>
                      <th className="px-3 py-2 text-left">Punctuality</th>
                      <th className="px-3 py-2 text-left">Terminal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bioParsed.punches.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {p.employeeName} ({p.employeeId})
                        </td>
                        <td className="px-3 py-2 font-mono">{p.date}</td>
                        <td className="px-3 py-2 font-mono">
                          {p.checkInAt} — {p.checkOutAt || 'Open'}
                        </td>
                        <td className="px-3 py-2">{p.punctuality}</td>
                        <td className="px-3 py-2 text-slate-600">{p.deviceInfo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={store.currentPermissions.isReadOnly}
                  onClick={() => {
                    store.importBiometricPunches(bioParsed.punches);
                    setBioCsvText('');
                    setActiveTab('log');
                  }}
                  className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Import {bioParsed.punches.length} Time Log(s)
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
