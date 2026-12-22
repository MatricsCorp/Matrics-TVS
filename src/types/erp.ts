export type NavSection =
  | 'workbench'
  | 'overview'
  | 'billing'
  | 'attendance'
  | 'movements'
  | 'showroom'
  | 'workshop'
  | 'warranty'
  | 'spares'
  | 'accounts'
  | 'tvs_ledger'
  | 'crm'
  | 'ai_chat'
  | 'reports'
  | 'users_rbac'
  | 'external_portals';

export type AccountGroup =
  | 'Assets'
  | 'Inventory'
  | 'Liabilities'
  | 'Equity'
  | 'GST'
  | 'Vehicle Income'
  | 'Service Income'
  | 'Parts Income'
  | 'Other Income'
  | 'Recovery Income'
  | 'COGS'
  | 'Expenses'
  | 'Workshop Expenses'
  | 'Inventory Expenses'
  | 'Finance Expenses';

export type AccountNormalBalance = 'Debit' | 'Credit';

export interface AccountDef {
  code: string;
  name: string;
  group: AccountGroup;
  normalBalance: AccountNormalBalance;
  statement: 'BalanceSheet' | 'PnL';
}

export interface JournalLine {
  accountCode: string;
  debit: number;
  credit: number;
  memo?: string;
}

export type VoucherType =
  | 'Sales Voucher'
  | 'Purchase Voucher'
  | 'Receipt Voucher'
  | 'Payment Voucher'
  | 'Journal Voucher'
  | 'Contra Voucher'
  | 'Debit Note'
  | 'Credit Note'
  | 'Expense Voucher'
  | 'Payroll Voucher';

export interface JournalVoucher {
  id: string;
  date: string;
  voucherType: VoucherType;
  narration: string;
  department: 'Showroom' | 'Workshop' | 'Spares' | 'Warranty' | 'Accounts' | 'TVS';
  sourceDocType?: string;
  sourceDocId?: string;
  jobCardId?: string;
  vin?: string;
  lines: JournalLine[];
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  email: string;
  address: string;
  city: string;
  gstin?: string;
  createdDate: string;
}

export type VehicleStatus = 'In Stock' | 'Booked' | 'Delivered' | 'Demo';

export interface VehicleAsset {
  vin: string;
  engineNo: string;
  model: string;
  variant: string;
  colour: string;
  manufacturerInvoiceNo: string;
  purchaseDate: string;
  basePurchaseCost: number;
  purchaseGstRate: number;
  purchaseGstAmount: number;
  exShowroomPrice: number;
  status: VehicleStatus;
  location: 'Main Showroom' | 'Raipur Yard' | 'Demo Fleet';
  ownerCustomerId?: string;
  registrationNo?: string;
  saleDate?: string;
  salesInvoiceId?: string;
  odometerKm: number;
  lastServiceOdometerKm?: number;
  nextServiceDueKm?: number;
  freeServicesAllowed: number;
  freeServicesUsed: number;
  warrantyExpiryDate?: string;
  nextServiceDueDate?: string;
}

export type BookingStatus = 'Active' | 'Converted' | 'Cancelled';

export interface VehicleBooking {
  id: string;
  date: string;
  customerId: string;
  model: string;
  variant: string;
  colour: string;
  allocatedVin?: string;
  expectedDeliveryDate: string;
  bookingAmount: number;
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Card';
  paymentRef: string;
  salesperson: string;
  status: BookingStatus;
  refundDate?: string;
}

