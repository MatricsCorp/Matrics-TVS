import { useState } from 'react';
import { CheckCircle2, FileText, Plus, Printer, RotateCcw, Wrench } from 'lucide-react';
import { TECHNICIANS } from '../data/seedData';
import { ErpStore } from '../store/erpStore';
import {
  BillingBearer,
  GstWarrantyScenario,
  JobCategory,
  JobStage,
} from '../types/erp';
import { formatINR } from '../utils/format';
import { useBackDismiss, useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';
import { WorkshopOpsExtras } from './WorkshopOpsExtras';

interface WorkshopModuleProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}

const JOB_CATEGORIES: JobCategory[] = [
  'Free Periodic Service',
  'Paid Periodic Service',
  'General Repair',
  'Warranty Repair',
  'Accidental / Insurance Repair',
  'AMC Service',
  'Recall Campaign',
  'Internal / Demo Repair',
  'PDI',
];

const BEARERS: BillingBearer[] = [
  'Customer',
  'Free Service (TVS Reimbursed)',
  'Free Service (Dealer Absorbed)',
  'Warranty (TVS)',
  'Insurance Company',
  'AMC Contract',
  'Internal Dealership',
];

const GST_SCENARIOS: GstWarrantyScenario[] = [
  'S3: Dealer uses own stock & invoices TVS (GST applicable to TVS)',
  'S1: Free customer replacement on behalf of TVS (No customer GST)',
  'S2: TVS supplies free replacement part to dealer (No GST)',
  'S4: Dealer repair service invoiced to TVS (GST applicable to TVS)',
];

