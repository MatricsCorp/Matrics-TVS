import {
  AttendancePunch,
  BankReconEntry,
  ErpState,
  JournalVoucher,
  TvsLedgerEntry,
  UserRecord,
} from '../types/erp';
import { ACCOUNT_MAP } from '../data/seedData';
import { getTodayIsoDate } from './erpHelpers';

/**
 * RFC-4180 compliant CSV / TSV parser supporting quoted fields and escaped double quotes.
 */
const MAX_CSV_CHARS = 2_000_000;
const MAX_CSV_ROWS = 5_000;

export function parseCsvRows(rawText: string): { headers: string[]; rows: Record<string, string>[] } {
  const boundedText = rawText.length > MAX_CSV_CHARS ? rawText.slice(0, MAX_CSV_CHARS) : rawText;
  const text = boundedText.replace(/^\uFEFF/, '').trim();
  if (!text) return { headers: [], rows: [] };

  const firstLine = text.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) matrix.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) matrix.push(row);

  if (matrix.length < 2) {
    return { headers: matrix[0] || [], rows: [] };
  }

  const headers = matrix[0].map((h) => h.trim());
  const rows = matrix.slice(1, MAX_CSV_ROWS + 1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] || '').trim();
    });
    return obj;
  });

  return { headers, rows };
}

function pickCol(row: Record<string, string>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const lower = alias.toLowerCase();
    const match = keys.find((k) => k.toLowerCase() === lower || k.toLowerCase().includes(lower));
    if (match && row[match]) return row[match];
  }
  return '';
}

function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ============================================================================
// 1. TVS INVOICE & STATEMENT CSV IMPORTER (TV-02, TV-04)
// ============================================================================
const VALID_TVS_TYPES: TvsLedgerEntry['type'][] = [
  'Vehicle Invoice',
  'Parts Invoice',
  'Payment to TVS',
  'Warranty Settlement',
  'Free-Service Reimbursement',
  'Scheme Incentive',
  'Credit Note',
  'Debit Note',
];

export const TVS_SAMPLE_CSV = `Date,Type,RefDocId,Description,PayableToTVS,ReceivableFromTVS
2026-12-06,Vehicle Invoice,TVS-VEH-88912,Dispatch 2x Apache RTR 160 4V & 1x Jupiter 125,284500,0
2026-12-06,Parts Invoice,TVS-PRT-44210,Monthly Genuine Spares Consignment,62400,0
2026-12-06,Warranty Settlement,TVS-CN-9045,Warranty Credit Note Nov Batch,0,14850
2026-12-06,Scheme Incentive,TVS-SCH-2026-11,Festive Retail Target Slab Payout,0,32000`;

export function parseTvsStatementCsv(rawCsv: string): {
  entries: TvsLedgerEntry[];
  warnings: string[];
} {
  const { rows } = parseCsvRows(rawCsv);
  const warnings: string[] = [];
  const entries: TvsLedgerEntry[] = [];

  rows.forEach((row, idx) => {
    const date = pickCol(row, ['date', 'doc_date', 'posting date']) || getTodayIsoDate();
    const rawType = pickCol(row, ['type', 'doc_type', 'category']);
    const refDocId = pickCol(row, ['refdocid', 'ref', 'invoice', 'document', 'voucher']);
    const description = pickCol(row, ['description', 'narration', 'particulars', 'remarks']);
    const payable = parseAmount(pickCol(row, ['payabletotvs', 'payable', 'credit', 'invoice_amount', 'debit_dealer']));
    const receivable = parseAmount(pickCol(row, ['receivablefromtvs', 'receivable', 'debit', 'credit_note', 'settlement']));

    if (!refDocId && payable === 0 && receivable === 0) {
      warnings.push(`Row ${idx + 2}: skipped empty row.`);
      return;
    }

    const matchedType =
      VALID_TVS_TYPES.find((t) => t.toLowerCase() === rawType.toLowerCase()) ||
      (rawType.toLowerCase().includes('part')
        ? 'Parts Invoice'
        : rawType.toLowerCase().includes('warrant')
          ? 'Warranty Settlement'
          : rawType.toLowerCase().includes('free')
            ? 'Free-Service Reimbursement'
            : rawType.toLowerCase().includes('scheme') || rawType.toLowerCase().includes('incent')
              ? 'Scheme Incentive'
              : rawType.toLowerCase().includes('credit')
                ? 'Credit Note'
                : rawType.toLowerCase().includes('pay')
                  ? 'Payment to TVS'
                  : 'Vehicle Invoice');

    entries.push({
      id: `TVS-IMP-${Date.now().toString().slice(-5)}-${idx + 1}`,
      date,
      type: matchedType,
      refDocId: refDocId || `TVS-ROW-${idx + 1}`,
      description: description || `${matchedType} imported from TVS statement`,
      payableToTvs: payable,
      receivableFromTvs: receivable,
      reconciled: false,
    });
  });

  return { entries, warnings };
}

