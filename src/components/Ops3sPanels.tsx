import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Download, FileMinus2, KeyRound, Printer, ShieldAlert } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { GstCreditNote } from '../types/erp';
import { buildGstr1Json, buildGstr3bJson, downloadTextFile } from '../utils/exportUtils';
import { ActiveDocument } from './DocumentModal';

/** 1. Showroom Test-Drive & Demo Key Custody Register */
export function TestDriveRegisterPanel({ store }: { store: ErpStore }) {
  const demoAndStockVins = store.state.vehicles.filter(
    (v) => v.status === 'Demo' || v.status === 'In Stock'
  );
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [dlNo, setDlNo] = useState('');
  const [licenceVerified, setLicenceVerified] = useState(false);
  const [indemnitySigned, setIndemnitySigned] = useState(false);
  const [vin, setVin] = useState(demoAndStockVins[0]?.vin || '');
  const [odoOut, setOdoOut] = useState(demoAndStockVins[0]?.odometerKm || 1420);
  const [notes, setNotes] = useState('');
  const [returnInputs, setReturnInputs] = useState<Record<string, number>>({});

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.startTestDrive({
      customerName,
      mobile,
      drivingLicenceNo: dlNo,
      licenceVerified,
      indemnitySigned,
      vin,
      odometerOutKm: Number(odoOut),
      notes,
    });
    if (res.ok) {
      setCustomerName('');
      setMobile('');
      setDlNo('');
      setLicenceVerified(false);
      setIndemnitySigned(false);
      setNotes('');
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleStart}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Issue Demo Vehicle Key (Test-Drive Register)
            </h3>
            <p className="text-xs text-slate-500">
              Hard gate: verified Driving Licence number and signed customer indemnity are mandatory before key handover.
            </p>
          </div>
          <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
            <input
              required
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Rohan Deshmukh"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
            <input
              required
              type="text"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="98261-XXXXX"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Driving Licence No.</label>
            <input
              required
              type="text"
              value={dlNo}
              onChange={(e) => setDlNo(e.target.value)}
              placeholder="CG04-20200012345"
              className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Demo / Test Vehicle VIN</label>
            <select
              value={vin}
              onChange={(e) => {
                setVin(e.target.value);
                const found = demoAndStockVins.find((v) => v.vin === e.target.value);
                if (found) setOdoOut(found.odometerKm);
              }}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-blue-600"
            >
              {demoAndStockVins.map((v) => (
                <option key={v.vin} value={v.vin}>
                  {v.model} ({v.status}) · {v.vin.slice(-6)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Odometer Out (km)</label>
            <input
              required
              type="number"
              min={0}
              value={odoOut}
              onChange={(e) => setOdoOut(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Route / Remarks</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Showroom test loop"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={licenceVerified}
                onChange={(e) => setLicenceVerified(e.target.checked)}
                className="rounded border-slate-300"
              />
              Original Driving Licence Verified
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={indemnitySigned}
                onChange={(e) => setIndemnitySigned(e.target.checked)}
                className="rounded border-slate-300"
              />
              Test-Drive Indemnity Form Signed
            </label>
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            Log Test Drive & Issue Key
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Test-Drive & Key Custody Log ({store.state.testDrives.length})
          </h3>
          <span className="text-xs text-slate-500">
            Active Out: {store.state.testDrives.filter((t) => t.status === 'Out on Test Drive').length}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-medium">ID / Time</th>
                <th className="py-2.5 px-4 font-medium">Customer & DL</th>
                <th className="py-2.5 px-4 font-medium">Demo Vehicle</th>
                <th className="py-2.5 px-4 font-medium text-right">Odo Out / In</th>
                <th className="py-2.5 px-4 font-medium">Status & Return Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {store.state.testDrives.map((td) => (
                <tr key={td.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono">
                    <div className="font-semibold text-slate-900">{td.id}</div>
                    <div className="text-[11px] text-slate-500">{td.keyOutTime}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{td.customerName}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {td.mobile} · DL {td.drivingLicenceNo}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-900">{td.model}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      VIN {td.vin} · Sales: {td.salesperson}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {td.odometerOutKm} km
                    {td.odometerInKm !== undefined ? ` → ${td.odometerInKm} km` : ' → Out'}
                  </td>
                  <td className="py-3 px-4">
                    {td.status === 'Out on Test Drive' ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={td.odometerOutKm}
                          value={returnInputs[td.id] ?? td.odometerOutKm + 8}
                          onChange={(e) =>
                            setReturnInputs((prev) => ({
                              ...prev,
                              [td.id]: Number(e.target.value),
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 rounded"
                          aria-label="Odometer In km"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            store.returnTestDrive(td.id, returnInputs[td.id] ?? td.odometerOutKm + 8)
                          }
                          className="px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 whitespace-nowrap"
                        >
                          Verify Key Return
                        </button>
                      </div>
                    ) : (
                      <div className="text-emerald-700 font-medium">
                        {td.status}
                        {td.keyInTime && (
                          <div className="text-[11px] font-mono text-slate-500">{td.keyInTime}</div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** 2. VIN-Level Pre-Delivery Inspection (PDI) Checklist Panel */
export function VinPdiChecklistPanel({ store }: { store: ErpStore }) {
  const candidates = store.state.vehicles.filter((v) => v.status !== 'Demo');
  const [selectedVin, setSelectedVin] = useState(candidates[0]?.vin || '');
  const existing = store.state.pdiChecklists.find((p) => p.vin === selectedVin);

  const [batteryVoltageOk, setBattery] = useState(existing?.batteryVoltageOk ?? true);
  const [paintAndBodyOk, setPaint] = useState(existing?.paintAndBodyOk ?? true);
  const [lightsAndHornOk, setLights] = useState(existing?.lightsAndHornOk ?? true);
  const [brakesAndTyresOk, setBrakes] = useState(existing?.brakesAndTyresOk ?? true);
  const [fluidsAndChainOk, setFluids] = useState(existing?.fluidsAndChainOk ?? true);
  const [accessoriesFittedOk, setAcc] = useState(existing?.accessoriesFittedOk ?? true);
  const [defectsFound, setDefects] = useState(existing?.defectsFound ?? '');

  const handleSelectVin = (vin: string) => {
    setSelectedVin(vin);
    const p = store.state.pdiChecklists.find((item) => item.vin === vin);
    setBattery(p?.batteryVoltageOk ?? true);
    setPaint(p?.paintAndBodyOk ?? true);
    setLights(p?.lightsAndHornOk ?? true);
    setBrakes(p?.brakesAndTyresOk ?? true);
    setFluids(p?.fluidsAndChainOk ?? true);
    setAcc(p?.accessoriesFittedOk ?? true);
    setDefects(p?.defectsFound ?? '');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              VIN-Level Pre-Delivery Inspection (6-Point Hard Gate)
            </h3>
            <p className="text-xs text-slate-500">
              Service Manager / GM / Owner sign-off is required to mark a VIN PDI Cleared before Showroom can issue a Delivery Gate Pass.
            </p>
          </div>
          <ClipboardCheck className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Vehicle VIN</label>
            <select
              value={selectedVin}
              onChange={(e) => handleSelectVin(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {candidates.map((v) => (
                <option key={v.vin} value={v.vin}>
                  {v.vin} — {v.model} {v.variant} ({v.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Inspection Findings / Defects</label>
            <input
              type="text"
              value={defectsFound}
              onChange={(e) => setDefects(e.target.value)}
              placeholder="Note paint touch-up, accessory fitment, or none"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs text-slate-700">
          {[
            { label: '1. Battery Voltage & Charging', checked: batteryVoltageOk, set: setBattery },
            { label: '2. Paint, Panels & Decals', checked: paintAndBodyOk, set: setPaint },
            { label: '3. Headlamp, Indicators & Horn', checked: lightsAndHornOk, set: setLights },
            { label: '4. Brakes, ABS & Tyre Pressure', checked: brakesAndTyresOk, set: setBrakes },
            { label: '5. Engine Oil, Coolant & Chain', checked: fluidsAndChainOk, set: setFluids },
            { label: '6. Ordered Accessories Fitted', checked: accessoriesFittedOk, set: setAcc },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() =>
              store.savePdiChecklist({
                vin: selectedVin,
                batteryVoltageOk,
                paintAndBodyOk,
                lightsAndHornOk,
                brakesAndTyresOk,
                fluidsAndChainOk,
                accessoriesFittedOk,
                defectsFound,
                decision: 'Defect Hold',
              })
            }
            className="px-3.5 py-2 text-xs font-medium text-amber-800 border border-amber-200 rounded-md hover:bg-amber-50 whitespace-nowrap"
          >
            Place on Defect Hold
          </button>
          <button
            type="button"
            onClick={() =>
              store.savePdiChecklist({
                vin: selectedVin,
                batteryVoltageOk,
                paintAndBodyOk,
                lightsAndHornOk,
                brakesAndTyresOk,
                fluidsAndChainOk,
                accessoriesFittedOk,
                defectsFound,
                decision: 'Cleared',
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Sign Off PDI Cleared
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            VIN PDI Register ({store.state.pdiChecklists.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-medium">PDI ID</th>
                <th className="py-2.5 px-4 font-medium">VIN & Model</th>
                <th className="py-2.5 px-4 font-medium">6-Point Score</th>
                <th className="py-2.5 px-4 font-medium">Findings & Sign-Off</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {store.state.pdiChecklists.map((p) => {
                const score = [
                  p.batteryVoltageOk,
                  p.paintAndBodyOk,
                  p.lightsAndHornOk,
                  p.brakesAndTyresOk,
                  p.fluidsAndChainOk,
                  p.accessoriesFittedOk,
                ].filter(Boolean).length;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{p.id}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">
                        {p.model} · {p.colour}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">{p.vin}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-800">
                      {score} / 6
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      <div>{p.defectsFound}</div>
                      {p.supervisorApprovedBy && (
                        <div className="text-[11px] text-slate-500">
                          Cleared by {p.supervisorApprovedBy} · {p.clearedAt}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-medium">
                      <span
                        className={
                          p.status === 'Cleared'
                            ? 'text-emerald-700'
                            : p.status === 'Defect Hold'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** 3. Separate Workshop Service Delivery Gate Pass Panel */
export function ServiceGatePassPanel({
  store,
  onOpenDocument,
}: {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}) {
  const [receiptRefs, setReceiptRefs] = useState<Record<string, string>>({});

  const pendingServicePass = store.state.jobCards.filter(
    (jc) =>
      jc.stage === 'Billed & Delivered' &&
      Boolean(jc.customerInvoiceId) &&
      !store.state.serviceGatePasses.some((gp) => gp.jobCardId === jc.id)
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Workshop Stage 9 — Separate Service Delivery Gate Pass
          </h3>
          <p className="text-xs text-slate-500">
            Security gate verifies FQI + Service Tax Invoice + Cashier Receipt clearance before a serviced two-wheeler exits the bay.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500">
          {store.state.serviceGatePasses.length} Issued · {pendingServicePass.length} Pending
        </span>
      </div>

      {pendingServicePass.length > 0 && (
        <div className="space-y-2.5">
          {pendingServicePass.map((jc) => (
            <div
              key={jc.id}
              className="p-3.5 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  {jc.id} · {jc.model} ({jc.registrationNo})
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Invoice {jc.customerInvoiceId} · ₹{jc.customerInvoiceTotal.toLocaleString('en-IN')} ·{' '}
                  {jc.customerPaid ? 'Receipt Paid' : 'Unpaid (Blocked)'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={receiptRefs[jc.id] ?? `RCPT-${jc.id}`}
                  onChange={(e) =>
                    setReceiptRefs((prev) => ({ ...prev, [jc.id]: e.target.value }))
                  }
                  placeholder="Cashier Receipt Ref"
                  className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md w-36"
                />
                <button
                  type="button"
                  onClick={() =>
                    store.issueServiceGatePass(jc.id, receiptRefs[jc.id] ?? `RCPT-${jc.id}`)
                  }
                  className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Issue Service Gate Pass
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="divide-y divide-slate-100 border-t border-slate-100">
        {store.state.serviceGatePasses.map((gp) => (
          <div key={gp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-mono font-semibold text-slate-900">{gp.id}</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-800">
                {gp.jobCardId} ({gp.registrationNo})
              </span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="font-mono text-slate-500">
                Receipt {gp.cashierReceiptRef} · Released by {gp.releasedByName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenDocument({ kind: 'service_gate_pass', data: gp })}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 border border-blue-200 rounded hover:bg-blue-50 whitespace-nowrap"
            >
              <Printer className="w-3 h-3" />
              Print Service Gate Pass
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 4. GST Credit Notes & GSTR-1 / GSTR-3B Filing Panel */
export function GstCreditNotePanel({ store }: { store: ErpStore }) {
  const [sourceType, setSourceType] = useState<GstCreditNote['sourceType']>('Service Invoice');
  const [originalInvoiceId, setOriginalInvoiceId] = useState(
    store.state.vehicleSales[0]?.id || 'INV-SRV-2026-0458'
  );
  const [customerName, setCustomerName] = useState('Rajesh Sharma');
  const [taxableReversal, setTaxableReversal] = useState(1000);
  const [gstRate, setGstRate] = useState(18);
  const [reason, setReason] = useState('');
  const [refundMode, setRefundMode] = useState<'Cash' | 'Bank Transfer'>('Bank Transfer');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.issueGstCreditNote({
      sourceType,
      originalInvoiceId,
      customerName,
      taxableReversal: Number(taxableReversal),
      gstRate: Number(gstRate),
      reason,
      refundMode,
    });
    if (res.ok) {
      setReason('');
    }
  };

  return (
    <div className="space-y-6">
      {/* GST Portal Exports */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            GST Portal Filing Exports (GSTR-1 & GSTR-3B JSON)
          </h3>
          <p className="text-xs text-slate-500">
            Generates real JSON return payloads from live Vehicle Sales, Service Invoices, Counter Sales, Credit Notes, and Input ITC ledger.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const json = buildGstr1Json(store.state);
              downloadTextFile(
                `GSTR1_${store.state.gstin}_${json.fp}.json`,
                JSON.stringify(json, null, 2),
                'application/json'
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export GSTR-1 JSON
          </button>
          <button
            type="button"
            onClick={() => {
              const json = buildGstr3bJson(store.state);
              downloadTextFile(
                `GSTR3B_${store.state.gstin}_${json.ret_period}.json`,
                JSON.stringify(json, null, 2),
                'application/json'
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export GSTR-3B JSON
          </button>
        </div>
      </div>

      {/* Controlled Credit Note Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Issue Controlled GST Credit Note & Tax Reversal
            </h3>
            <p className="text-xs text-slate-500">
              Restricted to Accounts Manager, GM, or Dealer Owner. Automatically posts balanced Revenue + Output GST reversal journal and honors Accounting Period Locks.
            </p>
          </div>
          <FileMinus2 className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Type</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as GstCreditNote['sourceType'])}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="Vehicle Sale">Vehicle Sale</option>
              <option value="Service Invoice">Service Invoice</option>
              <option value="Counter Sale">Counter Sale</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Original Invoice ID</label>
            <input
              required
              type="text"
              value={originalInvoiceId}
              onChange={(e) => setOriginalInvoiceId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
            <input
              required
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Taxable Reversal (₹)</label>
            <input
              required
              type="number"
              min={1}
              value={taxableReversal}
              onChange={(e) => setTaxableReversal(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">GST Rate (%)</label>
            <select
              value={gstRate}
              onChange={(e) => setGstRate(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md bg-white"
            >
              <option value={18}>18% (Vehicles ≤350cc / Spares / Service)</option>
              <option value={40}>40% (Vehicles &gt;350cc)</option>
              <option value={5}>5% (EV)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Refund Mode</label>
            <select
              value={refundMode}
              onChange={(e) => setRefundMode(e.target.value as 'Cash' | 'Bank Transfer')}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="Bank Transfer">Bank Transfer (HDFC 1002)</option>
              <option value="Cash">Cash Counter (1001)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            required
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Mandatory GST reversal reason (e.g., Post-sale accessory return / billing rate correction)"
            className="flex-1 min-w-[260px] px-3 py-2 text-xs border border-slate-200 rounded-md"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            Post Credit Note (₹{Math.round(taxableReversal * (1 + gstRate / 100)).toLocaleString('en-IN')})
          </button>
        </div>
      </form>

      {/* Posted Credit Notes Register */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Posted GST Credit Notes ({store.state.creditNotes.length})
          </h3>
        </div>
        {store.state.creditNotes.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No GST Credit Notes issued yet. Any controlled invoice reversal posted above appears here and in GSTR-1 CDNR export.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-4 font-medium">Credit Note</th>
                  <th className="py-2.5 px-4 font-medium">Original Inv</th>
                  <th className="py-2.5 px-4 font-medium">Customer & Reason</th>
                  <th className="py-2.5 px-4 font-medium text-right">Taxable</th>
                  <th className="py-2.5 px-4 font-medium text-right">GST Rev</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {store.state.creditNotes.map((cn) => (
                  <tr key={cn.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {cn.id}
                      <div className="text-[11px] font-normal text-slate-500">{cn.date}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">
                      {cn.originalInvoiceId}
                      <div className="text-[11px] text-slate-500">{cn.sourceType}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{cn.customerName}</div>
                      <div className="text-[11px] text-slate-500">{cn.reason}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      ₹{cn.taxableReversal.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      ₹{cn.gstReversal.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-red-700">
                      ₹{cn.totalCredit.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** 5. Spare Parts Physical Stock Take / Bin Cycle Count Panel */
export function PhysicalStockAuditPanel({ store }: { store: ErpStore }) {
  const [partNumber, setPartNumber] = useState(store.state.spareParts[0]?.partNumber || '');
  const selectedPart = store.state.spareParts.find((p) => p.partNumber === partNumber);
  const [physicalQty, setPhysicalQty] = useState(selectedPart?.currentQty ?? 0);
  const [remarks, setRemarks] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = store.recordPhysicalStockAudit({
      partNumber,
      physicalQty: Number(physicalQty),
      remarks,
    });
    if (res.ok) setRemarks('');
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Physical Stock Take & Bin Cycle Count
            </h3>
            <p className="text-xs text-slate-500">
              Any physical-vs-system variance is held for Parts Manager / GM / Owner Maker-Checker approval before adjusting inventory and General Ledger.
            </p>
          </div>
          <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Spare Part & Bin</label>
            <select
              value={partNumber}
              onChange={(e) => {
                setPartNumber(e.target.value);
                const found = store.state.spareParts.find((p) => p.partNumber === e.target.value);
                if (found) setPhysicalQty(found.currentQty);
              }}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              {store.state.spareParts.map((sp) => (
                <option key={sp.partNumber} value={sp.partNumber}>
                  {sp.partNumber} · {sp.name} (Bin {sp.binLocation} · Sys: {sp.currentQty})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Physical Count (Sys: {selectedPart?.currentQty ?? 0})
            </label>
            <input
              required
              type="number"
              min={0}
              value={physicalQty}
              onChange={(e) => setPhysicalQty(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Count Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Damaged / misplaced / verified"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <span className="text-xs font-mono text-slate-600">
            Variance: {(physicalQty - (selectedPart?.currentQty ?? 0)) > 0 ? '+' : ''}
            {physicalQty - (selectedPart?.currentQty ?? 0)} units (₹
            {Math.abs(
              Math.round((physicalQty - (selectedPart?.currentQty ?? 0)) * (selectedPart?.avgUnitCost ?? 0))
            ).toLocaleString('en-IN')}
            )
          </span>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
          >
            Submit Bin Count
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Bin Cycle Count Register ({store.state.stockAudits.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-medium">Audit ID</th>
                <th className="py-2.5 px-4 font-medium">Part & Bin</th>
                <th className="py-2.5 px-4 font-medium text-right">Sys → Phys</th>
                <th className="py-2.5 px-4 font-medium text-right">Variance ₹</th>
                <th className="py-2.5 px-4 font-medium">Status & Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {store.state.stockAudits.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                    {a.id}
                    <div className="text-[11px] font-normal text-slate-500">By {a.countedBy}</div>
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">{a.partName}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {a.partNumber} · Bin {a.binLocation}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {a.systemQty} → {a.physicalQty} ({a.varianceQty > 0 ? '+' : ''}
                    {a.varianceQty})
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    ₹{Math.abs(a.varianceValue).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4">
                    {a.status === 'Pending Approval' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => store.decideStockAuditVariance(a.id, true)}
                          className="px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 whitespace-nowrap"
                        >
                          Approve & Adjust GL
                        </button>
                        <button
                          type="button"
                          onClick={() => store.decideStockAuditVariance(a.id, false)}
                          className="px-2.5 py-1 text-[11px] font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <div className={a.status === 'Approved & Adjusted' ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                        {a.status}
                        {a.approvedBy && (
                          <div className="text-[11px] text-slate-500">By {a.approvedBy}</div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
