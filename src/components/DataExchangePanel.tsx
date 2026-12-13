import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  Landmark,
  ReceiptIndianRupee,
  RefreshCw,
  Server,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import {
  BANK_SAMPLE_CSV,
  buildGstr1JsonAndCsv,
  buildTallyPrimeXml,
  downloadTextFile,
  GSTR2B_SAMPLE_CSV,
  Gstr2bMatchResult,
  parseBankStatementCsv,
  parseTvsStatementCsv,
  reconcileGstr2bCsv,
  TVS_SAMPLE_CSV,
} from '../utils/importExportEngine';

interface GatewayStatus {
  whatsapp: boolean;
  dltSms: boolean;
  email: boolean;
  upiGateway: boolean;
  gspEinvoice: boolean;
}

type ExchangeSubTab = 'tvs_import' | 'bank_import' | 'gst_recon' | 'tally_xml' | 'einvoice_gateways';

export const DataExchangePanel: React.FC<{ store: ErpStore }> = ({ store }) => {
  const [subTab, setSubTab] = useState<ExchangeSubTab>('tvs_import');

  // TVS CSV state
  const [tvsCsvText, setTvsCsvText] = useState('');
  const tvsParsed = useMemo(
    () => (tvsCsvText.trim() ? parseTvsStatementCsv(tvsCsvText) : { entries: [], warnings: [] }),
    [tvsCsvText]
  );

  // Bank CSV state
  const [bankCsvText, setBankCsvText] = useState('');
  const bankParsed = useMemo(
    () =>
      bankCsvText.trim()
        ? parseBankStatementCsv(bankCsvText, store.state.journals)
        : { entries: [], matchedCount: 0, warnings: [] },
    [bankCsvText, store.state.journals]
  );

  // GST state
  const [gstPeriod, setGstPeriod] = useState('122026');
  const gstr1 = useMemo(
    () => buildGstr1JsonAndCsv(store.state, gstPeriod),
    [store.state, gstPeriod]
  );
  const [gstr2bText, setGstr2bText] = useState('');
  const gstr2bResults: Gstr2bMatchResult[] = useMemo(
    () => (gstr2bText.trim() ? reconcileGstr2bCsv(gstr2bText, store.state) : []),
    [gstr2bText, store.state]
  );

  // Tally XML state
  const [tallyDeptFilter, setTallyDeptFilter] = useState<string>('ALL');
  const tallyJournals = useMemo(
    () =>
      tallyDeptFilter === 'ALL'
        ? store.state.journals
        : store.state.journals.filter((j) => j.department === tallyDeptFilter),
    [store.state.journals, tallyDeptFilter]
  );

  // Gateways & B2B e-Invoice state
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatus | null>(null);
  const [einvoiceResult, setEinvoiceResult] = useState<string | null>(null);
  const [einvoiceError, setEinvoiceError] = useState<string | null>(null);

  const b2bVehicleSales = useMemo(() => {
    const custMap = new Map(store.state.customers.map((c) => [c.id, c]));
    return store.state.vehicleSales.map((s) => ({
      sale: s,
      customer: custMap.get(s.customerId),
      isB2B: Boolean(custMap.get(s.customerId)?.gstin && custMap.get(s.customerId)!.gstin!.length === 15),
    }));
  }, [store.state.vehicleSales, store.state.customers]);

  useEffect(() => {
    if (subTab !== 'einvoice_gateways') return;
    fetch('/api/integrations/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.gateways) setGatewayStatus(data.gateways);
      })
      .catch(() => {
        // Offline or dev server unavailable
      });
  }, [subTab]);

  const handleFileLoad = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (v: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setter(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePrepareEinvoice = async (saleId: string) => {
    setEinvoiceError(null);
    setEinvoiceResult(null);
    const hit = b2bVehicleSales.find((x) => x.sale.id === saleId);
    if (!hit) return;
    try {
      const resp = await fetch('/api/integrations/einvoice-prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNo: hit.sale.id,
          invoiceDate: hit.sale.date,
          sellerGstin: store.state.gstin,
          sellerLegalName: store.state.dealershipName,
          buyerGstin: hit.customer?.gstin || '',
          buyerLegalName: hit.customer?.name || hit.sale.customerId,
          taxableValue: hit.sale.taxableValue,
          gstRate: hit.sale.gstRate,
          gstAmount: hit.sale.gstAmount,
          hsnCode: '87112029',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setEinvoiceError(data.error || 'Invoice is not eligible for NIC e-Invoicing.');
        return;
      }
      setEinvoiceResult(JSON.stringify(data.nicPayload, null, 2));
    } catch {
      setEinvoiceError('Unable to reach server e-Invoice preparation route.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Compliance Imports, GSTR-1/2B Reconciliation &amp; Tally Prime Bridge
          </h3>
          <p className="text-xs text-slate-500">
            Safe file-based imports for TVS statements &amp; bank feeds (no unauthorised private OEM or Account Aggregator APIs).
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['tvs_import', 'TVS Statement CSV'],
              ['bank_import', 'Bank Statement CSV'],
              ['gst_recon', 'GSTR-1 & 2B'],
              ['tally_xml', 'Tally Prime XML'],
              ['einvoice_gateways', 'B2B e-Invoice & Gateways'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. TVS STATEMENT CSV IMPORT */}
      {subTab === 'tvs_import' && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                Import TVS Invoice &amp; Current Account Statement (TV-02 / TV-04)
              </h4>
              <p className="text-xs text-slate-500">
                Upload CSV/TSV exported from TVS DMS. Automatically deduplicates by RefDocId and adds entries to the TVS Current Account ledger.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTvsCsvText(TVS_SAMPLE_CSV)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Load Sample CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('tvs-statement-template.csv', TVS_SAMPLE_CSV, 'text/csv')
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Template
              </button>
              <label className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload CSV
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={(e) => handleFileLoad(e, setTvsCsvText)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <textarea
            value={tvsCsvText}
            onChange={(e) => setTvsCsvText(e.target.value)}
            rows={5}
            placeholder="Paste TVS invoice/statement CSV rows here or click Upload CSV..."
            className="w-full rounded-md border border-slate-200 p-2.5 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          />

          {tvsParsed.entries.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Ref Doc</th>
                      <th className="px-3 py-2 text-left">Description</th>
                      <th className="px-3 py-2 text-right">Payable to TVS</th>
                      <th className="px-3 py-2 text-right">Receivable / Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tvsParsed.entries.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-mono">{row.date}</td>
                        <td className="px-3 py-2">{row.type}</td>
                        <td className="px-3 py-2 font-mono font-medium">{row.refDocId}</td>
                        <td className="px-3 py-2 text-slate-600">{row.description}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          ₹{row.payableToTvs.toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-emerald-700">
                          ₹{row.receivableFromTvs.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {tvsParsed.entries.length} row(s) ready to import.
                </span>
                <button
                  type="button"
                  disabled={store.currentPermissions.isReadOnly}
                  onClick={() => {
                    store.importTvsLedgerEntries(tvsParsed.entries);
                    setTvsCsvText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Commit to TVS Current Account
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. BANK STATEMENT CSV IMPORT */}
      {subTab === 'bank_import' && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-blue-700" />
                Bank Statement CSV Import &amp; Voucher Auto-Match
              </h4>
              <p className="text-xs text-slate-500">
                Upload your bank&apos;s CSV export (HDFC, SBI, ICICI, Axis). Lines are matched automatically against Bank Account (1002) journal vouchers.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBankCsvText(BANK_SAMPLE_CSV)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Load Sample CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('bank-statement-template.csv', BANK_SAMPLE_CSV, 'text/csv')
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Template
              </button>
              <label className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload CSV
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={(e) => handleFileLoad(e, setBankCsvText)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <textarea
            value={bankCsvText}
            onChange={(e) => setBankCsvText(e.target.value)}
            rows={5}
            placeholder="Paste bank CSV statement rows (Date, BankRef, Description, Debit, Credit)..."
            className="w-full rounded-md border border-slate-200 p-2.5 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
          />

          {bankParsed.entries.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">UTR / Ref</th>
                      <th className="px-3 py-2 text-left">Narration</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-left">Auto-Match</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bankParsed.entries.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-mono">{row.date}</td>
                        <td className="px-3 py-2 font-mono font-medium">{row.bankRef}</td>
                        <td className="px-3 py-2 text-slate-600">{row.description}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {row.direction === 'Credit' ? '+' : '-'}₹
                          {row.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2">
                          {row.matchedVoucherId ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700">
                              Matched {row.matchedVoucherId}
                            </span>
                          ) : (
                            <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                              Unmatched
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {bankParsed.entries.length} row(s) parsed · {bankParsed.matchedCount} auto-matched with ERP vouchers.
                </span>
                <button
                  type="button"
                  disabled={store.currentPermissions.isReadOnly}
                  onClick={() => {
                    store.importBankReconEntries(bankParsed.entries);
                    setBankCsvText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Import into Bank Reconciliation
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. GSTR-1 PREP & GSTR-2B RECONCILIATION */}
      {subTab === 'gst_recon' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <ReceiptIndianRupee className="w-4 h-4 text-blue-700" />
                  GSTR-1 Preparation (Dealer Export)
                </h4>
                <p className="text-xs text-slate-500">
                  Compiles Vehicle Sales, Workshop Invoices, and Counter Sales. Share with your Chartered Accountant to verify &amp; file GSTR-3B.
                </p>
              </div>
              <input
                type="text"
                value={gstPeriod}
                onChange={(e) => setGstPeriod(e.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-label="Return Period MMYYYY"
                className="w-24 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs text-center"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-md bg-slate-50 p-2.5 border border-slate-200">
                <div className="text-slate-500">B2B Bills</div>
                <div className="text-base font-bold font-mono text-slate-900">{gstr1.b2bCount}</div>
              </div>
              <div className="rounded-md bg-slate-50 p-2.5 border border-slate-200">
                <div className="text-slate-500">B2CS Retail</div>
                <div className="text-base font-bold font-mono text-slate-900">{gstr1.b2cCount}</div>
              </div>
              <div className="rounded-md bg-slate-50 p-2.5 border border-slate-200">
                <div className="text-slate-500">Taxable Value</div>
                <div className="text-sm font-bold font-mono text-slate-900">
                  ₹{Math.round(gstr1.totalTaxable).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-md bg-slate-50 p-2.5 border border-slate-200">
                <div className="text-slate-500">Output GST</div>
                <div className="text-sm font-bold font-mono text-blue-700">
                  ₹{Math.round(gstr1.totalCgst + gstr1.totalSgst).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `GSTR1-${store.state.gstin}-${gstPeriod}.json`,
                    JSON.stringify(gstr1.jsonPayload, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Download GSTR-1 JSON
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `GSTR1-Summary-${store.state.gstin}-${gstPeriod}.csv`,
                    gstr1.csvContent,
                    'text/csv'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Download GSTR-1 CSV for CA
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  GSTR-2B ITC Reconciliation
                </h4>
                <p className="text-xs text-slate-500">
                  Upload GST Portal GSTR-2B CSV to verify supplier ITC against TVS &amp; local purchase books before your CA files GSTR-3B.
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setGstr2bText(GSTR2B_SAMPLE_CSV)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sample 2B
                </button>
                <label className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload 2B
                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={(e) => handleFileLoad(e, setGstr2bText)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <textarea
              value={gstr2bText}
              onChange={(e) => setGstr2bText(e.target.value)}
              rows={3}
              placeholder="Paste GSTR-2B CSV rows..."
              className="w-full rounded-md border border-slate-200 p-2 font-mono text-xs text-slate-800"
            />

            {gstr2bResults.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2.5 py-1.5 text-left">Invoice</th>
                      <th className="px-2.5 py-1.5 text-right">2B Tax</th>
                      <th className="px-2.5 py-1.5 text-right">Books Tax</th>
                      <th className="px-2.5 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gstr2bResults.map((r, i) => (
                      <tr key={`${r.invoiceNo}-${i}`}>
                        <td className="px-2.5 py-1.5">
                          <div className="font-mono font-medium text-slate-900">{r.invoiceNo}</div>
                          <div className="text-[10px] text-slate-500">{r.supplierName}</div>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono">
                          ₹{r.portalTaxAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono">
                          ₹{r.booksTaxAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                              r.status === 'Matched'
                                ? 'bg-emerald-50 text-emerald-700'
                                : r.status === 'Value Mismatch'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. TALLY PRIME XML EXPORT */}
      {subTab === 'tally_xml' && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <FileCode2 className="w-4 h-4 text-blue-700" />
                Tally Prime XML Bridge (Step 1 — CA Voucher Import)
              </h4>
              <p className="text-xs text-slate-500">
                Generates a standard Tally Prime <code>ENVELOPE &gt; IMPORTDATA &gt; VOUCHER</code> XML file your CA can import directly via Gateway of Tally &rarr; Import &rarr; Vouchers.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={tallyDeptFilter}
                onChange={(e) => setTallyDeptFilter(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">All Departments ({store.state.journals.length} vouchers)</option>
                <option value="Showroom">Showroom Only</option>
                <option value="Workshop">Workshop Only</option>
                <option value="Spares">Spares Only</option>
                <option value="Warranty">Warranty Only</option>
                <option value="Accounts">Accounts Only</option>
                <option value="TVS">TVS Ledger Only</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const xml = buildTallyPrimeXml(store.state, tallyJournals);
                  downloadTextFile(
                    `ApexTVS-TallyPrime-Vouchers-${tallyDeptFilter.toLowerCase()}.xml`,
                    xml,
                    'application/xml'
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Download Tally Prime XML ({tallyJournals.length})
              </button>
            </div>
          </div>

          <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
            <div>
              <strong>Company Name:</strong> {store.state.dealershipName} · <strong>Trial Balance Check:</strong>{' '}
              {store.ledger.isBalanced ? 'Balanced (Dr = Cr)' : 'Unbalanced'}
            </div>
            <div>
              <strong>Sign Convention:</strong> Debits exported negative (<code>ISDEEMEDPOSITIVE=Yes</code>) and Credits positive per Tally Prime XML specification.
            </div>
          </div>
        </div>
      )}

      {/* 5. B2B E-INVOICE & EXTERNAL GATEWAYS STATUS */}
      {subTab === 'einvoice_gateways' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  B2B-Only NIC e-Invoice JSON Preparation
                </h4>
                <p className="text-xs text-slate-500">
                  Covers sub-dealer, fleet, and GST-registered B2B invoices only. Retail B2C vehicle bills do not require IRN e-Invoicing.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {b2bVehicleSales.slice(0, 6).map(({ sale, customer, isB2B }) => (
                <div key={sale.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div>
                    <div className="font-mono font-medium text-slate-900">
                      {sale.id} · {customer?.name || sale.customerId}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isB2B ? `B2B GSTIN: ${customer?.gstin}` : 'Retail B2C (Exempt from IRN)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePrepareEinvoice(sale.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      isB2B
                        ? 'bg-blue-700 text-white hover:bg-blue-800'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {isB2B ? 'Prepare NIC JSON' : 'Verify Scope'}
                  </button>
                </div>
              ))}
            </div>

            {einvoiceError && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{einvoiceError}</span>
              </div>
            )}

            {einvoiceResult && (
              <div className="space-y-2">
                <pre className="max-h-48 overflow-auto rounded-md bg-slate-900 p-3 text-[11px] text-emerald-300 font-mono">
                  {einvoiceResult}
                </pre>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile('NIC-eInvoice-B2B.json', einvoiceResult, 'application/json')
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download NIC JSON
                </button>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-slate-700" />
                  Server Gateway Configuration Readiness
                </h4>
                <p className="text-xs text-slate-500">
                  Server-side environment variables only (secrets are never entered or exposed in the browser).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  fetch('/api/integrations/status')
                    .then((r) => (r.ok ? r.json() : null))
                    .then((data) => {
                      if (data?.gateways) setGatewayStatus(data.gateways);
                    })
                    .catch(() => {});
                }}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-slate-800"
                title="Refresh gateway status"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {(
                [
                  ['WhatsApp Business API (Meta / BSP)', gatewayStatus?.whatsapp, 'WHATSAPP_API_TOKEN'],
                  ['DLT SMS Gateway (OTP & Reminders)', gatewayStatus?.dltSms, 'DLT_SMS_API_KEY'],
                  ['Owner & CA Email (SES / SendGrid)', gatewayStatus?.email, 'SMTP_OR_EMAIL_API_KEY'],
                  ['UPI Dynamic QR + Webhook Verifier', gatewayStatus?.upiGateway, 'UPI_MERCHANT_VPA'],
                  ['GSP e-Invoice / e-Way Bill (B2B)', gatewayStatus?.gspEinvoice, 'GSP_CLIENT_ID'],
                ] as const
              ).map(([label, ready, envVar]) => (
                <div
                  key={envVar}
                  className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2"
                >
                  <div>
                    <div className="font-medium text-slate-800">{label}</div>
                    <div className="font-mono text-[10px] text-slate-500">{envVar}</div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      ready
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {ready ? 'Configured' : 'Awaiting Env Key'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