// ============================================================================
// 2. BANK STATEMENT CSV IMPORTER & VOUCHER AUTO-MATCHER
// ============================================================================
export const BANK_SAMPLE_CSV = `Date,BankRef,Description,Debit,Credit
2026-12-06,UTR4341998201,UPI Settlement Batch - Apex TVS Counter,0,28450
2026-12-06,NEFT77812390,Bajaj Finserv Loan Disbursal - VIN MD634BE4,0,98500
2026-12-06,RTGS99201441,TVS Motor Company Vendor Payout,250000,0`;

export function parseBankStatementCsv(
  rawCsv: string,
  journals: JournalVoucher[]
): {
  entries: BankReconEntry[];
  matchedCount: number;
  warnings: string[];
} {
  const { rows } = parseCsvRows(rawCsv);
  const warnings: string[] = [];
  const entries: BankReconEntry[] = [];
  let matchedCount = 0;

  rows.forEach((row, idx) => {
    const date = pickCol(row, ['date', 'txn date', 'value date']) || getTodayIsoDate();
    const bankRef = pickCol(row, ['bankref', 'utr', 'ref', 'cheque', 'reference']) || `BNK-${idx + 1}`;
    const description = pickCol(row, ['description', 'narration', 'particulars', 'remarks']) || 'Bank statement line';
    const debit = parseAmount(pickCol(row, ['debit', 'withdrawal', 'dr']));
    const credit = parseAmount(pickCol(row, ['credit', 'deposit', 'cr']));

    const amount = credit > 0 ? credit : debit;
    const direction: 'Credit' | 'Debit' = credit > 0 ? 'Credit' : 'Debit';

    if (amount <= 0) {
      warnings.push(`Row ${idx + 2}: skipped zero-amount line.`);
      return;
    }

    // Auto-match against Bank (1002) journal lines by exact amount & direction
    const matchedJv = journals.find((jv) =>
      jv.lines.some(
        (l) =>
          l.accountCode === '1002' &&
          ((direction === 'Credit' && Math.abs(l.debit - amount) < 1) ||
            (direction === 'Debit' && Math.abs(l.credit - amount) < 1))
      )
    );

    if (matchedJv) matchedCount++;

    entries.push({
      id: `BR-IMP-${Date.now().toString().slice(-5)}-${idx + 1}`,
      date,
      bankRef,
      description,
      amount,
      direction,
      matchedVoucherId: matchedJv?.id,
      reconciled: Boolean(matchedJv),
    });
  });

  return { entries, matchedCount, warnings };
}

// ============================================================================
// 3. BIOMETRIC MACHINE LOG CSV IMPORTER (ZERO FINGERPRINT DATA)
// ============================================================================
export const BIOMETRIC_SAMPLE_CSV = `EmployeeId,Date,InTime,OutTime,DeviceName
USR-07,2026-12-06,09:12,18:25,Workshop-Main-Bio-01
USR-08,2026-12-06,09:28,18:40,Workshop-Main-Bio-01
USR-10,2026-12-06,09:05,18:15,Spares-Gate-Bio-02`;