export interface VehicleSaleInvoice {
  id: string;
  date: string;
  customerId: string;
  vin: string;
  bookingId?: string;
  salesperson: string;
  exShowroomPrice: number;
  discount: number;
  discountApprovedBy?: string;
  taxableValue: number;
  gstRate: number;
  gstAmount: number;
  accessoriesValue: number;
  insurancePremium: number;
  insurerName: string;
  insuranceCommission: number;
  rtoCharges: number;
  rtoStatus: 'Pending' | 'Submitted' | 'Completed';
  bookingAdjusted: number;
  customerDownPayment: number;
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Card';
  financed: boolean;
  financierName?: string;
  financeAmount: number;
  financeCommission: number;
  financeDisbursed: boolean;
  financeDisbursedDate?: string;
  financeStage?: 'Not Required' | 'Loan Applied' | 'Loan Sanctioned' | 'Disbursed';
  insuranceStage?: 'Proposal Logged' | 'Policy Issued';
  rtoStage?: 'Pending' | 'Form 20/21 Ready' | 'Application Submitted' | 'Temp Reg Issued' | 'RC Issued';
  vahanAppNo?: string;
  hsrpStatus?: 'Not Ordered' | 'Ordered' | 'Fitted';
  hsrpNumber?: string;
  customerBalanceDue?: number;
  creditReleaseApprovedBy?: string;
  deliveryCleared: boolean;
  totalCustomerCollectible: number;
  vehicleCostCogs: number;
}

export type JobCategory =
  | 'Free Periodic Service'
  | 'Paid Periodic Service'
  | 'General Repair'
  | 'Warranty Repair'
  | 'Accidental / Insurance Repair'
  | 'AMC Service'
  | 'Recall Campaign'
  | 'Internal / Demo Repair'
  | 'PDI';

export type JobStage =
  | 'Reception'
  | 'Inspection & Estimate'
  | 'Customer Approved'
  | 'In Repair'
  | 'Quality Check'
  | 'Ready for Billing'
  | 'Billed & Delivered';

export type BillingBearer =
  | 'Customer'
  | 'Free Service (TVS Reimbursed)'
  | 'Free Service (Dealer Absorbed)'
  | 'Warranty (TVS)'
  | 'Insurance Company'
  | 'AMC Contract'
  | 'Internal Dealership';

export interface JobLabourLine {
  id: string;
  opCode: string;
  description: string;
  hours: number;
  actualHours?: number;
  standardHours?: number;
  rate: number;
  amount: number;
  bearer: BillingBearer;
  technician: string;
  approvedByCustomer: boolean;
}

export interface JobPartLine {
  id: string;
  partNumber: string;
  partName: string;
  category: 'Spare Part' | 'Lubricant / Oil' | 'Consumable' | 'Accessory';
  qty: number;
  unitCost: number;
  unitPrice: number;
  gstRate: number;
  bearer: BillingBearer;
  issueVoucherId: string;
  defectCode?: string;
  oldPartSerial?: string;
}

export interface JobCard {
  id: string;
  date: string;
  customerId: string;
  vin: string;
  registrationNo: string;
  model: string;
  odometerKm: number;
  previousServiceKm: number;
  fuelLevel: 'Empty' | '1/4' | '1/2' | '3/4' | 'Full';
  primaryCategory: JobCategory;
  freeServiceNumber?: number;
  freeServiceEligible?: boolean;
  otpVerified?: boolean;
  complaints: string;
  technician: string;
  technicianEmployeeId?: string;
  serviceAdvisor: string;
  promisedTime: string;
  stage: JobStage;
  labourLines: JobLabourLine[];
  partLines: JobPartLine[];
  partRequests?: {
    id: string;
    partNumber: string;
    partName: string;
    qty: number;
    requestedBy: string;
    status: 'Requested' | 'Issued';
  }[];
  customerEstimateApproved?: boolean;
  technicianNotes?: string;
  washingCharge: number;
  customerInvoiceId?: string;
  customerInvoiceTotal: number;
  customerPaid: boolean;
  customerPaymentMode?: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
  warrantyClaimId?: string;
  freeServiceClaimId?: string;
  insuranceClaimRef?: string;
  insurerName?: string;
  insurerApprovedAmount?: number;
  insurerSettled?: boolean;
  recallCampaignId?: string;
  amcContractId?: string;
  receptionChecklist?: {
    scratchesNotes: string;
    helmetLeft: boolean;
    mirrorsOk: boolean;
    toolkitPresent: boolean;
    batteryCondition: 'Good' | 'Weak' | 'Needs Charge';
    recordedBy: string;
    recordedAt: string;
  };
  supplementaryEstimates?: {
    id: string;
    date: string;
    description: string;
    estimatedAmount: number;
    status: 'Pending Customer Approval' | 'Approved' | 'Rejected';
    requestedBy: string;
    decidedAt?: string;
  }[];
  creditReleaseApprovedBy?: string;
  customerFeedback?: {
    rating: 1 | 2 | 3 | 4 | 5;
    comments: string;
    isRepeatComplaint: boolean;
    linkedPrevJobCardId?: string;
    recordedDate: string;
    nextServiceDueDate: string;
  };
}

