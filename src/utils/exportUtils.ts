import { ErpState } from '../types/erp';
import { getTodayIsoDate } from './erpHelpers';

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  downloadTextFile(filename, lines.join('\n'), 'text/csv;charset=utf-8;');
}

/** Generates structured GST Portal GSTR-1 JSON payload from live ERP outward supplies & credit notes. */
export function buildGstr1Json(state: ErpState) {
  const today = getTodayIsoDate();
  const fp = `${today.slice(5, 7)}${today.slice(0, 4)}`;

  const b2b: Record<string, unknown>[] = [];
  const b2cs: Record<string, unknown>[] = [];

  for (const sale of state.vehicleSales) {
    const cust = state.customers.find((c) => c.id === sale.customerId);
    const halfRate = sale.gstRate / 2;
    const halfTax = Math.round(sale.gstAmount / 2);
    const entry = {
      inum: sale.id,
      idt: sale.date,
      val: sale.taxableValue + sale.gstAmount,
      txval: sale.taxableValue,
      rt: sale.gstRate,
      camt: halfTax,
      samt: sale.gstAmount - halfTax,
      hsn: '8711',
      vin: sale.vin,
      customer: cust?.name || sale.customerId,
    };
    if (cust?.gstin) {
      b2b.push({ ctin: cust.gstin, inv: [entry] });
    } else {
      b2cs.push({ ...entry, rate_split: `${halfRate}% CGST + ${halfRate}% SGST` });
    }
  }

  for (const jc of state.jobCards) {
    if (!jc.customerInvoiceId || jc.customerInvoiceTotal <= 0) continue;
    const taxable = Math.round(jc.customerInvoiceTotal / 1.18);
    const gst = jc.customerInvoiceTotal - taxable;
    b2cs.push({
      inum: jc.customerInvoiceId,
      idt: jc.date,
      val: jc.customerInvoiceTotal,
      txval: taxable,
      rt: 18,
      camt: Math.round(gst / 2),
      samt: gst - Math.round(gst / 2),
      sac: '998729',
      jobCardId: jc.id,
    });
  }

  for (const cs of state.counterSales) {
    b2cs.push({
      inum: cs.id,
      idt: cs.date,
      val: cs.totalAmount,
      txval: cs.taxableValue,
      rt: 18,
      camt: Math.round(cs.gstAmount / 2),
      samt: cs.gstAmount - Math.round(cs.gstAmount / 2),
      customer: cs.customerName,
    });
  }

  const cdnr = state.creditNotes.map((cn) => ({
    nt_num: cn.id,
    nt_dt: cn.date,
    ntty: 'C',
    orig_inv: cn.originalInvoiceId,
    txval: cn.taxableReversal,
    camt: Math.round(cn.gstReversal / 2),
    samt: cn.gstReversal - Math.round(cn.gstReversal / 2),
    val: cn.totalCredit,
    reason: cn.reason,
  }));

  return {
    gstin: state.gstin,
    fp,
    legal_name: state.dealershipName,
    generated_on: today,
    b2b_count: b2b.length,
    b2cs_count: b2cs.length,
    credit_notes_count: cdnr.length,
    b2b,
    b2cs,
    cdnr,
  };
}

/** Generates structured GSTR-3B summary JSON payload from live ERP General Ledger. */
export function buildGstr3bJson(state: ErpState) {
  const today = getTodayIsoDate();
  const fp = `${today.slice(5, 7)}${today.slice(0, 4)}`;

  const outwardTaxable =
    state.vehicleSales.reduce((s, v) => s + v.taxableValue, 0) +
    state.counterSales.reduce((s, c) => s + c.taxableValue, 0) +
    state.jobCards
      .filter((j) => Boolean(j.customerInvoiceId))
      .reduce((s, j) => s + Math.round(j.customerInvoiceTotal / 1.18), 0) -
    state.creditNotes.reduce((s, cn) => s + cn.taxableReversal, 0);

  let outputCgst = 0;
  let outputSgst = 0;
  let inputCgst = 0;
  let inputSgst = 0;

  for (const jv of state.journals) {
    for (const line of jv.lines) {
      if (line.accountCode === '2201') outputCgst += line.credit - line.debit;
      if (line.accountCode === '2202') outputSgst += line.credit - line.debit;
      if (line.accountCode === '1301') inputCgst += line.debit - line.credit;
      if (line.accountCode === '1302') inputSgst += line.debit - line.credit;
    }
  }

  return {
    gstin: state.gstin,
    ret_period: fp,
    legal_name: state.dealershipName,
    generated_on: today,
    sup_details: {
      osup_det: {
        txval: Math.max(0, outwardTaxable),
        camt: Math.max(0, Math.round(outputCgst)),
        samt: Math.max(0, Math.round(outputSgst)),
      },
    },
    itc_elg: {
      itc_avl: {
        camt: Math.max(0, Math.round(inputCgst)),
        samt: Math.max(0, Math.round(inputSgst)),
      },
    },
    net_cash_payable: {
      cgst: Math.max(0, Math.round(outputCgst - inputCgst)),
      sgst: Math.max(0, Math.round(outputSgst - inputSgst)),
      total: Math.max(0, Math.round(outputCgst - inputCgst)) + Math.max(0, Math.round(outputSgst - inputSgst)),
    },
  };
}
