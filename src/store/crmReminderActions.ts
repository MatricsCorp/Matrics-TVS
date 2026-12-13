import type { Dispatch, SetStateAction } from 'react';
import {
  Customer,
  CustomerAppointment,
  ErpState,
  ServiceReminderDraft,
  ServiceTriggerPolicy,
  UserRecord,
  UserRole,
  VehicleAsset,
} from '../types/erp';
import {
  evaluateStoreGuard,
  getNowTimestamp,
  getTodayIsoDate,
} from '../utils/erpHelpers';

export const CRM_REMINDER_ALLOWED_ROLES: UserRole[] = [
  'Dealer Owner',
  'General Manager',
  'Sales Manager',
  'Sales Executive',
  'Service Manager',
  'Service Advisor',
];

export interface DueVehicleEvaluation {
  vehicle: VehicleAsset;
  customer: Customer;
  daysUntilDue: number | null;
  dueOdometerKm: number;
  kmRemaining: number;
  dateTriggered: boolean;
  kmTriggered: boolean;
  isDue: boolean;
  triggerReason: ServiceReminderDraft['triggerReason'] | null;
  triggerDetail: string;
  recommendedServiceType: string;
  appointmentServiceType: CustomerAppointment['serviceType'];
  freeServicesRemaining: number;
  activeAmcPlanName?: string;
  activeAmcRemaining?: number;
}

function parseIsoUtcMs(iso?: string): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function diffDaysIso(fromIso: string, toIso?: string): number | null {
  const fromMs = parseIsoUtcMs(fromIso);
  const toMs = parseIsoUtcMs(toIso);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / 86400000);
}

/**
 * Evaluates every delivered customer vehicle against the configured Date & Kilometer
 * service-due thresholds. Returns all delivered vehicles with computed urgency metrics.
 */