export type GstWarrantyScenario =
  | 'S1: Free customer replacement on behalf of TVS (No customer GST)'
  | 'S2: TVS supplies free replacement part to dealer (No GST)'
  | 'S3: Dealer uses own stock & invoices TVS (GST applicable to TVS)'
  | 'S4: Dealer repair service invoiced to TVS (GST applicable to TVS)';

export type WarrantyClaimStatus =
  | 'Draft'
  | 'Submitted'
  | 'Approved'
  | 'Partially Approved'
  | 'Rejected'
  | 'Settled';

export interface WarrantyClaim {
  id: string;
  submissionDate: string;
  jobCardId: string;
  vin: string;
  registrationNo: string;
  model: string;
  customerId: string;
  odometerKm: number;
  defectCode: string;
  diagnosis: string;
  partNumber: string;
  partName: string;
  qtyReplaced: number;
  oldPartSerial: string;
  oldPartReturnStatus: 'Pending Inspection' | 'Retained in Store' | 'Dispatched to TVS' | 'Verified by TVS';
  labourOpCode: string;
  claimedPartsCost: number;
  claimedLabourValue: number;
  totalClaimed: number;
  approvedAmount: number;
  rejectedAmount: number;
  rejectionReason?: string;
  appealStatus: 'None' | 'Under Appeal' | 'Closed';
  gstScenario: GstWarrantyScenario;
  status: WarrantyClaimStatus;
  creditNoteRef?: string;
  settledDate?: string;
  technician: string;
}

export interface FreeServiceClaim {
  id: string;
  date: string;
  jobCardId: string;
  vin: string;
  model: string;
  freeServiceNumber: number;
  otpCode: string;
  reimbursementScheme: 'Case A: TVS Reimbursed' | 'Case B: Dealer Absorbed';
  labourValue: number;
  customerPaidConsumables: number;
  status: 'Unclaimed' | 'Submitted' | 'Settled' | 'Non-Reimbursable';
  settlementRef?: string;
}

export interface SparePart {
  partNumber: string;
  name: string;
  category: 'Spare Part' | 'Lubricant / Oil' | 'Consumable' | 'Accessory';
  hsn: string;
  gstRate: number;
  binLocation: string;
  openingQty: number;
  currentQty: number;
  reorderLevel: number;
  avgUnitCost: number;
  mrp: number;
  compatibleModels: string;
  lastMovedDate: string;
}

export interface PartsIssueVoucher {
  id: string;
  date: string;
  jobCardId: string;
  vin: string;
  registrationNo: string;
  model: string;
  technician: string;
  storekeeper: string;
  supervisor: string;
  items: {
    partNumber: string;
    partName: string;
    qty: number;
    unitCost: number;
    totalValue: number;
    bearer: BillingBearer;
  }[];
  totalValue: number;
}

export interface StockMovement {
  id: string;
  date: string;
  partNumber: string;
  partName: string;
  type:
    | 'Purchase (TVS)'
    | 'Purchase (Local)'
    | 'Workshop Issue'
    | 'Counter Sale'
    | 'Warranty Replacement'
    | 'Free Service Consumption'
    | 'Workshop Return'
    | 'Purchase Return'
    | 'Damaged Write-off';
  qtyDelta: number;
  unitCost: number;
  totalValue: number;
  refDocId: string;
  jobCardId?: string;
}

