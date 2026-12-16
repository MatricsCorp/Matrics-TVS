import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { WarrantyClaim } from '../types/erp';
import { formatINR, formatPct } from '../utils/format';
import { useBackDismiss, useHistorySubTab } from '../utils/navigationHistory';

interface WarrantyModuleProps {
  store: ErpStore;
}

type SubTab = 'warranty' | 'free_service' | 'gst_matrix' | 'amc_recall';

export function WarrantyModule({ store }: WarrantyModuleProps) {
  const { state, financials } = store;
  const [subTab, setSubTab] = useHistorySubTab<SubTab>('warranty', 'warranty');
  const [claimStatusFilter, setClaimStatusFilter] = useState<string>('All');
  const [adjudicating, setAdjudicating] = useState<WarrantyClaim | null>(null);
  const [approvedInput, setApprovedInput] = useState(0);
  const [rejectReason, setRejectReason] = useState('');

  useBackDismiss(Boolean(adjudicating), () => setAdjudicating(null), 'warranty-adjudicate');

  const filteredClaims = state.warrantyClaims.filter((wc) =>
    claimStatusFilter === 'All' ? true : wc.status === claimStatusFilter
  );
  const isReadOnly = store.currentPermissions.isReadOnly;

  const totalClaimed = state.warrantyClaims.reduce((s, w) => s + w.totalClaimed, 0);
  const totalApproved = state.warrantyClaims.reduce((s, w) => s + w.approvedAmount, 0);
  const totalRejected = state.warrantyClaims.reduce((s, w) => s + w.rejectedAmount, 0);
  const pendingOldParts = state.warrantyClaims.filter(
    (w) => w.oldPartReturnStatus !== 'Verified by TVS'
  ).length;

  const openAdjudicate = (claim: WarrantyClaim) => {
    setAdjudicating(claim);
    setApprovedInput(claim.totalClaimed);
    setRejectReason('TVS standard labour-rate variance');
  };

  const submitDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjudicating) return;
    store.adjudicateWarrantyClaim(adjudicating.id, Number(approvedInput), rejectReason);
    setAdjudicating(null);
  };

  return (
    <div className="space-y-6">
      {/* Warranty Performance KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Warranty Recovery Ratio</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
            {formatPct(financials.warrantyRecoveryRatio)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Approved {formatINR(totalApproved)} / Claimed {formatINR(totalClaimed)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Warranty Rejection Loss</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">
            {formatINR(totalRejected)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Tracked separately in Warranty Loss A/c 5005
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Old Defective Parts Retention</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {pendingOldParts} parts
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Awaiting dispatch / TVS field inspection
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Free-Service Reimbursements</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(state.freeServiceClaims.reduce((s, f) => s + f.labourValue, 0))}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {state.freeServiceClaims.length} OTP-verified free service jobs
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto">
        {(
          [
            { id: 'warranty', label: `Warranty Claims (${state.warrantyClaims.length})` },
            { id: 'free_service', label: `Free-Service Claims (${state.freeServiceClaims.length})` },
            { id: 'gst_matrix', label: 'GST Circulars 195 & 216 Matrix' },
            { id: 'amc_recall', label: 'AMC & Recall Campaigns' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: WARRANTY CLAIMS REGISTER */}
      {subTab === 'warranty' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-medium text-slate-700">
              Warranty Claim Queue & Document Validation
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {['All', 'Draft', 'Submitted', 'Partially Approved', 'Approved', 'Settled', 'Rejected'].map((st) => {
                const count =
                  st === 'All'
                    ? state.warrantyClaims.length
                    : state.warrantyClaims.filter((c) => c.status === st).length;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setClaimStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                      claimStatusFilter === st
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {st} ({count})
                  </button>
                );
              })}
            </div>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Claim & Job Card</th>
                <th className="py-2.5 px-4 text-left font-medium">Vehicle & Defect</th>
                <th className="py-2.5 px-4 text-right font-medium">Claimed</th>
                <th className="py-2.5 px-4 text-right font-medium">Approved / Rejected</th>
                <th className="py-2.5 px-4 text-left font-medium">Old Part Control</th>
                <th className="py-2.5 px-4 text-left font-medium">Status</th>
                <th className="py-2.5 px-6 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredClaims.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                    No warranty claims in "{claimStatusFilter}" status.
                  </td>
                </tr>
              ) : (
              filteredClaims.map((wc) => (
                <tr key={wc.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6">
                    <div className="font-mono font-semibold text-slate-900">{wc.id}</div>
                    <div className="font-mono text-slate-500">
                      {wc.jobCardId} · {wc.submissionDate}
                    </div>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="font-medium text-slate-900">
                      {wc.model} ({wc.registrationNo})
                    </div>
                    <div className="text-slate-600 truncate">
                      {wc.partName} · <span className="font-mono">{wc.defectCode}</span>
                    </div>
                    <div className="text-slate-500 truncate mt-0.5">{wc.gstScenario}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                    <div>{formatINR(wc.totalClaimed)}</div>
                    <div className="text-slate-500">
                      P:{formatINR(wc.claimedPartsCost)} / L:{formatINR(wc.claimedLabourValue)}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    <div className="font-semibold text-emerald-700">{formatINR(wc.approvedAmount)}</div>
                    {wc.rejectedAmount > 0 && (
                      <div className="text-red-700">
                        Rej {formatINR(wc.rejectedAmount)} ({wc.appealStatus})
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-mono text-slate-700 mb-1">
                      {wc.oldPartSerial} · {wc.oldPartSerial && wc.defectCode ? 'Docs OK' : 'Docs Missing'}
                    </div>
                    <select
                      disabled={isReadOnly}
                      value={wc.oldPartReturnStatus}
                      onChange={(e) =>
                        store.updateOldPartStatus(
                          wc.id,
                          e.target.value as WarrantyClaim['oldPartReturnStatus']
                        )
                      }
                      className="px-2 py-1 text-xs border border-slate-200 rounded bg-white disabled:opacity-60"
                    >
                      <option value="Pending Inspection">Pending Inspection</option>
                      <option value="Retained in Store">Retained in Store</option>
                      <option value="Dispatched to TVS">Dispatched to TVS</option>
                      <option value="Verified by TVS">Verified by TVS</option>
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <div
                      className={`font-medium ${
                        wc.status === 'Settled'
                          ? 'text-emerald-700'
                          : wc.status === 'Rejected'
                          ? 'text-red-700'
                          : wc.status === 'Partially Approved'
                          ? 'text-amber-700'
                          : 'text-blue-700'
                      }`}
                    >
                      {wc.status}
                    </div>
                    {wc.creditNoteRef && (
                      <div className="font-mono text-slate-500">{wc.creditNoteRef}</div>
                    )}
                    {wc.rejectionReason && (
                      <div className="text-red-600 max-w-[180px] truncate" title={wc.rejectionReason}>
                        {wc.rejectionReason}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap space-y-1">
                    {!isReadOnly && wc.status === 'Submitted' && (
                      <div>
                        <button
                          type="button"
                          onClick={() => openAdjudicate(wc)}
                          className="text-xs font-medium text-blue-700 hover:underline"
                        >
                          Record TVS Decision
                        </button>
                      </div>
                    )}
                    {!isReadOnly && (wc.status === 'Approved' || wc.status === 'Partially Approved') && (
                      <div>
                        <button
                          type="button"
                          onClick={() => store.settleWarrantyClaim(wc.id)}
                          className="text-xs font-medium text-emerald-700 hover:underline"
                        >
                          Settle Credit Note →
                        </button>
                      </div>
                    )}
                    {!isReadOnly && wc.rejectedAmount > 0 && wc.appealStatus !== 'Under Appeal' && (
                      <div>
                        <button
                          type="button"
                          onClick={() => store.fileWarrantyAppeal(wc.id)}
                          className="text-xs font-medium text-amber-700 hover:underline"
                        >
                          File Appeal
                        </button>
                      </div>
                    )}
                    {wc.appealStatus === 'Under Appeal' && (
                      <div className="text-[11px] font-medium text-amber-700">Appeal Submitted</div>
                    )}
                    {wc.status === 'Settled' && wc.rejectedAmount === 0 && (
                      <span className="text-slate-400">Reconciled</span>
                    )}
                    {isReadOnly && <span className="text-slate-400">Read-Only</span>}
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: FREE SERVICE CLAIMS */}
      {subTab === 'free_service' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Free Periodic Service Entitlement & Reimbursement Register
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Distinguishes TVS-reimbursed labour (Case A) from dealer-absorbed cost (Case B) and customer-payable consumables/oil.
            </p>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Claim ID & Job Card</th>
                <th className="py-2.5 px-4 text-left font-medium">Vehicle & Service No</th>
                <th className="py-2.5 px-4 text-left font-medium">OTP & Accounting Scheme</th>
                <th className="py-2.5 px-4 text-right font-medium">Free Labour Value</th>
                <th className="py-2.5 px-4 text-right font-medium">Customer-Paid Parts/Oil</th>
                <th className="py-2.5 px-6 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.freeServiceClaims.map((fc) => (
                <tr key={fc.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono">
                    <div className="font-semibold text-slate-900">{fc.id}</div>
                    <div className="text-slate-500">{fc.jobCardId} · {fc.date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{fc.model} · Service #{fc.freeServiceNumber}</div>
                    <div className="font-mono text-slate-500">{fc.vin}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-900 font-medium">{fc.reimbursementScheme}</div>
                    <div className="font-mono text-slate-500">Customer OTP: {fc.otpCode}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatINR(fc.labourValue)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(fc.customerPaidConsumables)}
                  </td>
                  <td className="py-3 px-6 text-right font-medium">
                    <span className={fc.status === 'Settled' ? 'text-emerald-700' : 'text-blue-700'}>
                      {fc.status}
                    </span>
                    {fc.settlementRef && (
                      <div className="font-mono text-slate-500 font-normal">{fc.settlementRef}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: CBIC GST CIRCULAR MATRIX */}
      {subTab === 'gst_matrix' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                CBIC Circular No. 195/07/2023-GST & Circular No. 216/10/2024-GST Compliance Engine
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                A warranty job card and a warranty tax invoice are legally distinct documents. The ERP enforces the exact GST and ITC treatment based on stock ownership and reimbursement structure.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4 text-left font-medium">Warranty Arrangement Scenario</th>
                  <th className="py-2.5 px-4 text-left font-medium">GST Applicability</th>
                  <th className="py-2.5 px-4 text-left font-medium">ERP Document & Accounting Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    1. Dealer replaces defective part free to customer on behalf of TVS (no extra consideration)
                  </td>
                  <td className="py-3 px-4 text-emerald-700 font-medium">No GST on customer supply</td>
                  <td className="py-3 px-4 text-slate-600">
                    Issue zero-rated Warranty Delivery Note to customer; do not generate taxable customer invoice.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    2. TVS supplies replacement part free of cost to dealer for warranty work
                  </td>
                  <td className="py-3 px-4 text-emerald-700 font-medium">No GST · No ITC reversal required</td>
                  <td className="py-3 px-4 text-slate-600">
                    Record free replenishment GRN into warranty stock; no B2B tax invoice raised to TVS.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    3. Dealer uses own paid stock and invoices TVS for replacement recovery
                  </td>
                  <td className="py-3 px-4 text-blue-700 font-medium">GST applies on dealer supply to TVS</td>
                  <td className="py-3 px-4 text-slate-600">
                    Generate B2B Tax Invoice to TVS Motor Co. with applicable HSN GST rate; retain ITC on original purchase.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    4. Dealer charges TVS for warranty repair labour services
                  </td>
                  <td className="py-3 px-4 text-blue-700 font-medium">GST @ 18% on repair service to TVS</td>
                  <td className="py-3 px-4 text-slate-600">
                    Recognise Warranty Recovery Income upon TVS approval and match against TVS Credit Note / Settlement.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: AMC & RECALL CAMPAIGNS */}
      {subTab === 'amc_recall' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Active AMC Contracts (Deferred Revenue)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upfront AMC fee is held in Deferred AMC Liability (2104) and recognised over service consumption.
              </p>
            </div>
            {state.amcContracts.map((amc) => {
              const cust = state.customers.find((c) => c.id === amc.customerId);
              return (
                <div key={amc.id} className="border-t border-slate-100 pt-3 text-xs space-y-1">
                  <div className="flex justify-between font-medium text-slate-900">
                    <span>{amc.id} · {amc.planName}</span>
                    <span className="font-mono">{formatINR(amc.totalFee)}</span>
                  </div>
                  <div className="text-slate-600">
                    {cust?.name} · {amc.model} ({amc.vin})
                  </div>
                  <div className="text-slate-500 font-mono">
                    Valid {amc.startDate} to {amc.endDate} · Services Used {amc.servicesUsed}/{amc.servicesIncluded} · Parts Disc {amc.partsDiscountPct}%
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">TVS Manufacturer Recall & Technical Campaigns</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracks eligible VIN batches, attended vehicles, and per-unit manufacturer reimbursement.
              </p>
            </div>
            {state.recallCampaigns.map((rc) => (
              <div key={rc.id} className="border-t border-slate-100 pt-3 text-xs space-y-1.5">
                <div className="flex justify-between font-medium text-slate-900">
                  <span>{rc.id} · {rc.title}</span>
                  <span className="font-mono text-emerald-700">{formatINR(rc.reimbursementPerBike)}/unit</span>
                </div>
                <div className="text-slate-600">
                  Target Model: {rc.model} · Component: {rc.component}
                </div>
                <div className="text-slate-500 font-mono">
                  Attended {rc.attendedVins.length} / {rc.eligibleVins.length} eligible VINs · Pending: {rc.eligibleVins.filter((v) => !rc.attendedVins.includes(v)).join(', ') || 'None'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: RECORD TVS ADJUDICATION DECISION */}
      {adjudicating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={submitDecision}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Record TVS Decision for {adjudicating.id}
            </h3>
            <p className="text-xs text-slate-500">
              Submitted Claim: <span className="font-mono font-semibold text-slate-900">{formatINR(adjudicating.totalClaimed)}</span>. Any shortfall between claimed and approved is automatically booked to Warranty Claim Rejection Loss (A/c 5005) and flagged for appeal.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">TVS Approved Amount (₹)</span>
                <input
                  type="number"
                  min={0}
                  max={adjudicating.totalClaimed}
                  required
                  value={approvedInput}
                  onChange={(e) => setApprovedInput(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              {approvedInput < adjudicating.totalClaimed && (
                <label className="block space-y-1">
                  <span className="font-medium text-red-700">
                    Rejection / Variance Reason (₹{adjudicating.totalClaimed - approvedInput} loss)
                  </span>
                  <input
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  />
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setAdjudicating(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Post Decision & Journal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
