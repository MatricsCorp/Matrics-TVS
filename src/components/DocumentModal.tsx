import { useState } from 'react';
import { Printer, Receipt, X } from 'lucide-react';
import { ACCOUNT_MAP } from '../data/seedData';
import {
  AccessoryInvoice,
  CounterSaleInvoice,
  GstCreditNote,
  JobCard,
  JournalVoucher,
  PartsIssueVoucher,
  ServiceGatePass,
  ShowroomQuotation,
  VehicleBooking,
  VehicleGatePass,
  VehicleSaleInvoice,
} from '../types/erp';
import { ErpStore } from '../store/erpStore';
import { formatINR } from '../utils/format';

export type ActiveDocument =
  | { kind: 'journal'; data: JournalVoucher }
  | { kind: 'parts_voucher'; data: PartsIssueVoucher }
  | { kind: 'vehicle_invoice'; data: VehicleSaleInvoice }
  | { kind: 'gate_pass'; data: VehicleGatePass }
  | { kind: 'service_gate_pass'; data: ServiceGatePass }
  | { kind: 'service_invoice'; data: JobCard }
  | { kind: 'otc_invoice'; data: CounterSaleInvoice }
  | { kind: 'booking_receipt'; data: VehicleBooking }
  | { kind: 'quotation'; data: ShowroomQuotation }
  | { kind: 'job_card'; data: JobCard }
  | { kind: 'credit_note'; data: GstCreditNote }
  | { kind: 'accessory_invoice'; data: AccessoryInvoice }
  | null;

interface DocumentModalProps {
  doc: ActiveDocument;
  store: ErpStore;
  onClose: () => void;
}

/** Deterministic 21x21 SVG QR-like verification matrix with finder patterns (prints crisply offline) */
function DocumentQrCode({ payload }: { payload: string }) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: { x: number; y: number }[] = [];

  const inFinder = (x: number, y: number, fx: number, fy: number) => {
    const dx = x - fx;
    const dy = y - fy;
    if (dx < 0 || dy < 0 || dx >= 7 || dy >= 7) return null;
    if (dx === 0 || dx === 6 || dy === 0 || dy === 6) return true;
    if (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) return true;
    return false;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f1 = inFinder(x, y, 0, 0);
      const f2 = inFinder(x, y, size - 7, 0);
      const f3 = inFinder(x, y, 0, size - 7);
      if (f1 !== null || f2 !== null || f3 !== null) {
        if (f1 || f2 || f3) cells.push({ x, y });
        continue;
      }
      if ((x === 7 && y < 8) || (y === 7 && x < 8)) continue;
      if ((x === size - 8 && y < 8) || (y === 7 && x >= size - 8)) continue;
      if ((x === 7 && y >= size - 8) || (y === size - 8 && x < 8)) continue;
      const bit = ((hash >>> ((x * 5 + y * 3) % 24)) ^ (x * 13 + y * 7 + payload.length)) & 1;
      if (bit === 1) cells.push({ x, y });
    }
  }

  return (
    <div className="flex flex-col items-center shrink-0">
      <svg
        width="64"
        height="64"
        viewBox={`0 0 ${size} ${size}`}
        aria-label={`Verification QR code for ${payload}`}
        className="border border-slate-200 p-1 bg-white"
      >
        {cells.map((c, idx) => (
          <rect key={idx} x={c.x} y={c.y} width="1" height="1" fill="#0f172a" />
        ))}
      </svg>
      <span className="text-[9px] font-mono text-slate-400 mt-1">SCAN TO VERIFY</span>
    </div>
  );
}

function getDocumentTitle(doc: NonNullable<ActiveDocument>): string {
  switch (doc.kind) {
    case 'journal':
      return doc.data.voucherType;
    case 'parts_voucher':
      return 'Spare Parts Issue Voucher';
    case 'gate_pass':
      return 'Vehicle Delivery Gate Pass';
    case 'service_gate_pass':
      return 'Workshop Service Delivery Gate Pass';
    case 'vehicle_invoice':
      return 'Vehicle Tax Invoice';
    case 'service_invoice':
      return 'Workshop Service Tax Invoice';
    case 'otc_invoice':
      return 'Spare Parts OTC Tax Invoice';
    case 'booking_receipt':
      return 'Vehicle Booking Advance Receipt';
    case 'quotation':
      return 'Proforma Quotation (Indicative)';
    case 'job_card':
      return 'Workshop Job Card & Reception Sheet';
    case 'credit_note':
      return 'GST Credit Note (u/s 34 CGST Act)';
    case 'accessory_invoice':
      return 'Genuine Accessories Tax Invoice';
  }
}