export interface CounterSaleInvoice {
  id: string;
  date: string;
  customerName: string;
  mobile: string;
  items: {
    partNumber: string;
    partName: string;
    qty: number;
    unitPrice: number;
    unitCost: number;
    gstRate: number;
  }[];
  taxableValue: number;
  gstAmount: number;
  totalAmount: number;
  paymentMode: 'Cash' | 'UPI' | 'Card';
}

export interface TvsLedgerEntry {
  id: string;
  date: string;
  type:
    | 'Vehicle Invoice'
    | 'Parts Invoice'
    | 'Payment to TVS'
    | 'Warranty Settlement'
    | 'Free-Service Reimbursement'
    | 'Scheme Incentive'
    | 'Credit Note'
    | 'Debit Note';
  refDocId: string;
  description: string;
  payableToTvs: number; // increases creditor liability
  receivableFromTvs: number; // reduces creditor / increases receivable
  reconciled: boolean;
}

export interface AmcContract {
  id: string;
  customerId: string;
  vin: string;
  model: string;
  planName: 'TVS Care+ Silver (1 Yr)' | 'TVS Care+ Gold (2 Yr)';
  startDate: string;
  endDate: string;
  totalFee: number;
  servicesIncluded: number;
  servicesUsed: number;
  partsDiscountPct: number;
}

export interface RecallCampaign {
  id: string;
  title: string;
  model: string;
  component: string;
  eligibleVins: string[];
  attendedVins: string[];
  reimbursementPerBike: number;
}

export interface PaymentReceipt {
  id: string;
  date: string;
  department: 'Showroom' | 'Workshop' | 'Spares' | 'Finance' | 'Insurance' | 'TVS' | 'Accounts';
  partyName: string;
  sourceDocId: string;
  jobCardId?: string;
  amount: number;
  mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
  reference: string;
  direction: 'Inflow' | 'Outflow';
}

export type UserRole =
  | 'Super Administrator'
  | 'Dealer Owner'
  | 'General Manager'
  | 'Sales Manager'
  | 'Sales Executive'
  | 'Service Manager'
  | 'Service Advisor'
  | 'Technician'
  | 'Warranty Executive'
  | 'Parts Manager'
  | 'Storekeeper'
  | 'Accounts Manager'
  | 'Accountant'
  | 'Cashier'
  | 'Internal Auditor';

export type ExternalPortalKey =
  | 'customer'
  | 'finance'
  | 'insurance'
  | 'tvs_manufacturer'
  | 'external_ca'
  | 'sub_dealer'
  | 'supplier';

export type ApprovalType =
  | 'Showroom Discount'
  | 'Booking Exception'
  | 'Cash Shortage Adjustment'
  | 'Stock Write-Off'
  | 'Warranty Appeal'
  | 'Expense Override'
  | 'Credit Release';

export interface RolePermissionRule {
  role: UserRole;
  category: string;
  hierarchyLevel: number;
  primaryDevice: string;
  workbenchTitle: string;
  allowedTabs: NavSection[];
  canCreate: string;
  canView: string;
  canApprove: string;
  approvableTypes: ApprovalType[];
  isReadOnly: boolean;
  hideCostAndMargin: boolean;
  financialDataIsolated: boolean;
}

export interface DealershipTenant {
  id: string;
  dealershipName: string;
  dealerCode: string;
  city: string;
  gstin: string;
  tier: 'Small (12–20 Users)' | 'Medium (24–34 Users)' | 'Large (35–60+ Users)';
  licensingModel:
    | 'Individual Named Logins'
    | 'Concurrent-User Licensing'
    | 'Unlimited Dealership Subscription';
  maxLicensedUsers: number;
  branchesCount: number;
  subscriptionStatus: 'Active' | 'Trial' | 'Suspended';
  createdDate: string;
}

