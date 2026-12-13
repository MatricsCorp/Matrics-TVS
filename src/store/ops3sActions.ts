import type React from 'react';
import {
  ErpState,
  GstCreditNote,
  JournalVoucher,
  PdiChecklist,
  ServiceGatePass,
  StockAuditEntry,
  TestDriveRecord,
  UserRecord,
  UserRole,
} from '../types/erp';
import {
  createChainedMovement,
  evaluateStoreGuard,
  getNowTimestamp,
  getTodayIsoDate,
} from '../utils/erpHelpers';

export interface Ops3sDeps {
  state: ErpState;
  setState: React.Dispatch<React.SetStateAction<ErpState>>;
  currentUser: UserRecord;
  notify: (level: 'blocked' | 'info' | 'success', message: string) => void;
  appendAudit: (
    prev: ErpState,
    action: string,
    module: string,
    outcome: string
  ) => ErpState['auditLogs'];
}

export function createOps3sActions(deps: Ops3sDeps) {
  const { state, setState, currentUser, notify, appendAudit } = deps;

  // 1A. Start Showroom Test Drive & Key Handover
  const startTestDrive = (input: {
    customerName: string;
    mobile: string;
    drivingLicenceNo: string;
    licenceVerified: boolean;
    indemnitySigned: boolean;
    vin: string;
    odometerOutKm: number;
    notes?: string;
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Executive', 'Sales Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Issue Demo Vehicle Key for Test Drive',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    if (!input.licenceVerified || !input.indemnitySigned || !input.drivingLicenceNo.trim()) {
      const err = 'Hard Gate: Driving Licence verification and signed Test-Drive Indemnity are mandatory before key handover.';
      notify('blocked', err);
      return { ok: false, error: err };
    }
    const veh = state.vehicles.find((v) => v.vin === input.vin);
    const activeConflict = state.testDrives.find(
      (td) => td.vin === input.vin && td.status === 'Out on Test Drive'
    );
    if (activeConflict) {
      const err = `Demo vehicle ${input.vin} is already out on test drive (${activeConflict.id} with ${activeConflict.customerName}). Verify key return first.`;
      notify('blocked', err);
      return { ok: false, error: err };
    }

    const today = getTodayIsoDate();
    const nowTs = getNowTimestamp();
    const tdId = `TD-2026-${String(state.testDrives.length + 43).padStart(4, '0')}`;
    const newRecord: TestDriveRecord = {
      id: tdId,
      date: today,
      customerName: input.customerName.trim(),
      mobile: input.mobile.trim(),
      drivingLicenceNo: input.drivingLicenceNo.trim().toUpperCase(),
      licenceVerified: true,
      indemnitySigned: true,
      vin: input.vin,
      model: veh ? `${veh.model} (${veh.status})` : input.vin,
      salesperson: currentUser.fullName,
      keyIssuedBy: currentUser.fullName,
      keyOutTime: nowTs,
      odometerOutKm: input.odometerOutKm,
      status: 'Out on Test Drive',
      notes: input.notes?.trim() || 'DL & indemnity verified at showroom reception.',
    };

    setState((prev) => ({
      ...prev,
      testDrives: [newRecord, ...prev.testDrives],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 2 — Test Drive & Key Custody',
          eventCode: 'TEST_DRIVE_KEY_ISSUED',
          docType: `Test Drive Form ${tdId}`,
          refDocId: tdId,
          vin: input.vin,
          toRole: 'Sales Manager',
          toPerson: input.customerName.trim(),
          physicalCustody: `Demo Bike Key (${input.vin}) · Odo Out ${input.odometerOutKm} km`,
          gateRequirement: `DL ${newRecord.drivingLicenceNo} Verified + Signed Indemnity`,
          accountingOrStockImpact: 'Non-financial custody log (Demo fleet asset control)',
          slaTargetMinutes: 45,
          notes: `Demo vehicle handed out to ${input.customerName} (${input.mobile}).`,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Issued Test Drive Key ${tdId} for VIN ${input.vin} to ${input.customerName} (DL ${newRecord.drivingLicenceNo})`,
        'Showroom Test Drive',
        'Key Handed Out'
      ),
    }));
    notify('success', `Test Drive ${tdId} logged and demo key custody dispatched.`);
    return { ok: true };
  };

  // 1B. Return Test Drive & Verify Key + Odometer In
  const returnTestDrive = (
    testDriveId: string,
    odometerInKm: number,
    notes?: string
  ): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Sales Executive', 'Sales Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Verify Test-Drive Key Return',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const td = state.testDrives.find((t) => t.id === testDriveId);
    if (!td || td.status !== 'Out on Test Drive') {
      return { ok: false, error: 'Active test drive record not found.' };
    }
    if (odometerInKm < td.odometerOutKm) {
      const err = `Odometer In (${odometerInKm} km) cannot be less than Odometer Out (${td.odometerOutKm} km).`;
      notify('blocked', err);
      return { ok: false, error: err };
    }
    const nowTs = getNowTimestamp();
    const kmDriven = odometerInKm - td.odometerOutKm;

    setState((prev) => ({
      ...prev,
      testDrives: prev.testDrives.map((t) =>
        t.id === testDriveId
          ? {
              ...t,
              status: 'Returned & Key Verified',
              keyInTime: nowTs,
              odometerInKm,
              notes: notes?.trim() || `${t.notes || ''} · Returned after ${kmDriven} km.`,
            }
          : t
      ),
      vehicles: prev.vehicles.map((v) =>
        v.vin === td.vin ? { ...v, odometerKm: Math.max(v.odometerKm, odometerInKm) } : v
      ),
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 2 — Test Drive Key Returned',
          eventCode: 'TEST_DRIVE_COMPLETED',
          docType: `Test Drive Closure ${td.id}`,
          refDocId: td.id,
          vin: td.vin,
          toRole: 'Sales Manager',
          physicalCustody: `Demo Bike & Ignition Key Returned to Showroom Board (${kmDriven} km driven)`,
          gateRequirement: `Odometer Verified: ${td.odometerOutKm} → ${odometerInKm} km`,
          accountingOrStockImpact: 'Demo asset odometer updated',
          status: 'Completed & Handed Over',
          notes: `Key verified back by ${currentUser.fullName}.`,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Verified Test Drive ${td.id} return for ${td.vin} (${kmDriven} km driven)`,
        'Showroom Test Drive',
        'Key Returned'
      ),
    }));
    notify('success', `Test Drive ${td.id} closed; demo key returned (${kmDriven} km).`);
    return { ok: true };
  };

  // 2. VIN-Level Pre-Delivery Inspection (PDI) Checklist & Supervisor Sign-Off
  const savePdiChecklist = (input: {
    vin: string;
    batteryVoltageOk: boolean;
    paintAndBodyOk: boolean;
    lightsAndHornOk: boolean;
    brakesAndTyresOk: boolean;
    fluidsAndChainOk: boolean;
    accessoriesFittedOk: boolean;
    defectsFound: string;
    decision: 'Cleared' | 'Defect Hold' | 'Pending';
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Technician', 'Service Advisor', 'Service Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Sign Off VIN PDI Checklist',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const veh = state.vehicles.find((v) => v.vin === input.vin);
    if (!veh) return { ok: false, error: 'VIN not found in inventory.' };

    const allSixPassed =
      input.batteryVoltageOk &&
      input.paintAndBodyOk &&
      input.lightsAndHornOk &&
      input.brakesAndTyresOk &&
      input.fluidsAndChainOk &&
      input.accessoriesFittedOk;

    if (input.decision === 'Cleared' && !allSixPassed) {
      const err = 'Hard Gate: All 6 PDI inspection points must pass before marking VIN PDI as Cleared.';
      notify('blocked', err);
      return { ok: false, error: err };
    }
    if (
      input.decision === 'Cleared' &&
      currentUser.role !== 'Service Manager' &&
      currentUser.role !== 'General Manager' &&
      currentUser.role !== 'Dealer Owner'
    ) {
      const err = `PDI final clearance sign-off requires Service Manager, GM, or Dealer Owner (current role: ${currentUser.role}).`;
      notify('blocked', err);
      return { ok: false, error: err };
    }

    const today = getTodayIsoDate();
    const nowTs = getNowTimestamp();
    const existingPdi = state.pdiChecklists.find((p) => p.vin === input.vin);
    const pdiId = existingPdi?.id || `PDI-2026-${String(state.pdiChecklists.length + 304).padStart(4, '0')}`;

    const record: PdiChecklist = {
      id: pdiId,
      date: existingPdi?.date || today,
      vin: veh.vin,
      model: veh.model,
      colour: veh.colour,
      inspectedBy: existingPdi?.inspectedBy || currentUser.fullName,
      supervisorApprovedBy: input.decision === 'Cleared' ? currentUser.fullName : existingPdi?.supervisorApprovedBy,
      batteryVoltageOk: input.batteryVoltageOk,
      paintAndBodyOk: input.paintAndBodyOk,
      lightsAndHornOk: input.lightsAndHornOk,
      brakesAndTyresOk: input.brakesAndTyresOk,
      fluidsAndChainOk: input.fluidsAndChainOk,
      accessoriesFittedOk: input.accessoriesFittedOk,
      defectsFound: input.defectsFound.trim() || (input.decision === 'Cleared' ? 'All 6 points passed.' : 'Pending check'),
      status: input.decision,
      clearedAt: input.decision === 'Cleared' ? nowTs : undefined,
    };

    setState((prev) => ({
      ...prev,
      pdiChecklists: existingPdi
        ? prev.pdiChecklists.map((p) => (p.vin === input.vin ? record : p))
        : [record, ...prev.pdiChecklists],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Showroom Sales',
          stageLabel: 'Stage 6 — VIN Pre-Delivery Inspection (PDI)',
          eventCode: input.decision === 'Cleared' ? 'PDI_CLEARED' : 'PDI_DEFECT_HOLD',
          docType: `PDI Checklist ${pdiId}`,
          refDocId: pdiId,
          vin: veh.vin,
          toRole: input.decision === 'Cleared' ? 'Sales Manager' : 'Technician',
          physicalCustody: `${veh.model} (${veh.vin}) ${input.decision === 'Cleared' ? 'moved to Delivery Bay' : 'held in PDI Bay'}`,
          gateRequirement: input.decision === 'Cleared' ? '6/6 PDI Points Verified & Signed' : 'Defect Rectification Required',
          accountingOrStockImpact: 'Mandatory gate prior to Vehicle Delivery Gate Pass',
          slaTargetMinutes: 90,
          notes: record.defectsFound,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Updated VIN PDI ${pdiId} (${veh.vin}) → ${input.decision}`,
        'Pre-Delivery Inspection',
        input.decision
      ),
    }));
    notify('success', `PDI Checklist ${pdiId} for ${veh.vin} marked ${input.decision}.`);
    return { ok: true };
  };

  // 3. Separate Workshop Service Delivery Gate Pass (Security Release Gate)
  const issueServiceGatePass = (
    jobCardId: string,
    cashierReceiptRef: string
  ): { ok: boolean; error?: string; gatePassId?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Service Advisor', 'Service Manager', 'Cashier', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Issue Service Delivery Gate Pass',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const jc = state.jobCards.find((j) => j.id === jobCardId);
    if (!jc) return { ok: false, error: 'Job Card not found.' };
    if (!jc.customerInvoiceId && jc.primaryCategory !== 'Internal / Demo Repair') {
      const err = 'Hard Gate: Service Tax Invoice must be generated before issuing a Service Gate Pass.';
      notify('blocked', err);
      return { ok: false, error: err };
    }
    if (jc.customerInvoiceTotal > 0 && !jc.customerPaid && !jc.creditReleaseApprovedBy) {
      const err = `Hard Gate: Customer invoice ${jc.customerInvoiceId} (₹${jc.customerInvoiceTotal}) is unpaid. Collect Cashier receipt or obtain Authorised Credit Release first.`;
      notify('blocked', err);
      return { ok: false, error: err };
    }
    if (state.serviceGatePasses.some((gp) => gp.jobCardId === jobCardId)) {
      const err = 'Service Gate Pass has already been issued for this Job Card.';
      notify('blocked', err);
      return { ok: false, error: err };
    }

    const today = getTodayIsoDate();
    const nowTs = getNowTimestamp();
    const gpId = `GP-SRV-2026-${jc.id.slice(-4)}`;
    const customer = state.customers.find((c) => c.id === jc.customerId);
    const newGp: ServiceGatePass = {
      id: gpId,
      date: today,
      jobCardId: jc.id,
      serviceInvoiceId: jc.customerInvoiceId || 'INTERNAL-NO-INV',
      vin: jc.vin,
      registrationNo: jc.registrationNo,
      customerId: jc.customerId,
      model: jc.model,
      fqiCleared: true,
      invoiceGenerated: Boolean(jc.customerInvoiceId),
      paymentOrWarrantyCleared: jc.customerPaid || jc.customerInvoiceTotal === 0,
      releasedByName: currentUser.fullName,
      releasedByRole: currentUser.role,
      cashierReceiptRef: cashierReceiptRef.trim() || `RCPT-${jc.id}`,
      keysReturned: true,
      customerAcknowledged: true,
      handoverTime: nowTs,
    };

    setState((prev) => ({
      ...prev,
      serviceGatePasses: [newGp, ...prev.serviceGatePasses],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Service Workshop',
          stageLabel: 'Stage 9 — Service Delivery Gate Pass',
          eventCode: 'SERVICE_GATE_PASS_ISSUED',
          docType: `Service Gate Pass ${gpId}`,
          refDocId: gpId,
          vin: jc.vin,
          jobCardId: jc.id,
          toRole: 'Service Manager',
          toPerson: customer?.name || 'Customer',
          physicalCustody: `${jc.model} (${jc.registrationNo}) + Bike Key released at Security Gate`,
          gateRequirement: `3-Gate Verified: FQI Passed + Invoice ${newGp.serviceInvoiceId} + Receipt ${newGp.cashierReceiptRef}`,
          accountingOrStockImpact: 'Service physical exit authorized; zero unpaid leakage',
          status: 'Completed & Handed Over',
          notes: `Serviced vehicle released to ${customer?.name || 'Customer'} by ${currentUser.fullName}.`,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Issued Service Delivery Gate Pass ${gpId} for ${jc.id} (${jc.registrationNo})`,
        'Workshop Gate Control',
        'Gate Pass Released'
      ),
    }));
    notify('success', `Service Gate Pass ${gpId} issued for ${jc.id}.`);
    return { ok: true, gatePassId: gpId };
  };

  // 4. GST Credit Note & Controlled Invoice Reversal (Balanced Accounting Journal)
  const issueGstCreditNote = (input: {
    sourceType: GstCreditNote['sourceType'];
    originalInvoiceId: string;
    customerName: string;
    taxableReversal: number;
    gstRate: number;
    reason: string;
    refundMode: 'Cash' | 'Bank Transfer';
  }): { ok: boolean; error?: string; creditNoteId?: string } => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Accounts Manager', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: true,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Issue GST Credit Note & Reversal',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    if (input.taxableReversal <= 0 || !input.originalInvoiceId.trim() || !input.reason.trim()) {
      const err = 'Provide valid Original Invoice ID, positive taxable reversal amount, and mandatory GST reversal reason.';
      notify('blocked', err);
      return { ok: false, error: err };
    }

    const gstReversal = Math.round((input.taxableReversal * input.gstRate) / 100);
    const totalCredit = input.taxableReversal + gstReversal;
    const cnId = `CN-GST-2026-${String(state.creditNotes.length + 101).padStart(4, '0')}`;
    const jvId = `JV-CN-${String(state.journals.length + 101).padStart(4, '0')}`;

    const revenueAcct =
      input.sourceType === 'Vehicle Sale'
        ? '3001'
        : input.sourceType === 'Service Invoice'
        ? '3101'
        : '3202';
    const refundAcct = input.refundMode === 'Cash' ? '1001' : '1002';

    const newCn: GstCreditNote = {
      id: cnId,
      date: today,
      sourceType: input.sourceType,
      originalInvoiceId: input.originalInvoiceId.trim(),
      customerName: input.customerName.trim(),
      reason: input.reason.trim(),
      taxableReversal: input.taxableReversal,
      gstReversal,
      totalCredit,
      issuedBy: currentUser.fullName,
      approvedBy: currentUser.fullName,
      journalVoucherId: jvId,
      status: 'Posted',
    };

    const jv: JournalVoucher = {
      id: jvId,
      date: today,
      voucherType: 'Credit Note',
      narration: `GST Credit Note ${cnId} against ${input.originalInvoiceId} (${input.sourceType}) — ${input.reason}`,
      department: 'Accounts',
      sourceDocType: 'GST Credit Note',
      sourceDocId: cnId,
      lines: [
        { accountCode: revenueAcct, debit: input.taxableReversal, credit: 0, memo: `Revenue reversal ${input.originalInvoiceId}` },
        ...(gstReversal > 0
          ? [{ accountCode: '2202', debit: gstReversal, credit: 0, memo: `Output GST reversal (${input.gstRate}%)` }]
          : []),
        { accountCode: refundAcct, debit: 0, credit: totalCredit, memo: `Customer refund (${input.refundMode})` },
      ],
    };

    setState((prev) => ({
      ...prev,
      creditNotes: [newCn, ...prev.creditNotes],
      payments: [
        {
          id: `PAY-CN-${String(prev.payments.length + 1).padStart(3, '0')}`,
          date: today,
          department: 'Accounts',
          partyName: input.customerName.trim(),
          sourceDocId: cnId,
          amount: totalCredit,
          mode: input.refundMode,
          reference: `Refund against ${input.originalInvoiceId}`,
          direction: 'Outflow',
        },
        ...prev.payments,
      ],
      journals: [jv, ...prev.journals],
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Accounts & Cash',
          stageLabel: 'GST Credit Note & Tax Reversal',
          eventCode: 'GST_CREDIT_NOTE_POSTED',
          docType: `GST Credit Note ${cnId}`,
          refDocId: cnId,
          toRole: 'Internal Auditor',
          physicalCustody: `Credit Note ${cnId} linked to ${input.originalInvoiceId}`,
          gateRequirement: `Authorized by ${currentUser.role} · Period Open`,
          accountingOrStockImpact: `Dr Revenue ₹${input.taxableReversal} + Dr Output GST ₹${gstReversal} / Cr ${input.refundMode} ₹${totalCredit}`,
          slaTargetMinutes: 240,
          notes: input.reason.trim(),
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Posted GST Credit Note ${cnId} (₹${totalCredit}) reversing ${input.originalInvoiceId}`,
        'Bookkeeping & GST',
        'Credit Note Posted'
      ),
    }));
    notify('success', `GST Credit Note ${cnId} (₹${totalCredit.toLocaleString('en-IN')}) posted with balanced GL reversal.`);
    return { ok: true, creditNoteId: cnId };
  };

  // 5A. Record Physical Stock Take / Bin Cycle Count
  const recordPhysicalStockAudit = (input: {
    partNumber: string;
    physicalQty: number;
    remarks: string;
  }): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Storekeeper', 'Parts Manager', 'General Manager', 'Dealer Owner'],
      actionLabel: 'Record Physical Stock Count',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const part = state.spareParts.find((p) => p.partNumber === input.partNumber);
    if (!part) return { ok: false, error: 'Spare part not found.' };
    if (input.physicalQty < 0) return { ok: false, error: 'Physical count cannot be negative.' };

    const today = getTodayIsoDate();
    const varianceQty = input.physicalQty - part.currentQty;
    const varianceValue = Math.round(varianceQty * part.avgUnitCost);
    const auditId = `AUD-STK-2026-${String(state.stockAudits.length + 2).padStart(3, '0')}`;
    const aprId = varianceQty !== 0 ? `APR-STK-${String(state.approvals.length + 101)}` : undefined;

    const entry: StockAuditEntry = {
      id: auditId,
      date: today,
      partNumber: part.partNumber,
      partName: part.name,
      binLocation: part.binLocation,
      systemQty: part.currentQty,
      physicalQty: input.physicalQty,
      varianceQty,
      unitCost: part.avgUnitCost,
      varianceValue,
      countedBy: currentUser.fullName,
      status: varianceQty === 0 ? 'Approved & Adjusted' : 'Pending Approval',
      approvalRequestId: aprId,
      approvedBy: varianceQty === 0 ? currentUser.fullName : undefined,
      remarks: input.remarks.trim() || (varianceQty === 0 ? 'Bin count matches system ledger.' : 'Variance escalated for Parts Manager sign-off.'),
    };

    setState((prev) => ({
      ...prev,
      stockAudits: [entry, ...prev.stockAudits],
      approvals:
        varianceQty !== 0 && aprId
          ? [
              {
                id: aprId,
                date: today,
                type: 'Stock Write-Off',
                refDocId: auditId,
                description: `Physical Bin Variance on ${part.partNumber} (${part.binLocation}): System ${part.currentQty} vs Physical ${input.physicalQty} (${varianceQty > 0 ? '+' : ''}${varianceQty} qty, ₹${Math.abs(varianceValue)})`,
                amount: Math.abs(varianceValue),
                makerUserId: currentUser.id,
                makerName: currentUser.fullName,
                makerRole: currentUser.role,
                requiredApproverRoles: ['Parts Manager', 'General Manager', 'Dealer Owner'],
                status: 'Pending Approval',
              },
              ...prev.approvals,
            ]
          : prev.approvals,
      workflowMovements: [
        createChainedMovement({
          state: prev,
          fromUser: currentUser,
          stream: 'Spare Parts',
          stageLabel: 'Physical Cycle Count & Bin Audit',
          eventCode: varianceQty === 0 ? 'STOCK_COUNT_MATCHED' : 'STOCK_VARIANCE_RAISED',
          docType: `Stock Audit ${auditId}`,
          refDocId: auditId,
          toRole: 'Parts Manager',
          physicalCustody: `Bin ${part.binLocation} · ${part.partNumber} (${part.currentQty} → ${input.physicalQty})`,
          gateRequirement: varianceQty === 0 ? 'Zero Variance Verified' : 'Maker-Checker Variance Approval Required',
          accountingOrStockImpact:
            varianceQty === 0
              ? 'No ledger adjustment needed'
              : `Pending variance ₹${Math.abs(varianceValue)} until Parts Manager approval`,
          slaTargetMinutes: 180,
          status: varianceQty === 0 ? 'Completed & Handed Over' : 'Awaiting Acknowledgement',
          notes: entry.remarks,
        }),
        ...prev.workflowMovements,
      ],
      auditLogs: appendAudit(
        prev,
        `Recorded Bin Audit ${auditId} for ${part.partNumber}: System ${part.currentQty} vs Physical ${input.physicalQty}`,
        'Spare Parts Audit',
        varianceQty === 0 ? 'Matched' : 'Variance Escalated'
      ),
    }));
    notify(
      varianceQty === 0 ? 'success' : 'info',
      varianceQty === 0
        ? `Bin count ${auditId} matched system stock (${input.physicalQty} units).`
        : `Bin variance (${varianceQty} units) logged in ${auditId} and routed to Parts Manager for approval.`
    );
    return { ok: true };
  };

  // 5B. Approve or Reject Physical Stock Variance -> Updates Inventory + Balanced Adjustment Journal
  const decideStockAuditVariance = (
    auditId: string,
    approve: boolean
  ): { ok: boolean; error?: string } => {
    const today = getTodayIsoDate();
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: ['Parts Manager', 'General Manager', 'Dealer Owner'],
      requiresFinancialWrite: approve,
      postingDate: today,
      closedPeriods: state.closedPeriods,
      actionLabel: 'Approve Stock Count Variance',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const entry = state.stockAudits.find((a) => a.id === auditId);
    if (!entry || entry.status !== 'Pending Approval') {
      return { ok: false, error: 'Pending stock audit entry not found.' };
    }
    if (entry.countedBy === currentUser.fullName && currentUser.role !== 'Dealer Owner') {
      const err = 'Maker-Checker Violation: Counter cannot approve their own stock variance.';
      notify('blocked', err);
      return { ok: false, error: err };
    }

    if (!approve) {
      setState((prev) => ({
        ...prev,
        stockAudits: prev.stockAudits.map((a) =>
          a.id === auditId ? { ...a, status: 'Rejected', approvedBy: currentUser.fullName } : a
        ),
        approvals: prev.approvals.map((ap) =>
          ap.refDocId === auditId
            ? { ...ap, status: 'Rejected', checkerName: currentUser.fullName, decisionDate: today }
            : ap
        ),
        auditLogs: appendAudit(prev, `Rejected stock audit variance ${auditId}`, 'Spare Parts Audit', 'Rejected'),
      }));
      notify('info', `Stock audit variance ${auditId} rejected; recount required.`);
      return { ok: true };
    }

    const absVal = Math.abs(entry.varianceValue);
    const isShortage = entry.varianceQty < 0;
    const jvId = `JV-STK-${String(state.journals.length + 101).padStart(4, '0')}`;

    const adjustmentJournal: JournalVoucher = {
      id: jvId,
      date: today,
      voucherType: 'Journal Voucher',
      narration: `Physical Stock Audit Adjustment ${auditId} (${entry.partNumber} · ${entry.varianceQty > 0 ? '+' : ''}${entry.varianceQty} units)`,
      department: 'Spares',
      sourceDocType: 'Stock Audit',
      sourceDocId: auditId,
      lines: isShortage
        ? [
            { accountCode: '1205', debit: absVal, credit: 0, memo: `Inventory shortage write-off (${entry.partNumber})` },
            { accountCode: '1202', debit: 0, credit: absVal, memo: `Reduce Spare Parts Inventory (${entry.varianceQty})` },
          ]
        : [
            { accountCode: '1202', debit: absVal, credit: 0, memo: `Surplus stock found on bin audit (${entry.partNumber})` },
            { accountCode: '3302', debit: 0, credit: absVal, memo: 'Inventory surplus recovery' },
          ],
    };

    setState((prev) => ({
      ...prev,
      spareParts: prev.spareParts.map((sp) =>
        sp.partNumber === entry.partNumber
          ? { ...sp, currentQty: entry.physicalQty, lastMovedDate: today }
          : sp
      ),
      stockAudits: prev.stockAudits.map((a) =>
        a.id === auditId
          ? { ...a, status: 'Approved & Adjusted', approvedBy: currentUser.fullName }
          : a
      ),
      approvals: prev.approvals.map((ap) =>
        ap.refDocId === auditId
          ? { ...ap, status: 'Approved', checkerName: currentUser.fullName, decisionDate: today }
          : ap
      ),
      stockMovements: [
        {
          id: `SM-AUD-${String(prev.stockMovements.length + 1).padStart(4, '0')}`,
          date: today,
          partNumber: entry.partNumber,
          partName: entry.partName,
          type: isShortage ? 'Damaged Write-off' : 'Workshop Return',
          qtyDelta: entry.varianceQty,
          unitCost: entry.unitCost,
          totalValue: absVal,
          refDocId: auditId,
        },
        ...prev.stockMovements,
      ],
      journals: absVal > 0 ? [adjustmentJournal, ...prev.journals] : prev.journals,
      auditLogs: appendAudit(
        prev,
        `Approved Stock Audit ${auditId}: adjusted ${entry.partNumber} by ${entry.varianceQty} units (₹${absVal})`,
        'Spare Parts Audit',
        'Stock & GL Adjusted'
      ),
    }));
    notify('success', `Stock Audit ${auditId} approved; bin quantity and GL adjusted.`);
    return { ok: true };
  };

  // 6. Escalate Overdue Movement Handoff to Department Manager / GM
  const escalateOverdueMovement = (movementId: string): { ok: boolean; error?: string } => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      actionLabel: 'Escalate Overdue Custody Handoff',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return { ok: false, error: guard.reason };
    }
    const mov = state.workflowMovements.find((m) => m.id === movementId);
    if (!mov || mov.status !== 'Awaiting Acknowledgement') {
      return { ok: false, error: 'Pending movement not found.' };
    }
    const targetEscRole: UserRole =
      mov.toRole === 'General Manager' || mov.toRole === 'Sales Manager' || mov.toRole === 'Service Manager'
        ? 'Dealer Owner'
        : 'General Manager';

    setState((prev) => ({
      ...prev,
      workflowMovements: prev.workflowMovements.map((m) =>
        m.id === movementId
          ? {
              ...m,
              escalatedTo: targetEscRole,
              notes: `${m.notes} [SLA Escalated to ${targetEscRole} by ${currentUser.fullName} at ${getNowTimestamp()}]`,
            }
          : m
      ),
      auditLogs: appendAudit(
        prev,
        `Escalated overdue custody handoff ${movementId} (${mov.docType}) to ${targetEscRole}`,
        'Movement Chain SLA',
        'Escalated'
      ),
    }));
    notify('info', `Handoff ${movementId} escalated to ${targetEscRole}.`);
    return { ok: true };
  };

  return {
    startTestDrive,
    returnTestDrive,
    savePdiChecklist,
    issueServiceGatePass,
    issueGstCreditNote,
    recordPhysicalStockAudit,
    decideStockAuditVariance,
    escalateOverdueMovement,
  };
}
