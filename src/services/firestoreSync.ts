import { type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, testFirestoreConnection } from '../firebase';
import {
  AdminAttendanceAlert,
  ApprovalRequest,
  ErpState,
  JournalVoucher,
  UserRole,
} from '../types/erp';

const PAGE_SIZE = 250;
const MAX_PAGINATION_PAGES = 16; // Up to 4,000 docs per collection cleanly

async function fetchAllTenantDocs(
  tenantId: string,
  colName: 'journals' | 'approvals' | 'accountsRecords' | 'opsRecords'
): Promise<QueryDocumentSnapshot<DocumentData>[]> {
  const results: QueryDocumentSnapshot<DocumentData>[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  for (let page = 0; page < MAX_PAGINATION_PAGES; page += 1) {
    const colRef = collection(db, 'dealerships', tenantId, colName);
    const q: Query<DocumentData> = cursor
      ? query(colRef, where('tenantId', '==', tenantId), startAfter(cursor), limit(PAGE_SIZE))
      : query(colRef, where('tenantId', '==', tenantId), limit(PAGE_SIZE));
    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    if (snap.empty) break;
    snap.docs.forEach((d: QueryDocumentSnapshot<DocumentData>) => results.push(d));
    if (snap.docs.length < PAGE_SIZE) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return results;
}

type FinancialArrayKey =
  | 'tvsLedger'
  | 'payments'
  | 'bankReconEntries'
  | 'cashHandovers'
  | 'creditNotes'
  | 'approvalLimits'
  | 'tenants'
  | 'users'
  | 'registeredDevices';

type OpsArrayKey =
  | 'vehicles'
  | 'bookings'
  | 'vehicleSales'
  | 'jobCards'
  | 'warrantyClaims'
  | 'freeServiceClaims'
  | 'spareParts'
  | 'partsIssueVouchers'
  | 'stockMovements'
  | 'counterSales'
  | 'customers'
  | 'workflowMovements'
  | 'gatePasses'
  | 'testDrives'
  | 'pdiChecklists'
  | 'serviceGatePasses'
  | 'stockAudits'
  | 'quotations'
  | 'accessoryInvoices'
  | 'transportDamageReports'
  | 'documentAttachments'
  | 'attendancePunches'
  | 'serviceReminderDrafts'
  | 'aiChatThreads'
  | 'salesLeads'
  | 'auditQueries'
  | 'subDealerOrders'
  | 'supplierOrders'
  | 'customerAppointments'
  | 'amcContracts'
  | 'recallCampaigns'
  | 'externalParticipants'
  | 'supportAccessLogs';

const FINANCIAL_KEYS: FinancialArrayKey[] = [
  'tvsLedger',
  'payments',
  'bankReconEntries',
  'cashHandovers',
  'creditNotes',
  'approvalLimits',
  'tenants',
  'users',
  'registeredDevices',
];

const OPS_KEYS: OpsArrayKey[] = [
  'vehicles',
  'bookings',
  'vehicleSales',
  'jobCards',
  'warrantyClaims',
  'freeServiceClaims',
  'spareParts',
  'partsIssueVouchers',
  'stockMovements',
  'counterSales',
  'customers',
  'workflowMovements',
  'gatePasses',
  'testDrives',
  'pdiChecklists',
  'serviceGatePasses',
  'stockAudits',
  'quotations',
  'accessoryInvoices',
  'transportDamageReports',
  'documentAttachments',
  'attendancePunches',
  'serviceReminderDrafts',
  'aiChatThreads',
  'salesLeads',
  'auditQueries',
  'subDealerOrders',
  'supplierOrders',
  'customerAppointments',
  'amcContracts',
  'recallCampaigns',
  'externalParticipants',
  'supportAccessLogs',
];

export interface RecordSnapshotMap {
  hashes: Record<string, string>;
  revisions: Record<string, number>;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) || 'rec';
}

function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForFirestore(v);
      }
    }
    return out as T;
  }
  return value;
}