export function evaluateDeliveredVehicles(state: ErpState): DueVehicleEvaluation[] {
  const today = getTodayIsoDate();
  const policy = state.serviceTriggerPolicy;

  const evaluations: DueVehicleEvaluation[] = [];

  for (const vehicle of state.vehicles) {
    if (vehicle.status !== 'Delivered' || !vehicle.ownerCustomerId) continue;
    const customer = state.customers.find((c) => c.id === vehicle.ownerCustomerId);
    if (!customer) continue;

    const daysUntilDue = diffDaysIso(today, vehicle.nextServiceDueDate);
    const dueOdometerKm =
      vehicle.nextServiceDueKm ??
      (vehicle.lastServiceOdometerKm ?? 0) + Math.max(500, policy.kmIntervalDefault);
    const kmRemaining = dueOdometerKm - vehicle.odometerKm;

    const dateTriggered =
      daysUntilDue !== null && daysUntilDue <= policy.daysBeforeDueThreshold;
    const kmTriggered = kmRemaining <= policy.kmRemainingThreshold;
    const isDue = dateTriggered || kmTriggered;

    let triggerReason: ServiceReminderDraft['triggerReason'] | null = null;
    if (dateTriggered && kmTriggered) {
      triggerReason = 'Both Date & Km';
    } else if (dateTriggered) {
      triggerReason = 'Date Threshold';
    } else if (kmTriggered) {
      triggerReason = 'Kilometer Threshold';
    }

    const detailParts: string[] = [];
    if (dateTriggered && daysUntilDue !== null && vehicle.nextServiceDueDate) {
      if (daysUntilDue < 0) {
        detailParts.push(`Overdue by ${Math.abs(daysUntilDue)} day(s) (due ${vehicle.nextServiceDueDate})`);
      } else if (daysUntilDue === 0) {
        detailParts.push(`Service due today (${vehicle.nextServiceDueDate})`);
      } else {
        detailParts.push(`Due in ${daysUntilDue} day(s) (${vehicle.nextServiceDueDate})`);
      }
    }
    if (kmTriggered) {
      if (kmRemaining <= 0) {
        detailParts.push(
          `Exceeded ${dueOdometerKm.toLocaleString('en-IN')} km milestone by ${Math.abs(kmRemaining).toLocaleString('en-IN')} km`
        );
      } else {
        detailParts.push(
          `${kmRemaining.toLocaleString('en-IN')} km left to ${dueOdometerKm.toLocaleString('en-IN')} km service`
        );
      }
    }
    if (detailParts.length === 0) {
      const dateStr =
        daysUntilDue !== null ? `${daysUntilDue}d to due date` : 'No due date set';
      detailParts.push(
        `${kmRemaining.toLocaleString('en-IN')} km left · ${dateStr}`
      );
    }

    const freeServicesRemaining = Math.max(
      0,
      vehicle.freeServicesAllowed - vehicle.freeServicesUsed
    );
    const activeAmc = state.amcContracts.find(
      (a) =>
        a.vin === vehicle.vin &&
        a.endDate >= today &&
        a.servicesUsed < a.servicesIncluded
    );

    let recommendedServiceType = 'Paid Periodic Maintenance Service';
    let appointmentServiceType: CustomerAppointment['serviceType'] = 'Paid Service';

    if (freeServicesRemaining > 0) {
      const nextNum = vehicle.freeServicesUsed + 1;
      recommendedServiceType = `Free Periodic Service #${nextNum} of ${vehicle.freeServicesAllowed}`;
      appointmentServiceType = 'Free Periodic Service';
    } else if (activeAmc) {
      const amcLeft = activeAmc.servicesIncluded - activeAmc.servicesUsed;
      recommendedServiceType = `AMC Periodic Service (${activeAmc.planName} · ${amcLeft} left)`;
      appointmentServiceType = 'Paid Service';
    }

    evaluations.push({
      vehicle,
      customer,
      daysUntilDue,
      dueOdometerKm,
      kmRemaining,
      dateTriggered,
      kmTriggered,
      isDue,
      triggerReason,
      triggerDetail: detailParts.join(' · '),
      recommendedServiceType,
      appointmentServiceType,
      freeServicesRemaining,
      activeAmcPlanName: activeAmc?.planName,
      activeAmcRemaining: activeAmc
        ? activeAmc.servicesIncluded - activeAmc.servicesUsed
        : undefined,
    });
  }

  // Sort: due vehicles first (Both > Overdue > fewest km/days), then non-due by nearest milestone
  return evaluations.sort((a, b) => {
    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
    const scoreA = Math.min(
      a.daysUntilDue ?? 999,
      Math.round(a.kmRemaining / 25)
    );
    const scoreB = Math.min(
      b.daysUntilDue ?? 999,
      Math.round(b.kmRemaining / 25)
    );
    return scoreA - scoreB;
  });
}

/**
 * Generates personalized Email (Subject + Body) and SMS draft copy for a due vehicle.
 */
