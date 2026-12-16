import { useMemo, useState } from 'react';
import { BellRing, Search, Users } from 'lucide-react';
import { evaluateDeliveredVehicles } from '../store/crmReminderActions';
import { ErpStore } from '../store/erpStore';
import { formatINR } from '../utils/format';
import { useHistorySubTab } from '../utils/navigationHistory';
import { CrmServiceRemindersPanel } from './CrmServiceRemindersPanel';

interface CrmModuleProps {
  store: ErpStore;
}

export function CrmModule({ store }: CrmModuleProps) {
  const { state } = store;
  const [activeTab, setActiveTab] = useHistorySubTab<'reminders' | 'directory'>('crm', 'reminders');
  const [focusVin, setFocusVin] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCustId, setSelectedCustId] = useState(state.customers[0]?.id || '');

  const evaluationsByVin = useMemo(() => {
    const map: Record<string, ReturnType<typeof evaluateDeliveredVehicles>[number]> = {};
    evaluateDeliveredVehicles(state).forEach((ev) => {
      map[ev.vehicle.vin] = ev;
    });
    return map;
  }, [state]);

  const readyDraftCount = state.serviceReminderDrafts.filter(
    (d) => d.status === 'Draft Ready'
  ).length;

  const filteredCustomers = state.customers.filter((c) => {
    const q = search.toLowerCase();
    const custVins = state.vehicles
      .filter((v) => v.ownerCustomerId === c.id)
      .map((v) => `${v.vin} ${v.registrationNo || ''} ${v.model}`.toLowerCase())
      .join(' ');
    return (
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.mobile.toLowerCase().includes(q) ||
      custVins.includes(q)
    );
  });

  const activeCust = state.customers.find((c) => c.id === selectedCustId) || state.customers[0];
  const ownedVehicles = activeCust
    ? state.vehicles.filter((v) => v.ownerCustomerId === activeCust.id)
    : [];
  const custJobCards = activeCust
    ? state.jobCards.filter((j) => j.customerId === activeCust.id)
    : [];
  const custWarranty = activeCust
    ? state.warrantyClaims.filter((w) => w.customerId === activeCust.id)
    : [];
  const custAmcs = activeCust
    ? state.amcContracts.filter((a) => a.customerId === activeCust.id)
    : [];
  const custBookings = activeCust
    ? state.bookings.filter((b) => b.customerId === activeCust.id)
    : [];

  const handleOpenDraftForVin = (vin: string) => {
    setFocusVin(vin);
    setActiveTab('reminders');
  };

  return (
    <div className="space-y-5">
      {/* CRM Top Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('reminders')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'reminders'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BellRing className="w-3.5 h-3.5 text-blue-700" />
            Service Due Triggers &amp; Drafts
            <span className="font-mono text-[11px] text-amber-700">
              ({readyDraftCount} ready)
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'directory'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-slate-600" />
            Customer 360° &amp; VIN History ({state.customers.length})
          </button>
        </div>

        <div className="text-xs text-slate-500 font-mono">
          Rules: &le;{state.serviceTriggerPolicy.daysBeforeDueThreshold}d before due · &le;
          {state.serviceTriggerPolicy.kmRemainingThreshold} km remaining
        </div>
      </div>

      {activeTab === 'reminders' ? (
        <CrmServiceRemindersPanel
          store={store}
          focusVin={focusVin}
          onClearFocusVin={() => setFocusVin(null)}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Customer Directory */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg">
            <div className="p-4 border-b border-slate-200">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer, mobile, VIN, reg..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {filteredCustomers.map((c) => {
                const custVehs = state.vehicles.filter((v) => v.ownerCustomerId === c.id);
                const hasDue = custVehs.some((v) => evaluationsByVin[v.vin]?.isDue);
                const isSel = activeCust?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCustId(c.id)}
                    className={`w-full text-left px-5 py-3.5 transition-colors block ${
                      isSel ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{c.name}</span>
                      <span className="font-mono text-xs text-slate-500">{c.id}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center justify-between gap-2">
                      <span>
                        <span className="font-mono">{c.mobile}</span> · {c.city} · {custVehs.length} vehicle(s)
                      </span>
                      {hasDue && (
                        <span className="text-[11px] font-semibold text-amber-700 whitespace-nowrap">
                          Service Due
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 360° Customer & Permanent Vehicle History */}
          {activeCust && (
            <div className="xl:col-span-8 space-y-6">
              <div className="bg-white border border-slate-200 rounded-lg p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{activeCust.name}</h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {activeCust.address}, {activeCust.city} · Mobile{' '}
                      <span className="font-mono">{activeCust.mobile}</span> · {activeCust.email}
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Customer Since {activeCust.createdDate}
                  </div>
                </div>

                {/* Owned Vehicles & Permanent VIN Entitlements */}
                <div className="mt-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Registered TVS Vehicles &amp; Entitlements ({ownedVehicles.length})
                  </h3>
                  {ownedVehicles.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No delivered vehicles yet. Active bookings: {custBookings.length}.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                      {ownedVehicles.map((v) => {
                        const ev = evaluationsByVin[v.vin];
                        const matchingDraft = state.serviceReminderDrafts.find(
                          (d) => d.vin === v.vin && d.status !== 'Dismissed'
                        );
                        return (
                          <div
                            key={v.vin}
                            className="p-4 text-xs flex flex-wrap items-center justify-between gap-4"
                          >
                            <div>
                              <div className="font-semibold text-slate-900 text-sm">
                                {v.model} {v.variant} ({v.colour})
                              </div>
                              <div className="font-mono text-slate-600 mt-0.5">
                                Reg: {v.registrationNo} · VIN: {v.vin} · Eng: {v.engineNo}
                              </div>
                              <div className="text-slate-500 mt-0.5">
                                Sold {v.saleDate} ({v.salesInvoiceId}) · Warranty Valid Until{' '}
                                {v.warrantyExpiryDate}
                              </div>
                              {ev?.isDue && (
                                <div className="mt-1.5 text-[11px] font-medium text-amber-800">
                                  Trigger Active ({ev.triggerReason}): {ev.triggerDetail}
                                </div>
                              )}
                            </div>
                            <div className="text-right font-mono space-y-0.5">
                              <div className="text-slate-900 font-semibold">
                                Odo {v.odometerKm.toLocaleString('en-IN')} km
                                {ev ? ` / ${ev.dueOdometerKm.toLocaleString('en-IN')} km` : ''}
                              </div>
                              <div className="text-emerald-700">
                                Free Services: {v.freeServicesUsed}/{v.freeServicesAllowed} used
                              </div>
                              <div className="text-amber-700">
                                Next Service Due: {v.nextServiceDueDate || 'TBD'}
                              </div>
                              {matchingDraft && (
                                <div className="pt-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDraftForVin(v.vin)}
                                    className="font-sans px-2.5 py-1 text-[11px] font-semibold text-blue-700 border border-blue-200 bg-blue-50/60 rounded hover:bg-blue-100 whitespace-nowrap"
                                  >
                                    Open Draft Email/SMS ({matchingDraft.status})
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Complete Vehicle Service & Warranty History */}
              <div className="bg-white border border-slate-200 rounded-lg">
                <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Complete Workshop Service &amp; Claims Timeline
                  </h3>
                  <span className="text-xs text-slate-500">
                    {custJobCards.length} job cards · {custWarranty.length} warranty claims ·{' '}
                    {custAmcs.length} AMC
                  </span>
                </div>
                {custJobCards.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">
                    No workshop service visits recorded for this customer yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {custJobCards.map((jc) => (
                      <div key={jc.id} className="px-6 py-4 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-slate-900">
                            {jc.id} · {jc.date} · {jc.odometerKm.toLocaleString('en-IN')} km
                          </span>
                          <span className="font-medium text-blue-700">
                            {jc.primaryCategory} · {jc.stage}
                          </span>
                        </div>
                        <div className="text-slate-700">{jc.complaints}</div>
                        <div className="text-slate-500 font-mono">
                          Technician: {jc.technician} · Customer Invoice:{' '}
                          {jc.customerInvoiceId || 'Pending'} ({formatINR(jc.customerInvoiceTotal)})
                          {jc.warrantyClaimId ? ` · Warranty ${jc.warrantyClaimId}` : ''}
                          {jc.freeServiceClaimId ? ` · Free Service ${jc.freeServiceClaimId}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
