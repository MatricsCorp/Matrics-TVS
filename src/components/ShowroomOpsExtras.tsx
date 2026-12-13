import { useState } from 'react';
import { AlertTriangle, Truck } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { formatINR } from '../utils/format';
import { EvidenceAttachmentBar } from './EvidenceAttachmentBar';

interface ShowroomOpsExtrasProps {
  store: ErpStore;
}

export function TransportDamagePanel({ store }: ShowroomOpsExtrasProps) {
  const { state, currentPermissions } = store;
  const isReadOnly = currentPermissions.isReadOnly;

  const [vin, setVin] = useState(state.vehicles[0]?.vin || '');
  const [carrier, setCarrier] = useState('Shree Maruti Auto Carriers');
  const [lrNo, setLrNo] = useState('');
  const [summary, setSummary] = useState('');
  const [claimAmt, setClaimAmt] = useState(2200);
  const [selectedReportId, setSelectedReportId] = useState(
    state.transportDamageReports[0]?.id || ''
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vin || !lrNo.trim() || !summary.trim()) return;
    const res = store.recordTransportDamageReport({
      vin,
      carrierName: carrier,
      lrNumber: lrNo,
      damageSummary: summary,
      estimatedClaimAmount: Number(claimAmt) || 0,
    });
    if (res.ok) {
      setLrNo('');
      setSummary('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Log Transport Damage / Shortage Claim at GRN */}
        {!isReadOnly && (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Log OEM Transport Damage / Shortage
              </h3>
            </div>
            <p className="text-slate-500">
              Separates physical yard receipt from TVS invoice so damaged units are quarantined before PDI & billing.
            </p>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Affected VIN</span>
              <select
                value={vin}
                onChange={(e) => setVin(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono bg-white"
              >
                {state.vehicles.map((v) => (
                  <option key={v.vin} value={v.vin}>
                    {v.vin} · {v.model} ({v.status})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Transporter / Carrier</span>
              <input
                required
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-md"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Carrier LR No.</span>
                <input
                  required
                  value={lrNo}
                  onChange={(e) => setLrNo(e.target.value)}
                  placeholder="LR-CG-902114"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Claim Est. (₹)</span>
                <input
                  type="number"
                  value={claimAmt}
                  onChange={(e) => setClaimAmt(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Physical Damage / Shortage Notes</span>
              <textarea
                required
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="e.g. Right side visor cracked during unloading; missing 1 mirror"
                className="w-full px-3 py-2 border border-slate-200 rounded-md"
              />
            </label>
            <button
              type="submit"
              className="w-full px-4 py-2 font-medium text-white bg-amber-700 rounded-md hover:bg-amber-800 whitespace-nowrap"
            >
              File Damage / Shortage Report
            </button>
          </form>
        )}

        {/* Right: Active Transport Damage Claims Register + Photo Evidence */}
        <div
          className={`${
            isReadOnly ? 'lg:col-span-3' : 'lg:col-span-2'
          } bg-white border border-slate-200 rounded-lg p-5 space-y-4`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">
                OEM Unloading Damage & Shortage Register ({state.transportDamageReports.length})
              </h3>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {state.transportDamageReports.length === 0 ? (
              <div className="py-6 text-center text-slate-500">
                Zero transit damage exceptions logged.
              </div>
            ) : (
              state.transportDamageReports.map((r) => (
                <div
                  key={r.id}
                  onClick={() => setSelectedReportId(r.id)}
                  className={`py-3 px-2 rounded cursor-pointer flex flex-wrap items-start justify-between gap-3 ${
                    selectedReportId === r.id ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="space-y-0.5 max-w-xl">
                    <div className="font-mono font-semibold text-slate-900">
                      {r.id} · VIN {r.vin} · LR {r.lrNumber}
                    </div>
                    <div className="text-slate-700 font-medium">
                      {r.model} · {r.carrierName} (Inv {r.manufacturerInvoiceNo})
                    </div>
                    <div className="text-slate-600">{r.damageSummary}</div>
                    <div className="text-slate-500">
                      Reported {r.date} by {r.reportedBy}
                    </div>
                  </div>
                  <div className="text-right space-y-1.5 shrink-0">
                    <div className="font-mono font-semibold text-amber-700">
                      Claim {formatINR(r.estimatedClaimAmount)}
                    </div>
                    {!isReadOnly ? (
                      <select
                        value={r.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          store.updateTransportDamageStatus(
                            r.id,
                            e.target.value as typeof r.status
                          )
                        }
                        className="px-2 py-1 border border-slate-200 rounded bg-white text-xs"
                      >
                        <option value="Claim Filed with Carrier/TVS">Claim Filed with Carrier/TVS</option>
                        <option value="Under Inspection">Under Inspection</option>
                        <option value="Settled">Settled</option>
                      </select>
                    ) : (
                      <div className="text-slate-600">{r.status}</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {selectedReportId && (
            <EvidenceAttachmentBar
              store={store}
              refDocId={selectedReportId}
              category="OEM Transport Damage"
              title={`Unloading Damage Photos & Signed LR Copy (${selectedReportId})`}
            />
          )}
        </div>
      </div>
    </div>
  );
}