export function parseBiometricAttendanceCsv(
  rawCsv: string,
  users: UserRecord[],
  geofence: { lat: number; lng: number; shiftStartTime: string; lateGraceMinutes: number }
): {
  punches: AttendancePunch[];
  warnings: string[];
} {
  const { rows } = parseCsvRows(rawCsv);
  const warnings: string[] = [];
  const punches: AttendancePunch[] = [];

  const [shiftH, shiftM] = geofence.shiftStartTime.split(':').map(Number);
  const shiftMinutes = (shiftH || 9) * 60 + (shiftM || 30) + geofence.lateGraceMinutes;

  rows.forEach((row, idx) => {
    const empKey = pickCol(row, ['employeeid', 'emp_id', 'userid', 'username', 'name', 'staff']);
    const date = pickCol(row, ['date', 'punch_date', 'att_date']) || getTodayIsoDate();
    const inTime = pickCol(row, ['intime', 'in', 'check_in', 'punch_in']) || '09:30';
    const outTime = pickCol(row, ['outtime', 'out', 'check_out', 'punch_out']);
    const device = pickCol(row, ['devicename', 'device', 'terminal', 'machine']) || 'Biometric Terminal CSV';

    const matchedUser = users.find(
      (u) =>
        u.id.toLowerCase() === empKey.toLowerCase() ||
        u.username.toLowerCase() === empKey.toLowerCase() ||
        u.fullName.toLowerCase() === empKey.toLowerCase()
    );

    if (!matchedUser) {
      warnings.push(`Row ${idx + 2}: staff "${empKey || 'blank'}" not found in active roster.`);
      return;
    }

    const [inH, inM] = inTime.split(':').map(Number);
    const inTotalMin = (inH || 9) * 60 + (inM || 30);
    const isLate = inTotalMin > shiftMinutes;

    let durationMinutes: number | undefined;
    if (outTime && outTime.includes(':')) {
      const [outH, outM] = outTime.split(':').map(Number);
      const diff = (outH || 18) * 60 + (outM || 0) - inTotalMin;
      if (diff > 0) durationMinutes = diff;
    }

    punches.push({
      id: `ATT-BIO-${date.replace(/-/g, '')}-${matchedUser.id}-${idx + 1}`,
      date,
      employeeId: matchedUser.id,
      employeeName: matchedUser.fullName,
      role: matchedUser.role,
      department: matchedUser.department,
      checkInAt: inTime,
      checkInIso: `${date}T${inTime.length === 5 ? inTime : '09:30'}:00+05:30`,
      checkOutAt: outTime || undefined,
      checkOutIso: outTime ? `${date}T${outTime.length === 5 ? outTime : '18:30'}:00+05:30` : undefined,
      durationMinutes,
      lat: geofence.lat,
      lng: geofence.lng,
      accuracyMeters: 5,
      distanceMeters: 0,
      withinGeofence: true,
      punctuality: isLate ? 'Late' : 'On Time',
      note: `Imported from ${device} (time-log only; no biometric templates stored)`,
      status: outTime ? 'Checked Out' : 'Checked In',
      deviceInfo: device,
      locationConsentGranted: true,
    });
  });

  return { punches, warnings };
}

// ============================================================================
// 4. GSTR-1 PREPARATION (B2B + B2CS JSON & CSV) & GSTR-2B RECONCILIATION
//    (Dealer prepares GSTR-1 and matches GSTR-2B; Chartered Accountant files GSTR-3B)
// ============================================================================
export interface Gstr1Summary {
  gstin: string;
  period: string;
  b2bCount: number;
  b2cCount: number;
  totalTaxable: number;
  totalCgst: number;
  totalSgst: number;
  jsonPayload: Record<string, unknown>;
  csvContent: string;
}