export function buildServiceReminderDraft(
  state: ErpState,
  ev: DueVehicleEvaluation,
  generatedBy: string,
  draftSeq: number
): ServiceReminderDraft {
  const { vehicle, customer, dueOdometerKm, recommendedServiceType } = ev;
  const regOrVin = vehicle.registrationNo || vehicle.vin;
  const bookingPhone = state.serviceTriggerPolicy.dealershipBookingPhone || '+91 771-409-2211';

  const benefitLine =
    ev.freeServicesRemaining > 0
      ? `Your vehicle is eligible for ${recommendedServiceType} (Zero labour charges; only consumables/oil applicable).`
      : ev.activeAmcPlanName
      ? `Your active ${ev.activeAmcPlanName} covers this periodic visit (${ev.activeAmcRemaining} coupon(s) remaining).`
      : `Timely periodic maintenance with genuine TVS spares keeps your warranty valid until ${vehicle.warrantyExpiryDate || 'expiry'} and ensures peak mileage.`;

  const emailSubject = `Service Due Reminder: ${vehicle.model} (${regOrVin}) — ${recommendedServiceType}`;

  const emailBody = [
    `Dear ${customer.name},`,
    '',
    `This is a friendly service reminder from ${state.dealershipName} (${state.branchCity}) for your ${vehicle.model} ${vehicle.variant} (${regOrVin}).`,
    '',
    `Service Milestone Summary:`,
    `• Recommended Service: ${recommendedServiceType}`,
    `• Trigger Alert: ${ev.triggerDetail}`,
    `• Recorded Odometer: ${vehicle.odometerKm.toLocaleString('en-IN')} km (Next Milestone: ${dueOdometerKm.toLocaleString('en-IN')} km)`,
    `• Scheduled Due Date: ${vehicle.nextServiceDueDate || 'As per km milestone'}`,
    `• VIN / Chassis No.: ${vehicle.vin}`,
    '',
    benefitLine,
    '',
    `To book a priority workshop bay slot (09:30 AM – 06:00 PM), reply to this email or call our Service Desk at ${bookingPhone}.`,
    '',
    `Warm regards,`,
    `Customer Care & Service Desk`,
    `${state.dealershipName} — Authorised TVS 3S Dealership, ${state.branchCity}`,
  ].join('\n');

  const shortBenefit =
    ev.freeServicesRemaining > 0
      ? `Free Service #${vehicle.freeServicesUsed + 1} eligible.`
      : ev.activeAmcPlanName
      ? `Covered under active AMC.`
      : `Genuine TVS periodic checkup.`;

  const smsBody = `Dear ${customer.name}, your TVS ${vehicle.model} (${regOrVin}) is due for service (${ev.triggerDetail}). ${shortBenefit} Call ${bookingPhone} to book your bay at ${state.dealershipName}.`;

  return {
    id: `SRM-2026-${String(draftSeq).padStart(4, '0')}`,
    createdAt: getNowTimestamp(),
    vin: vehicle.vin,
    registrationNo: regOrVin,
    model: `${vehicle.model} ${vehicle.variant}`,
    customerId: customer.id,
    customerName: customer.name,
    customerEmail: customer.email,
    customerMobile: customer.mobile,
    triggerReason: ev.triggerReason || 'Kilometer Threshold',
    triggerDetail: ev.triggerDetail,
    serviceType: recommendedServiceType,
    dueDate: vehicle.nextServiceDueDate,
    currentOdometerKm: vehicle.odometerKm,
    dueOdometerKm,
    channel: state.serviceTriggerPolicy.defaultChannel,
    emailSubject,
    emailBody,
    smsBody,
    status: 'Draft Ready',
    generatedBy,
  };
}

/**
 * Returns newly triggered drafts for any due vehicles that do not already have a matching draft
 * for the current milestone (VIN + dueOdometerKm + dueDate).
 */
export function buildMissingReminderDrafts(
  state: ErpState,
  generatedBy: string,
  options?: { includeDismissed?: boolean }
): ServiceReminderDraft[] {
  const dueEvaluations = evaluateDeliveredVehicles(state).filter((e) => e.isDue);
  const created: ServiceReminderDraft[] = [];
  let seq = state.serviceReminderDrafts.length + 101;

  for (const ev of dueEvaluations) {
    const alreadyExists = state.serviceReminderDrafts.some((d) => {
      const sameMilestone =
        d.vin === ev.vehicle.vin &&
        d.dueOdometerKm === ev.dueOdometerKm &&
        (d.dueDate || '') === (ev.vehicle.nextServiceDueDate || '');
      if (!sameMilestone) return false;
      if (options?.includeDismissed) {
        return d.status !== 'Dismissed';
      }
      return true;
    });

    if (!alreadyExists) {
      created.push(buildServiceReminderDraft(state, ev, generatedBy, seq));
      seq += 1;
    }
  }

  return created;
}

interface CrmReminderActionDeps {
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

export function createCrmReminderActions({
  state,
  setState,
  currentUser,
  notify,
  appendAudit,
}: CrmReminderActionDeps) {
  const runServiceReminderScan = (options?: { includeDismissed?: boolean }) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: CRM_REMINDER_ALLOWED_ROLES,
      actionLabel: 'Run CRM Service-Due Trigger Scan',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return 0;
    }

    const newDrafts = buildMissingReminderDrafts(
      state,
      `Manual Scan (${currentUser.fullName})`,
      options
    );

