import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bike, FileText, Package, Search, Users, Wrench, X } from 'lucide-react';
import { canUserAccessTab } from '../data/rbacData';
import { ErpStore } from '../store/erpStore';
import { NavSection } from '../types/erp';
import { ActiveDocument } from './DocumentModal';

interface GlobalSearchModalProps {
  open: boolean;
  store: ErpStore;
  onClose: () => void;
  onNavigate: (tab: NavSection) => void;
  onOpenDocument: (doc: ActiveDocument) => void;
}

interface SearchHit {
  id: string;
  category: 'Vehicle / VIN' | 'Job Card' | 'Customer' | 'Invoice / Gate Pass' | 'Spare Part';
  title: string;
  subtitle: string;
  targetTab: NavSection;
  doc?: ActiveDocument;
}

export function GlobalSearchModal({
  open,
  store,
  onClose,
  onNavigate,
  onOpenDocument,
}: GlobalSearchModalProps) {
  const [queryText, setQueryText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQueryText('');
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = queryText.trim().toLowerCase();
    const hits: SearchHit[] = [];

    for (const v of store.state.vehicles) {
      const hay = `${v.vin} ${v.registrationNo || ''} ${v.model} ${v.variant} ${v.colour} ${v.engineNo}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `veh-${v.vin}`,
          category: 'Vehicle / VIN',
          title: `${v.model} ${v.variant} · ${v.registrationNo || v.status}`,
          subtitle: `VIN ${v.vin} · Engine ${v.engineNo} · ${v.colour}`,
          targetTab: v.status === 'Delivered' ? 'crm' : 'showroom',
        });
      }
    }

    for (const jc of store.state.jobCards) {
      const hay = `${jc.id} ${jc.vin} ${jc.registrationNo} ${jc.model} ${jc.complaints} ${jc.technician}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `jc-${jc.id}`,
          category: 'Job Card',
          title: `${jc.id} · ${jc.model} (${jc.registrationNo})`,
          subtitle: `${jc.stage} · ${jc.primaryCategory} · Tech: ${jc.technician}`,
          targetTab: 'workshop',
        });
      }
    }

    for (const c of store.state.customers) {
      const hay = `${c.id} ${c.name} ${c.mobile} ${c.city} ${c.email}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `cust-${c.id}`,
          category: 'Customer',
          title: `${c.name} · ${c.mobile}`,
          subtitle: `${c.id} · ${c.address}, ${c.city}`,
          targetTab: 'crm',
        });
      }
    }

    for (const sale of store.state.vehicleSales) {
      const hay = `${sale.id} ${sale.vin} ${sale.financierName || ''} ${sale.insurerName}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `sale-${sale.id}`,
          category: 'Invoice / Gate Pass',
          title: `Tax Invoice ${sale.id} · ₹${sale.totalCustomerCollectible.toLocaleString('en-IN')}`,
          subtitle: `VIN ${sale.vin} · Date ${sale.date} · RTO: ${sale.rtoStatus}`,
          targetTab: 'showroom',
          doc: { kind: 'vehicle_invoice', data: sale },
        });
      }
    }

    for (const gp of store.state.gatePasses) {
      const hay = `${gp.id} ${gp.salesInvoiceId} ${gp.vin} ${gp.model}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `gp-${gp.id}`,
          category: 'Invoice / Gate Pass',
          title: `Vehicle Gate Pass ${gp.id} · ${gp.model}`,
          subtitle: `Invoice ${gp.salesInvoiceId} · VIN ${gp.vin} · Released by ${gp.releasedByName}`,
          targetTab: 'movements',
          doc: { kind: 'gate_pass', data: gp },
        });
      }
    }

    for (const sgp of store.state.serviceGatePasses) {
      const hay = `${sgp.id} ${sgp.jobCardId} ${sgp.registrationNo} ${sgp.vin}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `sgp-${sgp.id}`,
          category: 'Invoice / Gate Pass',
          title: `Service Gate Pass ${sgp.id} · ${sgp.registrationNo}`,
          subtitle: `Job Card ${sgp.jobCardId} · Receipt ${sgp.cashierReceiptRef}`,
          targetTab: 'movements',
          doc: { kind: 'service_gate_pass', data: sgp },
        });
      }
    }

    for (const sp of store.state.spareParts) {
      const hay = `${sp.partNumber} ${sp.name} ${sp.binLocation} ${sp.compatibleModels}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: `sp-${sp.partNumber}`,
          category: 'Spare Part',
          title: `${sp.partNumber} · ${sp.name}`,
          subtitle: `Bin ${sp.binLocation} · Stock: ${sp.currentQty} (ROL ${sp.reorderLevel}) · MRP ₹${sp.mrp}`,
          targetTab: 'spares',
        });
      }
    }

    return hits
      .filter((h) => canUserAccessTab(store.currentUser, h.targetTab))
      .slice(0, 14);
  }, [queryText, store.state, store.currentUser]);

  if (!open) return null;

  const iconFor = (cat: SearchHit['category']) => {
    switch (cat) {
      case 'Vehicle / VIN':
        return <Bike className="w-4 h-4 text-blue-700 shrink-0" />;
      case 'Job Card':
        return <Wrench className="w-4 h-4 text-amber-700 shrink-0" />;
      case 'Customer':
        return <Users className="w-4 h-4 text-slate-600 shrink-0" />;
      case 'Spare Part':
        return <Package className="w-4 h-4 text-emerald-700 shrink-0" />;
      default:
        return <FileText className="w-4 h-4 text-slate-700 shrink-0" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center pt-16 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search VIN (last 4 digits), Reg No, Job Card, Invoice, Customer mobile, or Part bin..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No matching records accessible for role <strong className="text-slate-700">{store.currentUser.role}</strong>.
            </div>
          ) : (
            results.map((hit) => (
              <div
                key={hit.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(hit.targetTab);
                    onClose();
                  }}
                  className="flex-1 min-w-0 flex items-start gap-3 text-left"
                >
                  <div className="mt-0.5">{iconFor(hit.category)}</div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{hit.title}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {hit.category} · {hit.subtitle}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {hit.doc && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDocument(hit.doc!);
                        onClose();
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-blue-700 border border-blue-200 rounded hover:bg-blue-50 whitespace-nowrap"
                    >
                      Print Doc
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(hit.targetTab);
                      onClose();
                    }}
                    className="p-1.5 text-slate-400 hover:text-slate-800 rounded"
                    title="Open module"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Scoped to {store.currentUser.role} permissions</span>
          <span className="font-mono">ESC to close · Ctrl+K to search</span>
        </div>
      </div>
    </div>
  );
}