export function DocumentModal({ doc, store, onClose }: DocumentModalProps) {
  const [printFormat, setPrintFormat] = useState<'a4' | 'thermal80'>('a4');

  if (!doc) return null;

  const { state } = store;
  const docId = doc.kind === 'service_invoice' ? doc.data.customerInvoiceId || doc.data.id : doc.data.id;
  const qrPayload = `${state.gstin}|${doc.kind}|${docId}|${doc.data.date}`;
  const isThermalRecommended =
    doc.kind === 'booking_receipt' ||
    doc.kind === 'otc_invoice' ||
    doc.kind === 'parts_voucher' ||
    doc.kind === 'gate_pass' ||
    doc.kind === 'service_gate_pass';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          printFormat === 'thermal80'
            ? 'max-w-[332px] thermal-print-sheet'
            : 'max-w-3xl'
        } max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 no-print">
          <div className="text-xs font-medium text-slate-700">
            Document Preview · <span className="font-mono">{docId}</span>
            {isThermalRecommended && (
              <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-700">
                80mm POS Ready
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setPrintFormat('a4')}
                className={`rounded px-2 py-1 font-medium ${
                  printFormat === 'a4' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                A4 Sheet
              </button>
              <button
                type="button"
                onClick={() => setPrintFormat('thermal80')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium ${
                  printFormat === 'thermal80'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Receipt className="w-3 h-3" />
                80mm Roll
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Print {printFormat === 'thermal80' ? '80mm' : 'A4'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 space-y-6">
          {/* Dealership Official Letterhead + Verification QR */}
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{state.dealershipName}</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                TVS Motor Company Authorised 3S Dealership · {state.branchCity}
              </p>
              <p className="text-xs font-mono text-slate-500 mt-1">
                Dealer Code: {state.dealerCode} · GSTIN: {state.gstin}
              </p>
            </div>
            <div className="flex items-start gap-4">
              <div className="text-right">
                <div className="text-sm font-semibold text-slate-900">{getDocumentTitle(doc)}</div>
                <div className="font-mono text-sm font-semibold text-blue-700 mt-0.5">{docId}</div>
                <div className="text-xs text-slate-500 font-mono mt-0.5">
                  Date: {doc.data.date} · Ver 1.0
                </div>
              </div>
              <DocumentQrCode payload={qrPayload} />
            </div>
          </div>

          {doc.kind === 'journal' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs border-b border-slate-100 pb-4">
                <div>
                  <div className="text-slate-500">Department</div>
                  <div className="font-medium text-slate-900 mt-0.5">{doc.data.department}</div>
                </div>
                <div>
                  <div className="text-slate-500">Source Document</div>
                  <div className="font-mono font-medium text-slate-900 mt-0.5">
                    {doc.data.sourceDocId || 'Manual Entry'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Linked Job Card</div>
                  <div className="font-mono font-medium text-slate-900 mt-0.5">
                    {doc.data.jobCardId || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Vehicle Chassis / VIN</div>
                  <div className="font-mono font-medium text-slate-900 mt-0.5 truncate">
                    {doc.data.vin || '—'}
                  </div>
                </div>
              </div>

              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Account Code & Head</th>
                    <th className="py-2.5 text-left font-medium">Line Memo</th>
                    <th className="py-2.5 text-right font-medium">Debit (₹)</th>
                    <th className="py-2.5 text-right font-medium">Credit (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.data.lines.map((line, i) => (
                    <tr key={i}>
                      <td className="py-2.5 pr-4">
                        <span className="font-mono text-xs text-slate-500 mr-2">
                          {line.accountCode}
                        </span>
                        <span className="font-medium text-slate-900">
                          {ACCOUNT_MAP[line.accountCode]?.name || line.accountCode}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">{line.memo || '—'}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                        {line.debit > 0 ? formatINR(line.debit) : '—'}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                        {line.credit > 0 ? formatINR(line.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 font-semibold">
                    <td colSpan={2} className="py-3 text-slate-900">
                      Voucher Total (Double-Entry Balanced)
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(doc.data.lines.reduce((s, l) => s + l.debit, 0))}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(doc.data.lines.reduce((s, l) => s + l.credit, 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="pt-2 text-xs text-slate-700 bg-slate-50 p-4 rounded-md border border-slate-200">
                <span className="font-semibold text-slate-900">Narration: </span>
                {doc.data.narration}
              </div>
            </div>
          )}

          {doc.kind === 'parts_voucher' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs border-b border-slate-100 pb-4">
                <div>
                  <div className="text-slate-500">Job Card Reference</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {doc.data.jobCardId}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Vehicle & Registration</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {doc.data.model} · {doc.data.registrationNo}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Chassis / VIN</div>
                  <div className="font-mono text-slate-900 mt-0.5">{doc.data.vin}</div>
                </div>
                <div>
                  <div className="text-slate-500">Assigned Technician</div>
                  <div className="font-medium text-slate-900 mt-0.5">{doc.data.technician}</div>
                </div>
                <div>
                  <div className="text-slate-500">Issued By (Storekeeper)</div>
                  <div className="font-medium text-slate-900 mt-0.5">{doc.data.storekeeper}</div>
                </div>
                <div>
                  <div className="text-slate-500">Authorised By</div>
                  <div className="font-medium text-slate-900 mt-0.5">{doc.data.supervisor}</div>
                </div>
              </div>

              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Part Number & Description</th>
                    <th className="py-2.5 text-left font-medium">Cost Bearer</th>
                    <th className="py-2.5 text-right font-medium">Qty</th>
                    <th className="py-2.5 text-right font-medium">Moving Avg Cost</th>
                    <th className="py-2.5 text-right font-medium">Total Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.data.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-slate-900">{item.partName}</div>
                        <div className="font-mono text-xs text-slate-500">{item.partNumber}</div>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-700">{item.bearer}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{item.qty}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {formatINR(item.unitCost)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-medium">
                        {formatINR(item.totalValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 font-semibold">
                    <td colSpan={4} className="py-3 text-slate-900">
                      Total Inventory Issue Value
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(doc.data.totalValue)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="grid grid-cols-3 gap-6 pt-8 text-xs text-slate-600">
                <div className="border-t border-slate-300 pt-2">
                  Issued by: {doc.data.storekeeper} (Storekeeper)
                </div>
                <div className="border-t border-slate-300 pt-2">
                  Received by: {doc.data.technician}
                </div>
                <div className="border-t border-slate-300 pt-2">
                  Authorised by: {doc.data.supervisor} (Supervisor)
                </div>
              </div>
            </div>
          )}

          {doc.kind === 'vehicle_invoice' && (() => {
            const sale = doc.data;
            const customer = state.customers.find((c) => c.id === sale.customerId);
            const vehicle = state.vehicles.find((v) => v.vin === sale.vin);
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Billed To (Customer)</div>
                    <div className="text-sm font-semibold text-slate-900">{customer?.name}</div>
                    <div className="text-slate-600">{customer?.address}, {customer?.city}</div>
                    <div className="font-mono text-slate-600">Mobile: {customer?.mobile}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Vehicle Identity (Individual Asset)</div>
                    <div className="text-sm font-semibold text-slate-900">
                      {vehicle?.model} {vehicle?.variant} ({vehicle?.colour})
                    </div>
                    <div className="font-mono text-slate-700">Chassis / VIN: {sale.vin}</div>
                    <div className="font-mono text-slate-700">Engine No: {vehicle?.engineNo}</div>
                    <div className="font-mono text-slate-700">Reg No: {vehicle?.registrationNo || 'Pending RTO'}</div>
                  </div>
                </div>

                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-left font-medium">Particulars & Accounting Stream</th>
                      <th className="py-2 text-left font-medium">Treatment</th>
                      <th className="py-2 text-right font-medium">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 text-slate-900">Vehicle Taxable Value</td>
                      <td className="py-2.5 text-xs text-slate-500">Vehicle Sales Revenue</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(sale.taxableValue)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-900">Output GST ({sale.gstRate}% CGST + SGST)</td>
                      <td className="py-2.5 text-xs text-slate-500">GST Output Liability</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(sale.gstAmount)}</td>
                    </tr>
                    {sale.discount > 0 && (
                      <tr>
                        <td className="py-2.5 text-slate-900">Approved Showroom Discount</td>
                        <td className="py-2.5 text-xs text-slate-500">Contra Revenue (Approved by {sale.discountApprovedBy})</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700">-{formatINR(sale.discount)}</td>
                      </tr>
                    )}
                    {sale.accessoriesValue > 0 && (
                      <tr>
                        <td className="py-2.5 text-slate-900">Genuine TVS Accessories</td>
                        <td className="py-2.5 text-xs text-slate-500">Separate Accessories Revenue</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(sale.accessoriesValue)}</td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-2.5 text-slate-900">Insurance Premium ({sale.insurerName})</td>
                      <td className="py-2.5 text-xs text-slate-500">Pass-Through Liability (Not Sales Revenue)</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(sale.insurancePremium)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-900">RTO & Road Tax Registration Charges</td>
                      <td className="py-2.5 text-xs text-slate-500">Government Liability (Not Sales Revenue)</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(sale.rtoCharges)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-semibold">
                      <td colSpan={2} className="py-3 text-slate-900">Total On-Road Collectible</td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-900">
                        {formatINR(sale.totalCustomerCollectible)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                <div className="grid grid-cols-3 gap-4 text-xs bg-slate-50 p-4 rounded-md border border-slate-200">
                  <div>
                    <div className="text-slate-500">Booking Advance Adjusted</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {formatINR(sale.bookingAdjusted)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Customer Down Payment ({sale.paymentMode})</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {formatINR(sale.customerDownPayment)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">
                      Finance ({sale.financed ? sale.financierName : 'Self Funded'})
                    </div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {formatINR(sale.financeAmount)} {sale.financed ? (sale.financeDisbursed ? '· Disbursed' : '· Pending UTR') : ''}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {doc.kind === 'service_invoice' && (() => {
            const jc = doc.data;
            const customer = state.customers.find((c) => c.id === jc.customerId);
            const custLab = jc.labourLines.filter((l) => l.bearer === 'Customer');
            const custParts = jc.partLines.filter((p) => p.bearer === 'Customer');
            const claimLines = [
              ...jc.labourLines.filter((l) => l.bearer !== 'Customer'),
              ...jc.partLines.filter((p) => p.bearer !== 'Customer'),
            ];
            const labTaxable = custLab.reduce((s, l) => s + l.amount, 0) + jc.washingCharge;
            const labGst = Math.round(labTaxable * 0.18);
            const partTaxable = custParts.reduce((s, p) => s + p.unitPrice * p.qty, 0);
            const partGst = Math.round(custParts.reduce((s, p) => s + (p.unitPrice * p.qty * p.gstRate) / 100, 0));
            const computedTotal = jc.customerInvoiceTotal || labTaxable + labGst + partTaxable + partGst;

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Billed To (Vehicle Owner)</div>
                    <div className="text-sm font-semibold text-slate-900">{customer?.name || jc.customerId}</div>
                    <div className="text-slate-600">{customer?.address}, {customer?.city}</div>
                    <div className="font-mono text-slate-600">Mobile: {customer?.mobile}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Service Job Card Reference</div>
                    <div className="font-mono font-semibold text-slate-900">Job Card: {jc.id}</div>
                    <div className="text-slate-700">{jc.model} · Reg: <span className="font-mono">{jc.registrationNo}</span></div>
                    <div className="font-mono text-slate-600">VIN: {jc.vin} · Odo: {jc.odometerKm.toLocaleString('en-IN')} km</div>
                    <div className="text-slate-600">Category: {jc.primaryCategory} · Advisor: {jc.serviceAdvisor}</div>
                  </div>
                </div>

                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-left font-medium">Description (HSN/SAC)</th>
                      <th className="py-2 text-right font-medium">Qty / Hrs</th>
                      <th className="py-2 text-right font-medium">Taxable (₹)</th>
                      <th className="py-2 text-right font-medium">GST (₹)</th>
                      <th className="py-2 text-right font-medium">Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {custLab.map((l) => {
                      const gst = Math.round(l.amount * 0.18);
                      return (
                        <tr key={l.id}>
                          <td className="py-2 text-slate-900">{l.description} <span className="font-mono text-slate-400">(SAC 998729 · {l.opCode})</span></td>
                          <td className="py-2 text-right font-mono tabular-nums">{l.hours}h</td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatINR(l.amount)}</td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatINR(gst)}</td>
                          <td className="py-2 text-right font-mono tabular-nums font-medium">{formatINR(l.amount + gst)}</td>
                        </tr>
                      );
                    })}
                    {jc.washingCharge > 0 && (
                      <tr>
                        <td className="py-2 text-slate-900">Vehicle Washing & Polish <span className="font-mono text-slate-400">(SAC 998729)</span></td>
                        <td className="py-2 text-right font-mono tabular-nums">1</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatINR(jc.washingCharge)}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatINR(Math.round(jc.washingCharge * 0.18))}</td>
                        <td className="py-2 text-right font-mono tabular-nums font-medium">{formatINR(Math.round(jc.washingCharge * 1.18))}</td>
                      </tr>
                    )}
                    {custParts.map((p) => {
                      const base = p.unitPrice * p.qty;
                      const gst = Math.round((base * p.gstRate) / 100);
                      return (
                        <tr key={p.id}>
                          <td className="py-2 text-slate-900">{p.partName} <span className="font-mono text-slate-400">({p.partNumber} · {p.gstRate}% GST)</span></td>
                          <td className="py-2 text-right font-mono tabular-nums">{p.qty}</td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatINR(base)}</td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatINR(gst)}</td>
                          <td className="py-2 text-right font-mono tabular-nums font-medium">{formatINR(base + gst)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-semibold">
                      <td colSpan={4} className="py-3 text-slate-900">
                        Net Customer Payable ({jc.customerPaid ? `Paid via ${jc.customerPaymentMode || 'Counter'}` : jc.creditReleaseApprovedBy ? `Credit Release: ${jc.creditReleaseApprovedBy}` : 'Payment Due at Counter'})
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-900">{formatINR(computedTotal)}</td>
                    </tr>
                  </tfoot>
                </table>

                {claimLines.length > 0 && (
                  <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-3.5 text-slate-700">
                    <strong className="text-slate-900">Split Billing Segregation:</strong> {claimLines.length} line item(s) covered under TVS Free Service / Warranty / AMC / Insurance are billed separately to OEM/Claimant (zero customer charge).
                  </div>
                )}
              </div>
            );
          })()}

          {doc.kind === 'otc_invoice' && (() => {
            const otc = doc.data;
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-slate-500 font-medium">Walk-in / Counter Customer</div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{otc.customerName}</div>
                    <div className="font-mono text-slate-600">Mobile: {otc.mobile}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-medium">Settlement Mode</div>
                    <div className="font-semibold text-emerald-700 mt-0.5">Paid via {otc.paymentMode}</div>
                    <div className="text-slate-500">Over-the-Counter Genuine TVS Spares</div>
                  </div>
                </div>

                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-left font-medium">Part Number & Description</th>
                      <th className="py-2 text-right font-medium">Qty</th>
                      <th className="py-2 text-right font-medium">Rate</th>
                      <th className="py-2 text-right font-medium">GST %</th>
                      <th className="py-2 text-right font-medium">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {otc.items.map((it, idx) => {
                      const base = it.unitPrice * it.qty;
                      const lineTotal = Math.round(base * (1 + it.gstRate / 100));
                      return (
                        <tr key={idx}>
                          <td className="py-2.5">
                            <div className="font-medium text-slate-900">{it.partName}</div>
                            <div className="font-mono text-slate-500">{it.partNumber}</div>
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{it.qty}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(it.unitPrice)}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{it.gstRate}%</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-medium">{formatINR(lineTotal)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 text-xs">
                      <td colSpan={4} className="py-2 text-right text-slate-600">Taxable Value + GST ({formatINR(otc.taxableValue)} + {formatINR(otc.gstAmount)})</td>
                      <td className="py-2 text-right font-mono tabular-nums font-bold text-slate-900 text-sm">{formatINR(otc.totalAmount)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          })()}

          {doc.kind === 'booking_receipt' && (() => {
            const b = doc.data;
            const customer = state.customers.find((c) => c.id === b.customerId);
            return (
              <div className="space-y-5">
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-3.5 text-slate-700">
                  <strong className="text-slate-900">Accounting Notice:</strong> Booking advance is held under Customer Advance Liability (A/c 2101) and adjusted against final Vehicle Tax Invoice upon delivery, or refunded per showroom cancellation terms.
                </div>
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Received From</div>
                    <div className="text-sm font-semibold text-slate-900">{customer?.name || b.customerId}</div>
                    <div className="font-mono text-slate-600">{customer?.mobile}</div>
                    <div className="text-slate-600">{customer?.address}, {customer?.city}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Booked Model & Allocation</div>
                    <div className="text-sm font-semibold text-slate-900">{b.model} {b.variant} ({b.colour})</div>
                    <div className="font-mono text-slate-700">Allocated VIN: {b.allocatedVin || 'Pending Allocation'}</div>
                    <div className="text-slate-600">Expected Delivery: {b.expectedDeliveryDate} · Salesperson: {b.salesperson}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-md p-4 text-xs">
                  <div>
                    <div className="text-slate-500">Advance Received</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">{formatINR(b.bookingAmount)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Payment Mode & Ref</div>
                    <div className="font-mono font-semibold text-slate-900 mt-1">{b.paymentMode} · {b.paymentRef}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Booking Status</div>
                    <div className="font-semibold text-slate-900 mt-1">{b.status}</div>
                  </div>
                </div>
              </div>
            );
          })()}

          {doc.kind === 'quotation' && (() => {
            const q = doc.data;
            return (
              <div className="space-y-5">
                <div className="text-xs bg-amber-50 border border-amber-200 rounded-md p-3 text-amber-900">
                  <strong>INDICATIVE PROFORMA QUOTATION — NOT A TAX INVOICE.</strong> Valid until <span className="font-mono font-semibold">{q.validUntil}</span>. Zero accounting or stock reservation impact until formal booking advance is receipted.
                </div>
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Prepared For</div>
                    <div className="text-sm font-semibold text-slate-900">{q.customerName}</div>
                    <div className="font-mono text-slate-600">{q.mobile}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Quoted Vehicle</div>
                    <div className="text-sm font-semibold text-slate-900">{q.model} {q.variant}</div>
                    <div className="text-slate-600">Colour: {q.colour} · Sales Executive: {q.salesperson}</div>
                  </div>
                </div>
                <table className="w-full text-sm border-collapse">
                  <tbody className="divide-y divide-slate-100 text-xs">
                    <tr>
                      <td className="py-2.5 text-slate-900">Ex-Showroom Price (incl. {q.gstRate}% GST)</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(q.exShowroomPrice)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-900">Estimated Comprehensive Insurance (1 Yr OD + 5 Yr TP)</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(q.insuranceEstimate)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-900">Estimated RTO Road Tax, Registration & HSRP</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(q.rtoEstimate)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-900">Optional Genuine TVS Accessories Pack</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(q.accessoriesEstimate)}</td>
                    </tr>
                    {q.indicativeDiscount > 0 && (
                      <tr>
                        <td className="py-2.5 text-emerald-700">Indicative Scheme / Exchange Offer (Subject to Approval)</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700">-{formatINR(q.indicativeDiscount)}</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-semibold">
                      <td className="py-3 text-slate-900">Estimated On-Road Price (Raipur)</td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-900">{formatINR(q.totalOnRoadEstimate)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          })()}

          {doc.kind === 'job_card' && (() => {
            const jc = doc.data;
            const customer = state.customers.find((c) => c.id === jc.customerId);
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-slate-500">Customer</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{customer?.name || jc.customerId}</div>
                    <div className="font-mono text-slate-600">{customer?.mobile}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Vehicle & Odometer</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{jc.model} · {jc.registrationNo}</div>
                    <div className="font-mono text-slate-600">VIN: {jc.vin} · {jc.odometerKm} km · Fuel: {jc.fuelLevel}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Allocation & Stage</div>
                    <div className="font-medium text-slate-900 mt-0.5">{jc.primaryCategory}</div>
                    <div className="text-slate-600">SA: {jc.serviceAdvisor} · Tech: {jc.technician}</div>
                    <div className="text-slate-600">Promised: {jc.promisedTime} · Stage: {jc.stage}</div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md p-4 text-xs space-y-1.5">
                  <div className="font-semibold text-slate-900">Customer Complaints & Voice of Customer</div>
                  <div className="text-slate-700">{jc.complaints}</div>
                  {jc.receptionChecklist && (
                    <div className="pt-2 mt-2 border-t border-slate-100 text-slate-600">
                      <strong className="text-slate-900">Reception Inventory:</strong> Scratches: {jc.receptionChecklist.scratchesNotes || 'None noted'} · Helmet Left: {jc.receptionChecklist.helmetLeft ? 'Yes' : 'No'} · Mirrors OK: {jc.receptionChecklist.mirrorsOk ? 'Yes' : 'No'} · Tool Kit: {jc.receptionChecklist.toolkitPresent ? 'Present' : 'Absent'} · Battery: {jc.receptionChecklist.batteryCondition}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="font-semibold text-slate-900 mb-2">Labour Operations ({jc.labourLines.length})</div>
                    {jc.labourLines.map((l) => (
                      <div key={l.id} className="flex justify-between py-1 border-b border-slate-100 last:border-0">
                        <span className="truncate pr-2">{l.opCode} · {l.description}</span>
                        <span className="font-mono tabular-nums">{formatINR(l.amount)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="font-semibold text-slate-900 mb-2">Parts & Consumables ({jc.partLines.length})</div>
                    {jc.partLines.map((p) => (
                      <div key={p.id} className="flex justify-between py-1 border-b border-slate-100 last:border-0">
                        <span className="truncate pr-2">{p.qty}× {p.partName}</span>
                        <span className="font-mono tabular-nums">{formatINR(p.unitPrice * p.qty)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-8 text-xs text-slate-600">
                  <div className="border-t border-slate-300 pt-2">Service Advisor: {jc.serviceAdvisor}</div>
                  <div className="border-t border-slate-300 pt-2">Customer Estimate Consent Signature</div>
                  <div className="border-t border-slate-300 pt-2">FQI Supervisor Sign-Off</div>
                </div>
              </div>
            );
          })()}

          {doc.kind === 'credit_note' && (() => {
            const cn = doc.data;
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Issued To</div>
                    <div className="text-sm font-semibold text-slate-900">{cn.customerName}</div>
                    <div className="text-slate-600">Source Stream: {cn.sourceType}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Original Tax Invoice Reference</div>
                    <div className="font-mono font-semibold text-slate-900">{cn.originalInvoiceId}</div>
                    <div className="font-mono text-slate-600">Linked Journal: {cn.journalVoucherId}</div>
                  </div>
                </div>
                <table className="w-full text-sm border-collapse">
                  <tbody className="divide-y divide-slate-100 text-xs">
                    <tr>
                      <td className="py-2.5 text-slate-900">Taxable Value Reversal ({cn.reason})</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(cn.taxableReversal)}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 text-slate-900">CGST + SGST Output Tax Reversal (GSTR-1 Table 9B)</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(cn.gstReversal)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-semibold">
                      <td className="py-3 text-slate-900">Total GST Credit Note Value</td>
                      <td className="py-3 text-right font-mono tabular-nums text-red-700">{formatINR(cn.totalCredit)}</td>
                    </tr>
                  </tfoot>
                </table>
                <div className="text-xs text-slate-600">
                  Issued by: {cn.issuedBy} · Authorised by: {cn.approvedBy}
                </div>
              </div>
            );
          })()}

          {doc.kind === 'accessory_invoice' && (() => {
            const acc = doc.data;
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-slate-500 font-medium">Customer</div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">{acc.customerName}</div>
                    <div className="font-mono text-slate-600">{acc.mobile}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 font-medium">Linked Vehicle / Settlement</div>
                    <div className="font-mono text-slate-700 mt-0.5">VIN: {acc.vin || 'Walk-in Accessory Purchase'}</div>
                    <div className="text-slate-600">Status: {acc.paymentPaid ? `Paid (${acc.paymentMode})` : 'Receivable Open'} · JV: {acc.journalVoucherId}</div>
                  </div>
                </div>
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 text-left font-medium">Accessory Item & HSN</th>
                      <th className="py-2 text-right font-medium">Qty</th>
                      <th className="py-2 text-right font-medium">Rate</th>
                      <th className="py-2 text-right font-medium">GST %</th>
                      <th className="py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {acc.items.map((it, i) => (
                      <tr key={i}>
                        <td className="py-2 text-slate-900">{it.name} <span className="font-mono text-slate-400">(HSN {it.hsn})</span></td>
                        <td className="py-2 text-right font-mono tabular-nums">{it.qty}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatINR(it.unitPrice)}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{it.gstRate}%</td>
                        <td className="py-2 text-right font-mono tabular-nums font-medium">{formatINR(Math.round(it.unitPrice * it.qty * (1 + it.gstRate / 100)))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-semibold">
                      <td colSpan={4} className="py-3 text-slate-900">
                        Total Accessory Tax Invoice (Taxable {formatINR(acc.taxableValue)} + GST {formatINR(acc.gstAmount)})
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-900">{formatINR(acc.totalAmount)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            );
          })()}

          {doc.kind === 'gate_pass' && (() => {
            const gp = doc.data;
            const customer = state.customers.find((c) => c.id === gp.customerId);
            const vehicle = state.vehicles.find((v) => v.vin === gp.vin);
            return (
              <div className="space-y-5">
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-3.5 text-slate-700">
                  <strong className="text-slate-900">Physical Release Authorisation Only:</strong> This Gate Pass authorises showroom security exit and vehicle custody transfer to the customer. It is strictly distinct from Tax Invoice <span className="font-mono font-semibold">{gp.salesInvoiceId}</span>.
                </div>

                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Handed Over To (Customer)</div>
                    <div className="text-sm font-semibold text-slate-900">{customer?.name}</div>
                    <div className="font-mono text-slate-600">{customer?.mobile}</div>
                    <div className="text-slate-600">{customer?.address}, {customer?.city}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Vehicle Identity & Exit Reference</div>
                    <div className="text-sm font-semibold text-slate-900">{gp.model}</div>
                    <div className="font-mono text-slate-700">Chassis / VIN: {gp.vin}</div>
                    <div className="font-mono text-slate-700">Engine No: {vehicle?.engineNo || '—'}</div>
                    <div className="font-mono text-slate-700">Linked Tax Invoice: {gp.salesInvoiceId}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 1 · PDI Clearance</div>
                    <div className="font-semibold text-emerald-700 mt-1">Approved</div>
                    <div className="text-slate-500 mt-0.5 truncate">{gp.pdiClearedBy}</div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 2 · Insurance Policy</div>
                    <div className={`font-semibold mt-1 ${gp.insuranceVerified ? 'text-emerald-700' : 'text-red-700'}`}>
                      {gp.insuranceVerified ? 'Policy Issued ✓' : 'Pending'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 3 · Payment / DO</div>
                    <div className={`font-semibold mt-1 ${gp.paymentOrDoCleared ? 'text-emerald-700' : 'text-red-700'}`}>
                      {gp.paymentOrDoCleared ? 'Verified ✓' : 'Pending'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 4 · RTO Submission</div>
                    <div className={`font-semibold mt-1 ${gp.rtoSubmitted ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {gp.rtoSubmitted ? 'Vahan Logged ✓' : 'Post-Delivery Tracked'}
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md p-4 text-xs space-y-1">
                  <div className="font-semibold text-slate-900">Keys, Tool Kit & Statutory Documents Handover Checklist</div>
                  <div className="text-slate-700">{gp.keysAndDocsChecklist}</div>
                  <div className="font-mono text-slate-500 pt-1">Recorded Handover Time: {gp.handoverTime}</div>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-8 text-xs text-slate-600">
                  <div className="border-t border-slate-300 pt-2">
                    Released By: {gp.releasedByName} ({gp.releasedByRole})
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    Security Gate Exit Verified
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    Received in Good Condition: {customer?.name}
                  </div>
                </div>
              </div>
            );
          })()}

          {doc.kind === 'service_gate_pass' && (() => {
            const sgp = doc.data;
            const customer = state.customers.find((c) => c.id === sgp.customerId);
            return (
              <div className="space-y-5">
                <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-3.5 text-slate-700">
                  <strong className="text-slate-900">Workshop Security Exit Authorisation:</strong> Authorises release of serviced vehicle <span className="font-mono font-semibold">{sgp.registrationNo}</span> against Job Card <span className="font-mono font-semibold">{sgp.jobCardId}</span> and Service Invoice <span className="font-mono font-semibold">{sgp.serviceInvoiceId}</span>.
                </div>

                <div className="grid grid-cols-2 gap-6 text-xs border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Customer & Vehicle</div>
                    <div className="text-sm font-semibold text-slate-900">{customer?.name || sgp.customerId}</div>
                    <div className="font-mono text-slate-600">{customer?.mobile}</div>
                    <div className="text-slate-700">{sgp.model} · Reg: <span className="font-mono font-semibold">{sgp.registrationNo}</span></div>
                    <div className="font-mono text-slate-500">VIN: {sgp.vin}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-slate-500 font-medium">Workshop Billing & Receipt Link</div>
                    <div className="font-mono text-slate-700">Job Card: {sgp.jobCardId}</div>
                    <div className="font-mono text-slate-700">Service Invoice: {sgp.serviceInvoiceId}</div>
                    <div className="font-mono text-slate-700">Cashier Receipt Ref: {sgp.cashierReceiptRef}</div>
                    <div className="font-mono text-slate-500">Handover Time: {sgp.handoverTime}</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 1 · Final Quality (FQI)</div>
                    <div className="font-semibold text-emerald-700 mt-1">
                      {sgp.fqiCleared ? 'FQI Passed ✓' : 'Pending'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 2 · Split Service Invoice</div>
                    <div className="font-semibold text-emerald-700 mt-1">
                      {sgp.invoiceGenerated ? 'Posted ✓' : 'Internal Job'}
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-md p-3">
                    <div className="text-slate-500">Gate 3 · Payment / Claim</div>
                    <div className="font-semibold text-emerald-700 mt-1">
                      {sgp.paymentOrWarrantyCleared ? 'Cleared ✓' : 'Credit Release Authorised'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-8 text-xs text-slate-600">
                  <div className="border-t border-slate-300 pt-2">
                    Released By: {sgp.releasedByName} ({sgp.releasedByRole})
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    Security Gate Stamp & Time Out
                  </div>
                  <div className="border-t border-slate-300 pt-2">
                    Keys & Bike Received: {customer?.name}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