export interface TemporaryRoleGrant {
  id: string;
  role: UserRole;
  expiresAt: string; // ISO date or datetime string
  grantedBy: string;
  reason: string;
}

export interface RegisteredDevice {
  id: string;
  deviceLabel: string;
  deviceType: 'Shared Workshop Tablet' | 'Showroom Counter Tablet' | 'Cashier POS' | 'Mobile Phone' | 'Desktop';
  fingerprintSummary: string;
  registeredBy: string;
  registeredAt: string;
  lastActiveUser: string;
  lastSeenAt: string;
  trusted: boolean;
}

export interface UserRecord {
  id: string;
  tenantId: string;
  fullName: string;
  username: string;
  email: string;
  department: string;
  role: UserRole;
  roles?: UserRole[];
  temporaryRoles?: TemporaryRoleGrant[];
  pinHash?: string; // Salted SHA-256 hex digest for shared tablet quick switch (never plaintext)
  userType: 'System Login' | 'Operational Only (No Login)';
  status: 'Active' | 'Suspended';
  isConcurrentOnline: boolean;
  isTransactional: boolean;
  lastActive: string;
}

export interface ApprovalRequest {
  id: string;
  date: string;
  type: ApprovalType;
  refDocId: string;
  description: string;
  amount: number;
  makerUserId: string;
  makerUid?: string;
  makerName: string;
  makerRole: UserRole;
  requiredApproverRoles: UserRole[];
  status: 'Pending Approval' | 'Escalated' | 'Flagged' | 'Approved' | 'Rejected';
  checkerUserId?: string;
  checkerUid?: string;
  checkerName?: string;
  decisionDate?: string;
  decisionNote?: string;
  escalatedToRole?: UserRole;
  escalatedBy?: string;
  escalatedAt?: string;
  escalatedReason?: string;
  flaggedBy?: string;
  flaggedAt?: string;
  flaggedReason?: string;
}

export interface ExternalParticipant {
  id: string;
  category:
    | 'Customer Portal / App'
    | 'Finance Company'
    | 'Insurance Company'
    | 'TVS Manufacturer'
    | 'CA / Statutory Auditor'
    | 'Authorised Sub-Dealer'
    | 'Local Spares Supplier';
  organisationName: string;
  accessChannel: string;
  scopedPermissions: string;
  employeeLoginUsed: boolean;
  status: 'Active' | 'Restricted';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: UserRole | 'External Portal';
  action: string;
  module: string;
  outcome: string;
}

export interface ApprovalLimitRule {
  id: string;
  type: ApprovalType;
  role: UserRole;
  maxAmount: number;
  escalateTo: UserRole;
  branchScope: string;
  requiresTwoPerson: boolean;
}

export interface SalesLead {
  id: string;
  date: string;
  customerName: string;
  mobile: string;
  model: string;
  variant: string;
  stage: 'New Enquiry' | 'Follow-up' | 'Test Drive' | 'Booked' | 'Lost';
  nextFollowUpDate: string;
  assignedUserId: string;
  assignedSalesperson: string;
  notes: string;
  financeRequired: boolean;
}

export interface CashHandoverRecord {
  id: string;
  date: string;
  cashierUserId: string;
  cashierName: string;
  expectedCash: number;
  countedCash: number;
  variance: number;
  status: 'Balanced & Handed Over' | 'Shortage Raised for Approval';
  approvalRequestId?: string;
}

export interface AuditQuery {
  id: string;
  date: string;
  raisedBy: string;
  auditorProfile: 'Internal Auditor' | 'External Statutory CA';
  module: string;
  refDocId: string;
  observation: string;
  severity: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'Resolved';
  resolutionNote?: string;
}

export interface SubDealerOrder {
  id: string;
  date: string;
  subDealerName: string;
  orderType: 'Vehicle Allocation' | 'Spare Parts Order';
  itemSummary: string;
  qty: number;
  totalValue: number;
  status: 'Requested' | 'Allocated' | 'Dispatched' | 'Received';
}

