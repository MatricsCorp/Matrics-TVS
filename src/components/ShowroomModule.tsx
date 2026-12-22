import { useState } from 'react';
import { FileText, Plus, Search } from 'lucide-react';
import { getVehicleGstRate, SALESPERSONS, TVS_MODELS_CATALOG } from '../data/seedData';
import { ErpStore } from '../store/erpStore';
import { daysBetween, formatINR } from '../utils/format';
import { useBackDismiss, useHistorySubTab } from '../utils/navigationHistory';
import { ActiveDocument } from './DocumentModal';
import { TestDriveRegisterPanel, VinPdiChecklistPanel } from './Ops3sPanels';
import { TransportDamagePanel } from './ShowroomOpsExtras';

interface ShowroomModuleProps {
  store: ErpStore;
  onOpenDocument: (doc: ActiveDocument) => void;
}

type ShowroomTab = 'stock' | 'bookings' | 'sales' | 'pipeline' | 'test_drive' | 'pdi' | 'damage_docs';

export function ShowroomModule({ store, onOpenDocument }: ShowroomModuleProps) {
  const { state } = store;
  const [activeTab, setActiveTab] = useHistorySubTab<ShowroomTab>('showroom', 'stock');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Modals
  const [showProcureModal, setShowProcureModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);

  useBackDismiss(showProcureModal, () => setShowProcureModal(false), 'showroom-procure');
  useBackDismiss(showBookingModal, () => setShowBookingModal(false), 'showroom-booking');
  useBackDismiss(showSaleModal, () => setShowSaleModal(false), 'showroom-sale');

  // Procure Vehicle form
  const [pCatalogIdx, setPCatalogIdx] = useState(0);
  const [pVin, setPVin] = useState('MD626BG42R2Z99104');
  const [pEngine, setPEngine] = useState('BG4CR2991048');
  const [pInvoiceNo, setPInvoiceNo] = useState('TVS-INV-2026-8490');
  const [pLocation, setPLocation] = useState<'Main Showroom' | 'Raipur Yard'>('Main Showroom');

  // Booking form
  const [bCustomerName, setBCustomerName] = useState('');
  const [bMobile, setBMobile] = useState('');
  const [bCity, setBCity] = useState('Raipur');
  const [bCatalogIdx, setBCatalogIdx] = useState(0);
  const [bVin, setBVin] = useState('');
  const [bAmount, setBAmount] = useState(5000);
  const [bMode, setBMode] = useState<'UPI' | 'Cash' | 'Bank Transfer' | 'Card'>('UPI');
  const [bRef, setBRef] = useState('');
  const [bSalesperson, setBSalesperson] = useState(SALESPERSONS[0]);

  // Sale Invoice form
  const availableVins = state.vehicles.filter((v) => v.status === 'In Stock' || v.status === 'Booked');
  const [sVin, setSVin] = useState(availableVins[0]?.vin || '');
  const [sCustomerId, setSCustomerId] = useState(state.customers[0]?.id || '');
  const [sBookingId, setSBookingId] = useState('');
  const [sSalesperson, setSSalesperson] = useState(SALESPERSONS[0]);
  const [sDiscount, setSDiscount] = useState(0);
  const [sAccessories, setSAccessories] = useState(2200);
  const [sInsurance, setSInsurance] = useState(5600);
  const [sInsurer, setSInsurer] = useState('ICICI Lombard Two-Wheeler');
  const [sInsComm, setSInsComm] = useState(840);
  const [sRto, setSRto] = useState(8400);
  const [sFinanced, setSFinanced] = useState(true);
  const [sFinancier, setSFinancier] = useState('TVS Credit Services');
  const [sFinAmount, setSFinAmount] = useState(70000);
  const [sFinComm, setSFinComm] = useState(2100);
  const [sMode, setSMode] = useState<'UPI' | 'Cash' | 'Bank Transfer' | 'Card'>('Bank Transfer');
  const [sRegNo, setSRegNo] = useState('CG 04 NN 2026');

  const filteredVehicles = state.vehicles.filter((v) => {
    const matchesStatus = statusFilter === 'All' || v.status === statusFilter;
    const q = search.toLowerCase();
    const matchesQuery =
      !q ||
      v.vin.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      v.engineNo.toLowerCase().includes(q) ||
      (v.registrationNo || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleOpenSaleFromBooking = (bookingId: string) => {
    const b = state.bookings.find((bk) => bk.id === bookingId);
    if (!b) return;
    setSBookingId(b.id);
    setSCustomerId(b.customerId);
    setSSalesperson(b.salesperson);
    if (b.allocatedVin) {
      setSVin(b.allocatedVin);
    } else {
      const matchVin = state.vehicles.find((v) => v.status === 'In Stock' && v.model === b.model);
      if (matchVin) setSVin(matchVin.vin);
    }
    setShowSaleModal(true);
  };

  const handleProcureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const spec = TVS_MODELS_CATALOG[pCatalogIdx];
    store.procureVehicle({
      model: spec.model,
      variant: spec.variant,
      colour: spec.colour,
      vin: pVin,
      engineNo: pEngine,
      manufacturerInvoiceNo: pInvoiceNo,
      basePurchaseCost: spec.cost,
      purchaseGstRate: getVehicleGstRate(spec.model),
      exShowroomPrice: spec.price,
      location: pLocation,
      freeServicesAllowed: spec.freeServices,
    });
    setPVin(`MD626BG42R2Z${Math.floor(10000 + Math.random() * 89999)}`);
    setPEngine(`BG4CR2${Math.floor(100000 + Math.random() * 899999)}`);
    setShowProcureModal(false);
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bCustomerName.trim() || !bMobile.trim()) return;
    const spec = TVS_MODELS_CATALOG[bCatalogIdx];
    store.createBooking({
      customerName: bCustomerName.trim(),
      customerMobile: bMobile.trim(),
      customerCity: bCity,
      model: spec.model,
      variant: spec.variant,
      colour: spec.colour,
      allocatedVin: bVin || undefined,
      expectedDeliveryDate: '2026-12-12',
      bookingAmount: Number(bAmount) || 5000,
      paymentMode: bMode,
      paymentRef: bRef || `${bMode}/${Date.now().toString().slice(-6)}`,
      salesperson: bSalesperson,
    });
    setBCustomerName('');
    setBMobile('');
    setBRef('');
    setShowBookingModal(false);
    setActiveTab('bookings');
  };

  const handleSaleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sVin || !sCustomerId) return;
    store.completeVehicleSale({
      vin: sVin,
      customerId: sCustomerId,
      bookingId: sBookingId || undefined,
      salesperson: sSalesperson,
      discount: Number(sDiscount) || 0,
      accessoriesValue: Number(sAccessories) || 0,
      insurancePremium: Number(sInsurance) || 0,
      insurerName: sInsurer,
      insuranceCommission: Number(sInsComm) || 0,
      rtoCharges: Number(sRto) || 0,
      financed: sFinanced,
      financierName: sFinancier,
      financeAmount: sFinanced ? Number(sFinAmount) || 0 : 0,
      financeCommission: sFinanced ? Number(sFinComm) || 0 : 0,
      paymentMode: sMode,
      registrationNo: sRegNo,
    });
    setShowSaleModal(false);
    setSBookingId('');
    setActiveTab('sales');
  };

  const stockValue = state.vehicles
    .filter((v) => v.status === 'In Stock' || v.status === 'Booked')
    .reduce((s, v) => s + v.basePurchaseCost, 0);
  const activeBookingsVal = state.bookings
    .filter((b) => b.status === 'Active')
    .reduce((s, b) => s + b.bookingAmount, 0);
  const pendingFinance = state.vehicleSales
    .filter((s) => s.financed && !s.financeDisbursed)
    .reduce((sum, s) => sum + s.financeAmount, 0);

  return (
    <div className="space-y-6">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">
            {store.currentPermissions.hideCostAndMargin
              ? 'Available Showroom Stock'
              : 'VIN Stock Inventory Value'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {store.currentPermissions.hideCostAndMargin
              ? `${availableVins.length} Units`
              : formatINR(stockValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {store.currentPermissions.hideCostAndMargin
              ? 'Dealer purchase cost masked for role'
              : `${availableVins.length} units available / booked`}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Active Booking Advances (Liability)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(activeBookingsVal)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {state.bookings.filter((b) => b.status === 'Active').length} active customer bookings
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Finance Disbursement Pending</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {formatINR(pendingFinance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {state.vehicleSales.filter((s) => s.financed && !s.financeDisbursed).length} deals awaiting UTR
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Delivered Sales Invoices</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {state.vehicleSales.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Finance penetration:{' '}
            {state.vehicleSales.length > 0
              ? `${Math.round((state.vehicleSales.filter((s) => s.financed).length / state.vehicleSales.length) * 100)}%`
              : '0%'}
          </div>
        </div>
      </div>

      {/* Action Toolbar & Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'stock', label: `VIN Stock Register (${state.vehicles.length})` },
              { id: 'bookings', label: `Bookings & Advances (${state.bookings.length})` },
              { id: 'sales', label: `Sales, Finance & RTO (${state.vehicleSales.length})` },
              { id: 'pipeline', label: `Leads & Team (${state.salesLeads.length})` },
              {
                id: 'test_drive',
                label: `Test-Drive & Keys (${state.testDrives.filter((t) => t.status === 'Out on Test Drive').length})`,
              },
              {
                id: 'pdi',
                label: `VIN PDI (${state.pdiChecklists.filter((p) => p.status !== 'Cleared').length})`,
              },
              {
                id: 'damage_docs',
                label: `GRN Damage (${state.transportDamageReports.filter((r) => r.status !== 'Settled').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {!store.currentPermissions.hideCostAndMargin && (
            <button
              type="button"
              onClick={() => setShowProcureModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Procure from TVS
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowBookingModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Booking
          </button>
          <button
            type="button"
            onClick={() => {
              if (availableVins.length > 0 && !availableVins.some((v) => v.vin === sVin)) {
                setSVin(availableVins[0].vin);
              }
              setShowSaleModal(true);
            }}
            disabled={availableVins.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Invoice & Deliver Vehicle
          </button>
        </div>
      </div>

      {/* TAB 1: VIN STOCK REGISTER */}
      {activeTab === 'stock' && (
        <div className="bg-white border border-slate-200 rounded-lg">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search VIN, engine, model, reg no..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="flex items-center gap-1">
              {['All', 'In Stock', 'Booked', 'Delivered', 'Demo'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6 text-left font-medium">Model & Variant</th>
                  <th className="py-2.5 px-4 text-left font-medium">Chassis (VIN) / Engine</th>
                  <th className="py-2.5 px-4 text-left font-medium">Location & Status</th>
                  <th className="py-2.5 px-4 text-right font-medium">Ageing</th>
                  {!store.currentPermissions.hideCostAndMargin && (
                    <th className="py-2.5 px-4 text-right font-medium">Base Cost</th>
                  )}
                  <th className="py-2.5 px-6 text-right font-medium">Ex-Showroom</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVehicles.map((v) => {
                  const age = v.status === 'Delivered' ? 0 : daysBetween(v.purchaseDate);
                  return (
                    <tr key={v.vin} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6">
                        <div className="font-medium text-slate-900">
                          {v.model} <span className="text-slate-500 font-normal">{v.variant}</span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {v.colour} · Inv {v.manufacturerInvoiceNo}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">
                        <div className="text-slate-900 font-medium">{v.vin}</div>
                        <div className="text-slate-500">ENG {v.engineNo}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div
                          className={`font-medium ${
                            v.status === 'In Stock'
                              ? 'text-emerald-700'
                              : v.status === 'Booked'
                              ? 'text-blue-700'
                              : v.status === 'Demo'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {v.status}
                        </div>
                        <div className="text-slate-500">
                          {v.registrationNo ? `${v.registrationNo} · ` : ''}
                          {v.location}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {v.status === 'Delivered' ? (
                          <span className="text-slate-400">Sold {v.saleDate}</span>
                        ) : (
                          <span className={age > 45 ? 'text-amber-700 font-semibold' : 'text-slate-700'}>
                            {age}d
                          </span>
                        )}
                      </td>
                      {!store.currentPermissions.hideCostAndMargin && (
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                          {formatINR(v.basePurchaseCost)}
                        </td>
                      )}
                      <td className="py-3 px-6 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {formatINR(v.exShowroomPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: BOOKINGS & CUSTOMER ADVANCES */}
      {activeTab === 'bookings' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Booking ID & Date</th>
                <th className="py-2.5 px-4 text-left font-medium">Customer</th>
                <th className="py-2.5 px-4 text-left font-medium">Vehicle & Allocated VIN</th>
                <th className="py-2.5 px-4 text-left font-medium">Payment & Status</th>
                <th className="py-2.5 px-4 text-right font-medium">Advance (Liability)</th>
                <th className="py-2.5 px-6 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.bookings.map((b) => {
                const cust = state.customers.find((c) => c.id === b.customerId);
                return (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <div className="font-mono text-xs font-semibold text-slate-900">{b.id}</div>
                      <div className="text-xs text-slate-500">
                        {b.date} · Est. Del {b.expectedDeliveryDate}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 text-xs">{cust?.name}</div>
                      <div className="font-mono text-xs text-slate-500">{cust?.mobile}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900">
                        {b.model} {b.variant} ({b.colour})
                      </div>
                      <div className="font-mono text-slate-500">
                        {b.allocatedVin || 'VIN pending allocation'} · {b.salesperson}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div
                        className={`font-medium ${
                          b.status === 'Active'
                            ? 'text-blue-700'
                            : b.status === 'Converted'
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {b.status}
                      </div>
                      <div className="text-slate-500 font-mono">
                        {b.paymentMode} · {b.paymentRef}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {formatINR(b.bookingAmount)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenDocument({ kind: 'booking_receipt', data: b })}
                          className="text-xs font-medium text-slate-700 hover:text-blue-700"
                        >
                          Receipt
                        </button>
                        {b.status === 'Active' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenSaleFromBooking(b.id)}
                              className="text-xs font-medium text-blue-700 hover:text-blue-900"
                            >
                              Convert to Sale
                            </button>
                            <button
                              type="button"
                              onClick={() => store.cancelBooking(b.id)}
                              className="text-xs font-medium text-red-700 hover:text-red-900"
                            >
                              Cancel & Refund
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {b.status === 'Converted' ? 'Invoiced' : `Refunded ${b.refundDate}`}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: SALES, FINANCE & RTO */}
      {activeTab === 'sales' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-6 text-left font-medium">Invoice & Customer</th>
                <th className="py-2.5 px-4 text-left font-medium">VIN & Model</th>
                <th className="py-2.5 px-4 text-right font-medium">On-Road Total</th>
                <th className="py-2.5 px-4 text-right font-medium">Gross Margin</th>
                <th className="py-2.5 px-4 text-left font-medium">Finance Status</th>
                <th className="py-2.5 px-4 text-left font-medium">RTO Status</th>
                <th className="py-2.5 px-6 text-right font-medium">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.vehicleSales.map((sale) => {
                const cust = state.customers.find((c) => c.id === sale.customerId);
                const veh = state.vehicles.find((v) => v.vin === sale.vin);
                const grossMargin = sale.taxableValue - sale.vehicleCostCogs;
                return (
                  <tr key={sale.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <div className="font-mono text-xs font-semibold text-slate-900">{sale.id}</div>
                      <div className="text-xs text-slate-600">
                        {cust?.name} · {sale.date}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900">{veh?.model}</div>
                      <div className="font-mono text-slate-500">{sale.vin}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                      {formatINR(sale.totalCustomerCollectible)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      <div className="font-semibold text-emerald-700">{formatINR(grossMargin)}</div>
                      <div className="text-slate-500">
                        +Comm {formatINR(sale.financeCommission + sale.insuranceCommission)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {sale.financed ? (
                        <div className="space-y-1">
                          <div className="text-slate-800 font-medium">
                            {sale.financierName} ({formatINR(sale.financeAmount)})
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              disabled={store.currentPermissions.isReadOnly || sale.financeDisbursed}
                              value={sale.financeDisbursed ? 'Disbursed' : sale.financeStage || 'Loan Sanctioned'}
                              onChange={(e) =>
                                store.updateSaleSubStages(sale.id, {
                                  financeStage: e.target.value as 'Loan Applied' | 'Loan Sanctioned' | 'Disbursed',
                                })
                              }
                              className="px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white"
                            >
                              <option value="Loan Applied">Loan Applied</option>
                              <option value="Loan Sanctioned">Loan Sanctioned</option>
                              <option value="Disbursed">Disbursed</option>
                            </select>
                            {!sale.financeDisbursed && (
                              <button
                                type="button"
                                onClick={() => store.settleFinanceDisbursement(sale.id)}
                                className="text-blue-700 font-medium hover:underline"
                              >
                                Record UTR →
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500">Self Funded</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          disabled={store.currentPermissions.isReadOnly}
                          value={sale.insuranceStage || 'Policy Issued'}
                          onChange={(e) =>
                            store.updateSaleSubStages(sale.id, {
                              insuranceStage: e.target.value as 'Proposal Logged' | 'Policy Issued',
                            })
                          }
                          className="px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white"
                          title="Insurance Sub-Stage (Proposal vs Policy Issued)"
                        >
                          <option value="Proposal Logged">Ins: Proposal</option>
                          <option value="Policy Issued">Ins: Policy Issued</option>
                        </select>
                        <select
                          disabled={store.currentPermissions.isReadOnly}
                          value={
                            sale.rtoStage ||
                            (sale.rtoStatus === 'Completed'
                              ? 'RC Issued'
                              : sale.rtoStatus === 'Submitted'
                              ? 'Application Submitted'
                              : 'Pending')
                          }
                          onChange={(e) =>
                            store.updateVehicleRtoHsrp(sale.id, {
                              rtoStage: e.target.value as NonNullable<typeof sale.rtoStage>,
                            })
                          }
                          className="px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white"
                          title="Manual Vahan / RTO Registration Stage (SC-03)"
                        >
                          <option value="Pending">Vahan: Pending</option>
                          <option value="Form 20/21 Ready">Vahan: Form 20/21 Ready</option>
                          <option value="Application Submitted">Vahan: App Submitted</option>
                          <option value="Temp Reg Issued">Vahan: Temp Reg Issued</option>
                          <option value="RC Issued">Vahan: RC Issued</option>
                        </select>
                        <select
                          disabled={store.currentPermissions.isReadOnly}
                          value={sale.hsrpStatus || 'Not Ordered'}
                          onChange={(e) =>
                            store.updateVehicleRtoHsrp(sale.id, {
                              hsrpStatus: e.target.value as NonNullable<typeof sale.hsrpStatus>,
                            })
                          }
                          className="px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white"
                          title="HSRP Plate Status"
                        >
                          <option value="Not Ordered">HSRP: Not Ordered</option>
                          <option value="Ordered">HSRP: Ordered</option>
                          <option value="Fitted">HSRP: Fitted</option>
                        </select>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          disabled={store.currentPermissions.isReadOnly}
                          defaultValue={sale.vahanAppNo || ''}
                          onBlur={(e) => {
                            if (e.target.value.trim() !== (sale.vahanAppNo || '')) {
                              store.updateVehicleRtoHsrp(sale.id, { vahanAppNo: e.target.value });
                            }
                          }}
                          placeholder="Vahan App No"
                          className="w-28 px-1.5 py-0.5 text-[10px] font-mono border border-slate-200 rounded bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={store.currentPermissions.isReadOnly}
                          defaultValue={sale.hsrpNumber || ''}
                          onBlur={(e) => {
                            if (e.target.value.trim() !== (sale.hsrpNumber || '')) {
                              store.updateVehicleRtoHsrp(sale.id, { hsrpNumber: e.target.value });
                            }
                          }}
                          placeholder="HSRP Laser ID"
                          className="w-28 px-1.5 py-0.5 text-[10px] font-mono border border-slate-200 rounded bg-slate-50"
                        />
                      </div>
                      {sale.rtoStatus !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => store.markRtoCompleted(sale.id)}
                          className="text-blue-700 font-medium hover:underline"
                        >
                          Remit Vahan Fee ({formatINR(sale.rtoCharges)}) →
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDocument({ kind: 'vehicle_invoice', data: sale })}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-blue-700 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Tax Invoice
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: SALES MANAGER LEAD PIPELINE & TEAM PERFORMANCE */}
      {activeTab === 'pipeline' && (
        <div className="space-y-6">
          {/* Salesperson-wise Performance Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {state.users
              .filter((u) => u.role === 'Sales Executive')
              .map((exec) => {
                const execLeads = state.salesLeads.filter(
                  (l) => l.assignedUserId === exec.id || l.assignedSalesperson === exec.fullName
                );
                const execBookings = state.bookings.filter((b) => b.salesperson === exec.fullName);
                const execSales = state.vehicleSales.filter((s) => s.salesperson === exec.fullName);
                return (
                  <div key={exec.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">{exec.fullName}</span>
                      <span className="font-mono text-xs text-slate-500">@{exec.username}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-slate-500 font-sans">Leads</div>
                        <div className="font-bold text-slate-900">{execLeads.length}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 font-sans">Bookings</div>
                        <div className="font-bold text-blue-700">{execBookings.length}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 font-sans">Delivered</div>
                        <div className="font-bold text-emerald-700">{execSales.length}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* All Showroom Leads with Sales Manager Reassignment */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Showroom Enquiry, Test Drive & Follow-up Pipeline
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sales Managers can reassign leads between Sales Executives and monitor finance/booking readiness.
              </p>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-500">
                  <th className="py-2.5 px-6 text-left font-medium">Lead & Date</th>
                  <th className="py-2.5 px-4 text-left font-medium">Customer & Model</th>
                  <th className="py-2.5 px-4 text-left font-medium">Stage & Follow-up</th>
                  <th className="py-2.5 px-4 text-left font-medium">Notes</th>
                  <th className="py-2.5 px-6 text-left font-medium">Assigned Executive</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.salesLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{lead.id}</div>
                      <div className="text-slate-500">{lead.date}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">
                        {lead.customerName} ({lead.mobile})
                      </div>
                      <div className="text-slate-500">
                        {lead.model} · {lead.financeRequired ? 'Finance' : 'Cash'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-blue-700">{lead.stage}</div>
                      <div className="font-mono text-slate-500">Next {lead.nextFollowUpDate}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs">{lead.notes}</td>
                    <td className="py-3 px-6">
                      <select
                        value={lead.assignedUserId}
                        onChange={(e) => store.reassignSalesLead(lead.id, e.target.value)}
                        className="border border-slate-300 rounded px-2.5 py-1 text-xs bg-white"
                      >
                        {state.users
                          .filter((u) => u.role === 'Sales Executive')
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName}
                            </option>
                          ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: PROCURE VEHICLE FROM TVS */}
      {showProcureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleProcureSubmit}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Procure New Vehicle Asset from TVS Motor Co.
            </h3>
            <p className="text-xs text-slate-500">
              Adds individual VIN asset to stock and auto-posts Purchase Voucher (Dr Vehicle Inventory + Input GST, Cr TVS Creditor).
            </p>
            <div className="grid grid-cols-1 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">TVS Model & Variant</span>
                <select
                  value={pCatalogIdx}
                  onChange={(e) => setPCatalogIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {TVS_MODELS_CATALOG.map((m, idx) => (
                    <option key={m.model + m.variant} value={idx}>
                      {m.model} {m.variant} ({m.colour}) — Cost {formatINR(m.cost)} / MRP {formatINR(m.price)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Unique Chassis / VIN</span>
                  <input
                    required
                    value={pVin}
                    onChange={(e) => setPVin(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Unique Engine Number</span>
                  <input
                    required
                    value={pEngine}
                    onChange={(e) => setPEngine(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">TVS Manufacturer Invoice No</span>
                  <input
                    required
                    value={pInvoiceNo}
                    onChange={(e) => setPInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">Stock Location</span>
                  <select
                    value={pLocation}
                    onChange={(e) => setPLocation(e.target.value as 'Main Showroom' | 'Raipur Yard')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md"
                  >
                    <option value="Main Showroom">Main Showroom</option>
                    <option value="Raipur Yard">Raipur Yard</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowProcureModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Receive VIN & Post Voucher
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW BOOKING */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleBookingSubmit}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">Record Vehicle Booking Advance</h3>
            <p className="text-xs text-slate-500">
              Booking amount is credited to Customer Booking Advances (Liability) — not showroom revenue — until final delivery.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Customer Name</span>
                <input
                  required
                  value={bCustomerName}
                  onChange={(e) => setBCustomerName(e.target.value)}
                  placeholder="e.g., Suresh Verma"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Mobile Number</span>
                <input
                  required
                  value={bMobile}
                  onChange={(e) => setBMobile(e.target.value)}
                  placeholder="98261-XXXXX"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Model & Variant</span>
                <select
                  value={bCatalogIdx}
                  onChange={(e) => setBCatalogIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {TVS_MODELS_CATALOG.map((m, idx) => (
                    <option key={m.model + m.variant} value={idx}>
                      {m.model} {m.variant} ({m.colour}) — {formatINR(m.price)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Allocate In-Stock VIN (Optional)</span>
                <select
                  value={bVin}
                  onChange={(e) => setBVin(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                >
                  <option value="">Waitlist / Allocate at delivery</option>
                  {state.vehicles
                    .filter((v) => v.status === 'In Stock')
                    .map((v) => (
                      <option key={v.vin} value={v.vin}>
                        {v.vin} — {v.model} ({v.colour})
                      </option>
                    ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Booking Amount (₹)</span>
                <input
                  type="number"
                  required
                  min={500}
                  value={bAmount}
                  onChange={(e) => setBAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Payment Mode</span>
                <select
                  value={bMode}
                  onChange={(e) => setBMode(e.target.value as 'UPI' | 'Cash' | 'Bank Transfer' | 'Card')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Payment Reference</span>
                <input
                  value={bRef}
                  onChange={(e) => setBRef(e.target.value)}
                  placeholder="UTR / UPI Ref"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">Salesperson</span>
                <select
                  value={bSalesperson}
                  onChange={(e) => setBSalesperson(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {SALESPERSONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Save Booking Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: FINAL VEHICLE SALE & DELIVERY TAX INVOICE */}
      {showSaleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaleSubmit}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Final Vehicle Tax Invoice, Finance, Insurance & RTO Split
            </h3>
            <p className="text-xs text-slate-500">
              Automatically deducts VIN inventory (COGS), reverses booking advance, separates RTO & Insurance pass-through liabilities, and books commission income.
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 col-span-2">
                <span className="font-medium text-slate-700">Select Individual Vehicle (VIN)</span>
                <select
                  required
                  value={sVin}
                  onChange={(e) => setSVin(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                >
                  {availableVins.map((v) => (
                    <option key={v.vin} value={v.vin}>
                      {v.vin} · {v.model} {v.variant} ({v.colour}) — Ex-Showroom {formatINR(v.exShowroomPrice)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Customer</span>
                <select
                  value={sCustomerId}
                  onChange={(e) => setSCustomerId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.mobile})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Adjust Active Booking (Optional)</span>
                <select
                  value={sBookingId}
                  onChange={(e) => setSBookingId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="">No prior booking</option>
                  {state.bookings
                    .filter((b) => b.status === 'Active')
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.id} — Advance {formatINR(b.bookingAmount)}
                      </option>
                    ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Showroom Discount (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={sDiscount}
                  onChange={(e) => setSDiscount(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Accessories Value (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={sAccessories}
                  onChange={(e) => setSAccessories(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Insurance Premium Pass-Through (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={sInsurance}
                  onChange={(e) => setSInsurance(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Insurance Commission Earned (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={sInsComm}
                  onChange={(e) => setSInsComm(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">RTO Charges — Govt Liability (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={sRto}
                  onChange={(e) => setSRto(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Temp / Reg Number</span>
                <input
                  value={sRegNo}
                  onChange={(e) => setSRegNo(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                />
              </label>

              <div className="col-span-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={sFinanced}
                    onChange={(e) => setSFinanced(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Financed via Bank / NBFC
                </label>
                <span className="text-slate-500">Creates separate Finance Co. Receivable</span>
              </div>

              {sFinanced && (
                <>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Financier Name</span>
                    <input
                      value={sFinancier}
                      onChange={(e) => setSFinancier(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-md"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Finance Disbursement Amount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={sFinAmount}
                      onChange={(e) => setSFinAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">Finance Commission Receivable (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={sFinComm}
                      onChange={(e) => setSFinComm(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono"
                    />
                  </label>
                </>
              )}

              <label className="space-y-1">
                <span className="font-medium text-slate-700">Down Payment Mode</span>
                <select
                  value={sMode}
                  onChange={(e) => setSMode(e.target.value as 'UPI' | 'Cash' | 'Bank Transfer' | 'Card')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md"
                >
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSaleModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
              >
                Generate Tax Invoice & Deliver VIN
              </button>
            </div>
          </form>
        </div>
      )}
      {activeTab === 'test_drive' && <TestDriveRegisterPanel store={store} />}
      {activeTab === 'pdi' && <VinPdiChecklistPanel store={store} />}
      {activeTab === 'damage_docs' && <TransportDamagePanel store={store} />}
    </div>
  );
}