export function WorkshopModule({ store, onOpenDocument }: WorkshopModuleProps) {
  const { state } = store;
  const [selectedJcId, setSelectedJcId] = useHistorySubTab<string>('workshop', state.jobCards[0]?.id || '');
  const [stageFilter, setStageFilter] = useState<string>('All');
  const [showNewModal, setShowNewModal] = useState(false);

  useBackDismiss(showNewModal, () => setShowNewModal(false), 'workshop-new-job');

  // New Job Card form
  const serviceableVehicles = state.vehicles.filter((v) => v.status === 'Delivered' || v.status === 'Demo');
  const [njVin, setNjVin] = useState(serviceableVehicles[0]?.vin || '');
  const [njCat, setNjCat] = useState<JobCategory>('Free Periodic Service');
  const [njOdo, setNjOdo] = useState(3200);
  const [njFuel, setNjFuel] = useState<'Empty' | '1/4' | '1/2' | '3/4' | 'Full'>('1/2');
  const [njComplaints, setNjComplaints] = useState('');
  const [njTech, setNjTech] = useState(TECHNICIANS[0]);
  const [njWash, setNjWash] = useState(100);
  const [njOtp, setNjOtp] = useState(true);

  // Add Labour inline form
  const [labCode, setLabCode] = useState('GR-012');
  const [labDesc, setLabDesc] = useState('');
  const [labHours, setLabHours] = useState(1);
  const [labRate, setLabRate] = useState(450);
  const [labBearer, setLabBearer] = useState<BillingBearer>('Customer');

  // Issue Part inline form
  const [partNum, setPartNum] = useState(state.spareParts[0]?.partNumber || '');
  const [partQty, setPartQty] = useState(1);
  const [partBearer, setPartBearer] = useState<BillingBearer>('Customer');
  const [partDefect, setPartDefect] = useState('DF-FI-092');
  const [partOldSerial, setPartOldSerial] = useState('');

  // Billing controls
  const [payMode, setPayMode] = useState<'UPI' | 'Cash' | 'Card' | 'Bank Transfer'>('UPI');
  const [gstScenario, setGstScenario] = useState<GstWarrantyScenario>(GST_SCENARIOS[0]);

  const filteredJobs = state.jobCards.filter((j) =>
    stageFilter === 'All' ? true : j.stage === stageFilter
  );
  const activeJc = state.jobCards.find((j) => j.id === selectedJcId) || state.jobCards[0];
  const activeCustomer = activeJc
    ? state.customers.find((c) => c.id === activeJc.customerId)
    : undefined;
  const activeVehicle = activeJc
    ? state.vehicles.find((v) => v.vin === activeJc.vin)
    : undefined;

  const handleCreateJc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!njVin || !njComplaints.trim()) return;
    const newId = store.createJobCard({
      vin: njVin,
      primaryCategory: njCat,
      odometerKm: Number(njOdo) || 1000,
      fuelLevel: njFuel,
      complaints: njComplaints.trim(),
      technician: njTech,
      serviceAdvisor: 'Rohit Mishra',
      washingCharge: Number(njWash) || 0,
      otpVerified: njOtp,
    });
    if (newId) setSelectedJcId(newId);
    setNjComplaints('');
    setShowNewModal(false);
  };

  const handleAddLabour = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJc || !labDesc.trim()) return;
    store.addLabourToJobCard(activeJc.id, {
      opCode: labCode,
      description: labDesc.trim(),
      hours: Number(labHours) || 1,
      rate: Number(labRate) || 400,
      bearer: labBearer,
    });
    setLabDesc('');
  };

  const handleIssuePart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJc || !partNum) return;
    store.issuePartToJobCard(activeJc.id, {
      partNumber: partNum,
      qty: Number(partQty) || 1,
      bearer: partBearer,
      defectCode: partBearer === 'Warranty (TVS)' ? partDefect : undefined,
      oldPartSerial: partBearer === 'Warranty (TVS)' ? partOldSerial || `OLD-${Date.now().toString().slice(-4)}` : undefined,
    });
    setPartOldSerial('');
  };

  // Compute live split breakdown for active job card
  const splitTotals = activeJc
    ? (() => {
        const custLabour = activeJc.labourLines
          .filter((l) => l.bearer === 'Customer')
          .reduce((s, l) => s + l.amount, 0);
        const custParts = activeJc.partLines
          .filter((p) => p.bearer === 'Customer')
          .reduce((s, p) => s + p.unitPrice * p.qty, 0);
        const custTaxable = custLabour + custParts + activeJc.washingCharge;
        const custGst = Math.round(custTaxable * 0.18);

        const freeVal = activeJc.labourLines
          .filter((l) => l.bearer.startsWith('Free Service'))
          .reduce((s, l) => s + l.amount, 0);

        const warLabour = activeJc.labourLines
          .filter((l) => l.bearer === 'Warranty (TVS)')
          .reduce((s, l) => s + l.amount, 0);
        const warParts = activeJc.partLines
          .filter((p) => p.bearer === 'Warranty (TVS)')
          .reduce((s, p) => s + p.unitCost * p.qty, 0);

        const insTotal =
          activeJc.labourLines
            .filter((l) => l.bearer === 'Insurance Company')
            .reduce((s, l) => s + l.amount, 0) +
          activeJc.partLines
            .filter((p) => p.bearer === 'Insurance Company')
            .reduce((s, p) => s + p.unitPrice * p.qty, 0);

        const internalCost =
          activeJc.labourLines
            .filter((l) => l.bearer === 'Internal Dealership')
            .reduce((s, l) => s + l.amount, 0) +
          activeJc.partLines
            .filter((p) => p.bearer === 'Internal Dealership')
            .reduce((s, p) => s + p.unitCost * p.qty, 0);

        const totalEconomic = custTaxable + freeVal + warLabour + warParts + insTotal + internalCost;
        return {
          custTaxable,
          custGst,
          custPayable: custTaxable + custGst,
          freeVal,
          warTotal: warLabour + warParts,
          insTotal,
          internalCost,
          totalEconomic,
        };
      })()
    : null;

  const isReadOnlyRole =
    store.currentPermissions.isReadOnly || store.currentUser.role === 'Warranty Executive';
  const isLocked = activeJc?.stage === 'Billed & Delivered' || isReadOnlyRole;

  return (
    <div className="space-y-6">
      {store.currentUser.role === 'Warranty Executive' && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700">
          <strong className="font-semibold text-slate-900">Warranty Executive Inspection Mode</strong> ·
          Job cards, defect codes, and issued spare parts are read-only here. Manage claim filing, old-part retention, and appeals in{' '}
          <span className="font-medium text-blue-700">Warranty & Free Svc</span>.
        </div>
      )}
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {['All', 'In Repair', 'Ready for Billing', 'Billed & Delivered'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                stageFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {!isReadOnlyRole && (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Open New Job Card
          </button>
        )}
      </div>

      {/* Master-Detail Job Card Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Queue */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Workshop Job Cards</h2>
            <span className="font-mono text-xs text-slate-500">{filteredJobs.length} cards</span>
          </div>
          {filteredJobs.map((jc) => {
            const cust = state.customers.find((c) => c.id === jc.customerId);
            const isSelected = activeJc?.id === jc.id;
            return (
              <button
                key={jc.id}
                type="button"
                onClick={() => setSelectedJcId(jc.id)}
                className={`w-full text-left px-5 py-3.5 transition-colors block ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900">{jc.id}</span>
                  <span
                    className={`text-xs font-medium ${
                      jc.stage === 'Billed & Delivered'
                        ? 'text-emerald-700'
                        : jc.stage === 'Ready for Billing'
                        ? 'text-amber-700'
                        : 'text-blue-700'
                    }`}
                  >
                    {jc.stage}
                  </span>
                </div>
                <div className="mt-1 text-sm font-medium text-slate-900 truncate">
                  {jc.model} · <span className="font-mono text-xs text-slate-600">{jc.registrationNo}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-500 truncate">
                  {cust?.name} · {jc.primaryCategory}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Central Job Card Workspace */}
        {activeJc && splitTotals && (
          <div className="xl:col-span-8 space-y-6">
            {/* Header & Vehicle Identity */}
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">{activeJc.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeJc.primaryCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeJc.date}</span>
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">
                    {activeJc.model} — {activeJc.registrationNo}
                  </h3>
                  <div className="mt-1 text-xs text-slate-600">
                    Customer: <span className="font-medium text-slate-900">{activeCustomer?.name}</span> ({activeCustomer?.mobile}) · VIN <span className="font-mono">{activeJc.vin}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenDocument({ kind: 'job_card', data: activeJc })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Job Card
                  </button>
                  {activeJc.customerInvoiceId && (
                    <button
                      type="button"
                      onClick={() => onOpenDocument({ kind: 'service_invoice', data: activeJc })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Service Tax Invoice
                    </button>
                  )}
                  {!isLocked && (
                    <select
                      value={activeJc.stage}
                      onChange={(e) => store.updateJobCardStage(activeJc.id, e.target.value as JobStage)}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value="Reception">Reception</option>
                      <option value="Inspection & Estimate">Inspection & Estimate</option>
                      <option value="Customer Approved">Customer Approved</option>
                      <option value="In Repair">In Repair</option>
                      <option value="Quality Check">Quality Check</option>
                      <option value="Ready for Billing">Ready for Billing</option>
                    </select>
                  )}
                  {activeJc.stage === 'Billed & Delivered' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      Billed & Delivered ({activeJc.customerInvoiceId || 'Internal'})
                    </span>
                  )}
                  {isReadOnlyRole && activeJc.stage !== 'Billed & Delivered' && (
                    <span className="text-xs font-medium text-slate-500">
                      Stage: {activeJc.stage} (Read-Only)
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <div className="text-slate-500">Odometer Reading</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {activeJc.odometerKm.toLocaleString('en-IN')} km
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Assigned Technician</div>
                  <div className="font-medium text-slate-900 mt-0.5">{activeJc.technician}</div>
                </div>
                <div>
                  <div className="text-slate-500">Free-Service Entitlement</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {activeVehicle
                      ? `${activeVehicle.freeServicesUsed} / ${activeVehicle.freeServicesAllowed} used`
                      : 'N/A'}
                    {activeJc.otpVerified ? ' · OTP Verified' : ''}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Linked Claims</div>
                  <div className="font-mono text-slate-900 mt-0.5">
                    {[activeJc.freeServiceClaimId, activeJc.warrantyClaimId, activeJc.insuranceClaimRef]
                      .filter(Boolean)
                      .join(' · ') || 'None yet'}
                  </div>
                </div>
              </div>

              <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-3.5 text-slate-700">
                <span className="font-semibold text-slate-900">Customer Complaints / Scope: </span>
                {activeJc.complaints}
              </div>

              {/* Split Economic vs Customer Payable Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">Total Economic Work Value</div>
                  <div className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5">
                    {formatINR(splitTotals.totalEconomic)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Customer Payable (incl. GST)</div>
                  <div className="font-mono tabular-nums text-base font-bold text-blue-700 mt-0.5">
                    {formatINR(splitTotals.custPayable)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">TVS Free-Service Claim</div>
                  <div className="font-mono tabular-nums text-base font-bold text-emerald-700 mt-0.5">
                    {formatINR(splitTotals.freeVal)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">TVS Warranty / Insurer Claim</div>
                  <div className="font-mono tabular-nums text-base font-bold text-amber-700 mt-0.5">
                    {formatINR(splitTotals.warTotal + splitTotals.insTotal)}
                  </div>
                </div>
              </div>
            </div>

            {/* Labour Operations Table + Inline Add */}
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">Labour Operations & Cost Allocation</h4>
                <span className="text-xs text-slate-500">Separated by who bears the cost</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                      <th className="py-2 px-6 text-left font-medium">Op Code & Task</th>
                      <th className="py-2 px-4 text-left font-medium">Cost Bearer</th>
                      <th className="py-2 px-4 text-right font-medium">Hours</th>
                      <th className="py-2 px-6 text-right font-medium">Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {activeJc.labourLines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 px-6">
                          <span className="font-mono text-slate-500 mr-2">{l.opCode}</span>
                          <span className="font-medium text-slate-900">{l.description}</span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">{l.bearer}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{l.hours}h</td>
                        <td className="py-2.5 px-6 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatINR(l.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!isLocked && (
                <form
                  onSubmit={handleAddLabour}
                  className="p-4 border-t border-slate-100 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs"
                >
                  <input
                    value={labCode}
                    onChange={(e) => setLabCode(e.target.value)}
                    placeholder="Op Code"
                    className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono"
                  />
                  <input
                    value={labDesc}
                    onChange={(e) => setLabDesc(e.target.value)}
                    placeholder="Add labour operation description..."
                    className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md"
                  />
                  <select
                    value={labBearer}
                    onChange={(e) => setLabBearer(e.target.value as BillingBearer)}
                    className="sm:col-span-3 px-2 py-1.5 bg-white border border-slate-200 rounded-md"
                  >
                    {BEARERS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={labRate}
                    onChange={(e) => setLabRate(Number(e.target.value))}
                    className="sm:col-span-1 px-2 py-1.5 bg-white border border-slate-200 rounded-md font-mono"
                    title="Rate ₹"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                  >
                    + Add Labour
                  </button>
                </form>
              )}
            </div>

            {/* Spare Parts Issued Table + Issue Voucher Action */}
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">
                  Spare Parts & Lubricants Issued (Mandatory Issue Vouchers)
                </h4>
                <span className="text-xs text-slate-500">Auto-deducts store inventory</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                      <th className="py-2 px-6 text-left font-medium">Part & Voucher</th>
                      <th className="py-2 px-4 text-left font-medium">Cost Bearer</th>
                      <th className="py-2 px-4 text-right font-medium">Qty</th>
                      <th className="py-2 px-4 text-right font-medium">Store Cost</th>
                      <th className="py-2 px-6 text-right font-medium">Billed / Claimed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {activeJc.partLines.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No parts issued yet. Issue parts below to generate an official Parts Issue Voucher.
                        </td>
                      </tr>
                    ) : (
                      activeJc.partLines.map((p) => {
                        const voucher = state.partsIssueVouchers.find((v) => v.id === p.issueVoucherId);
                        return (
                          <tr key={p.id}>
                            <td className="py-2.5 px-6">
                              <div className="font-medium text-slate-900">{p.partName}</div>
                              <div className="font-mono text-slate-500 flex items-center gap-2">
                                <span>{p.partNumber}</span>
                                <span aria-hidden="true">·</span>
                                {voucher ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenDocument({ kind: 'parts_voucher', data: voucher })}
                                    className="text-blue-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    <FileText className="w-3 h-3" />
                                    {p.issueVoucherId}
                                  </button>
                                ) : (
                                  <span>{p.issueVoucherId}</span>
                                )}
                                {p.defectCode && <span>· Defect {p.defectCode}</span>}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-slate-700">{p.bearer}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.qty}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                              {formatINR(p.unitCost * p.qty)}
                            </td>
                            <td className="py-2.5 px-6 text-right font-mono tabular-nums font-medium text-slate-900">
                              <div className="flex items-center justify-end gap-2">
                                <span>{formatINR(p.unitPrice * p.qty)}</span>
                                {!isLocked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      store.returnUnusedPartFromJobCard(
                                        activeJc.id,
                                        p.id,
                                        'Unused / wrong part returned from bay to spare parts store'
                                      )
                                    }
                                    title="Return unused part to store (posts Parts Return Voucher)"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-sans font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Return
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {!isLocked && (
                <form
                  onSubmit={handleIssuePart}
                  className="p-4 border-t border-slate-100 bg-slate-50/50 space-y-2 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={partNum}
                      onChange={(e) => setPartNum(e.target.value)}
                      className="sm:col-span-5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-md"
                    >
                      {state.spareParts.map((sp) => (
                        <option key={sp.partNumber} value={sp.partNumber}>
                          {sp.name} (Stock: {sp.currentQty} · MRP {formatINR(sp.mrp)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={partQty}
                      onChange={(e) => setPartQty(Number(e.target.value))}
                      className="sm:col-span-1 px-2 py-1.5 bg-white border border-slate-200 rounded-md font-mono"
                    />
                    <select
                      value={partBearer}
                      onChange={(e) => setPartBearer(e.target.value as BillingBearer)}
                      className="sm:col-span-3 px-2 py-1.5 bg-white border border-slate-200 rounded-md"
                    >
                      {BEARERS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="sm:col-span-3 px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      + Issue Part Voucher
                    </button>
                  </div>
                  {partBearer === 'Warranty (TVS)' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <input
                        value={partDefect}
                        onChange={(e) => setPartDefect(e.target.value)}
                        placeholder="TVS Failure / Defect Code (e.g. DF-FI-092)"
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono"
                      />
                      <input
                        value={partOldSerial}
                        onChange={(e) => setPartOldSerial(e.target.value)}
                        placeholder="Old Defective Part Serial (for physical retention)"
                        className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-md font-mono"
                      />
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Final Split Billing & Claim Generation Bar */}
            {!isLocked && (
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      Generate Final Split Billing, Claims & Accounting Vouchers
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Creates Customer Service Tax Invoice, TVS Free-Service Claim, TVS Warranty Claim (if applicable), and posts balanced double-entry journals.
                    </p>
                  </div>
                  <Wrench className="w-4 h-4 text-slate-400 shrink-0" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Customer Payment Mode</span>
                    <select
                      value={payMode}
                      onChange={(e) => setPayMode(e.target.value as 'UPI' | 'Cash' | 'Card' | 'Bank Transfer')}
                      className="w-full px-3 py-2 border border-slate-200 rounded-md"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </label>
                  {splitTotals.warTotal > 0 && (
                    <label className="space-y-1">
                      <span className="font-medium text-slate-700">CBIC GST Warranty Arrangement</span>
                      <select
                        value={gstScenario}
                        onChange={(e) => setGstScenario(e.target.value as GstWarrantyScenario)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-md"
                      >
                        {GST_SCENARIOS.map((sc) => (
                          <option key={sc} value={sc}>{sc}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <div className="text-xs text-slate-600">
                    Customer collects <span className="font-mono font-semibold text-slate-900">{formatINR(splitTotals.custPayable)}</span> · TVS Claims <span className="font-mono font-semibold text-slate-900">{formatINR(splitTotals.freeVal + splitTotals.warTotal)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => store.billAndSettleJobCard(activeJc.id, payMode, gstScenario)}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    Generate Split Invoice & Deliver
                  </button>
                </div>
              </div>
            )}

            {/* Workshop Reception Checklist, Photos, Supplementary Estimates, Actual vs Std Hours & Feedback */}
            <WorkshopOpsExtras store={store} jc={activeJc} isLocked={isLocked} />
          </div>
        )}
      </div>

      {/* MODAL: NEW JOB CARD */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateJc}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Service Reception — Create Job Card</h3>
            <p className="text-xs text-slate-500">
              Links directly to permanent Chassis/VIN service history and verifies free-service entitlement automatically.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Select Vehicle (VIN / Reg No)</span>
                <select
                  value={njVin}
                  onChange={(e) => setNjVin(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                >
                  {serviceableVehicles.map((v) => (
                    <option key={v.vin} value={v.vin}>
                      {v.registrationNo || 'DEMO'} · {v.model} ({v.vin}) — Free Services {v.freeServicesUsed}/{v.freeServicesAllowed}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Primary Service Job Category</span>
                <select
                  value={njCat}
                  onChange={(e) => setNjCat(e.target.value as JobCategory)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {JOB_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Current Odometer (km)</span>
                <input
                  type="number"
                  required
                  value={njOdo}
                  onChange={(e) => setNjOdo(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Fuel Level</span>
                <select
                  value={njFuel}
                  onChange={(e) => setNjFuel(e.target.value as 'Empty' | '1/4' | '1/2' | '3/4' | 'Full')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Empty">Empty</option>
                  <option value="1/4">1/4</option>
                  <option value="1/2">1/2</option>
                  <option value="3/4">3/4</option>
                  <option value="Full">Full</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Assigned Technician</span>
                <select
                  value={njTech}
                  onChange={(e) => setNjTech(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {TECHNICIANS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Washing Charge (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={njWash}
                  onChange={(e) => setNjWash(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Customer Complaints & Inspection Notes</span>
                <textarea
                  required
                  rows={2}
                  value={njComplaints}
                  onChange={(e) => setNjComplaints(e.target.value)}
                  placeholder="Describe periodic service needs, brake/clutch complaints, or warranty defects..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>

              {njCat === 'Free Periodic Service' && (
                <label className="col-span-2 inline-flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={njOtp}
                    onChange={(e) => setNjOtp(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Customer registered-mobile OTP verified for TVS Free Service claim
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Create Job Card
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