export function buildGstr1JsonAndCsv(state: ErpState, periodLabel = '122026'): Gstr1Summary {
  const customerMap = new Map(state.customers.map((c) => [c.id, c]));
  const b2bInvoices: Array<Record<string, unknown>> = [];
  const b2cRows: Array<{
    section: 'B2B' | 'B2CS';
    invoiceNo: string;
    date: string;
    customerName: string;
    customerGstin: string;
    gstRate: number;
    taxableValue: number;
    cgst: number;
    sgst: number;
    invoiceValue: number;
  }> = [];

  for (const sale of state.vehicleSales) {
    const cust = customerMap.get(sale.customerId);
    const gstin = cust?.gstin?.trim() || '';
    const cgst = Number((sale.gstAmount / 2).toFixed(2));
    const sgst = Number((sale.gstAmount / 2).toFixed(2));
    const invoiceVal = Number((sale.taxableValue + sale.gstAmount).toFixed(2));

    if (gstin.length === 15) {
      b2bInvoices.push({
        ctin: gstin,
        inv: [
          {
            inum: sale.id,
            idt: sale.date,
            val: invoiceVal,
            pos: state.gstin.slice(0, 2) || '22',
            rchrg: 'N',
            inv_typ: 'R',
            itms: [
              {
                num: 1,
                itm_det: {
                  rt: sale.gstRate,
                  txval: Number(sale.taxableValue.toFixed(2)),
                  camt: cgst,
                  samt: sgst,
                  csamt: 0,
                },
              },
            ],
          },
        ],
      });
    }

    b2cRows.push({
      section: gstin.length === 15 ? 'B2B' : 'B2CS',
      invoiceNo: sale.id,
      date: sale.date,
      customerName: cust?.name || sale.customerId,
      customerGstin: gstin || 'URP (Retail B2C)',
      gstRate: sale.gstRate,
      taxableValue: Number(sale.taxableValue.toFixed(2)),
      cgst,
      sgst,
      invoiceValue: invoiceVal,
    });
  }

  for (const cs of state.counterSales) {
    const cgst = Number((cs.gstAmount / 2).toFixed(2));
    const sgst = Number((cs.gstAmount / 2).toFixed(2));
    b2cRows.push({
      section: 'B2CS',
      invoiceNo: cs.id,
      date: cs.date,
      customerName: cs.customerName,
      customerGstin: 'URP (Counter Sale)',
      gstRate: cs.taxableValue > 0 ? Math.round((cs.gstAmount / cs.taxableValue) * 100) : 18,
      taxableValue: Number(cs.taxableValue.toFixed(2)),
      cgst,
      sgst,
      invoiceValue: Number(cs.totalAmount.toFixed(2)),
    });
  }

  for (const jc of state.jobCards) {
    if (!jc.customerInvoiceId || jc.customerInvoiceTotal <= 0) continue;
    const cust = customerMap.get(jc.customerId);
    const gstin = cust?.gstin?.trim() || '';
    const taxable = Number((jc.customerInvoiceTotal / 1.18).toFixed(2));
    const gst = Number((jc.customerInvoiceTotal - taxable).toFixed(2));
    const cgst = Number((gst / 2).toFixed(2));
    const sgst = Number((gst / 2).toFixed(2));
    b2cRows.push({
      section: gstin.length === 15 ? 'B2B' : 'B2CS',
      invoiceNo: jc.customerInvoiceId,
      date: jc.date,
      customerName: cust?.name || jc.customerId,
      customerGstin: gstin || 'URP (Workshop B2C)',
      gstRate: 18,
      taxableValue: taxable,
      cgst,
      sgst,
      invoiceValue: Number(jc.customerInvoiceTotal.toFixed(2)),
    });
  }

  const totalTaxable = Number(b2cRows.reduce((s, r) => s + r.taxableValue, 0).toFixed(2));
  const totalCgst = Number(b2cRows.reduce((s, r) => s + r.cgst, 0).toFixed(2));
  const totalSgst = Number(b2cRows.reduce((s, r) => s + r.sgst, 0).toFixed(2));

  const csvLines = [
    'Section,InvoiceNo,Date,CustomerName,CustomerGSTIN,GSTRate,TaxableValue,CGST,SGST,InvoiceValue',
    ...b2cRows.map(
      (r) =>
        `${r.section},"${r.invoiceNo}",${r.date},"${r.customerName.replace(/"/g, '""')}","${r.customerGstin}",${r.gstRate},${r.taxableValue},${r.cgst},${r.sgst},${r.invoiceValue}`
    ),
  ];

  const jsonPayload = {
    gstin: state.gstin,
    fp: periodLabel,
    version: 'GST3.0.4',
    note: 'Prepared by Apex TVS ERP for CA review. Dealer prepares GSTR-1; Chartered Accountant verifies & files GSTR-3B.',
    b2b: b2bInvoices,
    b2cs: [
      {
        sply_ty: 'INTRA',
        pos: state.gstin.slice(0, 2) || '22',
        typ: 'OE',
        txval: Number(
          b2cRows
            .filter((r) => r.section === 'B2CS')
            .reduce((s, r) => s + r.taxableValue, 0)
            .toFixed(2)
        ),
        camt: Number(
          b2cRows
            .filter((r) => r.section === 'B2CS')
            .reduce((s, r) => s + r.cgst, 0)
            .toFixed(2)
        ),
        samt: Number(
          b2cRows
            .filter((r) => r.section === 'B2CS')
            .reduce((s, r) => s + r.sgst, 0)
            .toFixed(2)
        ),
      },
    ],
  };

  return {
    gstin: state.gstin,
    period: periodLabel,
    b2bCount: b2cRows.filter((r) => r.section === 'B2B').length,
    b2cCount: b2cRows.filter((r) => r.section === 'B2CS').length,
    totalTaxable,
    totalCgst,
    totalSgst,
    jsonPayload,
    csvContent: csvLines.join('\n'),
  };
}