export interface SupplierOrder {
  id: string;
  date: string;
  supplierName: string;
  partNumber: string;
  partName: string;
  qty: number;
  unitRate: number;
  totalValue: number;
  status: 'PO Sent' | 'Accepted' | 'Dispatched' | 'GRN Confirmed';
  invoiceNo?: string;
}

export interface CustomerAppointment {
  id: string;
  date: string;
  preferredSlot: string;
  customerId: string;
  customerName?: string;
  mobile?: string;
  vin: string;
  model: string;
  serviceType: 'Free Periodic Service' | 'Paid Service' | 'General Checkup';
  notes: string;
  status: 'Requested' | 'Confirmed';
}

export interface SupportAccessGrant {
  id: string;
  tenantName: string;
  grantedByOwner: string;
  engineerName: string;
  reason: string;
  expiresAt: string;
  status: 'Expired' | 'Active (Time-Limited)';
}

export interface BankReconEntry {
  id: string;
  date: string;
  bankRef: string;
  description: string;
  amount: number;
  direction: 'Credit' | 'Debit';
  matchedVoucherId?: string;
  reconciled: boolean;
}

export type MovementStream =
  | 'Showroom Sales'
  | 'Service Workshop'
  | 'Spare Parts'
  | 'Warranty & Claims'
  | 'Accounts & Cash';

export type MovementStatus =
  | 'Awaiting Acknowledgement'
  | 'Accepted in Custody'
  | 'Completed & Handed Over'
  | 'Returned / Rework';

export interface WorkflowMovement {
  id: string;
  timestamp: string;
  stream: MovementStream;
  stageLabel: string;
  eventCode: string;
  docType: string;
  refDocId: string;
  vin?: string;
  jobCardId?: string;
  fromUserId: string;
  fromPerson: string;
  fromRole: UserRole | 'Customer';
  toRole: UserRole;
  toPerson?: string;
  physicalCustody: string;
  gateRequirement: string;
  accountingOrStockImpact: string;
  status: MovementStatus;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  returnReason?: string;
  slaTargetMinutes?: number;
  escalatedTo?: UserRole;
  notes: string;
}

export interface VehicleGatePass {
  id: string;
  date: string;
  salesInvoiceId: string;
  vin: string;
  customerId: string;
  model: string;
  pdiClearedBy: string;
  insuranceVerified: boolean;
  rtoSubmitted: boolean;
  paymentOrDoCleared: boolean;
  releasedByName: string;
  releasedByRole: UserRole;
  keysAndDocsChecklist: string;
  customerAcknowledged: boolean;
  handoverTime: string;
}

export interface TestDriveRecord {
  id: string;
  date: string;
  customerName: string;
  mobile: string;
  drivingLicenceNo: string;
  licenceVerified: boolean;
  indemnitySigned: boolean;
  vin: string;
  model: string;
  salesperson: string;
  keyIssuedBy: string;
  keyOutTime: string;
  keyInTime?: string;
  odometerOutKm: number;
  odometerInKm?: number;
  status: 'Out on Test Drive' | 'Returned & Key Verified' | 'Cancelled';
  notes?: string;
}

export interface PdiChecklist {
  id: string;
  date: string;
  vin: string;
  model: string;
  colour: string;
  inspectedBy: string;
  supervisorApprovedBy?: string;
  batteryVoltageOk: boolean;
  paintAndBodyOk: boolean;
  lightsAndHornOk: boolean;
  brakesAndTyresOk: boolean;
  fluidsAndChainOk: boolean;
  accessoriesFittedOk: boolean;
  defectsFound: string;
  status: 'Pending' | 'Cleared' | 'Defect Hold';
  clearedAt?: string;
}

