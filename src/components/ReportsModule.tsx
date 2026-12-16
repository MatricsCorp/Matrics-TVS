import { Download } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { buildGstr1Json, buildGstr3bJson, downloadTextFile } from '../utils/exportUtils';
import { daysBetween, exportToCsv, formatINR, formatPct } from '../utils/format';
import { useHistorySubTab } from '../utils/navigationHistory';

interface ReportsModuleProps {
  store: ErpStore;
}

type ReportCategory =
  | 'A_showroom'
  | 'B_workshop'
  | 'C_warranty'
  | 'D_free_service'
  | 'E_spares'
  | 'F_accounts'
  | 'G_crm'
  | 'H_management';

const CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'H_management', label: 'H. Management KPIs' },
  { id: 'A_showroom', label: 'A. Showroom Reports' },
  { id: 'B_workshop', label: 'B. Workshop Reports' },
  { id: 'C_warranty', label: 'C. Warranty Reports' },
  { id: 'D_free_service', label: 'D. Free-Service Reports' },
  { id: 'E_spares', label: 'E. Spare Parts Reports' },
  { id: 'F_accounts', label: 'F. Accounts & GST' },
  { id: 'G_crm', label: 'G. Customer & CRM' },
];

export function ReportsModule({ store }: ReportsModuleProps) {
  const { state, financials, ledger } = store;
  const [cat, setCat] = useHistorySubTab<ReportCategory>('reports', 'H_management');

  const closedJobs = state.jobCards.filter((j) => j.stage === 'Billed & Delivered');
  const avgRepairOrder =
    closedJobs.length > 0
      ? Math.round(closedJobs.reduce((s, j) => s + j.customerInvoiceTotal, 0) / closedJobs.length)
      : 0;

  const handleExportCurrent = () => {
    if (cat === 'A_showroom') {
      exportToCsv(
        'tvs_showroom_margin_report.csv',
        ['Invoice', 'Date', 'VIN', 'Model', 'Taxable Sales', 'COGS', 'Gross Margin', 'Finance Comm', 'Ins Comm', 'Financed', 'RTO Status'],
        state.vehicleSales.map((s) => {
          const v = state.vehicles.find((vh) => vh.vin === s.vin);
          return [
            s.id,
            s.date,
            s.vin,
            v?.model || '',
            s.taxableValue,
            s.vehicleCostCogs,
            s.taxableValue - s.vehicleCostCogs,
            s.financeCommission,
            s.insuranceCommission,
            s.financed ? 'Yes' : 'No',
            s.rtoStatus,
          ];
        })
      );
    } else if (cat === 'C_warranty') {
      exportToCsv(
        'tvs_warranty_recovery_report.csv',
        ['Claim ID', 'Job Card', 'Model', 'Part', 'Defect', 'Claimed', 'Approved', 'Rejected', 'Old Part Status', 'Status'],
        state.warrantyClaims.map((w) => [
          w.id,
          w.jobCardId,
          w.model,
          w.partName,
          w.defectCode,
          w.totalClaimed,
          w.approvedAmount,
          w.rejectedAmount,
          w.oldPartReturnStatus,
          w.status,
        ])
      );
    } else if (cat === 'E_spares') {
      exportToCsv(
        'tvs_spare_parts_valuation.csv',
        ['Part Number', 'Name', 'Category', 'Bin', 'Closing Qty', 'Reorder Level', 'Moving Avg Cost', 'MRP', 'Valuation'],
        state.spareParts.map((p) => [
          p.partNumber,
          p.name,
          p.category,
          p.binLocation,
          p.currentQty,
          p.reorderLevel,
          p.avgUnitCost,
          p.mrp,
          p.currentQty * p.avgUnitCost,
        ])
      );
    } else {
      exportToCsv(
        'tvs_management_kpis.csv',
        ['KPI Metric', 'Value'],
        [
          ['Net Vehicle Sales', financials.vehicleSalesNet],
          ['Vehicle Gross Margin', financials.vehicleGrossMargin],
          ['Workshop & Recovery Revenue', financials.workshopRevenue],
          ['Spare Parts Gross Margin', financials.partsGrossMargin],
          ['Warranty Recovery Ratio %', financials.warrantyRecoveryRatio.toFixed(1)],
          ['Pending TVS Receivables', financials.pendingTvsReceivables],
          ['Overall Net Profit', financials.netProfit],
        ]
      );
    }
  };

  // Model-wise showroom summary
  const modelMap: Record<string, { inStock: number; sold: number; salesVal: number; margin: number }> = {};
  state.vehicles.forEach((v) => {
    if (!modelMap[v.model]) modelMap[v.model] = { inStock: 0, sold: 0, salesVal: 0, margin: 0 };
    if (v.status === 'In Stock' || v.status === 'Booked') modelMap[v.model].inStock += 1;
    if (v.status === 'Delivered') modelMap[v.model].sold += 1;
  });
  state.vehicleSales.forEach((s) => {
    const v = state.vehicles.find((vh) => vh.vin === s.vin);
    if (v && modelMap[v.model]) {
      modelMap[v.model].salesVal += s.taxableValue;
      modelMap[v.model].margin += s.taxableValue - s.vehicleCostCogs;
    }
  });

  // Technician productivity map
  const techMap: Record<string, { jobs: number; labourHours: number; labourVal: number; warrantyJobs: number }> = {};
  state.jobCards.forEach((jc) => {
    if (!techMap[jc.technician]) {
      techMap[jc.technician] = { jobs: 0, labourHours: 0, labourVal: 0, warrantyJobs: 0 };
    }
    techMap[jc.technician].jobs += 1;
    jc.labourLines.forEach((l) => {
      techMap[jc.technician].labourHours += l.hours;
      techMap[jc.technician].labourVal += l.amount;
    });
    if (jc.warrantyClaimId) techMap[jc.technician].warrantyJobs += 1;
  });

  return (
    <div className="space-y-6">
      {/* 8-Category Report Selector & Export */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                cat === c.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCurrent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Report CSV
          </button>
          <button
            type="button"
            onClick={() => {
              const g1 = buildGstr1Json(state);
              downloadTextFile(
                `GSTR1_${state.gstin}_${g1.fp}.json`,
                JSON.stringify(g1, null, 2),
                'application/json'
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            GSTR-1 JSON
          </button>
          <button
            type="button"
            onClick={() => {
              const g3 = buildGstr3bJson(state);
              downloadTextFile(
                `GSTR3B_${state.gstin}_${g3.ret_period}.json`,
                JSON.stringify(g3, null, 2),
                'application/json'
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            GSTR-3B JSON
          </button>
        </div>
      </div>

      {/* H. MANAGEMENT EXECUTIVE KPI SUMMARY */}
      {cat === 'H_management' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              H. Consolidated Management KPI Scorecard (All 3S Departments)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live figures calculated directly from the unified General Ledger and operational registers.
            </p>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Management KPI</th>
                <th className="py-2.5 px-4 text-left font-medium">Accounting Basis / Formula</th>
                <th className="py-2.5 px-6 text-right font-medium">Live Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {[
                ['Total Net Vehicle Sales', 'Vehicle Sales (3001) − Showroom Discounts (3002)', formatINR(financials.vehicleSalesNet)],
                ['Vehicle Gross Trading Margin', 'Net Vehicle Revenue − Cost of Vehicles Sold (4001)', formatINR(financials.vehicleGrossMargin)],
                ['Workshop Revenue & Recovery', 'Paid Labour + Washing + Warranty & Free-Service Recovery', formatINR(financials.workshopRevenue)],
                ['Spare Parts & Oil Gross Margin', 'Parts, Oil & Accessories Revenue − Parts COGS (4002)', formatINR(financials.partsGrossMargin)],
                ['Finance, Insurance & Scheme Income', 'Finance Comm. (3301) + Ins. Comm. (3302) + TVS Incentives (3003)', formatINR(financials.otherIncome)],
                ['Warranty Recovery Ratio', 'Amount Approved by TVS ÷ Eligible Warranty Claims × 100', formatPct(financials.warrantyRecoveryRatio)],
                ['Average Repair Order (Customer)', 'Closed Customer Service Billing ÷ Closed Job Cards', formatINR(avgRepairOrder)],
                ['Pending TVS Receivables', 'Warranty (1104) + Free-Service (1105) + Incentives (1106)', formatINR(financials.pendingTvsReceivables)],
                ['Overall Dealership Net Profit', 'All Segregated Revenue & Recovery − All Direct & Operating Expenses', formatINR(financials.netProfit)],
              ].map(([kpi, formula, val]) => (
                <tr key={kpi} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-medium text-slate-900">{kpi}</td>
                  <td className="py-3 px-4 text-slate-500">{formula}</td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* A. SHOWROOM REPORTS */}
      {cat === 'A_showroom' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              A. Model-Wise Sales, Stock & Gross Margin Report
            </h2>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">TVS Model</th>
                <th className="py-2.5 px-4 text-right font-medium">Units In Stock</th>
                <th className="py-2.5 px-4 text-right font-medium">Units Sold</th>
                <th className="py-2.5 px-4 text-right font-medium">Taxable Sales Value</th>
                <th className="py-2.5 px-6 text-right font-medium">Gross Vehicle Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {Object.entries(modelMap).map(([model, data]) => (
                <tr key={model} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-medium text-slate-900">{model}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{data.inStock}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{data.sold}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(data.salesVal)}</td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatINR(data.margin)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* B. WORKSHOP REPORTS */}
      {cat === 'B_workshop' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              B. Technician Productivity, Labour Output & Warranty Job Distribution
            </h2>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Technician</th>
                <th className="py-2.5 px-4 text-right font-medium">Job Cards Handled</th>
                <th className="py-2.5 px-4 text-right font-medium">Billed / Claimed Hours</th>
                <th className="py-2.5 px-4 text-right font-medium">Warranty Jobs</th>
                <th className="py-2.5 px-6 text-right font-medium">Total Labour Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {Object.entries(techMap).map(([tech, d]) => (
                <tr key={tech} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-medium text-slate-900">{tech}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{d.jobs}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{d.labourHours.toFixed(1)} hrs</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{d.warrantyJobs}</td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(d.labourVal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* C. WARRANTY REPORTS */}
      {cat === 'C_warranty' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
            <h2 className="text-base font-semibold text-slate-900">
              C. Warranty Claim Recovery, Ageing & Rejection Loss Report
            </h2>
            <span className="font-mono text-xs font-semibold text-emerald-700">
              Recovery Ratio: {formatPct(financials.warrantyRecoveryRatio)}
            </span>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Claim & Model</th>
                <th className="py-2.5 px-4 text-left font-medium">Defective Component</th>
                <th className="py-2.5 px-4 text-right font-medium">Ageing</th>
                <th className="py-2.5 px-4 text-right font-medium">Claimed</th>
                <th className="py-2.5 px-4 text-right font-medium">Approved</th>
                <th className="py-2.5 px-6 text-right font-medium">Rejection Loss</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.warrantyClaims.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6">
                    <div className="font-mono font-semibold text-slate-900">{w.id}</div>
                    <div className="text-slate-500">{w.model} · {w.jobCardId}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {w.partName} ({w.defectCode})
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {w.status === 'Settled' ? 'Settled' : `${daysBetween(w.submissionDate)}d`}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(w.totalClaimed)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                    {formatINR(w.approvedAmount)}
                  </td>
                  <td className="py-3 px-6 text-right font-mono tabular-nums text-red-700 font-semibold">
                    {formatINR(w.rejectedAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* D. FREE SERVICE REPORTS */}
      {cat === 'D_free_service' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              D. Free-Service Entitlement Utilisation & Consumables Conversion Report
            </h2>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Claim & Job Card</th>
                <th className="py-2.5 px-4 text-left font-medium">Model & Service #</th>
                <th className="py-2.5 px-4 text-right font-medium">TVS Labour Claim</th>
                <th className="py-2.5 px-4 text-right font-medium">Customer-Paid Oil/Parts</th>
                <th className="py-2.5 px-6 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.freeServiceClaims.map((f) => (
                <tr key={f.id}>
                  <td className="py-3 px-6 font-mono font-semibold text-slate-900">
                    {f.id} · {f.jobCardId}
                  </td>
                  <td className="py-3 px-4 text-slate-700">
                    {f.model} · Free Service #{f.freeServiceNumber}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                    {formatINR(f.labourValue)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatINR(f.customerPaidConsumables)}
                  </td>
                  <td className="py-3 px-6 text-right font-medium text-slate-700">{f.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* E. SPARE PARTS REPORTS */}
      {cat === 'E_spares' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              E. Spare Parts Stock Valuation, Gross Margin & Reorder Status
            </h2>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Part SKU</th>
                <th className="py-2.5 px-4 text-right font-medium">Closing Qty</th>
                <th className="py-2.5 px-4 text-right font-medium">Avg Cost</th>
                <th className="py-2.5 px-4 text-right font-medium">Unit Margin %</th>
                <th className="py-2.5 px-6 text-right font-medium">Stock Valuation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.spareParts.map((sp) => {
                const marginPct = sp.mrp > 0 ? ((sp.mrp - sp.avgUnitCost) / sp.mrp) * 100 : 0;
                return (
                  <tr key={sp.partNumber}>
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900">{sp.name}</div>
                      <div className="font-mono text-slate-500">{sp.partNumber}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{sp.currentQty}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(sp.avgUnitCost)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatPct(marginPct)}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(sp.currentQty * sp.avgUnitCost)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* F. ACCOUNTS & GST */}
      {cat === 'F_accounts' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              F. Financial Outstanding & GST Summary
            </h2>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Ledger Head</th>
                <th className="py-2.5 px-4 text-left font-medium">Classification</th>
                <th className="py-2.5 px-6 text-right font-medium">Closing Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {ledger.rows
                .filter((r) => ['1001', '1002', '1102', '1103', '1104', '1105', '1106', '2001', '2101', '2102', '2201', '2202'].includes(r.code))
                .map((r) => (
                  <tr key={r.code}>
                    <td className="py-3 px-6 font-medium text-slate-900">
                      <span className="font-mono text-slate-500 mr-2">{r.code}</span>
                      {r.name}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{r.group}</td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(r.netBalance)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* G. CRM & SERVICE REMINDERS */}
      {cat === 'G_crm' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              G. Upcoming Service Reminders, Free-Service Eligibility & Warranty Expiry
            </h2>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Customer & Mobile</th>
                <th className="py-2.5 px-4 text-left font-medium">Vehicle & Reg</th>
                <th className="py-2.5 px-4 text-left font-medium">Free Services Remaining</th>
                <th className="py-2.5 px-4 text-left font-medium">Next Service Due</th>
                <th className="py-2.5 px-6 text-right font-medium">Warranty Expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {state.vehicles
                .filter((v) => v.status === 'Delivered')
                .map((v) => {
                  const cust = state.customers.find((c) => c.id === v.ownerCustomerId);
                  return (
                    <tr key={v.vin}>
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">{cust?.name}</div>
                        <div className="font-mono text-slate-500">{cust?.mobile}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{v.model}</div>
                        <div className="font-mono text-slate-500">{v.registrationNo}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {v.freeServicesAllowed - v.freeServicesUsed} of {v.freeServicesAllowed} remaining
                      </td>
                      <td className="py-3 px-4 font-mono text-amber-700 font-medium">
                        {v.nextServiceDueDate || '—'}
                      </td>
                      <td className="py-3 px-6 text-right font-mono text-slate-700">
                        {v.warrantyExpiryDate || '—'}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