export interface Gstr2bMatchResult {
  supplierGstin: string;
  supplierName: string;
  invoiceNo: string;
  invoiceDate: string;
  portalTaxAmount: number;
  booksTaxAmount: number;
  status: 'Matched' | 'Value Mismatch' | 'Missing in Books';
  matchedRef?: string;
}

export const GSTR2B_SAMPLE_CSV = `SupplierGSTIN,SupplierName,InvoiceNo,InvoiceDate,TaxableValue,TotalGST
33AAACT1234A1Z5,TVS Motor Company Ltd,TVS-INV-90811,2026-12-01,245000,68600
33AAACT1234A1Z5,TVS Motor Company Ltd,TVS-PRT-44210,2026-12-04,52881,9519
22AAACB9910D1Z2,Raipur Auto Lubricants,RAL-2026-412,2026-12-05,18500,3330`;

export function reconcileGstr2bCsv(rawCsv: string, state: ErpState): Gstr2bMatchResult[] {
  const { rows } = parseCsvRows(rawCsv);
  const results: Gstr2bMatchResult[] = [];

  for (const row of rows) {
    const supplierGstin = pickCol(row, ['suppliergstin', 'gstin', 'ctin']) || 'UNKNOWN';
    const supplierName = pickCol(row, ['suppliername', 'supplier', 'trade name']) || 'Supplier';
    const invoiceNo = pickCol(row, ['invoiceno', 'inum', 'invoice', 'doc_no']);
    const invoiceDate = pickCol(row, ['invoicedate', 'idt', 'date']) || getTodayIsoDate();
    const portalTax = parseAmount(pickCol(row, ['totalgst', 'tax', 'itc', 'igst', 'gst_amount']));

    if (!invoiceNo) continue;

    // Search TVS ledger + Purchase journals + Vehicle manufacturer invoices
    const tvsHit = state.tvsLedger.find(
      (t) => t.refDocId.toLowerCase() === invoiceNo.toLowerCase()
    );
    const vehHit = state.vehicles.find(
      (v) => v.manufacturerInvoiceNo.toLowerCase() === invoiceNo.toLowerCase()
    );
    const jvHit = state.journals.find(
      (j) =>
        j.sourceDocId?.toLowerCase() === invoiceNo.toLowerCase() ||
        j.narration.toLowerCase().includes(invoiceNo.toLowerCase())
    );

    if (vehHit) {
      const booksTax = vehHit.purchaseGstAmount;
      results.push({
        supplierGstin,
        supplierName,
        invoiceNo,
        invoiceDate,
        portalTaxAmount: portalTax,
        booksTaxAmount: booksTax,
        status: Math.abs(booksTax - portalTax) <= 10 ? 'Matched' : 'Value Mismatch',
        matchedRef: `VIN ${vehHit.vin}`,
      });
    } else if (tvsHit) {
      const estTax = Number(((tvsHit.payableToTvs * 18) / 118).toFixed(2));
      results.push({
        supplierGstin,
        supplierName,
        invoiceNo,
        invoiceDate,
        portalTaxAmount: portalTax,
        booksTaxAmount: estTax,
        status: Math.abs(estTax - portalTax) <= 500 ? 'Matched' : 'Value Mismatch',
        matchedRef: tvsHit.id,
      });
    } else if (jvHit) {
      const gstDebit = jvHit.lines
        .filter((l) => l.accountCode.startsWith('230') || l.accountCode.startsWith('110'))
        .reduce((s, l) => s + l.debit, 0);
      results.push({
        supplierGstin,
        supplierName,
        invoiceNo,
        invoiceDate,
        portalTaxAmount: portalTax,
        booksTaxAmount: gstDebit,
        status: Math.abs(gstDebit - portalTax) <= 10 ? 'Matched' : 'Value Mismatch',
        matchedRef: jvHit.id,
      });
    } else {
      results.push({
        supplierGstin,
        supplierName,
        invoiceNo,
        invoiceDate,
        portalTaxAmount: portalTax,
        booksTaxAmount: 0,
        status: 'Missing in Books',
      });
    }
  }

  return results;
}

