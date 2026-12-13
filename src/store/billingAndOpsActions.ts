import type { Dispatch, SetStateAction } from 'react';
import {
  AccessoryInvoice,
  DocumentAttachment,
  ErpState,
  ShowroomQuotation,
  TransportDamageReport,
  UserRecord,
  VehicleSaleInvoice,
} from '../types/erp';
import {
  createChainedMovement,
  evaluateStoreGuard,
  getNowTimestamp,
  getTodayIsoDate,
} from '../utils/erpHelpers';

interface BillingOpsDeps {
  state: ErpState;
  setState: Dispatch<SetStateAction<ErpState>>;
  currentUser: UserRecord;
  notify: (level: 'blocked' | 'info' | 'success', message: string) => void;
  appendAudit: (
    prev: ErpState,
    action: string,
    module: string,
    outcome: string
  ) => ErpState['auditLogs'];
}

export function createBillingAndOpsActions({
  state,
  setState,
  currentUser,
  notify,
  appendAudit,
}: BillingOpsDeps) {
  // 1. Showroom Proforma / On-Road Quotation (Zero Accounting Entry per ERP Spec)
  const createShowroomQuotation = (input: {
    customerName: string;
    mobile: string;
    model: string;
    variant: string;
    colour: string;
    exShowroomPrice: number;
    gstRate: number;
    insuranceEstimate: number;
    rtoEstimate: number;
    accessoriesEstimate: number;
    indicativeDiscount: number;
  }): { ok: boolean; error?: string; quotation?: ShowroomQuotation } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Executive', 'Sales Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Create Showroom Quotation / Proforma',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const today = getTodayIsoDate();
    const validUntilDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const totalOnRoadEstimate = Math.max(
      0,
      Math.round(
        input.exShowroomPrice +
          input.insuranceEstimate +
          input.rtoEstimate +
          input.accessoriesEstimate -
          input.indicativeDiscount
      )
    );
    const id = `QTN-2026-${String(state.quotations.length + 102).padStart(4, '0')}`;
    const qtn: ShowroomQuotation = {
      id,
      date: today,
      validUntil: validUntilDate,
      customerName: input.customerName.trim(),
      mobile: input.mobile.trim(),
      model: input.model,
      variant: input.variant,
      colour: input.colour,
      exShowroomPrice: Math.round(input.exShowroomPrice),
      gstRate: input.gstRate,
      insuranceEstimate: Math.round(input.insuranceEstimate),
      rtoEstimate: Math.round(input.rtoEstimate),
      accessoriesEstimate: Math.round(input.accessoriesEstimate),
      indicativeDiscount: Math.round(input.indicativeDiscount),
      totalOnRoadEstimate,
      salesperson: currentUser.fullName,
      status: 'Active',
    };

    setState((prev) => ({
      ...prev,
      quotations: [qtn, ...prev.quotations],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 1 — Indicative Quotation / Proforma Issued',
          eventCode: 'QUOTATION_CREATED',
          docType: `Proforma Quotation ${id}`,
          refDocId: id,
          fromUser: currentUser,
          toRole: 'Sales Manager',
          physicalCustody: `Printed/Digital On-Road Quote for ${qtn.customerName} (${qtn.model})`,
          gateRequirement: 'Valid 7 days; indicative pricing only — not a Tax Invoice',
          accountingOrStockImpact: 'None (Zero GL or VIN stock lock until booking advance received)',
          notes: `Total On-Road Estimate ₹${totalOnRoadEstimate.toLocaleString('en-IN')}.`,
          slaTargetMinutes: 240,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Generated Proforma Quotation ${id} for ${qtn.customerName} (${qtn.model}, ₹${totalOnRoadEstimate})`,
        'Billing & Showroom',
        'Issued (Non-Financial)'
      ),
    }));
    notify('success', `Proforma Quotation ${id} issued for ${qtn.customerName}.`);
    return { ok: true, quotation: qtn };
  };

  // 2. Standalone Showroom Accessory Tax Invoice (Balanced GL + Output GST)
  const createAccessoryInvoice = (input: {
    customerName: string;
    mobile: string;
    vin?: string;
    items: { name: string; hsn: string; qty: number; unitPrice: number; gstRate: number }[];
    paymentMode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
    paymentPaid: boolean;
    paymentRef?: string;
  }): { ok: boolean; error?: string; invoice?: AccessoryInvoice } => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: [
        'Sales Manager',
        'Parts Manager',
        'Accounts Manager',
        'Accountant',
        'Cashier',
        'General Manager',
        'Dealer Owner',
      ],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Generate Separate Accessory Tax Invoice',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    if (input.items.length === 0) {
      return { ok: false, error: 'Add at least one accessory item.' };
    }

    const taxableValue = Math.round(
      input.items.reduce((s, it) => s + it.unitPrice * it.qty, 0)
    );
    const gstAmount = Math.round(
      input.items.reduce((s, it) => s + (it.unitPrice * it.qty * it.gstRate) / 100, 0)
    );
    const totalAmount = taxableValue + gstAmount;
    const invId = `INV-ACC-2026-${String(state.accessoryInvoices.length + 101).padStart(4, '0')}`;
    const jvId = `SV-ACC-${String(state.journals.length + 101).padStart(4, '0')}`;
    const debitAcct = !input.paymentPaid
      ? '1101'
      : input.paymentMode === 'Cash'
      ? '1001'
      : '1002';

    const inv: AccessoryInvoice = {
      id: invId,
      date: today,
      customerName: input.customerName.trim(),
      mobile: input.mobile.trim(),
      vin: input.vin?.trim() || undefined,
      items: input.items,
      taxableValue,
      gstAmount,
      totalAmount,
      paymentMode: input.paymentMode,
      paymentPaid: input.paymentPaid,
      journalVoucherId: jvId,
    };

    setState((prev) => ({
      ...prev,
      accessoryInvoices: [inv, ...prev.accessoryInvoices],
      journals: [
        {
          id: jvId,
          date: today,
          voucherType: 'Sales Voucher',
          narration: `Standalone Accessory Tax Invoice ${invId} for ${inv.customerName}${inv.vin ? ` (VIN ${inv.vin})` : ''}`,
          department: 'Showroom',
          sourceDocType: 'Accessory Invoice',
          sourceDocId: invId,
          vin: inv.vin,
          lines: [
            {
              accountCode: debitAcct,
              debit: totalAmount,
              credit: 0,
              memo: input.paymentPaid
                ? `${input.paymentMode} receipt for ${invId}`
                : `Customer receivable for ${invId}`,
            },
            {
              accountCode: '3003',
              debit: 0,
              credit: taxableValue,
              memo: `Genuine Accessories sales (${invId})`,
            },
            {
              accountCode: '2201',
              debit: 0,
              credit: gstAmount,
              memo: `Output GST on accessories (${invId})`,
            },
          ],
        },
        ...prev.journals,
      ],
      payments: input.paymentPaid
        ? [
            {
              id: `RCPT-ACC-${String(prev.payments.length + 101).padStart(4, '0')}`,
              date: today,
              department: 'Showroom',
              partyName: inv.customerName,
              sourceDocId: invId,
              amount: totalAmount,
              mode: input.paymentMode,
              reference: input.paymentRef?.trim() || `${input.paymentMode}-${invId}`,
              direction: 'Inflow',
            },
            ...prev.payments,
          ]
        : prev.payments,
      auditLogs: appendAudit(
        prev,
        `Generated Accessory Tax Invoice ${invId} (${inv.customerName}, ₹${totalAmount})`,
        'Billing Desk',
        input.paymentPaid ? 'Invoiced & Paid' : 'Invoiced (Receivable)'
      ),
    }));
    notify('success', `Accessory Tax Invoice ${invId} posted (${jvId}).`);
    return { ok: true, invoice: inv };
  };

  // 3. Unified Payment Collection (Showroom Sale Balance, Workshop Job Card, or Accessory Invoice)
  const collectUnifiedPayment = (input: {
    stream: 'Showroom Sale' | 'Workshop Job Card' | 'Accessory Invoice';
    docId: string;
    amount: number;
    mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
    reference: string;
  }): { ok: boolean; error?: string } => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: [
        'Cashier',
        'Accounts Manager',
        'Accountant',
        'Sales Manager',
        'Service Manager',
        'General Manager',
        'Dealer Owner',
      ],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Post Unified Payment Receipt',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    if (input.amount <= 0) {
      return { ok: false, error: 'Payment amount must be greater than zero.' };
    }
    if (input.mode !== 'Cash' && !input.reference.trim()) {
      const err = 'UPI / Card / Bank Transfer requires a verified UTR or POS terminal reference.';
      notify('blocked', err);
      return { ok: false, error: err };
    }

    const rcptId = `RCPT-2026-${String(state.payments.length + 420).padStart(4, '0')}`;
    const jvId = `RV-2026-${String(state.journals.length + 120).padStart(4, '0')}`;
    const debitAcct = input.mode === 'Cash' ? '1001' : '1002';

    if (input.stream === 'Showroom Sale') {
      const sale = state.vehicleSales.find((s) => s.id === input.docId);
      if (!sale) return { ok: false, error: 'Vehicle sale invoice not found.' };
      const cust = state.customers.find((c) => c.id === sale.customerId);
      const prevDue =
        sale.customerBalanceDue ??
        Math.max(
          0,
          sale.totalCustomerCollectible -
            sale.bookingAdjusted -
            sale.customerDownPayment -
            sale.financeAmount
        );
      const collectAmt = Math.min(Math.round(input.amount), Math.max(prevDue, Math.round(input.amount)));
      const nextDue = Math.max(0, prevDue - collectAmt);

      setState((prev) => ({
        ...prev,
        vehicleSales: prev.vehicleSales.map((s) =>
          s.id === sale.id
            ? {
                ...s,
                customerDownPayment: s.customerDownPayment + collectAmt,
                customerBalanceDue: nextDue,
              }
            : s
        ),
        payments: [
          {
            id: rcptId,
            date: today,
            department: 'Showroom',
            partyName: cust?.name || sale.customerId,
            sourceDocId: sale.id,
            amount: collectAmt,
            mode: input.mode,
            reference: input.reference.trim() || `CASH-${sale.id}`,
            direction: 'Inflow',
          },
          ...prev.payments,
        ],
        journals: [
          {
            id: jvId,
            date: today,
            voucherType: 'Receipt Voucher',
            narration: `Showroom receipt ${rcptId} against ${sale.id} (${cust?.name || sale.customerId}) via ${input.mode}`,
            department: 'Showroom',
            sourceDocType: 'Payment Receipt',
            sourceDocId: rcptId,
            vin: sale.vin,
            lines: [
              { accountCode: debitAcct, debit: collectAmt, credit: 0, memo: `${input.mode} ${input.reference || rcptId}` },
              { accountCode: '1101', debit: 0, credit: collectAmt, memo: `Settle customer balance on ${sale.id}` },
            ],
          },
          ...prev.journals,
        ],
        auditLogs: appendAudit(
          prev,
          `Collected ₹${collectAmt} (${input.mode}) against Showroom Invoice ${sale.id} (${rcptId})`,
          'Billing & Cashier',
          nextDue === 0 ? 'Fully Paid' : `Balance ₹${nextDue}`
        ),
      }));
      notify('success', `Receipt ${rcptId} (₹${collectAmt.toLocaleString('en-IN')}) posted for ${sale.id}.`);
      return { ok: true };
    }

    if (input.stream === 'Accessory Invoice') {
      const accInv = state.accessoryInvoices.find((a) => a.id === input.docId);
      if (!accInv) return { ok: false, error: 'Accessory invoice not found.' };
      const collectAmt = Math.round(input.amount);
      setState((prev) => ({
        ...prev,
        accessoryInvoices: prev.accessoryInvoices.map((a) =>
          a.id === accInv.id ? { ...a, paymentPaid: true, paymentMode: input.mode } : a
        ),
        payments: [
          {
            id: rcptId,
            date: today,
            department: 'Showroom',
            partyName: accInv.customerName,
            sourceDocId: accInv.id,
            amount: collectAmt,
            mode: input.mode,
            reference: input.reference.trim() || `CASH-${accInv.id}`,
            direction: 'Inflow',
          },
          ...prev.payments,
        ],
        journals: [
          {
            id: jvId,
            date: today,
            voucherType: 'Receipt Voucher',
            narration: `Accessory invoice receipt ${rcptId} against ${accInv.id} via ${input.mode}`,
            department: 'Showroom',
            sourceDocType: 'Payment Receipt',
            sourceDocId: rcptId,
            vin: accInv.vin,
            lines: [
              { accountCode: debitAcct, debit: collectAmt, credit: 0, memo: `${input.mode} receipt` },
              { accountCode: '1101', debit: 0, credit: collectAmt, memo: `Settle ${accInv.id}` },
            ],
          },
          ...prev.journals,
        ],
        auditLogs: appendAudit(
          prev,
          `Collected ₹${collectAmt} (${input.mode}) for Accessory Invoice ${accInv.id}`,
          'Billing & Cashier',
          'Paid'
        ),
      }));
      notify('success', `Receipt ${rcptId} posted for Accessory Invoice ${accInv.id}.`);
      return { ok: true };
    }

    // Workshop Job Card collection
    const jc = state.jobCards.find((j) => j.id === input.docId);
    if (!jc) return { ok: false, error: 'Job card not found.' };
    const cust = state.customers.find((c) => c.id === jc.customerId);
    const collectAmt = Math.round(input.amount);
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jc.id ? { ...j, customerPaid: true, customerPaymentMode: input.mode } : j
      ),
      payments: [
        {
          id: rcptId,
          date: today,
          department: 'Workshop',
          partyName: cust?.name || jc.customerId,
          sourceDocId: jc.customerInvoiceId || jc.id,
          jobCardId: jc.id,
          amount: collectAmt,
          mode: input.mode,
          reference: input.reference.trim() || `CASH-${jc.id}`,
          direction: 'Inflow',
        },
        ...prev.payments,
      ],
      journals: [
        {
          id: jvId,
          date: today,
          voucherType: 'Receipt Voucher',
          narration: `Workshop counter receipt ${rcptId} for ${jc.id} (${cust?.name || jc.customerId}) via ${input.mode}`,
          department: 'Workshop',
          sourceDocType: 'Payment Receipt',
          sourceDocId: rcptId,
          jobCardId: jc.id,
          vin: jc.vin,
          lines: [
            { accountCode: debitAcct, debit: collectAmt, credit: 0, memo: `${input.mode} ${input.reference || rcptId}` },
            { accountCode: '1101', debit: 0, credit: collectAmt, memo: `Clear customer receivable ${jc.customerInvoiceId || jc.id}` },
          ],
        },
        ...prev.journals,
      ],
      auditLogs: appendAudit(
        prev,
        `Collected ₹${collectAmt} (${input.mode}) for Job Card ${jc.id} (${rcptId})`,
        'Billing & Cashier',
        'Paid'
      ),
    }));
    notify('success', `Receipt ${rcptId} (₹${collectAmt.toLocaleString('en-IN')}) posted for ${jc.id}.`);
    return { ok: true };
  };

  // 4. Authorised Credit Release Request (Exception: Release Vehicle Before Full Payment)
  const requestCreditRelease = (input: {
    refDocId: string;
    stream: 'Showroom Sale' | 'Workshop Job Card';
    amountOutstanding: number;
    justification: string;
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: [
        'Sales Manager',
        'Service Manager',
        'Service Advisor',
        'Cashier',
        'Accounts Manager',
        'General Manager',
        'Dealer Owner',
      ],
      actionLabel: 'Request Authorised Credit Release',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const today = getTodayIsoDate();
    const aprId = `APR-2026-${String(state.approvals.length + 45).padStart(4, '0')}`;
    const isDirectAuthority =
      currentUser.role === 'Dealer Owner' || currentUser.role === 'General Manager';

    setState((prev) => ({
      ...prev,
      approvals: [
        {
          id: aprId,
          date: today,
          type: 'Credit Release',
          refDocId: input.refDocId,
          description: `Authorised Credit Release (${input.stream}) for ₹${input.amountOutstanding.toLocaleString('en-IN')}: ${input.justification}`,
          amount: Math.round(input.amountOutstanding),
          makerUserId: currentUser.id,
          makerName: currentUser.fullName,
          makerRole: currentUser.role,
          requiredApproverRoles: ['Accounts Manager', 'General Manager', 'Dealer Owner'],
          status: isDirectAuthority ? 'Approved' : 'Pending Approval',
          checkerUserId: isDirectAuthority ? currentUser.id : undefined,
          checkerName: isDirectAuthority ? `${currentUser.fullName} (${currentUser.role})` : undefined,
          decisionDate: isDirectAuthority ? today : undefined,
          decisionNote: isDirectAuthority ? 'Executive credit release authorised' : undefined,
        },
        ...prev.approvals,
      ],
      jobCards:
        isDirectAuthority && input.stream === 'Workshop Job Card'
          ? prev.jobCards.map((j) =>
              j.id === input.refDocId
                ? { ...j, creditReleaseApprovedBy: `${currentUser.fullName} (${aprId})` }
                : j
            )
          : prev.jobCards,
      vehicleSales:
        isDirectAuthority && input.stream === 'Showroom Sale'
          ? prev.vehicleSales.map((s) =>
              s.id === input.refDocId
                ? { ...s, creditReleaseApprovedBy: `${currentUser.fullName} (${aprId})` }
                : s
            )
          : prev.vehicleSales,
      workflowMovements: [
        createChainedMovement({
          state: prev,
          stream: input.stream === 'Showroom Sale' ? 'Showroom Sales' : 'Service Workshop',
          stageLabel: 'Exception — Authorised Credit Release Before Full Payment',
          eventCode: 'CREDIT_RELEASE_REQUESTED',
          docType: `Credit Release ${aprId}`,
          refDocId: input.refDocId,
          fromUser: currentUser,
          toRole: 'Accounts Manager',
          physicalCustody: `Vehicle release requested with ₹${input.amountOutstanding.toLocaleString('en-IN')} unpaid`,
          gateRequirement: 'Explicit Maker-Checker Credit Release approval mandatory before Gate Pass',
          accountingOrStockImpact: 'Customer Receivable (1101) remains open and tracked in ageing exceptions',
          notes: input.justification,
          slaTargetMinutes: 30,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `${isDirectAuthority ? 'Authorised' : 'Requested'} Credit Release ${aprId} on ${input.refDocId} (₹${input.amountOutstanding})`,
        'Credit Control',
        isDirectAuthority ? 'Approved' : 'Pending Maker-Checker'
      ),
    }));
    notify(
      isDirectAuthority ? 'success' : 'info',
      isDirectAuthority
        ? `Credit Release ${aprId} authorised on ${input.refDocId}.`
        : `Credit Release ${aprId} queued for Accounts Manager / GM / Owner approval.`
    );
    return { ok: true };
  };

  // 5. Granular Finance / Insurance / RTO Sub-Stages on Vehicle Sales
  const updateSaleSubStages = (
    saleId: string,
    patch: {
      financeStage?: VehicleSaleInvoice['financeStage'];
      insuranceStage?: VehicleSaleInvoice['insuranceStage'];
      rtoStage?: VehicleSaleInvoice['rtoStage'];
    }
  ): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Executive', 'Sales Manager', 'Accounts Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Update Finance / Insurance / RTO Milestone',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const sale = state.vehicleSales.find((s) => s.id === saleId);
    if (!sale) return { ok: false, error: 'Sale invoice not found.' };

    setState((prev) => ({
      ...prev,
      vehicleSales: prev.vehicleSales.map((s) =>
        s.id === saleId
          ? {
              ...s,
              financeStage: patch.financeStage ?? s.financeStage,
              insuranceStage: patch.insuranceStage ?? s.insuranceStage,
              rtoStage: patch.rtoStage ?? s.rtoStage,
              rtoStatus:
                patch.rtoStage === 'RC Issued'
                  ? 'Completed'
                  : patch.rtoStage === 'Application Submitted'
                  ? 'Submitted'
                  : s.rtoStatus,
            }
          : s
      ),
      auditLogs: appendAudit(
        prev,
        `Updated parallel delivery milestones on ${saleId}: ${Object.entries(patch)
          .filter(([, v]) => Boolean(v))
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')}`,
        'Showroom Documentation',
        'Milestone Updated'
      ),
    }));
    notify('success', `Updated Finance / Insurance / RTO milestones on ${saleId}.`);
    return { ok: true };
  };

  // 6. OEM Transport Damage / Shortage Report at Vehicle GRN
  const recordTransportDamageReport = (input: {
    vin: string;
    carrierName: string;
    lrNumber: string;
    damageSummary: string;
    estimatedClaimAmount: number;
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Manager', 'Storekeeper', 'Parts Manager', 'Accounts Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Log OEM Transport Damage / Shortage Report',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const veh = state.vehicles.find((v) => v.vin === input.vin);
    if (!veh) return { ok: false, error: 'Vehicle VIN not found.' };
    const today = getTodayIsoDate();
    const id = `TDR-2026-${String(state.transportDamageReports.length + 13).padStart(4, '0')}`;
    const report: TransportDamageReport = {
      id,
      date: today,
      vin: veh.vin,
      model: `${veh.model} ${veh.variant}`,
      manufacturerInvoiceNo: veh.manufacturerInvoiceNo,
      carrierName: input.carrierName.trim(),
      lrNumber: input.lrNumber.trim(),
      damageSummary: input.damageSummary.trim(),
      estimatedClaimAmount: Math.round(input.estimatedClaimAmount),
      reportedBy: currentUser.fullName,
      status: 'Claim Filed with Carrier/TVS',
    };

    setState((prev) => ({
      ...prev,
      transportDamageReports: [report, ...prev.transportDamageReports],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 4 Exception — OEM Transport Damage / Shortage Claim',
          eventCode: 'VEHICLE_DAMAGE_REPORTED',
          docType: `Transport Damage Report ${id}`,
          refDocId: id,
          vin: veh.vin,
          fromUser: currentUser,
          toRole: 'Accounts Manager',
          physicalCustody: `${veh.model} (${veh.vin}) quarantined at yard; LR ${report.lrNumber} endorsed`,
          gateRequirement: 'Photos + Carrier LR acknowledgement mandatory for TVS / transporter claim',
          accountingOrStockImpact: `Claim ₹${report.estimatedClaimAmount.toLocaleString('en-IN')} tracked before PDI clearance`,
          notes: report.damageSummary,
          slaTargetMinutes: 120,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Filed OEM Transport Damage Report ${id} on VIN ${veh.vin} (Est. ₹${report.estimatedClaimAmount})`,
        'Showroom Procurement',
        'Claim Filed'
      ),
    }));
    notify('info', `Transport Damage Report ${id} logged for VIN ${veh.vin}.`);
    return { ok: true };
  };

  const updateTransportDamageStatus = (
    reportId: string,
    status: TransportDamageReport['status']
  ) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Manager', 'Accounts Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Update Transport Damage Claim Status',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    setState((prev) => ({
      ...prev,
      transportDamageReports: prev.transportDamageReports.map((r) =>
        r.id === reportId ? { ...r, status } : r
      ),
      auditLogs: appendAudit(prev, `Updated Transport Damage Claim ${reportId} → ${status}`, 'Showroom Procurement', status),
    }));
    notify('success', `Transport Damage Claim ${reportId} marked ${status}.`);
  };

  // 7. Workshop Vehicle Reception Condition & Accessories Checklist
  const saveWorkshopReceptionChecklist = (
    jobCardId: string,
    checklist: {
      scratchesNotes: string;
      helmetLeft: boolean;
      mirrorsOk: boolean;
      toolkitPresent: boolean;
      batteryCondition: 'Good' | 'Weak' | 'Needs Charge';
    }
  ): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Service Manager', 'Technician', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Save Workshop Reception Condition Checklist',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const ts = getNowTimestamp();
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              receptionChecklist: {
                ...checklist,
                recordedBy: currentUser.fullName,
                recordedAt: ts,
              },
            }
          : j
      ),
      auditLogs: appendAudit(
        prev,
        `Recorded Vehicle Reception Condition Checklist on ${jobCardId}`,
        'Workshop Reception',
        'Condition Logged'
      ),
    }));
    notify('success', `Reception condition checklist saved for ${jobCardId}.`);
    return { ok: true };
  };

  // 8. Supplementary Mid-Repair Additional Work Estimate & Customer Approval
  const addSupplementaryEstimate = (
    jobCardId: string,
    description: string,
    estimatedAmount: number
  ): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Technician', 'Service Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Raise Supplementary Repair Estimate',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    if (!jc) return { ok: false, error: 'Job card not found.' };
    const estId = `SUP-EST-${String((jc.supplementaryEstimates?.length || 0) + 1).padStart(2, '0')}`;
    const today = getTodayIsoDate();

    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              supplementaryEstimates: [
                ...(j.supplementaryEstimates || []),
                {
                  id: estId,
                  date: today,
                  description: description.trim(),
                  estimatedAmount: Math.round(estimatedAmount),
                  status: 'Pending Customer Approval',
                  requestedBy: currentUser.fullName,
                },
              ],
            }
          : j
      ),
      workflowMovements: [
        createChainedMovement({
          state: prev,
          stream: 'Service Workshop',
          stageLabel: 'Stage 5 Exception — Supplementary Estimate Sent for Customer Approval',
          eventCode: 'ADDITIONAL_WORK_REQUESTED',
          docType: `Supplementary Estimate ${estId}`,
          refDocId: `${jobCardId}/${estId}`,
          jobCardId,
          vin: jc.vin,
          fromUser: currentUser,
          toRole: 'Service Advisor',
          physicalCustody: `Additional work discovered during repair on ${jc.registrationNo}`,
          gateRequirement: 'Customer explicit approval required before performing extra chargeable repair',
          accountingOrStockImpact: 'None until approved and added to Job Card bill',
          notes: `${description.trim()} — Est. ₹${Math.round(estimatedAmount).toLocaleString('en-IN')}`,
          slaTargetMinutes: 45,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Raised Supplementary Estimate ${estId} on ${jobCardId} (₹${estimatedAmount}): ${description.trim()}`,
        'Workshop Estimate Control',
        'Awaiting Customer Consent'
      ),
    }));
    notify('info', `Supplementary estimate ${estId} created on ${jobCardId}. Awaiting customer approval.`);
    return { ok: true };
  };

  const decideSupplementaryEstimate = (
    jobCardId: string,
    estimateId: string,
    decision: 'Approved' | 'Rejected'
  ) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Service Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Record Customer Supplementary Estimate Decision',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const ts = getNowTimestamp();
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              supplementaryEstimates: (j.supplementaryEstimates || []).map((se) =>
                se.id === estimateId ? { ...se, status: decision, decidedAt: ts } : se
              ),
            }
          : j
      ),
      auditLogs: appendAudit(
        prev,
        `Customer ${decision} supplementary estimate ${estimateId} on ${jobCardId}`,
        'Workshop Estimate Control',
        decision
      ),
    }));
    notify('success', `Supplementary estimate ${estimateId} marked ${decision}.`);
  };

  // 9. Actual Technician Time vs. TVS Standard Flat-Rate Labour Time
  const recordLabourActualHours = (
    jobCardId: string,
    labourLineId: string,
    actualHours: number,
    standardHours: number
  ) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Technician', 'Service Advisor', 'Service Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Record Actual vs Standard Labour Hours',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              labourLines: j.labourLines.map((l) =>
                l.id === labourLineId
                  ? { ...l, actualHours: Number(actualHours), standardHours: Number(standardHours) }
                  : l
              ),
            }
          : j
      ),
    }));
    notify('success', `Recorded Actual (${actualHours}h) vs TVS Flat-Rate Standard (${standardHours}h) on ${jobCardId}.`);
  };

  // 10. Post-Service Feedback, Repeat-Repair Linkage & Next Service Reminder
  const recordServiceFeedback = (
    jobCardId: string,
    input: {
      rating: 1 | 2 | 3 | 4 | 5;
      comments: string;
      isRepeatComplaint: boolean;
      linkedPrevJobCardId?: string;
      nextServiceDueDate: string;
    }
  ) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Service Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Record Post-Service Customer Feedback',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const today = getTodayIsoDate();
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    setState((prev) => ({
      ...prev,
      jobCards: prev.jobCards.map((j) =>
        j.id === jobCardId
          ? {
              ...j,
              customerFeedback: {
                rating: input.rating,
                comments: input.comments.trim(),
                isRepeatComplaint: input.isRepeatComplaint,
                linkedPrevJobCardId: input.linkedPrevJobCardId?.trim() || undefined,
                recordedDate: today,
                nextServiceDueDate: input.nextServiceDueDate,
              },
            }
          : j
      ),
      vehicles: jc
        ? prev.vehicles.map((v) =>
            v.vin === jc.vin ? { ...v, nextServiceDueDate: input.nextServiceDueDate } : v
          )
        : prev.vehicles,
      auditLogs: appendAudit(
        prev,
        `Logged Post-Service Feedback on ${jobCardId} (${input.rating}/5${input.isRepeatComplaint ? ' · REPEAT REPAIR FLAGGED' : ''})`,
        'CRM & Service Retention',
        input.isRepeatComplaint ? 'Escalated Repeat Repair' : 'Feedback Saved'
      ),
    }));
    notify(
      input.isRepeatComplaint ? 'info' : 'success',
      `Post-service feedback saved for ${jobCardId}${input.isRepeatComplaint ? ' (Repeat complaint flagged for Service Manager).' : '.'}`
    );
  };

  // 11. Evidence & Document Attachments (Compressed Photos / PDFs)
  const addDocumentAttachment = (input: {
    refDocId: string;
    category: DocumentAttachment['category'];
    fileName: string;
    mimeType: string;
    sizeKb: number;
    previewDataUrl?: string;
    notes?: string;
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      actionLabel: 'Attach Document / Photo Evidence',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const id = `ATT-2026-${String(state.documentAttachments.length + 10).padStart(4, '0')}`;
    const att: DocumentAttachment = {
      id,
      date: getTodayIsoDate(),
      refDocId: input.refDocId.trim(),
      category: input.category,
      fileName: input.fileName.slice(0, 120),
      mimeType: input.mimeType,
      sizeKb: Math.max(1, Math.round(input.sizeKb)),
      // Cap inline preview length so Firestore slice documents stay well under 1MB
      previewDataUrl:
        input.previewDataUrl && input.previewDataUrl.length <= 48000
          ? input.previewDataUrl
          : undefined,
      uploadedBy: currentUser.fullName,
      notes: input.notes?.trim() || undefined,
    };

    setState((prev) => ({
      ...prev,
      documentAttachments: [att, ...prev.documentAttachments].slice(0, 60),
      auditLogs: appendAudit(
        prev,
        `Attached ${att.category} (${att.fileName}) to ${att.refDocId}`,
        'Document Evidence',
        'Attached'
      ),
    }));
    notify('success', `Evidence ${att.fileName} attached to ${att.refDocId}.`);
    return { ok: true };
  };

  const removeDocumentAttachment = (attachmentId: string) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Dealer Owner', 'General Manager', 'Sales Manager', 'Service Manager', 'Accounts Manager'],
      actionLabel: 'Remove Evidence Attachment',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    setState((prev) => ({
      ...prev,
      documentAttachments: prev.documentAttachments.filter((a) => a.id !== attachmentId),
    }));
  };

  // 12. Real Multi-User Email-to-Staff Binding & Production Role Lock
  const bindUserGoogleEmail = (userId: string, googleEmail: string): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Dealer Owner', 'General Manager', 'Super Administrator'],
      actionLabel: 'Bind Employee Profile to Google Email',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const clean = googleEmail.trim().toLowerCase();
    if (!clean.includes('@')) return { ok: false, error: 'Enter a valid email address.' };

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, email: clean } : u)),
      auditLogs: appendAudit(
        prev,
        `Bound staff login ${userId} to Google account ${clean}`,
        'Identity & RBAC',
        'Bound'
      ),
    }));
    notify('success', `Staff profile ${userId} bound to ${clean}.`);
    return { ok: true };
  };

  const toggleProductionRoleLock = () => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Dealer Owner', 'Super Administrator'],
      actionLabel: 'Toggle Production Role Lock',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }
    const nextVal = !state.productionRoleLock;
    setState((prev) => ({
      ...prev,
      productionRoleLock: nextVal,
      auditLogs: appendAudit(
        prev,
        `${nextVal ? 'Enabled' : 'Disabled'} Production Role Lock (binds signed-in Google email to assigned staff role)`,
        'Identity & RBAC',
        nextVal ? 'Locked' : 'Demo Switcher Active'
      ),
    }));
    notify(
      'info',
      nextVal
        ? 'Production Role Lock enabled: signed-in Google users are locked to their bound staff role.'
        : 'Demo Role Switcher re-enabled for multi-role evaluation.'
    );
  };

  return {
    createShowroomQuotation,
    createAccessoryInvoice,
    collectUnifiedPayment,
    requestCreditRelease,
    updateSaleSubStages,
    recordTransportDamageReport,
    updateTransportDamageStatus,
    saveWorkshopReceptionChecklist,
    addSupplementaryEstimate,
    decideSupplementaryEstimate,
    recordLabourActualHours,
    recordServiceFeedback,
    addDocumentAttachment,
    removeDocumentAttachment,
    bindUserGoogleEmail,
    toggleProductionRoleLock,
  };
}