export interface ServiceGatePass {
  id: string;
  date: string;
  jobCardId: string;
  serviceInvoiceId: string;
  vin: string;
  registrationNo: string;
  customerId: string;
  model: string;
  fqiCleared: boolean;
  invoiceGenerated: boolean;
  paymentOrWarrantyCleared: boolean;
  releasedByName: string;
  releasedByRole: UserRole;
  cashierReceiptRef: string;
  keysReturned: boolean;
  customerAcknowledged: boolean;
  handoverTime: string;
}

export interface GstCreditNote {
  id: string;
  date: string;
  sourceType: 'Vehicle Sale' | 'Service Invoice' | 'Counter Sale';
  originalInvoiceId: string;
  customerName: string;
  reason: string;
  taxableReversal: number;
  gstReversal: number;
  totalCredit: number;
  issuedBy: string;
  approvedBy: string;
  journalVoucherId: string;
  status: 'Posted';
}

export interface StockAuditEntry {
  id: string;
  date: string;
  partNumber: string;
  partName: string;
  binLocation: string;
  systemQty: number;
  physicalQty: number;
  varianceQty: number;
  unitCost: number;
  varianceValue: number;
  countedBy: string;
  status: 'Pending Approval' | 'Approved & Adjusted' | 'Rejected';
  approvalRequestId?: string;
  approvedBy?: string;
  remarks: string;
}

export interface ShowroomQuotation {
  id: string;
  date: string;
  validUntil: string;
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
  totalOnRoadEstimate: number;
  salesperson: string;
  status: 'Active' | 'Converted to Booking' | 'Expired';
}

export interface AccessoryInvoice {
  id: string;
  date: string;
  customerName: string;
  mobile: string;
  vin?: string;
  items: {
    name: string;
    hsn: string;
    qty: number;
    unitPrice: number;
    gstRate: number;
  }[];
  taxableValue: number;
  gstAmount: number;
  totalAmount: number;
  paymentMode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
  paymentPaid: boolean;
  journalVoucherId: string;
}

export interface TransportDamageReport {
  id: string;
  date: string;
  vin: string;
  model: string;
  manufacturerInvoiceNo: string;
  carrierName: string;
  lrNumber: string;
  damageSummary: string;
  estimatedClaimAmount: number;
  reportedBy: string;
  status: 'Claim Filed with Carrier/TVS' | 'Under Inspection' | 'Settled';
}

export interface DocumentAttachment {
  id: string;
  date: string;
  refDocId: string;
  category:
    | 'Reception Vehicle Photo'
    | 'Customer KYC / DL'
    | 'Finance DO / Insurance'
    | 'OEM Transport Damage'
    | 'Warranty Defective Part'
    | 'Other Evidence';
  fileName: string;
  mimeType: string;
  sizeKb: number;
  previewDataUrl?: string;
  uploadedBy: string;
  notes?: string;
}

export interface GeofenceConfig {
  siteName: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  shiftStartTime: string;
  lateGraceMinutes: number;
  allowRemoteWithReason: boolean;
}

export interface AttendancePunch {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  role: UserRole;
  department: string;
  checkInAt: string;
  checkInIso: string;
  checkOutAt?: string;
  checkOutIso?: string;
  durationMinutes?: number;
  lat: number;
  lng: number;
  accuracyMeters: number;
  distanceMeters: number;
  withinGeofence: boolean;
  punctuality: 'On Time' | 'Late' | 'Outside Fence';
  note?: string;
  status: 'Checked In' | 'Checked Out';
  deviceInfo: string;
  locationConsentGranted: boolean;
}

export interface AdminAttendanceAlert {
  id: string;
  timestamp: string;
  isoTime: string;
  employeeId: string;
  employeeName: string;
  role: UserRole;
  department: string;
  eventType: 'CHECK_IN' | 'CHECK_OUT' | 'OUTSIDE_FENCE';
  lat: number;
  lng: number;
  distanceMeters: number;
  withinGeofence: boolean;
  message: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
}