// ============================================================================
// 5. TALLY PRIME XML VOUCHER EXPORT (STEP 1 BRIDGE FOR CA IMPORT)
// ============================================================================
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function mapTallyVoucherType(vType: JournalVoucher['voucherType']): string {
  switch (vType) {
    case 'Sales Voucher':
      return 'Sales';
    case 'Purchase Voucher':
      return 'Purchase';
    case 'Receipt Voucher':
      return 'Receipt';
    case 'Payment Voucher':
      return 'Payment';
    case 'Contra Voucher':
      return 'Contra';
    case 'Debit Note':
      return 'Debit Note';
    case 'Credit Note':
      return 'Credit Note';
    default:
      return 'Journal';
  }
}

export function buildTallyPrimeXml(state: ErpState, journalsSubset?: JournalVoucher[]): string {
  const list = journalsSubset || state.journals;
  const companyName = escapeXml(state.dealershipName || 'Apex TVS Motors');

  const voucherBlocks = list
    .map((jv) => {
      const tallyDate = jv.date.replace(/-/g, '');
      const tallyType = escapeXml(mapTallyVoucherType(jv.voucherType));
      const narration = escapeXml(`${jv.narration} [ERP Ref: ${jv.id}]`);
      const ledgerEntries = jv.lines
        .map((line) => {
          const accName = escapeXml(
            ACCOUNT_MAP[line.accountCode]?.name || `Account ${line.accountCode}`
          );
          const isDeemedPositive = line.debit > 0 ? 'Yes' : 'No';
          // Tally convention: Debits are negative, Credits are positive
          const amount = line.debit > 0 ? -Math.abs(line.debit) : Math.abs(line.credit);
          return `          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${accName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${isDeemedPositive}</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>`;
        })
        .join('\n');

      return `      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER VCHTYPE="${tallyType}" ACTION="Create">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>${tallyType}</VOUCHERTYPENAME>
          <VOUCHERNUMBER>${escapeXml(jv.id)}</VOUCHERNUMBER>
          <NARRATION>${narration}</NARRATION>
${ledgerEntries}
        </VOUCHER>
      </TALLYMESSAGE>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${companyName}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${voucherBlocks}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

// ============================================================================
// 6. CLIENT-SIDE PHOTO COMPRESSION FOR WORKSHOP & KYC EVIDENCE
// ============================================================================
const ALLOWED_RASTER_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  jpegQuality = 0.72
): Promise<{ dataUrl: string; sizeKb: number; mimeType: string; compressed: boolean }> {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new Error('File exceeds the 10 MB upload limit.');
  }
  const normalizedType = (file.type || '').toLowerCase();
  if (!ALLOWED_RASTER_MIME_TYPES.has(normalizedType)) {
    if (normalizedType !== 'application/pdf') {
      throw new Error('Only PNG, JPEG, WebP images and PDF documents are supported.');
    }
    return {
      dataUrl: '',
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      mimeType: 'application/pdf',
      compressed: false,
    };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: String(reader.result || ''),
            sizeKb: Math.max(1, Math.round(file.size / 1024)),
            mimeType: file.type,
            compressed: false,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedUrl = canvas.toDataURL('image/jpeg', jpegQuality);
        const approxBytes = Math.round(((compressedUrl.length - 'data:image/jpeg;base64,'.length) * 3) / 4);
        resolve({
          dataUrl: compressedUrl,
          sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
          mimeType: 'image/jpeg',
          compressed: true,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
