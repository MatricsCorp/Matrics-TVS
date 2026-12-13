import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Check,
  Copy,
  Gauge,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { evaluateDeliveredVehicles } from '../store/crmReminderActions';
import { ErpStore } from '../store/erpStore';
import { ServiceReminderDraft } from '../types/erp';
import { getTodayIsoDate } from '../utils/erpHelpers';

interface CrmServiceRemindersPanelProps {
  store: ErpStore;
  focusVin?: string | null;
  onClearFocusVin?: () => void;
}

type StatusFilter = 'All' | 'Draft Ready' | 'Marked Sent' | 'Appointment Booked' | 'Dismissed';
type EditorChannelView = 'Email' | 'SMS' | 'Both';

export function CrmServiceRemindersPanel({
  store,
  focusVin,
  onClearFocusVin,
}: CrmServiceRemindersPanelProps) {
  const { state } = store;
  const policy = state.serviceTriggerPolicy;

  // Policy editor local state synced from store
  const [daysThreshold, setDaysThreshold] = useState(policy.daysBeforeDueThreshold);
  const [kmThreshold, setKmThreshold] = useState(policy.kmRemainingThreshold);
  const [kmInterval, setKmInterval] = useState(policy.kmIntervalDefault);
  const [bookingPhone, setBookingPhone] = useState(policy.dealershipBookingPhone);
  const [showPolicyEditor, setShowPolicyEditor] = useState(false);

  // Quick Odometer / Due-Date updater to test or record customer readings
  const [showOdoUpdater, setShowOdoUpdater] = useState(false);
  const [odoVin, setOdoVin] = useState('');
  const [odoValue, setOdoValue] = useState('');
  const [odoDueDate, setOdoDueDate] = useState('');

  // Queue & draft studio state
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [selectedDraftId, setSelectedDraftId] = useState<string>('');
  const [channelView, setChannelView] = useState<EditorChannelView>('Both');
  const [copiedTarget, setCopiedTarget] = useState<'email' | 'sms' | null>(null);

  // Appointment booking inline state
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingDate, setBookingDate] = useState(getTodayIsoDate());
  const [bookingSlot, setBookingSlot] = useState('10:30 AM');
  const [bookingNotes, setBookingNotes] = useState('');

  useEffect(() => {
    setDaysThreshold(policy.daysBeforeDueThreshold);
    setKmThreshold(policy.kmRemainingThreshold);
    setKmInterval(policy.kmIntervalDefault);
    setBookingPhone(policy.dealershipBookingPhone);
  }, [
    policy.daysBeforeDueThreshold,
    policy.kmRemainingThreshold,
    policy.kmIntervalDefault,
    policy.dealershipBookingPhone,
  ]);

  const evaluations = useMemo(() => evaluateDeliveredVehicles(state), [state]);
  const dueEvaluations = useMemo(
    () => evaluations.filter((e) => e.isDue),
    [evaluations]
  );
  const upcomingEvaluations = useMemo(
    () => evaluations.filter((e) => !e.isDue),
    [evaluations]
  );

  // If navigated from Customer 360 with a specific VIN, select its draft automatically
  useEffect(() => {
    if (!focusVin) return;
    const match = state.serviceReminderDrafts.find(
      (d) => d.vin === focusVin && d.status !== 'Dismissed'
    ) || state.serviceReminderDrafts.find((d) => d.vin === focusVin);
    if (match) {
      setStatusFilter('All');
      setSelectedDraftId(match.id);
    }
    onClearFocusVin?.();
  }, [focusVin, state.serviceReminderDrafts, onClearFocusVin]);

  const filteredDrafts = useMemo(() => {
    if (statusFilter === 'All') {
      return state.serviceReminderDrafts.filter((d) => d.status !== 'Dismissed');
    }
    return state.serviceReminderDrafts.filter((d) => d.status === statusFilter);
  }, [state.serviceReminderDrafts, statusFilter]);

  const activeDraft: ServiceReminderDraft | undefined = useMemo(() => {
    return (
      filteredDrafts.find((d) => d.id === selectedDraftId) ||
      filteredDrafts[0] ||
      state.serviceReminderDrafts[0]
    );
  }, [filteredDrafts, selectedDraftId, state.serviceReminderDrafts]);

  const readyCount = state.serviceReminderDrafts.filter(
    (d) => d.status === 'Draft Ready'
  ).length;
  const sentCount = state.serviceReminderDrafts.filter(
    (d) => d.status === 'Marked Sent'
  ).length;
  const bookedCount = state.serviceReminderDrafts.filter(
    (d) => d.status === 'Appointment Booked'
  ).length;
  const dismissedCount = state.serviceReminderDrafts.filter(
    (d) => d.status === 'Dismissed'
  ).length;

  const openOdoUpdaterForVin = (vin: string) => {
    const v = state.vehicles.find((x) => x.vin === vin);
    if (!v) return;
    setOdoVin(v.vin);
    setOdoValue(String(v.odometerKm));
    setOdoDueDate(v.nextServiceDueDate || '');
    setShowOdoUpdater(true);
  };

  const handleSavePolicy = () => {
    store.updateServiceTriggerPolicy({
      daysBeforeDueThreshold: Number(daysThreshold) || 0,
      kmRemainingThreshold: Number(kmThreshold) || 0,
      kmIntervalDefault: Number(kmInterval) || 3000,
      dealershipBookingPhone: bookingPhone.trim() || '+91 771-409-2211',
    });
    setShowPolicyEditor(false);
  };

  const handleOdoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!odoVin) return;
    store.updateVehicleOdometerAndTrigger({
      vin: odoVin,
      odometerKm: Number(odoValue) || 0,
      nextServiceDueDate: odoDueDate || undefined,
    });
    setShowOdoUpdater(false);
  };

  const handleCopyText = async (target: 'email' | 'sms', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // Fallback silent if clipboard blocked in iframe
    }
  };

  const handleBookAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDraft) return;
    store.bookAppointmentFromReminder({
      draftId: activeDraft.id,
      preferredDate: bookingDate,
      preferredSlot: bookingSlot,
      notes: bookingNotes,
    });
    setShowBookingForm(false);
    setBookingNotes('');
  };

  const smsCharCount = activeDraft?.smsBody.length || 0;
  const smsSegments = Math.max(1, Math.ceil(smsCharCount / 160));

  const mailtoHref = activeDraft
    ? `mailto:${encodeURIComponent(activeDraft.customerEmail)}?subject=${encodeURIComponent(
        activeDraft.emailSubject
      )}&body=${encodeURIComponent(activeDraft.emailBody)}`
    : '#';

  const smsHref = activeDraft
    ? `sms:${encodeURIComponent(activeDraft.customerMobile)}?body=${encodeURIComponent(
        activeDraft.smsBody
      )}`
    : '#';

  const getStatusClass = (status: ServiceReminderDraft['status']) => {
    switch (status) {
      case 'Draft Ready':
        return 'text-amber-700';
      case 'Marked Sent':
        return 'text-blue-700';
      case 'Appointment Booked':
        return 'text-emerald-700';
      case 'Dismissed':
        return 'text-slate-400';
    }
  };

  const getTriggerReasonClass = (reason: ServiceReminderDraft['triggerReason']) => {
    switch (reason) {
      case 'Both Date & Km':
        return 'text-rose-700';
      case 'Date Threshold':
        return 'text-amber-700';
      case 'Kilometer Threshold':
        return 'text-blue-700';
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Vehicles Due Now
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {dueEvaluations.length}
              <span className="text-sm font-normal text-slate-400">
                /{evaluations.length}
              </span>
            </span>
            <span className="text-xs text-slate-500">Delivered fleet</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Drafts Awaiting Review
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-amber-700">
              {readyCount}
            </span>
            <span className="text-xs text-slate-500">Email &amp; SMS ready</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Dispatched &amp; Booked
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {sentCount + bookedCount}
            </span>
            <span className="text-xs text-slate-500 font-mono">
              {sentCount} sent · {bookedCount} booked
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Active Trigger Thresholds
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
              &le;{policy.daysBeforeDueThreshold}d &nbsp;|&nbsp; &le;
              {policy.kmRemainingThreshold} km
            </span>
            <span
              className={`text-xs font-semibold ${
                policy.autoScanEnabled ? 'text-emerald-700' : 'text-slate-400'
              }`}
            >
              Auto {policy.autoScanEnabled ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>
      </div>

      {/* Automation Control Bar */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="w-4 h-4 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">
                Automated Service-Due Trigger Engine
              </div>
              <div className="text-xs text-slate-500">
                Flags delivered vehicles within{' '}
                <span className="font-mono font-medium text-slate-700">
                  {policy.daysBeforeDueThreshold} days
                </span>{' '}
                of due date or{' '}
                <span className="font-mono font-medium text-slate-700">
                  {policy.kmRemainingThreshold} km
                </span>{' '}
                of next service milestone and drafts Email &amp; SMS reminders.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                store.updateServiceTriggerPolicy({
                  autoScanEnabled: !policy.autoScanEnabled,
                })
              }
              className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 transition-colors ${
                policy.autoScanEnabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Auto-Trigger: {policy.autoScanEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowPolicyEditor((v) => !v);
                setShowOdoUpdater(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Thresholds
            </button>

            <button
              type="button"
              onClick={() => {
                if (!odoVin && evaluations[0]) {
                  const firstNonDue = upcomingEvaluations[0] || evaluations[0];
                  setOdoVin(firstNonDue.vehicle.vin);
                  setOdoValue(String(firstNonDue.vehicle.odometerKm));
                  setOdoDueDate(firstNonDue.vehicle.nextServiceDueDate || '');
                }
                setShowOdoUpdater((v) => !v);
                setShowPolicyEditor(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Gauge className="w-3.5 h-3.5" />
              Log Odometer Check
            </button>

            <button
              type="button"
              onClick={() => store.runServiceReminderScan({ includeDismissed: true })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Run Trigger Scan
            </button>
          </div>
        </div>

        {/* Collapsible Threshold Rule Editor */}
        {showPolicyEditor && (
          <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/70">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Date Threshold (Days Before Due)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={daysThreshold}
                  onChange={(e) => setDaysThreshold(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Km Threshold (Km Remaining)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step={50}
                  value={kmThreshold}
                  onChange={(e) => setKmThreshold(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Default Km Interval
                </label>
                <input
                  type="number"
                  min={500}
                  max={15000}
                  step={250}
                  value={kmInterval}
                  onChange={(e) => setKmInterval(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Service Desk Booking Phone
                </label>
                <input
                  type="text"
                  value={bookingPhone}
                  onChange={(e) => setBookingPhone(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSavePolicy}
                  className="flex-1 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Save Rules
                </button>
                <button
                  type="button"
                  onClick={() => setShowPolicyEditor(false)}
                  className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Collapsible Quick Odometer / Due-Date Updater */}
        {showOdoUpdater && (
          <form
            onSubmit={handleOdoSubmit}
            className="px-5 py-4 border-t border-slate-200 bg-blue-50/40"
          >
            <div className="text-xs font-semibold text-slate-800 mb-2.5">
              Update Customer Odometer or Next Service Date (fires automated trigger if threshold crossed)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Delivered Vehicle
                </label>
                <select
                  value={odoVin}
                  onChange={(e) => {
                    const nextVin = e.target.value;
                    setOdoVin(nextVin);
                    const found = state.vehicles.find((v) => v.vin === nextVin);
                    if (found) {
                      setOdoValue(String(found.odometerKm));
                      setOdoDueDate(found.nextServiceDueDate || '');
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {evaluations.map((ev) => (
                    <option key={ev.vehicle.vin} value={ev.vehicle.vin}>
                      {ev.customer.name} — {ev.vehicle.model} ({ev.vehicle.registrationNo || ev.vehicle.vin}) · {ev.vehicle.odometerKm} / {ev.dueOdometerKm} km
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Current Odometer (km)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={odoValue}
                  onChange={(e) => setOdoValue(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Next Service Due Date
                </label>
                <input
                  type="date"
                  value={odoDueDate}
                  onChange={(e) => setOdoDueDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
                >
                  Update &amp; Check
                </button>
                <button
                  type="button"
                  onClick={() => setShowOdoUpdater(false)}
                  className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Main Master-Detail Draft Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Triggered Reminder Queue + Monitored Upcoming Fleet */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Triggered Service Drafts ({filteredDrafts.length})
              </h3>
              <div className="flex items-center gap-1 text-[11px]">
                {(
                  [
                    { key: 'All', label: 'Active' },
                    { key: 'Draft Ready', label: `Ready (${readyCount})` },
                    { key: 'Marked Sent', label: `Sent (${sentCount})` },
                    { key: 'Appointment Booked', label: `Booked (${bookedCount})` },
                    { key: 'Dismissed', label: `Dismissed (${dismissedCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setStatusFilter(f.key)}
                    className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                      statusFilter === f.key
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredDrafts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No reminder drafts in this view. Adjust thresholds or click{' '}
                <span className="font-semibold text-slate-700">Run Trigger Scan</span>.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredDrafts.map((draft) => {
                  const isSelected = activeDraft?.id === draft.id;
                  return (
                    <button
                      key={draft.id}
                      type="button"
                      onClick={() => {
                        setSelectedDraftId(draft.id);
                        setShowBookingForm(false);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors block ${
                        isSelected ? 'bg-blue-50/70 border-l-2 border-l-blue-700' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {draft.customerName}
                        </span>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap ${getStatusClass(
                            draft.status
                          )}`}
                        >
                          {draft.status}
                        </span>
                      </div>

                      <div className="mt-0.5 text-xs text-slate-600 font-mono truncate">
                        {draft.registrationNo} · {draft.model}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`font-semibold ${getTriggerReasonClass(
                            draft.triggerReason
                          )}`}
                        >
                          {draft.triggerReason}
                        </span>
                        <span className="font-mono text-slate-500">
                          {draft.currentOdometerKm.toLocaleString('en-IN')} /{' '}
                          {draft.dueOdometerKm.toLocaleString('en-IN')} km
                        </span>
                      </div>

                      <div className="mt-1 text-[11px] text-slate-500 line-clamp-1">
                        {draft.triggerDetail}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Monitored Upcoming Vehicles (Not Yet Due) */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Monitored Fleet — Not Yet Due ({upcomingEvaluations.length})
              </h3>
              <span className="text-[11px] text-slate-400">Auto-watched</span>
            </div>
            {upcomingEvaluations.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                All delivered customer vehicles currently meet service-due thresholds.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingEvaluations.map((ev) => (
                  <div
                    key={ev.vehicle.vin}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {ev.customer.name} · {ev.vehicle.model}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                        {ev.vehicle.registrationNo || ev.vehicle.vin} ·{' '}
                        {ev.vehicle.odometerKm.toLocaleString('en-IN')}/
                        {ev.dueOdometerKm.toLocaleString('en-IN')} km · Due{' '}
                        {ev.vehicle.nextServiceDueDate || 'TBD'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openOdoUpdaterForVin(ev.vehicle.vin)}
                      className="px-2.5 py-1 text-[11px] font-medium text-blue-700 border border-blue-200 bg-blue-50/50 rounded hover:bg-blue-100 whitespace-nowrap shrink-0"
                    >
                      Update Odo
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Editable Email & SMS Draft Notification Studio */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg">
          {!activeDraft ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Select a triggered vehicle from the queue to inspect or edit its Email and SMS notification drafts.
            </div>
          ) : (
            <div>
              {/* Studio Header */}
              <div className="p-5 border-b border-slate-200">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                      <span>{activeDraft.id}</span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${getTriggerReasonClass(
                          activeDraft.triggerReason
                        )}`}
                      >
                        {activeDraft.triggerReason}
                      </span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${getStatusClass(
                          activeDraft.status
                        )}`}
                      >
                        {activeDraft.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">
                      {activeDraft.customerName} — {activeDraft.model} (
                      {activeDraft.registrationNo})
                    </h3>
                    <div className="text-xs text-slate-600 mt-1">
                      <span className="font-medium text-slate-800">
                        {activeDraft.serviceType}
                      </span>{' '}
                      · {activeDraft.triggerDetail}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-1">
                      To: {activeDraft.customerEmail} · SMS: {activeDraft.customerMobile} · VIN:{' '}
                      {activeDraft.vin}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => store.resetReminderDraftTemplate(activeDraft.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                      title="Regenerate template from live vehicle data"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Copy
                    </button>
                    {activeDraft.status !== 'Dismissed' ? (
                      <button
                        type="button"
                        onClick={() => store.dismissReminderDraft(activeDraft.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 border border-slate-200 rounded-md hover:text-rose-700 hover:border-rose-200 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => store.reopenReminderDraft(activeDraft.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap"
                      >
                        Reopen Draft
                      </button>
                    )}
                  </div>
                </div>

                {/* Channel View Switcher */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                    {(
                      [
                        { key: 'Both', label: 'Email + SMS' },
                        { key: 'Email', label: 'Email Draft' },
                        { key: 'SMS', label: `SMS Draft (${smsCharCount} ch)` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setChannelView(tab.key)}
                        className={`px-3 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                          channelView === tab.key
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="text-[11px] text-slate-500">
                    Generated by <span className="font-medium text-slate-700">{activeDraft.generatedBy}</span> ·{' '}
                    <span className="font-mono">{activeDraft.createdAt}</span>
                  </div>
                </div>
              </div>

              {/* Editable Draft Bodies */}
              <div className="p-5 space-y-5">
                {(channelView === 'Email' || channelView === 'Both') && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <Mail className="w-3.5 h-3.5 text-blue-700" />
                        Draft Email Notification
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              'email',
                              `Subject: ${activeDraft.emailSubject}\n\n${activeDraft.emailBody}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                        >
                          {copiedTarget === 'email' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy Email
                            </>
                          )}
                        </button>
                        <a
                          href={mailtoHref}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 border border-blue-200 bg-blue-50/50 rounded hover:bg-blue-100 whitespace-nowrap"
                        >
                          <Mail className="w-3 h-3" />
                          Open Mail Client
                        </a>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Subject Line
                      </label>
                      <input
                        type="text"
                        value={activeDraft.emailSubject}
                        onChange={(e) =>
                          store.updateReminderDraftContent(activeDraft.id, {
                            emailSubject: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-50/60 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Email Body
                      </label>
                      <textarea
                        rows={10}
                        value={activeDraft.emailBody}
                        onChange={(e) =>
                          store.updateReminderDraftContent(activeDraft.id, {
                            emailBody: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs leading-relaxed text-slate-800 bg-slate-50/60 border border-slate-200 rounded-md font-sans focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>
                )}

                {(channelView === 'SMS' || channelView === 'Both') && (
                  <div
                    className={`space-y-2.5 ${
                      channelView === 'Both' ? 'pt-4 border-t border-slate-100' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Draft SMS Notification</span>
                        <span className="font-mono font-normal text-[11px] text-slate-500">
                          {smsCharCount} chars · {smsSegments} segment{smsSegments > 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyText('sms', activeDraft.smsBody)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                        >
                          {copiedTarget === 'sms' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy SMS
                            </>
                          )}
                        </button>
                        <a
                          href={smsHref}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-200 bg-emerald-50/60 rounded hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <MessageSquare className="w-3 h-3" />
                          Open SMS App
                        </a>
                      </div>
                    </div>

                    <textarea
                      rows={3}
                      value={activeDraft.smsBody}
                      onChange={(e) =>
                        store.updateReminderDraftContent(activeDraft.id, {
                          smsBody: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-xs leading-relaxed text-slate-800 bg-slate-50/60 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                )}

                {/* Inline Workshop Slot Booking Drawer */}
                {showBookingForm && (
                  <form
                    onSubmit={handleBookAppointment}
                    className="p-4 border border-emerald-200 bg-emerald-50/40 rounded-md space-y-3"
                  >
                    <div className="text-xs font-semibold text-emerald-900">
                      Confirm Workshop Service Bay Slot for {activeDraft.customerName}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Appointment Date
                        </label>
                        <input
                          type="date"
                          required
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Preferred Bay Slot
                        </label>
                        <select
                          value={bookingSlot}
                          onChange={(e) => setBookingSlot(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="09:30 AM">09:30 AM</option>
                          <option value="10:30 AM">10:30 AM</option>
                          <option value="12:00 PM">12:00 PM</option>
                          <option value="02:30 PM">02:30 PM</option>
                          <option value="04:00 PM">04:00 PM</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Advisor Notes
                        </label>
                        <input
                          type="text"
                          value={bookingNotes}
                          onChange={(e) => setBookingNotes(e.target.value)}
                          placeholder="Optional pickup / job note"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-md hover:bg-emerald-800 whitespace-nowrap"
                      >
                        Confirm Workshop Appointment
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBookingForm(false)}
                        className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Action Footer */}
                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500">
                    {activeDraft.appointmentId ? (
                      <span className="text-emerald-700 font-medium font-mono">
                        Workshop Appointment {activeDraft.appointmentId} Confirmed
                      </span>
                    ) : activeDraft.sentAt ? (
                      <span className="text-blue-700 font-medium">
                        Logged as sent ({activeDraft.channel}) by {activeDraft.sentBy} ·{' '}
                        <span className="font-mono">{activeDraft.sentAt}</span>
                      </span>
                    ) : (
                      <span>
                        Review copy, launch Email/SMS or copy text, then log dispatch or book slot.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        store.markReminderSent(
                          activeDraft.id,
                          channelView === 'Both' ? 'Both' : channelView
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Mark {channelView === 'Both' ? 'Email & SMS' : channelView} Sent
                    </button>

                    {!activeDraft.appointmentId && (
                      <button
                        type="button"
                        onClick={() => setShowBookingForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
                      >
                        <CalendarCheck2 className="w-3.5 h-3.5" />
                        Book Workshop Slot
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