export interface ServiceTriggerPolicy {
  autoScanEnabled: boolean;
  daysBeforeDueThreshold: number;
  kmRemainingThreshold: number;
  kmIntervalDefault: number;
  defaultChannel: 'Both' | 'Email' | 'SMS';
  dealershipBookingPhone: string;
}

export interface ServiceReminderDraft {
  id: string;
  createdAt: string;
  vin: string;
  registrationNo: string;
  model: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  triggerReason: 'Date Threshold' | 'Kilometer Threshold' | 'Both Date & Km';
  triggerDetail: string;
  serviceType: string;
  dueDate?: string;
  currentOdometerKm: number;
  dueOdometerKm: number;
  channel: 'Both' | 'Email' | 'SMS';
  emailSubject: string;
  emailBody: string;
  smsBody: string;
  status: 'Draft Ready' | 'Marked Sent' | 'Appointment Booked' | 'Dismissed';
  generatedBy: string;
  sentAt?: string;
  sentBy?: string;
  appointmentId?: string;
}

export type AiChatPersonaId =
  | 'erp_copilot'
  | 'service_advisor'
  | 'sales_specialist'
  | 'accounts_auditor';

export type AiChatModelId = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  model?: AiChatModelId;
}

export interface AiChatThread {
  id: string;
  title: string;
  persona: AiChatPersonaId;
  model: AiChatModelId;
  updatedAt: string;
  messages: AiChatMessage[];
}

export interface ErpState {
  activeTenantId: string;
  currentUserId: string;
  activeExternalPortal: ExternalPortalKey | null;
  productionRoleLock: boolean;
  dealershipName: string;
  dealerCode: string;
  gstin: string;
  branchCity: string;
  openingCash: number;
  closedPeriods: string[];
  bankReconEntries: BankReconEntry[];
  workflowMovements: WorkflowMovement[];
  gatePasses: VehicleGatePass[];
  testDrives: TestDriveRecord[];
  pdiChecklists: PdiChecklist[];
  serviceGatePasses: ServiceGatePass[];
  creditNotes: GstCreditNote[];
  stockAudits: StockAuditEntry[];
  quotations: ShowroomQuotation[];
  accessoryInvoices: AccessoryInvoice[];
  transportDamageReports: TransportDamageReport[];
  documentAttachments: DocumentAttachment[];
  geofenceConfig: GeofenceConfig;
  attendancePunches: AttendancePunch[];
  adminAttendanceAlerts: AdminAttendanceAlert[];
  serviceTriggerPolicy: ServiceTriggerPolicy;
  serviceReminderDrafts: ServiceReminderDraft[];
  aiChatThreads: AiChatThread[];
  registeredDevices: RegisteredDevice[];
  tenants: DealershipTenant[];
  users: UserRecord[];
  approvals: ApprovalRequest[];
  approvalLimits: ApprovalLimitRule[];
  externalParticipants: ExternalParticipant[];
  auditLogs: AuditLogEntry[];
  auditQueries: AuditQuery[];
  salesLeads: SalesLead[];
  cashHandovers: CashHandoverRecord[];
  subDealerOrders: SubDealerOrder[];
  supplierOrders: SupplierOrder[];
  customerAppointments: CustomerAppointment[];
  supportAccessLogs: SupportAccessGrant[];
  customers: Customer[];
  vehicles: VehicleAsset[];
  bookings: VehicleBooking[];
  vehicleSales: VehicleSaleInvoice[];
  jobCards: JobCard[];
  warrantyClaims: WarrantyClaim[];
  freeServiceClaims: FreeServiceClaim[];
  spareParts: SparePart[];
  partsIssueVouchers: PartsIssueVoucher[];
  stockMovements: StockMovement[];
  counterSales: CounterSaleInvoice[];
  tvsLedger: TvsLedgerEntry[];
  amcContracts: AmcContract[];
  recallCampaigns: RecallCampaign[];
  payments: PaymentReceipt[];
  journals: JournalVoucher[];
}
