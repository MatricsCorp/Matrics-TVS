import React, { useMemo, useState } from 'react';
import { CheckCircle2, Delete, KeyRound, Lock, ShieldCheck, Tablet, X } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { getEffectiveUserRoles } from '../data/rbacData';
import {
  getDeviceFingerprintSummary,
  hashStaffPin,
  isValidPinFormat,
  verifyStaffPin,
} from '../utils/pinAuth';

interface TabletPinModalProps {
  open: boolean;
  store: ErpStore;
  onClose: () => void;
  onSwitchedUser?: (userId: string) => void;
}

export const TabletPinModal: React.FC<TabletPinModalProps> = ({
  open,
  store,
  onClose,
  onSwitchedUser,
}) => {
  const loginUsers = useMemo(
    () =>
      store.state.users.filter(
        (u) => u.status === 'Active' && u.userType === 'System Login'
      ),
    [store.state.users]
  );

  const [selectedUserId, setSelectedUserId] = useState<string>(store.currentUser.id);
  const [pinInput, setPinInput] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [setupMode, setSetupMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const targetUser =
    loginUsers.find((u) => u.id === selectedUserId) || loginUsers[0] || store.currentUser;
  const hasExistingPin = Boolean(targetUser?.pinHash);
  const deviceSummary = getDeviceFingerprintSummary();
  const isRegistered = store.state.registeredDevices.some(
    (d) => d.id === deviceSummary.deviceId && d.trusted
  );

  const appendDigit = (digit: string) => {
    setErrorMsg(null);
    if (setupMode && pinInput.length >= 4 && confirmPin.length < 6) {
      return;
    }
    if (pinInput.length < 6) {
      setPinInput((prev) => prev + digit);
    }
  };

  const handleClear = () => {
    setPinInput('');
    setConfirmPin('');
    setErrorMsg(null);
  };

  const handleBackspace = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);

    if (!targetUser) return;
    if (!isValidPinFormat(pinInput)) {
      setErrorMsg('Enter a 4 to 6 digit numeric PIN.');
      return;
    }

    setBusy(true);
    try {
      if (!hasExistingPin || setupMode) {
        if (confirmPin && confirmPin !== pinInput) {
          setErrorMsg('Confirmation PIN does not match.');
          return;
        }
        const hashed = await hashStaffPin(targetUser.id, pinInput);
        store.setUserPinHash(targetUser.id, hashed);
        store.registerCurrentDevice({
          id: deviceSummary.deviceId,
          deviceLabel: deviceSummary.label,
          deviceType: 'Shared Workshop Tablet',
          fingerprintSummary: deviceSummary.fingerprint,
          registeredBy: store.currentUser.fullName,
          lastActiveUser: targetUser.fullName,
          trusted: true,
        });
        store.switchCurrentUser(targetUser.id);
        onSwitchedUser?.(targetUser.id);
        handleClear();
        setSetupMode(false);
        onClose();
        return;
      }

      const ok = await verifyStaffPin(targetUser, pinInput);
      if (!ok) {
        setErrorMsg('Incorrect PIN. Try again or ask Dealer Owner to reset PIN in Users & RBAC.');
        setPinInput('');
        return;
      }

      store.registerCurrentDevice({
        id: deviceSummary.deviceId,
        deviceLabel: deviceSummary.label,
        deviceType: 'Shared Workshop Tablet',
        fingerprintSummary: deviceSummary.fingerprint,
        registeredBy: targetUser.fullName,
        lastActiveUser: targetUser.fullName,
        trusted: true,
      });
      store.switchCurrentUser(targetUser.id);
      onSwitchedUser?.(targetUser.id);
      handleClear();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PIN verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div className="flex items-center gap-2">
            <Tablet className="w-4 h-4 text-blue-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Shared Tablet PIN Switch</h2>
              <p className="text-[11px] text-slate-500 font-mono">
                {deviceSummary.label} · {isRegistered ? 'Trusted Device' : 'Unregistered Terminal'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {store.isRoleLockedToGoogle && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Production Google Role Lock is enabled. PIN switch updates your PIN hash & device log; turn off Role Lock in RBAC if using a shared bay tablet.
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Select Staff Member
            </label>
            <select
              value={targetUser?.id || ''}
              onChange={(e) => {
                setSelectedUserId(e.target.value);
                handleClear();
                setSetupMode(false);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {loginUsers.map((u) => {
                const roles = getEffectiveUserRoles(u);
                return (
                  <option key={u.id} value={u.id}>
                    {u.fullName} — {roles.join(' + ')} {u.pinHash ? '(PIN Set)' : '(No PIN)'}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              {hasExistingPin && !setupMode ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  Enter 4–6 digit PIN to unlock workbench
                </>
              ) : (
                <>
                  <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                  Set a new 4–6 digit PIN (stored as salted SHA-256)
                </>
              )}
            </span>
            {hasExistingPin && (
              <button
                type="button"
                onClick={() => {
                  setSetupMode((v) => !v);
                  handleClear();
                }}
                className="text-blue-700 hover:underline font-medium"
              >
                {setupMode ? 'Verify instead' : 'Change PIN'}
              </button>
            )}
          </div>

          <div className="space-y-2">
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              maxLength={6}
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                setErrorMsg(null);
              }}
              placeholder={hasExistingPin && !setupMode ? 'Enter PIN (4–6 digits)' : 'New PIN (4–6 digits)'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center font-mono text-lg tracking-[0.4em] text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            {(!hasExistingPin || setupMode) && (
              <input
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setErrorMsg(null);
                }}
                placeholder="Confirm new PIN"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-center font-mono text-sm tracking-[0.35em] text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            )}
          </div>

          {/* Touch-friendly numeric keypad for workshop tablets */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                className="rounded-lg border border-slate-200 bg-slate-50 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-100 active:bg-slate-200"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg border border-slate-200 bg-white py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              className="rounded-lg border border-slate-200 bg-slate-50 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-100 active:bg-slate-200"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              className="flex items-center justify-center rounded-lg border border-slate-200 bg-white py-2.5 text-slate-600 hover:bg-slate-50"
              aria-label="Backspace"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              SHA-256 salted hash only
            </span>
            <button
              type="submit"
              disabled={busy || pinInput.length < 4}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {hasExistingPin && !setupMode ? 'Unlock & Switch Staff' : 'Save PIN & Switch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