    if (newDrafts.length === 0) {
      notify(
        'info',
        'Trigger scan complete: all due vehicles already have active Email/SMS reminder drafts.'
      );
      return 0;
    }

    setState((prev) => ({
      ...prev,
      serviceReminderDrafts: [...newDrafts, ...prev.serviceReminderDrafts],
      auditLogs: appendAudit(
        prev,
        `CRM service-due scan generated ${newDrafts.length} draft Email/SMS notification(s)`,
        'CRM Automation',
        'Drafts Generated'
      ),
    }));

    notify(
      'success',
      `Generated ${newDrafts.length} personalized Email & SMS service reminder draft(s).`
    );
    return newDrafts.length;
  };

  const updateServiceTriggerPolicy = (patch: Partial<ServiceTriggerPolicy>) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: [
        'Dealer Owner',
        'General Manager',
        'Service Manager',
        'Sales Manager',
      ],
      actionLabel: 'Update CRM Service Trigger Thresholds',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }

    setState((prev) => {
      const nextPolicy: ServiceTriggerPolicy = {
        ...prev.serviceTriggerPolicy,
        ...patch,
        daysBeforeDueThreshold: Math.max(
          0,
          Math.min(180, Math.round(patch.daysBeforeDueThreshold ?? prev.serviceTriggerPolicy.daysBeforeDueThreshold))
        ),
        kmRemainingThreshold: Math.max(
          0,
          Math.min(5000, Math.round(patch.kmRemainingThreshold ?? prev.serviceTriggerPolicy.kmRemainingThreshold))
        ),
        kmIntervalDefault: Math.max(
          500,
          Math.min(15000, Math.round(patch.kmIntervalDefault ?? prev.serviceTriggerPolicy.kmIntervalDefault))
        ),
      };
      return {
        ...prev,
        serviceTriggerPolicy: nextPolicy,
        auditLogs: appendAudit(
          prev,
          `Updated CRM service trigger rules: Date <= ${nextPolicy.daysBeforeDueThreshold}d, Km <= ${nextPolicy.kmRemainingThreshold} km, Auto-Scan ${nextPolicy.autoScanEnabled ? 'ON' : 'OFF'}`,
          'CRM Automation',
          'Policy Saved'
        ),
      };
    });

    notify('success', 'CRM service-due trigger rules updated.');
  };

  const updateVehicleOdometerAndTrigger = (input: {
    vin: string;
    odometerKm: number;
    nextServiceDueDate?: string;
    nextServiceDueKm?: number;
  }) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: CRM_REMINDER_ALLOWED_ROLES,
      actionLabel: 'Log Vehicle Odometer & Check Service Due Trigger',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }

    const vehicle = state.vehicles.find((v) => v.vin === input.vin);
    if (!vehicle) return;

    const cleanOdo = Math.max(0, Math.round(input.odometerKm));
    let triggeredDraftCount = 0;

    setState((prev) => {
      const updatedVehicles = prev.vehicles.map((v) =>
        v.vin === input.vin
          ? {
              ...v,
              odometerKm: cleanOdo,
              nextServiceDueDate: input.nextServiceDueDate || v.nextServiceDueDate,
              nextServiceDueKm:
                input.nextServiceDueKm !== undefined
                  ? Math.max(100, Math.round(input.nextServiceDueKm))
                  : v.nextServiceDueKm,
            }
          : v
      );

      const candidateState: ErpState = {
        ...prev,
        vehicles: updatedVehicles,
      };

      const evaluation = evaluateDeliveredVehicles(candidateState).find(
        (e) => e.vehicle.vin === input.vin
      );

      let nextDrafts = prev.serviceReminderDrafts;
      if (evaluation?.isDue) {
        const existingActive = prev.serviceReminderDrafts.find(
          (d) =>
            d.vin === input.vin &&
            d.dueOdometerKm === evaluation.dueOdometerKm &&
            (d.dueDate || '') === (evaluation.vehicle.nextServiceDueDate || '') &&
            d.status !== 'Dismissed'
        );

        if (existingActive) {
          // Refresh trigger metrics on existing draft if still Draft Ready
          if (existingActive.status === 'Draft Ready') {
            const refreshed = buildServiceReminderDraft(
              candidateState,
              evaluation,
              existingActive.generatedBy,
              0
            );
            nextDrafts = prev.serviceReminderDrafts.map((d) =>
              d.id === existingActive.id
                ? {
                    ...d,
                    triggerReason: refreshed.triggerReason,
                    triggerDetail: refreshed.triggerDetail,
                    currentOdometerKm: refreshed.currentOdometerKm,
                    dueOdometerKm: refreshed.dueOdometerKm,
                    dueDate: refreshed.dueDate,
                    emailSubject: refreshed.emailSubject,
                    emailBody: refreshed.emailBody,
                    smsBody: refreshed.smsBody,
                  }
                : d
            );
            triggeredDraftCount = 1;
          }
        } else {
          const newDraft = buildServiceReminderDraft(
            candidateState,
            evaluation,
            `Automated Trigger (Odo Update by ${currentUser.fullName})`,
            prev.serviceReminderDrafts.length + 101
          );
          nextDrafts = [newDraft, ...prev.serviceReminderDrafts];
          triggeredDraftCount = 1;
        }
      }

      return {
        ...prev,
        vehicles: updatedVehicles,
        serviceReminderDrafts: nextDrafts,
        auditLogs: appendAudit(
          prev,
          `Updated ${vehicle.registrationNo || vehicle.vin} odometer to ${cleanOdo.toLocaleString('en-IN')} km${
            triggeredDraftCount > 0 ? ' — auto-generated service reminder draft' : ''
          }`,
          'CRM Automation',
          triggeredDraftCount > 0 ? 'Trigger Fired' : 'Odometer Updated'
        ),
      };
    });

    if (triggeredDraftCount > 0) {
      notify(
        'success',
        `Odometer updated for ${vehicle.registrationNo || vehicle.vin} — threshold crossed and draft Email/SMS generated automatically.`
      );
    } else {
      notify(
        'info',
        `Odometer updated to ${cleanOdo.toLocaleString('en-IN')} km for ${vehicle.registrationNo || vehicle.vin}. Not yet within service due thresholds.`
      );
    }
  };

  const updateReminderDraftContent = (
    draftId: string,
    patch: {
      emailSubject?: string;
      emailBody?: string;
      smsBody?: string;
      channel?: ServiceReminderDraft['channel'];
    }
  ) => {
    setState((prev) => ({
      ...prev,
      serviceReminderDrafts: prev.serviceReminderDrafts.map((d) =>
        d.id === draftId ? { ...d, ...patch } : d
      ),
    }));
  };

  const resetReminderDraftTemplate = (draftId: string) => {
    const existing = state.serviceReminderDrafts.find((d) => d.id === draftId);
    if (!existing) return;
    const ev = evaluateDeliveredVehicles(state).find(
      (e) => e.vehicle.vin === existing.vin
    );
    if (!ev) return;

    const fresh = buildServiceReminderDraft(state, ev, existing.generatedBy, 0);
    setState((prev) => ({
      ...prev,
      serviceReminderDrafts: prev.serviceReminderDrafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              emailSubject: fresh.emailSubject,
              emailBody: fresh.emailBody,
              smsBody: fresh.smsBody,
              triggerReason: fresh.triggerReason,
              triggerDetail: fresh.triggerDetail,
              currentOdometerKm: fresh.currentOdometerKm,
              dueOdometerKm: fresh.dueOdometerKm,
            }
          : d
      ),
    }));
    notify('info', `Template regenerated for ${existing.registrationNo}.`);
  };

  const markReminderSent = (
    draftId: string,
    channel: 'Email' | 'SMS' | 'Both'
  ) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: CRM_REMINDER_ALLOWED_ROLES,
      actionLabel: 'Mark Service Reminder as Sent',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }

    const draft = state.serviceReminderDrafts.find((d) => d.id === draftId);
    if (!draft) return;

    const sentAt = getNowTimestamp();
    setState((prev) => ({
      ...prev,
      serviceReminderDrafts: prev.serviceReminderDrafts.map((d) =>
        d.id === draftId
          ? {
              ...d,
              channel,
              status: 'Marked Sent',
              sentAt,
              sentBy: currentUser.fullName,
            }
          : d
      ),
      auditLogs: appendAudit(
        prev,
        `Logged ${channel} service reminder ${draft.id} sent to ${draft.customerName} (${draft.registrationNo})`,
        'CRM Automation',
        'Notification Dispatched'
      ),
    }));

    notify(
      'success',
      `Reminder ${draft.id} marked as sent via ${channel} to ${draft.customerName}.`
    );
  };

  const bookAppointmentFromReminder = (input: {
    draftId: string;
    preferredDate: string;
    preferredSlot: string;
    notes?: string;
  }) => {
    const guard = evaluateStoreGuard({
      user: currentUser,
      allowedRoles: CRM_REMINDER_ALLOWED_ROLES,
      actionLabel: 'Book Workshop Appointment from CRM Reminder',
    });
    if (!guard.ok) {
      notify('blocked', guard.reason!);
      return;
    }

    const draft = state.serviceReminderDrafts.find((d) => d.id === input.draftId);
    if (!draft) return;

    const ev = evaluateDeliveredVehicles(state).find(
      (e) => e.vehicle.vin === draft.vin
    );
    const apptId = `APT-2026-${String(state.customerAppointments.length + 101).padStart(4, '0')}`;
    const serviceType: CustomerAppointment['serviceType'] =
      ev?.appointmentServiceType || 'Paid Service';

    setState((prev) => ({
      ...prev,
      customerAppointments: [
        {
          id: apptId,
          date: input.preferredDate || getTodayIsoDate(),
          preferredSlot: input.preferredSlot || '10:30 AM',
          customerId: draft.customerId,
          vin: draft.vin,
          model: draft.model,
          serviceType,
          notes:
            input.notes?.trim() ||
            `Booked from CRM service reminder ${draft.id} (${draft.triggerDetail})`,
          status: 'Confirmed',
        },
        ...prev.customerAppointments,
      ],
      serviceReminderDrafts: prev.serviceReminderDrafts.map((d) =>
        d.id === draft.id
          ? {
              ...d,
              status: 'Appointment Booked',
              appointmentId: apptId,
              sentAt: d.sentAt || getNowTimestamp(),
              sentBy: d.sentBy || currentUser.fullName,
            }
          : d
      ),
      auditLogs: appendAudit(
        prev,
        `Booked workshop appointment ${apptId} for ${draft.customerName} (${draft.registrationNo}) from CRM reminder ${draft.id}`,
        'CRM Automation',
        'Appointment Confirmed'
      ),
    }));

    notify(
      'success',
      `Workshop slot ${apptId} confirmed for ${draft.customerName} on ${input.preferredDate} (${input.preferredSlot}).`
    );
  };

  const dismissReminderDraft = (draftId: string) => {
    const draft = state.serviceReminderDrafts.find((d) => d.id === draftId);
    if (!draft) return;
    setState((prev) => ({
      ...prev,
      serviceReminderDrafts: prev.serviceReminderDrafts.map((d) =>
        d.id === draftId ? { ...d, status: 'Dismissed' } : d
      ),
      auditLogs: appendAudit(
        prev,
        `Dismissed service reminder draft ${draft.id} (${draft.registrationNo})`,
        'CRM Automation',
        'Dismissed'
      ),
    }));
    notify('info', `Reminder draft ${draft.id} dismissed.`);
  };

  const reopenReminderDraft = (draftId: string) => {
    setState((prev) => ({
      ...prev,
      serviceReminderDrafts: prev.serviceReminderDrafts.map((d) =>
        d.id === draftId ? { ...d, status: 'Draft Ready' } : d
      ),
    }));
  };

  return {
    runServiceReminderScan,
    updateServiceTriggerPolicy,
    updateVehicleOdometerAndTrigger,
    updateReminderDraftContent,
    resetReminderDraftTemplate,
    markReminderSent,
    bookAppointmentFromReminder,
    dismissReminderDraft,
    reopenReminderDraft,
  };
}
