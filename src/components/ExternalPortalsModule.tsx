import { useState } from 'react';
import {
  Bike,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileCheck,
  FileText,
  Lock,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { ExternalPortalKey } from '../types/erp';
import { formatINR } from '../utils/format';
import { useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';

interface ExternalPortalsProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}

const PORTAL_TABS: { key: ExternalPortalKey; label: string; scope: string }[] = [
  { key: 'customer', label: 'Customer (OTP)', scope: 'Own Vehicle, History & Estimates' },
  { key: 'finance', label: 'Finance Partner', scope: 'Financed DOs & Disbursements' },
  { key: 'insurance', label: 'Insurance Partner', scope: 'Policies & Accidental Claims' },
  { key: 'tvs_manufacturer', label: 'TVS Manufacturer', scope: 'Segmented OEM Sub-Portals' },
  { key: 'external_ca', label: 'External Statutory CA', scope: 'Time-Limited Read-Only Audit' },
  { key: 'sub_dealer', label: 'Authorised Sub-Dealer', scope: 'Allocations & Spares Orders' },
  { key: 'supplier', label: 'Local Spares Supplier', scope: 'POs, Dispatch & Invoices' },
];

export function ExternalPortalsModule({ store, onOpenDocument }: ExternalPortalsProps) {
  const { state, ledger, financials } = store;
  const [activeKey, setHistoryPortal] = useHistorySubTab<ExternalPortalKey>(
    'external_portals',
    state.activeExternalPortal || 'customer'
  );
  const handleSelectPortal = (key: ExternalPortalKey) => {
    setHistoryPortal(key);
    store.setActiveExternalPortal(key);
  };
  const [tvsSubPortal, setTvsSubPortal] = useState<'warranty' | 'supply' | 'accounts'>('warranty');
  const [toast, setToast] = useState<string | null>(null);

  // Customer appointment booking state
  const [aptDate, setAptDate] = useState('2026-12-10');
  const [aptSlot, setAptSlot] = useState('11:00 AM – 12:00 PM');
  const [aptType, setAptType] = useState<'Free Periodic Service' | 'Paid Service' | 'General Checkup'>(
    'Paid Service'
  );
  const [aptNotes, setAptNotes] = useState('');

  // External CA audit query state
  const [caRef, setCaRef] = useState('');
  const [caObs, setCaObs] = useState('');

  // Sub-dealer order state
  const [sdType, setSdType] = useState<'Vehicle Allocation' | 'Spare Parts Order'>('Vehicle Allocation');
  const [sdSummary, setSdSummary] = useState('TVS Raider 125 SX (2 units)');
  const [sdQty, setSdQty] = useState(2);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  // Customer demo context: Rajesh Sharma (CUST-001)
  const demoCustomer = state.customers[0];
  const custVehicles = state.vehicles.filter((v) => v.ownerCustomerId === demoCustomer?.id);
  const custSales = state.vehicleSales.filter((s) => s.customerId === demoCustomer?.id);
  const custJobCards = state.jobCards.filter((j) => j.customerId === demoCustomer?.id);
  const custAppointments = state.customerAppointments.filter((a) => a.customerId === demoCustomer?.id);

  const financedSales = state.vehicleSales.filter((s) => s.financed);
  const accidentalJobs = state.jobCards.filter((j) => j.primaryCategory === 'Accidental / Insurance Repair');

  return (
    <div className="space-y-6">
      {/* Portal Switcher Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              External Participant Portals (7 Scoped Channels on Shared Transaction Engine)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero dealership employee logins used. Every external partner sees only records linked to their relationship—actions update the live ERP immediately.
            </p>
          </div>
          {state.activeExternalPortal && (
            <button
              type="button"
              onClick={() => {
                setHistoryPortal('customer');
                store.setActiveExternalPortal(null);
              }}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Reset Portal Focus
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
          {PORTAL_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => handleSelectPortal(t.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeKey === t.key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="bg-white border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 1. CUSTOMER SELF-SERVICE PORTAL (OTP WEB) */}
      {activeKey === 'customer' && demoCustomer && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                OTP Web Self-Service Portal · Mobile {demoCustomer.mobile} · Scoped to Own Vehicles Only
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                Welcome, {demoCustomer.name}
              </h3>
            </div>
            <div className="text-xs font-mono text-slate-600">
              {custVehicles.length} TVS Vehicle(s) Registered · Zero Internal Cost Visibility
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* My Vehicles & Pending Repair Estimate Approval */}
            <div className="lg:col-span-2 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {custVehicles.map((v) => {
                  const saleInvoice = custSales.find((s) => s.vin === v.vin);
                  return (
                    <div key={v.vin} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono">{v.registrationNo}</span>
                        <span className="text-emerald-700 font-medium">Warranty Active</span>
                      </div>
                      <div className="font-display font-bold text-slate-900 flex items-center gap-2">
                        <Bike className="w-4 h-4 text-blue-700" />
                        {v.model} ({v.variant})
                      </div>
                      <div className="text-xs text-slate-600 font-mono">
                        Odometer {v.odometerKm.toLocaleString('en-IN')} km · Free Services{' '}
                        {v.freeServicesUsed}/{v.freeServicesAllowed}
                      </div>
                      {saleInvoice && (
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-[11px] font-mono text-slate-500">{saleInvoice.id}</span>
                          <button
                            type="button"
                            onClick={() => onOpenDocument({ kind: 'vehicle_invoice', data: saleInvoice })}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Download Tax Invoice
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Service History & Live Estimate Approval */}
              <div className="bg-white border border-slate-200 rounded-lg">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h4 className="text-sm font-semibold text-slate-900">
                    My Service History & Repair Estimate Approvals
                  </h4>
                </div>
                <div className="divide-y divide-slate-100">
                  {custJobCards.map((jc) => (
                    <div key={jc.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono text-slate-500">
                          {jc.id} · {jc.date} · {jc.model} ({jc.registrationNo})
                        </div>
                        <div className="text-xs text-slate-800 mt-1">{jc.complaints}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Status: <span className="font-medium text-slate-900">{jc.stage}</span>
                          {jc.customerInvoiceTotal > 0 && ` · Bill ${formatINR(jc.customerInvoiceTotal)}`}
                        </div>
                      </div>
                      {jc.customerEstimateApproved === false ? (
                        <button
                          type="button"
                          onClick={() => {
                            store.customerApproveEstimate(jc.id);
                            notify(`Estimate for ${jc.id} approved via OTP — workshop notified immediately.`);
                          }}
                          className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                        >
                          Approve Repair Estimate
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700">
                          {jc.customerPaid ? 'Paid & Delivered' : 'Estimate Approved'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Book Service Appointment */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const veh = custVehicles[0];
                if (!veh) return;
                store.customerBookAppointment({
                  customerId: demoCustomer.id,
                  vin: veh.vin,
                  model: veh.model,
                  date: aptDate,
                  preferredSlot: aptSlot,
                  serviceType: aptType,
                  notes: aptNotes || 'Standard service request',
                });
                setAptNotes('');
                notify(`Service appointment requested for ${veh.model} on ${aptDate} (${aptSlot}).`);
              }}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit"
            >
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-700" />
                Book Service Appointment
              </h4>
              <input
                type="date"
                value={aptDate}
                onChange={(e) => setAptDate(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
              />
              <select
                value={aptSlot}
                onChange={(e) => setAptSlot(e.target.value)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
              >
                <option>09:30 AM – 10:30 AM</option>
                <option>11:00 AM – 12:00 PM</option>
                <option>02:30 PM – 03:30 PM</option>
              </select>
              <select
                value={aptType}
                onChange={(e) => setAptType(e.target.value as typeof aptType)}
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
              >
                <option value="Free Periodic Service">Free Periodic Service</option>
                <option value="Paid Service">Paid Service</option>
                <option value="General Checkup">General Checkup</option>
              </select>
              <input
                type="text"
                value={aptNotes}
                onChange={(e) => setAptNotes(e.target.value)}
                placeholder="Any specific concern (brakes, mileage, wash)"
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Request Appointment
              </button>

              {custAppointments.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                  <div className="font-medium text-slate-600">Upcoming Bookings</div>
                  {custAppointments.map((a) => (
                    <div key={a.id} className="text-slate-700 flex justify-between">
                      <span>{a.date} · {a.serviceType}</span>
                      <span className="font-medium text-blue-700">{a.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* 2. FINANCE PARTNER PORTAL */}
      {activeKey === 'finance' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-700" />
                Finance Partner Portal — TVS Credit & Bajaj Finserv
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Scoped strictly to financed vehicle delivery orders. Dealership P&L, cash sales, and unrelated customers are isolated.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600">
              {financedSales.filter((s) => !s.financeDisbursed).length} Pending Disbursement
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {financedSales.map((sale) => {
              const cust = state.customers.find((c) => c.id === sale.customerId);
              const veh = state.vehicles.find((v) => v.vin === sale.vin);
              return (
                <div key={sale.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {sale.id} · {sale.financierName} · {sale.date}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {cust?.name} — {veh?.model} ({sale.vin})
                    </div>
                    <div className="text-xs text-slate-600 font-mono mt-0.5">
                      Loan Amount {formatINR(sale.financeAmount)} · Down Payment {formatINR(sale.customerDownPayment)}
                    </div>
                  </div>
                  <div>
                    {sale.financeDisbursed ? (
                      <span className="text-xs font-medium text-emerald-700">
                        Disbursed ({sale.financeDisbursedDate})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          store.settleFinanceDisbursement(sale.id);
                          notify(`Confirmed UTR disbursement of ${formatINR(sale.financeAmount)} for ${sale.id} — posted directly to dealership Bank & Finance Receivable ledger.`);
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                      >
                        Confirm UTR Disbursement
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. INSURANCE PARTNER PORTAL */}
      {activeKey === 'insurance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                New Vehicle Policy Issuance Queue
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Insurer sees only customer, VIN & premium details required for policy issuance.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {state.vehicleSales.map((s) => {
                const cust = state.customers.find((c) => c.id === s.customerId);
                return (
                  <div key={s.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-mono text-slate-500">{s.insurerName} · {s.vin}</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{cust?.name}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-semibold text-slate-900">{formatINR(s.insurancePremium)}</div>
                      <div className="text-emerald-700">Policy Active</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Accidental Workshop Claim Coordination
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Workshop access strictly limited to accidental claim job cards.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {accidentalJobs.map((jc) => (
                <div key={jc.id} className="p-4 space-y-2 text-xs">
                  <div className="flex justify-between font-mono text-slate-500">
                    <span>{jc.id} · {jc.insuranceClaimRef}</span>
                    <span className="text-blue-700 font-medium">{jc.stage}</span>
                  </div>
                  <div className="font-semibold text-slate-900">{jc.model} ({jc.registrationNo})</div>
                  <div className="text-slate-600">{jc.complaints}</div>
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-mono text-slate-700">
                      Surveyor Approved: {formatINR(jc.insurerApprovedAmount || 0)} · {jc.insurerName}
                    </div>
                    {jc.insurerSettled ? (
                      <span className="font-medium text-emerald-700">Claim Settled (Bank Credited)</span>
                    ) : (jc.insurerApprovedAmount || 0) > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          store.insurerSettleAccidentalClaim(jc.id);
                          notify(
                            `Settled accidental claim ${jc.insuranceClaimRef || jc.id} for ${formatINR(jc.insurerApprovedAmount || 0)} — posted Dr HDFC Bank / Cr Insurance Receivable.`
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
                      >
                        Settle Approved Claim
                      </button>
                    ) : (
                      <span className="text-slate-400">Surveyor Approval Pending</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. TVS MANUFACTURER PORTAL (SEGMENTED SUB-PORTALS) */}
      {activeKey === 'tvs_manufacturer' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-700" />
                TVS Motor Company — Segmented Manufacturer Sub-Portals
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                OEM users are segmented by function (Warranty, Supply, Accounts)—never one all-powerful external login.
              </p>
            </div>
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {(['warranty', 'supply', 'accounts'] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setTvsSubPortal(sub)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    tvsSubPortal === sub ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {sub === 'warranty'
                    ? 'Warranty Officer'
                    : sub === 'supply'
                    ? 'Vehicle & Parts Supply'
                    : 'OEM Accounts'}
                </button>
              ))}
            </div>
          </div>

          {tvsSubPortal === 'warranty' && (
            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
              {state.warrantyClaims.map((wc) => (
                <div key={wc.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {wc.id} · Job {wc.jobCardId} · VIN {wc.vin}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {wc.model} — {wc.partName} (Defect {wc.defectCode})
                    </div>
                    <div className="text-xs text-slate-600 font-mono mt-0.5">
                      Claimed {formatINR(wc.totalClaimed)} · Status: {wc.status} · Old Part: {wc.oldPartReturnStatus}
                    </div>
                  </div>
                  {wc.status === 'Submitted' || wc.status === 'Draft' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          store.adjudicateWarrantyClaim(wc.id, wc.totalClaimed, 'Approved via TVS Manufacturer Portal');
                          notify(`TVS approved warranty claim ${wc.id} (${formatINR(wc.totalClaimed)}).`);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
                      >
                        Approve Full
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const partial = Math.round(wc.totalClaimed * 0.8);
                          store.adjudicateWarrantyClaim(wc.id, partial, 'Partial flat-rate approval by TVS OEM');
                          notify(`TVS partially approved ${wc.id} for ${formatINR(partial)} — variance auto-posted to Warranty Rejection Loss.`);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 whitespace-nowrap"
                      >
                        Approve 80%
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-mono font-medium text-slate-700">
                      Approved {formatINR(wc.approvedAmount)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {tvsSubPortal === 'supply' && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2 text-xs">
              <div className="font-semibold text-slate-900 mb-2">
                Dispatched VIN Allocations to {state.dealershipName} ({state.vehicles.length} VINs)
              </div>
              {state.vehicles.slice(0, 6).map((v) => (
                <div key={v.vin} className="flex justify-between py-2 border-b border-slate-100 last:border-0 font-mono">
                  <span>{v.vin} · {v.model} ({v.variant})</span>
                  <span className="text-slate-600">{v.manufacturerInvoiceNo} · {v.status}</span>
                </div>
              ))}
            </div>
          )}

          {tvsSubPortal === 'accounts' && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2 text-xs">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                <span className="font-semibold text-slate-900">OEM Current Account Statement (Read-Only for OEM)</span>
                <span className="font-mono font-bold text-slate-900">
                  Creditor Balance: {formatINR(financials.tvsCreditorBalance)}
                </span>
              </div>
              {state.tvsLedger.slice(0, 6).map((t) => (
                <div key={t.id} className="flex justify-between py-2 border-b border-slate-100 last:border-0">
                  <span>{t.date} · {t.refDocId} · {t.type}</span>
                  <span className="font-mono">
                    {t.payableToTvs > 0 ? `Cr ${formatINR(t.payableToTvs)}` : `Dr ${formatINR(t.receivableFromTvs)}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. EXTERNAL STATUTORY CA PORTAL (TIME-LIMITED, SEPARATE FROM INTERNAL AUDITOR) */}
      {activeKey === 'external_ca' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-blue-700 shrink-0" />
              <div>
                <div className="font-semibold text-slate-900">
                  External Statutory Audit Portal — CA Rajeshwar Dubey (Dubey & Associates)
                </div>
                <div className="text-slate-500 mt-0.5">
                  Scope: FY 2026–27 Q3 Statutory & GST Audit · MFA Verified · Auto-Expires 31 Dec 2026 · Strict Read-Only
                </div>
              </div>
            </div>
            <span className="font-mono text-emerald-700 font-medium">
              Trial Balance: {ledger.isBalanced ? 'Balanced' : 'Check'} ({formatINR(ledger.totalDebits)})
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-600" />
                Authorised Statutory Statements & GST Summary
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div className="border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-sans">Revenue</div>
                  <div className="font-bold text-slate-900 mt-1">{formatINR(financials.totalRevenue)}</div>
                </div>
                <div className="border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-sans">Net Profit</div>
                  <div className="font-bold text-emerald-700 mt-1">{formatINR(financials.netProfit)}</div>
                </div>
                <div className="border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-sans">Output GST</div>
                  <div className="font-bold text-slate-900 mt-1">{formatINR(financials.outputGst)}</div>
                </div>
                <div className="border border-slate-200 rounded p-3">
                  <div className="text-slate-500 font-sans">Input ITC</div>
                  <div className="font-bold text-blue-700 mt-1">{formatINR(financials.inputGst)}</div>
                </div>
              </div>

              <div className="pt-2">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  External CA Document Requests & Queries
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {state.auditQueries
                    .filter((q) => q.auditorProfile === 'External Statutory CA')
                    .map((q) => (
                      <div key={q.id} className="py-2.5 flex justify-between gap-3">
                        <div>
                          <div className="font-mono text-slate-500">{q.id} · {q.refDocId}</div>
                          <div className="text-slate-800 mt-0.5">{q.observation}</div>
                        </div>
                        <span className={q.status === 'Resolved' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                          {q.status}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!caObs.trim()) return;
                store.addAuditQuery({
                  auditorProfile: 'External Statutory CA',
                  raisedBy: 'CA Rajeshwar Dubey (Dubey & Associates)',
                  module: 'Statutory Audit',
                  refDocId: caRef || 'GSTR-3B',
                  observation: caObs,
                  severity: 'Medium',
                });
                setCaRef('');
                setCaObs('');
                notify('Statutory audit document request logged for Accounts Manager.');
              }}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit"
            >
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-blue-700" />
                Raise Statutory Document Request
              </h4>
              <input
                type="text"
                value={caRef}
                onChange={(e) => setCaRef(e.target.value)}
                placeholder="Voucher / GST Ref (e.g. INV-VEH-2026-0216)"
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
              />
              <textarea
                rows={3}
                required
                value={caObs}
                onChange={(e) => setCaObs(e.target.value)}
                placeholder="Request supporting invoice, signed DO, or bank reconciliation note..."
                className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Submit CA Query (Read-Only)
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 6. AUTHORISED SUB-DEALER PORTAL */}
      {activeKey === 'sub_dealer' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-700" />
                Authorised Sub-Dealer Orders & Vehicle Allocations
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sub-dealers see only their own orders and balances; principal dealer margins & stock valuation are hidden.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {state.subDealerOrders.map((o) => (
                <div key={o.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-mono text-slate-500">{o.id} · {o.date} · {o.orderType}</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{o.subDealerName}</div>
                    <div className="text-slate-600">{o.itemSummary}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-slate-900">{formatINR(o.totalValue)}</span>
                    {o.status !== 'Received' ? (
                      <button
                        type="button"
                        onClick={() => {
                          const next =
                            o.status === 'Requested'
                              ? 'Allocated'
                              : o.status === 'Allocated'
                              ? 'Dispatched'
                              : 'Received';
                          store.advanceSubDealerOrder(o.id, next);
                          notify(`Sub-dealer order ${o.id} updated to ${next}.`);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-md hover:bg-blue-100 whitespace-nowrap"
                      >
                        {o.status === 'Requested'
                          ? 'Mark Allocated'
                          : o.status === 'Allocated'
                          ? 'Dispatch'
                          : 'Confirm Receipt'}
                      </button>
                    ) : (
                      <span className="text-emerald-700 font-medium">Received</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              store.createSubDealerOrder({
                subDealerName: 'Mahasamund TVS Point (Sub-Dealer)',
                orderType: sdType,
                itemSummary: sdSummary,
                qty: Number(sdQty),
                totalValue: sdType === 'Vehicle Allocation' ? Number(sdQty) * 89000 : Number(sdQty) * 320,
              });
              notify('New Sub-Dealer allocation request submitted.');
            }}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit"
          >
            <h4 className="text-sm font-semibold text-slate-900">Place Sub-Dealer Order</h4>
            <select
              value={sdType}
              onChange={(e) => setSdType(e.target.value as typeof sdType)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs bg-white"
            >
              <option value="Vehicle Allocation">Vehicle Allocation</option>
              <option value="Spare Parts Order">Spare Parts Order</option>
            </select>
            <input
              type="text"
              value={sdSummary}
              onChange={(e) => setSdSummary(e.target.value)}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={1}
              value={sdQty}
              onChange={(e) => setSdQty(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
            >
              Submit Order Request
            </button>
          </form>
        </div>
      )}

      {/* 7. LOCAL SPARES SUPPLIER PORTAL */}
      {activeKey === 'supplier' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-700" />
              Local Spares Supplier Portal — Purchase Orders & Dispatch
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Suppliers view only their own Purchase Orders. Cannot modify dealership GRNs, stock quantities, or approve payments.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {state.supplierOrders.map((po) => (
              <div key={po.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-mono text-slate-500">
                    {po.id} · {po.date} · {po.supplierName}
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {po.qty}x {po.partName} ({po.partNumber})
                  </div>
                  <div className="font-mono text-slate-600 mt-0.5">
                    Rate {formatINR(po.unitRate)} · Total {formatINR(po.totalValue)}
                    {po.invoiceNo && ` · Supplier Inv ${po.invoiceNo}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {po.status === 'PO Sent' && (
                    <button
                      type="button"
                      onClick={() => {
                        store.supplierUpdateOrder(po.id, 'Accepted');
                        notify(`Supplier accepted PO ${po.id}.`);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800"
                    >
                      Accept PO
                    </button>
                  )}
                  {po.status === 'Accepted' && (
                    <button
                      type="button"
                      onClick={() => {
                        store.supplierUpdateOrder(po.id, 'Dispatched', `SUP-INV-${po.id.slice(-3)}`);
                        notify(`PO ${po.id} marked Dispatched with supplier invoice uploaded.`);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
                    >
                      Confirm Dispatch & Upload Invoice
                    </button>
                  )}
                  {(po.status === 'Dispatched' || po.status === 'GRN Confirmed') && (
                    <span className="font-medium text-emerald-700">{po.status}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