function getItemPrimaryId(entityType: string, item: Record<string, unknown>): string {
  if (entityType === 'vehicles' && typeof item.vin === 'string') return item.vin;
  if (entityType === 'spareParts' && typeof item.partNumber === 'string') return item.partNumber;
  if (typeof item.id === 'string') return item.id;
  return String(item.vin || item.partNumber || Date.now());
}

function buildConfigPayload(state: ErpState): Record<string, unknown> {
  return sanitizeForFirestore({
    activeTenantId: state.activeTenantId,
    currentUserId: state.currentUserId,
    productionRoleLock: state.productionRoleLock,
    dealershipName: state.dealershipName,
    dealerCode: state.dealerCode,
    gstin: state.gstin,
    branchCity: state.branchCity,
    openingCash: state.openingCash,
    closedPeriods: state.closedPeriods.slice(0, 24),
    geofenceConfig: state.geofenceConfig,
    serviceTriggerPolicy: state.serviceTriggerPolicy,
  });
}

/** Memoized dual-FNV-1a fingerprint so unchanged immutable objects skip JSON.stringify in O(1). */
const fingerprintCache = new WeakMap<object, string>();

function fingerprintPayload(payload: unknown): string {
  if (payload !== null && typeof payload === 'object') {
    const cached = fingerprintCache.get(payload as object);
    if (cached !== undefined) return cached;
  }
  const str = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  const digest = `${str.length}:${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
  if (payload !== null && typeof payload === 'object') {
    fingerprintCache.set(payload as object, digest);
  }
  return digest;
}

const MAX_FIRESTORE_PREVIEW_CHARS = 48_000;
const MAX_FIRESTORE_DOC_CHARS = 250_000;

function compactPayload(entityType: string, raw: Record<string, unknown>): Record<string, unknown> {
  let cleaned: Record<string, unknown>;
  if (entityType === 'documentAttachments') {
    const preview = typeof raw.previewDataUrl === 'string' ? raw.previewDataUrl : undefined;
    cleaned = sanitizeForFirestore({
      ...raw,
      previewDataUrl:
        preview &&
        preview.length <= MAX_FIRESTORE_PREVIEW_CHARS &&
        /^data:image\/(png|jpeg|webp);base64,/i.test(preview)
          ? preview
          : undefined,
    });
  } else if (entityType === 'aiChatThreads' && Array.isArray(raw.messages)) {
    cleaned = sanitizeForFirestore({
      ...raw,
      messages: (raw.messages as unknown[]).slice(-20),
    });
  } else {
    cleaned = sanitizeForFirestore(raw);
  }
  // Safety guard so no single normalized document can ever approach Firestore's 1 MiB limit
  if (JSON.stringify(cleaned).length > MAX_FIRESTORE_DOC_CHARS) {
    const trimmed: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(cleaned)) {
      if (typeof v === 'string' && v.length > 4_000) {
        trimmed[k] = v.slice(0, 4_000);
      } else if (Array.isArray(v) && v.length > 100) {
        trimmed[k] = v.slice(0, 100);
      } else {
        trimmed[k] = v;
      }
    }
    return trimmed;
  }
  return cleaned;
}

interface ExtractedRecord {
  bucket: 'journals' | 'approvals' | 'accountsRecords' | 'opsRecords';
  docId: string;
  entityType: string;
  payload: Record<string, unknown>;
}

/** Decomposes ErpState into individual normalized Firestore records (zero monolithic blobs). */
export function extractNormalizedRecords(state: ErpState): Map<string, ExtractedRecord> {
  const map = new Map<string, ExtractedRecord>();

  // 1. Immutable append-only journals
  for (const jv of state.journals) {
    const docId = sanitizeId(jv.id);
    const key = `journals:${docId}`;
    map.set(key, {
      bucket: 'journals',
      docId,
      entityType: 'journals',
      payload: sanitizeForFirestore(jv as unknown as Record<string, unknown>),
    });
  }

  // 2. Maker-Checker approvals
  for (const apr of state.approvals) {
    const docId = sanitizeId(apr.id);
    const key = `approvals:${docId}`;
    map.set(key, {
      bucket: 'approvals',
      docId,
      entityType: 'approvals',
      payload: sanitizeForFirestore(apr as unknown as Record<string, unknown>),
    });
  }

  // 3. Role-gated financial sub-ledger records
  for (const entityType of FINANCIAL_KEYS) {
    const arr = state[entityType] as unknown as Record<string, unknown>[];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      const recId = getItemPrimaryId(entityType, item);
      const docId = sanitizeId(`${entityType}__${recId}`);
      const key = `accountsRecords:${docId}`;
      map.set(key, {
        bucket: 'accountsRecords',
        docId,
        entityType,
        payload: compactPayload(entityType, item),
      });
    }
  }

  // 4. Operational per-record documents
  for (const entityType of OPS_KEYS) {
    const arr = state[entityType] as unknown as Record<string, unknown>[];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      const recId = getItemPrimaryId(entityType, item);
      const docId = sanitizeId(`${entityType}__${recId}`);
      const key = `opsRecords:${docId}`;
      map.set(key, {
        bucket: 'opsRecords',
        docId,
        entityType,
        payload: compactPayload(entityType, item),
      });
    }
  }

  // 5. Compact settings/config metadata document
  map.set('opsRecords:config__main', {
    bucket: 'opsRecords',
    docId: 'config__main',
    entityType: 'config',
    payload: buildConfigPayload(state),
  });

  return map;
}

export function computeRecordHashes(state: ErpState): Record<string, string> {
  const extracted = extractNormalizedRecords(state);
  const hashes: Record<string, string> = {};
  extracted.forEach((rec, key) => {
    hashes[key] = fingerprintPayload(rec.payload);
  });
  return hashes;
}

function upsertByKey<T extends Record<string, unknown>>(
  list: T[],
  incoming: T,
  idField: 'id' | 'vin' | 'partNumber'
): T[] {
  const idVal = incoming[idField];
  const idx = list.findIndex((item) => item[idField] === idVal);
  if (idx === -1) return [incoming, ...list];
  const copy = [...list];
  copy[idx] = incoming;
  return copy;
}

export function mergeNormalizedRecordsIntoState(
  baseState: ErpState,
  records: {
    journals?: JournalVoucher[];
    approvals?: ApprovalRequest[];
    scoped?: { entityType: string; payload: Record<string, unknown> }[];
  }
): ErpState {
  let next: ErpState = { ...baseState };

  if (records.journals && records.journals.length > 0) {
    let list = [...next.journals];
    for (const jv of records.journals) {
      list = upsertByKey(list as unknown as Record<string, unknown>[], jv as unknown as Record<string, unknown>, 'id') as unknown as JournalVoucher[];
    }
    next = { ...next, journals: list };
  }

  if (records.approvals && records.approvals.length > 0) {
    let list = [...next.approvals];
    for (const apr of records.approvals) {
      list = upsertByKey(list as unknown as Record<string, unknown>[], apr as unknown as Record<string, unknown>, 'id') as unknown as ApprovalRequest[];
    }
    next = { ...next, approvals: list };
  }

  if (records.scoped && records.scoped.length > 0) {
    const mutable = next as unknown as Record<string, unknown>;
    for (const entry of records.scoped) {
      if (entry.entityType === 'config') {
        Object.assign(mutable, entry.payload);
        continue;
      }
      const currentList = mutable[entry.entityType];
      if (!Array.isArray(currentList)) continue;
      const idField =
        entry.entityType === 'vehicles'
          ? 'vin'
          : entry.entityType === 'spareParts'
          ? 'partNumber'
          : 'id';
      mutable[entry.entityType] = upsertByKey(
        currentList as Record<string, unknown>[],
        entry.payload,
        idField
      );
    }
  }

  return next;
}

export function resolveCloudTenantId(user: User): string {
  return `TEN_${user.uid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

export async function bootstrapAndLoadCloudState(
  user: User,
  fallbackState: ErpState
): Promise<{
  tenantId: string;
  loadedState: ErpState;
  revisions: Record<string, number>;
  hashes: Record<string, string>;
  memberRole: UserRole;
  memberRoles: UserRole[];
}> {
  const tenantId = resolveCloudTenantId(user);
  const uid = user.uid;
  const assignedRole: UserRole = 'Sales Executive';

  const userPath = `users/${uid}`;
  const piiPath = `users/${uid}/private/info`;
  const tenantPath = `dealerships/${tenantId}`;
  const memberPath = `dealerships/${tenantId}/members/${uid}`;

  const userRef = doc(db, 'users', uid);
  const piiRef = doc(db, 'users', uid, 'private', 'info');
  const tenantRef = doc(db, 'dealerships', tenantId);
  const memberRef = doc(db, 'dealerships', tenantId, 'members', uid);

  // Verify Firestore connectivity lazily (non-blocking) once auth is active
  void testFirestoreConnection();

  // Fetch all 4 bootstrap documents in parallel (1 RTT instead of 4 sequential RTTs)
  let userSnap;
  let piiSnap;
  let tenantSnap;
  let memberSnap;
  try {
    [userSnap, piiSnap, tenantSnap, memberSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(piiRef),
      getDoc(tenantRef),
      getDoc(memberRef),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, tenantPath);
    throw err;
  }

  // Create any missing independent root/profile docs in parallel before member creation
  const rootBootstrapWrites: Promise<void>[] = [];
  if (!userSnap.exists()) {
    rootBootstrapWrites.push(
      setDoc(userRef, {
        uid,
        displayName: (user.displayName || 'Dealership User').slice(0, 100),
        role: assignedRole,
        roles: [assignedRole],
        tenantId,
        department: 'Showroom',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      })
    );
  }
  if (!piiSnap.exists()) {
    rootBootstrapWrites.push(
      setDoc(piiRef, {
        uid,
        email: (user.email || 'user@apextvs.in').slice(0, 160),
        phone: (user.phoneNumber || '').slice(0, 32),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, piiPath);
      })
    );
  }
  if (!tenantSnap.exists()) {
    rootBootstrapWrites.push(
      setDoc(tenantRef, {
        id: tenantId,
        dealershipName: fallbackState.dealershipName.slice(0, 120),
        dealerCode: fallbackState.dealerCode.slice(0, 40),
        city: fallbackState.branchCity.slice(0, 64),
        gstin: fallbackState.gstin.slice(0, 20),
        ownerUid: uid,
        closedPeriods: fallbackState.closedPeriods.slice(0, 24),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, tenantPath);
      })
    );
  }
  if (rootBootstrapWrites.length > 0) {
    await Promise.all(rootBootstrapWrites);
  }

  // Members rule checks exists(/dealerships/{tenantId}), so create member only after tenant exists
  let effectiveMemberRole: UserRole = 'Dealer Owner';
  let effectiveMemberRoles: UserRole[] = ['Dealer Owner'];
  if (!memberSnap.exists()) {
    try {
      await setDoc(memberRef, {
        uid,
        tenantId,
        role: 'Dealer Owner',
        roles: ['Dealer Owner'],
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, memberPath);
    }
  } else {
    const mData = memberSnap.data();
    if (typeof mData.role === 'string') {
      effectiveMemberRole = mData.role as UserRole;
    }
    if (Array.isArray(mData.roles) && mData.roles.length > 0) {
      effectiveMemberRoles = mData.roles as UserRole[];
    } else {
      effectiveMemberRoles = [effectiveMemberRole];
    }
  }

  const revisions: Record<string, number> = {};
  const loadedJournals: JournalVoucher[] = [];
  const loadedApprovals: ApprovalRequest[] = [];
  const loadedScoped: { entityType: string; payload: Record<string, unknown> }[] = [];

  try {
    const [jDocs, aDocs, accDocs, opsDocs] = await Promise.all([
      fetchAllTenantDocs(tenantId, 'journals'),
      fetchAllTenantDocs(tenantId, 'approvals'),
      fetchAllTenantDocs(tenantId, 'accountsRecords'),
      fetchAllTenantDocs(tenantId, 'opsRecords'),
    ]);

    jDocs.forEach((d) => {
      const data = d.data();
      if (data?.payload && typeof data.payload === 'object') {
        loadedJournals.push(data.payload as JournalVoucher);
        revisions[`journals:${d.id}`] = 1;
      }
    });
    aDocs.forEach((d) => {
      const data = d.data();
      if (data?.payload && typeof data.payload === 'object') {
        loadedApprovals.push(data.payload as ApprovalRequest);
        revisions[`approvals:${d.id}`] = typeof data.revision === 'number' ? data.revision : 1;
      }
    });
    accDocs.forEach((d) => {
      const data = d.data();
      if (typeof data?.entityType === 'string' && data?.payload && typeof data.payload === 'object') {
        loadedScoped.push({ entityType: data.entityType, payload: data.payload as Record<string, unknown> });
        revisions[`accountsRecords:${d.id}`] = typeof data.revision === 'number' ? data.revision : 1;
      }
    });
    opsDocs.forEach((d) => {
      const data = d.data();
      if (typeof data?.entityType === 'string' && data?.payload && typeof data.payload === 'object') {
        loadedScoped.push({ entityType: data.entityType, payload: data.payload as Record<string, unknown> });
        revisions[`opsRecords:${d.id}`] = typeof data.revision === 'number' ? data.revision : 1;
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `dealerships/${tenantId}/opsRecords`);
  }

  let loadedState = fallbackState;
  const hasNormalized =
    loadedJournals.length > 0 || loadedApprovals.length > 0 || loadedScoped.length > 0;

  if (hasNormalized) {
    loadedState = mergeNormalizedRecordsIntoState(fallbackState, {
      journals: loadedJournals,
      approvals: loadedApprovals,
      scoped: loadedScoped,
    });
  } else {
    // One-time read-only migration fallback from legacy slices if present
    try {
      const legacySnap = await getDocs(
        query(collection(db, 'dealerships', tenantId, 'slices'), where('tenantId', '==', tenantId), limit(10))
      );
      if (!legacySnap.empty) {
        const merged: Record<string, unknown> = { ...(fallbackState as unknown as Record<string, unknown>) };
        legacySnap.forEach((docSnap) => {
          const d = docSnap.data();
          if (d?.data && typeof d.data === 'object') {
            Object.assign(merged, d.data);
          }
        });
        loadedState = merged as unknown as ErpState;
      }
    } catch {
      // Legacy slices optional
    }
  }

  const hashes = computeRecordHashes(loadedState);
  return {
    tenantId,
    loadedState,
    revisions,
    hashes,
    memberRole: effectiveMemberRole,
    memberRoles: effectiveMemberRoles,
  };
}

export async function persistChangedRecords(
  user: User,
  tenantId: string,
  state: ErpState,
  prevHashes: Record<string, string>,
  revisions: Record<string, number>
): Promise<{
  nextHashes: Record<string, string>;
  nextRevisions: Record<string, number>;
  writes: number;
  conflicts: string[];
}> {
  const extracted = extractNormalizedRecords(state);
  const nextHashes: Record<string, string> = { ...prevHashes };
  const nextRevisions: Record<string, number> = { ...revisions };
  const conflicts: string[] = [];
  let writes = 0;

  // Guard cap per flush to avoid accidental bulk quota spikes
  const MAX_WRITES_PER_FLUSH = 25;
  const BATCH_CONCURRENCY = 5;

  // Collect changed records up to MAX_WRITES_PER_FLUSH before executing in bounded parallel batches
  const pending: Array<{ key: string; rec: ExtractedRecord; hash: string }> = [];
  for (const [key, rec] of extracted.entries()) {
    if (pending.length >= MAX_WRITES_PER_FLUSH) break;
    const hash = fingerprintPayload(rec.payload);
    if (prevHashes[key] === hash) continue;
    pending.push({ key, rec, hash });
  }

  if (pending.length === 0) {
    return { nextHashes, nextRevisions, writes: 0, conflicts };
  }

  const persistSingle = async ({
    key,
    rec,
    hash,
  }: {
    key: string;
    rec: ExtractedRecord;
    hash: string;
  }) => {
    if (rec.bucket === 'journals') {
      const path = `dealerships/${tenantId}/journals/${rec.docId}`;
      const jRef = doc(db, 'dealerships', tenantId, 'journals', rec.docId);
      try {
        const snap = await getDoc(jRef);
        if (!snap.exists()) {
          const jv = rec.payload as unknown as JournalVoucher;
          await setDoc(jRef, {
            id: rec.docId,
            tenantId,
            createdByUid: user.uid,
            voucherType: String(jv.voucherType || 'Journal Voucher').slice(0, 48),
            date: String(jv.date || '2026-12-06').slice(0, 20),
            payload: rec.payload,
            createdAt: serverTimestamp(),
          });
          writes += 1;
        }
        nextRevisions[key] = 1;
        nextHashes[key] = hash;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      return;
    }

    if (rec.bucket === 'approvals') {
      const path = `dealerships/${tenantId}/approvals/${rec.docId}`;
      const aRef = doc(db, 'dealerships', tenantId, 'approvals', rec.docId);
      const apr = rec.payload as unknown as ApprovalRequest;
      const expectedRev = nextRevisions[key];

      try {
        const resultRev = await runTransaction(db, async (tx) => {
          const snap = await tx.get(aRef);
          if (!snap.exists()) {
            tx.set(aRef, {
              id: rec.docId,
              tenantId,
              makerUid: user.uid,
              status: 'Pending Approval',
              revision: 1,
              payload: { ...rec.payload, makerUid: user.uid },
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return 1;
          }
          const existingData = snap.data();
          const serverRev = typeof existingData.revision === 'number' ? existingData.revision : 1;
          if (expectedRev !== undefined && serverRev > expectedRev) {
            throw new Error(`CONFLICT:${rec.docId}`);
          }
          const nextRev = serverRev + 1;
          const isFinal = apr.status === 'Approved' || apr.status === 'Rejected';
          const updateFields: Record<string, unknown> = {
            status: apr.status,
            revision: nextRev,
            updatedAt: serverTimestamp(),
          };
          if (isFinal) {
            updateFields.checkerUid = user.uid;
          }
          tx.update(aRef, updateFields);
          return nextRev;
        });
        nextRevisions[key] = resultRev;
        nextHashes[key] = hash;
        writes += 1;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
          conflicts.push(rec.docId);
        } else {
          handleFirestoreError(err, expectedRev ? OperationType.UPDATE : OperationType.CREATE, path);
        }
      }
      return;
    }

    // Per-record accountsRecords or opsRecords with strict revision == existing + 1 transaction
    const colName = rec.bucket;
    const path = `dealerships/${tenantId}/${colName}/${rec.docId}`;
    const docRef = doc(db, 'dealerships', tenantId, colName, rec.docId);
    const expectedRev = nextRevisions[key];

    try {
      const resultRev = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists()) {
          tx.set(docRef, {
            id: rec.docId,
            tenantId,
            entityType: rec.entityType,
            ownerUid: user.uid,
            updatedByUid: user.uid,
            revision: 1,
            payload: rec.payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return 1;
        }
        const existingData = snap.data();
        const serverRev = typeof existingData.revision === 'number' ? existingData.revision : 1;
        if (expectedRev !== undefined && serverRev > expectedRev) {
          throw new Error(`CONFLICT:${rec.docId}`);
        }
        const nextRev = serverRev + 1;
        tx.update(docRef, {
          payload: rec.payload,
          revision: nextRev,
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
        return nextRev;
      });
      nextRevisions[key] = resultRev;
      nextHashes[key] = hash;
      writes += 1;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
        conflicts.push(rec.docId);
      } else {
        handleFirestoreError(err, expectedRev ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    }
  };

  for (let i = 0; i < pending.length; i += BATCH_CONCURRENCY) {
    await Promise.all(pending.slice(i, i + BATCH_CONCURRENCY).map(persistSingle));
  }

  return { nextHashes, nextRevisions, writes, conflicts };
}

export function subscribeToCloudRecords(
  tenantId: string,
  onRemoteUpdate: (
    patch: {
      journals?: JournalVoucher[];
      approvals?: ApprovalRequest[];
      scoped?: { entityType: string; payload: Record<string, unknown> }[];
    },
    revisions: Record<string, number>,
    hashes: Record<string, string>
  ) => void,
  onError: (message: string) => void,
  initialRevisions: Record<string, number> = {},
  initialHashes: Record<string, string> = {}
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const handleErr = (path: string) => (err: unknown) => {
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      onError(wrapped instanceof Error ? wrapped.message : 'Live record sync error');
    }
  };

  unsubs.push(
    onSnapshot(
      query(collection(db, 'dealerships', tenantId, 'journals'), where('tenantId', '==', tenantId), limit(500)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.empty) return;
        const journals: JournalVoucher[] = [];
        const revs: Record<string, number> = {};
        const hashes: Record<string, string> = {};
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'added' || ch.type === 'modified') {
            const d = ch.doc.data();
            if (d?.payload && typeof d.payload === 'object') {
              const k = `journals:${ch.doc.id}`;
              const hash = fingerprintPayload(d.payload);
              if (initialRevisions[k] === 1 && initialHashes[k] === hash) return;
              journals.push(d.payload as JournalVoucher);
              revs[k] = 1;
              hashes[k] = hash;
              initialRevisions[k] = 1;
              initialHashes[k] = hash;
            }
          }
        });
        if (journals.length > 0) onRemoteUpdate({ journals }, revs, hashes);
      },
      handleErr(`dealerships/${tenantId}/journals`)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'dealerships', tenantId, 'approvals'), where('tenantId', '==', tenantId), limit(250)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.empty) return;
        const approvals: ApprovalRequest[] = [];
        const revs: Record<string, number> = {};
        const hashes: Record<string, string> = {};
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'added' || ch.type === 'modified') {
            const d = ch.doc.data();
            if (d?.payload && typeof d.payload === 'object') {
              const k = `approvals:${ch.doc.id}`;
              const rev = typeof d.revision === 'number' ? d.revision : 1;
              const hash = fingerprintPayload(d.payload);
              if (initialRevisions[k] === rev && initialHashes[k] === hash) return;
              approvals.push(d.payload as ApprovalRequest);
              revs[k] = rev;
              hashes[k] = hash;
              initialRevisions[k] = rev;
              initialHashes[k] = hash;
            }
          }
        });
        if (approvals.length > 0) onRemoteUpdate({ approvals }, revs, hashes);
      },
      handleErr(`dealerships/${tenantId}/approvals`)
    )
  );

  for (const colName of ['accountsRecords', 'opsRecords'] as const) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'dealerships', tenantId, colName), where('tenantId', '==', tenantId), limit(500)),
        (snap) => {
          if (snap.metadata.hasPendingWrites || snap.empty) return;
          const scoped: { entityType: string; payload: Record<string, unknown> }[] = [];
          const revs: Record<string, number> = {};
          const hashes: Record<string, string> = {};
          snap.docChanges().forEach((ch) => {
            if (ch.type === 'added' || ch.type === 'modified') {
              const d = ch.doc.data();
              if (typeof d?.entityType === 'string' && d?.payload && typeof d.payload === 'object') {
                const k = `${colName}:${ch.doc.id}`;
                const rev = typeof d.revision === 'number' ? d.revision : 1;
                const hash = fingerprintPayload(d.payload);
                if (initialRevisions[k] === rev && initialHashes[k] === hash) return;
                scoped.push({ entityType: d.entityType, payload: d.payload as Record<string, unknown> });
                revs[k] = rev;
                hashes[k] = hash;
                initialRevisions[k] = rev;
                initialHashes[k] = hash;
              }
            }
          });
          if (scoped.length > 0) onRemoteUpdate({ scoped }, revs, hashes);
        },
        handleErr(`dealerships/${tenantId}/${colName}`)
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function appendCloudAuditEvent(
  user: User,
  tenantId: string,
  event: { id: string; actorRole: string; module: string; action: string; outcome: string }
): Promise<void> {
  const safeId = event.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `AUD-${Date.now()}`;
  const path = `dealerships/${tenantId}/auditEvents/${safeId}`;
  try {
    await setDoc(doc(db, 'dealerships', tenantId, 'auditEvents', safeId), {
      id: safeId,
      tenantId,
      actorUid: user.uid,
      actorRole: event.actorRole.slice(0, 40),
      module: event.module.slice(0, 64),
      action: event.action.slice(0, 240),
      outcome: event.outcome.slice(0, 80),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function publishCloudAttendanceEvent(
  user: User,
  tenantId: string,
  alert: AdminAttendanceAlert
): Promise<void> {
  const safeId = alert.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `ALT-${Date.now()}`;
  const path = `dealerships/${tenantId}/attendanceEvents/${safeId}`;
  try {
    await setDoc(doc(db, 'dealerships', tenantId, 'attendanceEvents', safeId), {
      id: safeId,
      tenantId,
      actorUid: user.uid,
      employeeId: alert.employeeId.slice(0, 64),
      employeeName: alert.employeeName.slice(0, 100),
      role: alert.role,
      department: alert.department.slice(0, 64),
      eventType: alert.eventType,
      lat: Number(alert.lat),
      lng: Number(alert.lng),
      distanceMeters: Math.max(0, Math.min(5000000, Math.round(alert.distanceMeters))),
      withinGeofence: Boolean(alert.withinGeofence),
      message: alert.message.slice(0, 280),
      acknowledged: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function acknowledgeCloudAttendanceEvent(
  tenantId: string,
  eventId: string,
  acknowledgedBy: string
): Promise<void> {
  const safeId = eventId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `dealerships/${tenantId}/attendanceEvents/${safeId}`;
  try {
    await updateDoc(doc(db, 'dealerships', tenantId, 'attendanceEvents', safeId), {
      acknowledged: true,
      acknowledgedBy: acknowledgedBy.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Document may be a local seed alert not yet present in attendanceEvents
  }
}

export function subscribeToAttendanceEvents(
  tenantId: string,
  onEvents: (events: AdminAttendanceAlert[], newlyAdded: AdminAttendanceAlert[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const eventsPath = `dealerships/${tenantId}/attendanceEvents`;
  const q = query(
    collection(db, 'dealerships', tenantId, 'attendanceEvents'),
    where('tenantId', '==', tenantId),
    limit(25)
  );
  let initialized = false;
  return onSnapshot(
    q,
    (snapshot) => {
      const all: AdminAttendanceAlert[] = [];
      const added: AdminAttendanceAlert[] = [];
      const parseDoc = (d: Record<string, unknown>, id: string): AdminAttendanceAlert => {
        const created = d.createdAt as { toDate?: () => Date } | undefined;
        const dt = created?.toDate ? created.toDate() : new Date();
        const yyyy = dt.getFullYear();
        const mo = String(dt.getMonth() + 1).padStart(2, '0');
        const dd = String(dt.getDate()).padStart(2, '0');
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        return {
          id,
          timestamp: `${yyyy}-${mo}-${dd} ${hh}:${mm}`,
          isoTime: dt.toISOString(),
          employeeId: String(d.employeeId || ''),
          employeeName: String(d.employeeName || 'Staff'),
          role: (d.role as UserRole) || 'Sales Executive',
          department: String(d.department || 'Dealership'),
          eventType: (d.eventType as AdminAttendanceAlert['eventType']) || 'CHECK_IN',
          lat: Number(d.lat || 0),
          lng: Number(d.lng || 0),
          distanceMeters: Number(d.distanceMeters || 0),
          withinGeofence: Boolean(d.withinGeofence),
          message: String(d.message || ''),
          acknowledged: Boolean(d.acknowledged),
          acknowledgedBy: typeof d.acknowledgedBy === 'string' ? d.acknowledgedBy : undefined,
        };
      };

      snapshot.forEach((docSnap) => {
        all.push(parseDoc(docSnap.data() as Record<string, unknown>, docSnap.id));
      });

      if (initialized) {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' && !change.doc.metadata.hasPendingWrites) {
            added.push(parseDoc(change.doc.data() as Record<string, unknown>, change.doc.id));
          }
        });
      }
      initialized = true;
      all.sort((a, b) => b.isoTime.localeCompare(a.isoTime));
      onEvents(all, added);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, eventsPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped.message : 'Attendance stream error');
      }
    }
  );
}
