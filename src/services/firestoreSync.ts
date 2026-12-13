import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  Unsubscribe,
  writeBatch,
} from 'firebase/firestore';
import {
  AuditLogCategory,
  AuditLogEntry,
  Book,
  BookReservation,
  Category,
  Journal,
  LibraryDatabase,
  LibrarySettings,
  Loan,
  Member,
  NotificationRecord,
  Payment,
  Thesis,
} from '../types/library';
import { firestore, logFirestoreError, OperationType } from '../lib/firebase';

export const FIRESTORE_COLLECTIONS = {
  categories: 'categories',
  books: 'books',
  journals: 'journals',
  theses: 'theses',
  members: 'members',
  loans: 'loans',
  reservations: 'reservations',
  wishlists: 'wishlists',
  payments: 'payments',
  notifications: 'notifications',
  settings: 'settings',
} as const;

export const SETTINGS_DOC_ID = 'library';

const MAX_BATCH_OPS = 400;

export interface FirestoreWriteOp {
  type: 'set' | 'delete';
  collectionName: string;
  docId: string;
  data?: Record<string, unknown>;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

const VALID_AUDIT_CATEGORIES: AuditLogCategory[] = [
  'circulation',
  'members',
  'catalog',
  'payments',
  'settings',
  'system',
];

function isSystemSyncFirestoreDoc(data: Record<string, unknown>): boolean {
  return (
    data.isSystemSync === true ||
    (typeof data.id === 'string' && data.id.startsWith('sync-'))
  );
}

function isAuditLogFirestoreDoc(data: Record<string, unknown>): boolean {
  return (
    data.isAuditLog === true ||
    (typeof data.id === 'string' && data.id.startsWith('aud-'))
  );
}

export function auditLogToFirestoreDoc(entry: AuditLogEntry): Record<string, unknown> {
  return {
    id: entry.id,
    type: 'announcement',
    title: entry.action.slice(0, 240) || 'System Action',
    message: entry.details.slice(0, 1500) || entry.action,
    timestamp: entry.timestamp,
    read: true,
    targetRole: 'admin',
    isAuditLog: true,
    auditCategory: entry.category,
    auditAction: entry.action,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    entityLabel: entry.entityLabel,
  };
}

function firestoreDocToAuditLog(data: Record<string, unknown>): AuditLogEntry {
  const rawCategory = String(data.auditCategory || 'system') as AuditLogCategory;
  const category: AuditLogCategory = VALID_AUDIT_CATEGORIES.includes(rawCategory)
    ? rawCategory
    : 'system';
  const rawRole = String(data.actorRole || 'admin');
  const actorRole: AuditLogEntry['actorRole'] =
    rawRole === 'member' || rawRole === 'system' ? rawRole : 'admin';

  return {
    id: String(data.id || ''),
    category,
    action: String(data.auditAction || data.title || 'System Action'),
    details: String(data.message || ''),
    actorName: String(data.actorName || 'Administrator'),
    actorRole,
    entityLabel: typeof data.entityLabel === 'string' ? data.entityLabel : undefined,
    timestamp: String(data.timestamp || new Date().toISOString()),
  };
}

export function createAuditLogWriteOp(entry: AuditLogEntry): FirestoreWriteOp {
  return {
    type: 'set',
    collectionName: FIRESTORE_COLLECTIONS.notifications,
    docId: entry.id,
    data: auditLogToFirestoreDoc(entry),
  };
}

function partitionNotificationsAndAuditLogs(
  docs: Record<string, unknown>[]
): { notifications: NotificationRecord[]; auditLogs: AuditLogEntry[] } {
  const notifications: NotificationRecord[] = [];
  const auditLogs: AuditLogEntry[] = [];

  for (const data of docs) {
    if (isSystemSyncFirestoreDoc(data)) {
      continue;
    }
    if (isAuditLogFirestoreDoc(data)) {
      auditLogs.push(firestoreDocToAuditLog(data));
    } else {
      notifications.push(data as unknown as NotificationRecord);
    }
  }

  return {
    notifications: sortByTimestampDesc(notifications),
    auditLogs: sortByTimestampDesc(auditLogs),
  };
}

export async function commitFirestoreOps(ops: FirestoreWriteOp[]): Promise<void> {
  if (ops.length === 0) return;

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const ref = doc(firestore, op.collectionName, op.docId);
      if (op.type === 'set' && op.data) {
        batch.set(ref, stripUndefinedDeep(op.data));
      } else if (op.type === 'delete') {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, chunk[0]?.collectionName ?? null);
      throw error;
    }
  }
}

function buildSeedOps(db: LibraryDatabase): FirestoreWriteOp[] {
  const ops: FirestoreWriteOp[] = [
    {
      type: 'set',
      collectionName: FIRESTORE_COLLECTIONS.settings,
      docId: SETTINGS_DOC_ID,
      data: db.settings as unknown as Record<string, unknown>,
    },
  ];

  const pushCollection = <T extends { id: string }>(name: string, items: T[]) => {
    for (const item of items) {
      ops.push({
        type: 'set',
        collectionName: name,
        docId: item.id,
        data: item as unknown as Record<string, unknown>,
      });
    }
  };

  pushCollection(FIRESTORE_COLLECTIONS.categories, db.categories);
  pushCollection(FIRESTORE_COLLECTIONS.books, db.books);
  pushCollection(FIRESTORE_COLLECTIONS.journals, db.journals);
  pushCollection(FIRESTORE_COLLECTIONS.theses, db.theses);
  pushCollection(FIRESTORE_COLLECTIONS.members, db.members);
  pushCollection(FIRESTORE_COLLECTIONS.loans, db.loans);
  pushCollection(FIRESTORE_COLLECTIONS.reservations, db.reservations ?? []);
  pushCollection(FIRESTORE_COLLECTIONS.payments, db.payments);
  pushCollection(FIRESTORE_COLLECTIONS.notifications, db.notifications);

  for (const entry of db.auditLogs ?? []) {
    ops.push(createAuditLogWriteOp(entry));
  }

  for (const [memberId, bookIds] of Object.entries(db.wishlist ?? {})) {
    if (bookIds.length > 0) {
      ops.push({
        type: 'set',
        collectionName: FIRESTORE_COLLECTIONS.wishlists,
        docId: memberId,
        data: { memberId, bookIds },
      });
    }
  }

  return ops;
}

export async function seedDatabaseToFirestore(db: LibraryDatabase): Promise<void> {
  await commitFirestoreOps(buildSeedOps(db));
}

export async function replaceAllFirestoreDatabase(nextDb: LibraryDatabase): Promise<void> {
  const collectionNames = [
    FIRESTORE_COLLECTIONS.categories,
    FIRESTORE_COLLECTIONS.books,
    FIRESTORE_COLLECTIONS.journals,
    FIRESTORE_COLLECTIONS.theses,
    FIRESTORE_COLLECTIONS.members,
    FIRESTORE_COLLECTIONS.loans,
    FIRESTORE_COLLECTIONS.reservations,
    FIRESTORE_COLLECTIONS.wishlists,
    FIRESTORE_COLLECTIONS.payments,
    FIRESTORE_COLLECTIONS.notifications,
  ];

  const nextIdMap: Record<string, Set<string>> = {
    [FIRESTORE_COLLECTIONS.categories]: new Set(nextDb.categories.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.books]: new Set(nextDb.books.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.journals]: new Set(nextDb.journals.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.theses]: new Set(nextDb.theses.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.members]: new Set(nextDb.members.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.loans]: new Set(nextDb.loans.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.reservations]: new Set((nextDb.reservations ?? []).map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.wishlists]: new Set(
      Object.entries(nextDb.wishlist ?? {})
        .filter(([, ids]) => ids.length > 0)
        .map(([memberId]) => memberId)
    ),
    [FIRESTORE_COLLECTIONS.payments]: new Set(nextDb.payments.map((x) => x.id)),
    [FIRESTORE_COLLECTIONS.notifications]: new Set([
      ...nextDb.notifications.map((x) => x.id),
      ...(nextDb.auditLogs ?? []).map((x) => x.id),
    ]),
  };

  const deleteOps: FirestoreWriteOp[] = [];
  const snapshots = await Promise.all(
    collectionNames.map((name) => getDocs(collection(firestore, name)))
  );

  snapshots.forEach((snap, idx) => {
    const colName = collectionNames[idx];
    const keepIds = nextIdMap[colName];
    snap.forEach((docSnap) => {
      if (colName === FIRESTORE_COLLECTIONS.notifications && docSnap.id.startsWith('sync-')) {
        return;
      }
      if (!keepIds.has(docSnap.id)) {
        deleteOps.push({
          type: 'delete',
          collectionName: colName,
          docId: docSnap.id,
        });
      }
    });
  });

  await commitFirestoreOps([...deleteOps, ...buildSeedOps(nextDb)]);
}

function sortByCreatedDesc<T extends { createdAt?: string; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const cmp = (b.createdAt || '').localeCompare(a.createdAt || '');
    return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
  });
}

function sortByTimestampDesc<T extends { timestamp?: string; id: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const cmp = (b.timestamp || '').localeCompare(a.timestamp || '');
    return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
  });
}

function sortByDateFieldDesc<T extends { id: string }>(
  items: T[],
  picker: (item: T) => string | null | undefined
): T[] {
  return [...items].sort((a, b) => {
    const cmp = (picker(b) || '').localeCompare(picker(a) || '');
    return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
  });
}

export async function loadDatabaseFromFirestore(): Promise<LibraryDatabase | null> {
  const settingsRef = doc(firestore, FIRESTORE_COLLECTIONS.settings, SETTINGS_DOC_ID);
  let settingsSnap;
  try {
    settingsSnap = await getDoc(settingsRef);
  } catch (error) {
    logFirestoreError(
      error,
      OperationType.GET,
      `${FIRESTORE_COLLECTIONS.settings}/${SETTINGS_DOC_ID}`
    );
    throw error;
  }

  if (!settingsSnap.exists()) {
    return null;
  }

  try {
    const [
      categoriesSnap,
      booksSnap,
      journalsSnap,
      thesesSnap,
      membersSnap,
      loansSnap,
      reservationsSnap,
      wishlistsSnap,
      paymentsSnap,
      notificationsSnap,
    ] = await Promise.all([
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.categories)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.books)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.journals)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.theses)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.members)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.loans)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.reservations)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.wishlists)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.payments)),
      getDocs(collection(firestore, FIRESTORE_COLLECTIONS.notifications)),
    ]);

    const wishlist: Record<string, string[]> = {};
    wishlistsSnap.forEach((d) => {
      const data = d.data() as { bookIds?: unknown };
      if (Array.isArray(data.bookIds)) {
        wishlist[d.id] = data.bookIds.filter((id): id is string => typeof id === 'string');
      }
    });

    const { notifications, auditLogs } = partitionNotificationsAndAuditLogs(
      notificationsSnap.docs.map((d) => d.data() as Record<string, unknown>)
    );

    return {
      settings: settingsSnap.data() as LibrarySettings,
      categories: [...categoriesSnap.docs.map((d) => d.data() as Category)].sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
      books: sortByCreatedDesc(booksSnap.docs.map((d) => d.data() as Book)),
      journals: sortByCreatedDesc(journalsSnap.docs.map((d) => d.data() as Journal)),
      theses: sortByCreatedDesc(thesesSnap.docs.map((d) => d.data() as Thesis)),
      members: sortByDateFieldDesc(
        membersSnap.docs.map((d) => d.data() as Member),
        (m) => m.registrationDate
      ),
      loans: sortByDateFieldDesc(
        loansSnap.docs.map((d) => d.data() as Loan),
        (l) => l.issueDate
      ),
      reservations: sortByDateFieldDesc(
        reservationsSnap.docs.map((d) => d.data() as BookReservation),
        (r) => r.requestedAt
      ),
      wishlist,
      payments: sortByDateFieldDesc(
        paymentsSnap.docs.map((d) => d.data() as Payment),
        (p) => p.paidAt || p.id
      ),
      notifications,
      auditLogs,
    };
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, 'library_collections');
    throw error;
  }
}

export function subscribeToFirestoreDatabase(
  onPatch: (patch: Partial<LibraryDatabase>) => void,
  onError: (error: unknown, path: string) => void
): () => void {
  const unsubscribers: Unsubscribe[] = [];

  unsubscribers.push(
    onSnapshot(
      doc(firestore, FIRESTORE_COLLECTIONS.settings, SETTINGS_DOC_ID),
      (snap) => {
        if (snap.exists()) {
          onPatch({ settings: snap.data() as LibrarySettings });
        }
      },
      (err) => {
        const path = `${FIRESTORE_COLLECTIONS.settings}/${SETTINGS_DOC_ID}`;
        logFirestoreError(err, OperationType.GET, path);
        onError(err, path);
      }
    )
  );

  const watchArrayCollection = <T, K extends keyof LibraryDatabase>(
    collectionName: string,
    key: K,
    sorter?: (items: T[]) => T[]
  ) => {
    unsubscribers.push(
      onSnapshot(
        collection(firestore, collectionName),
        (snap) => {
          const rawItems = snap.docs.map((d) => d.data() as T);
          const finalItems = sorter ? sorter(rawItems) : rawItems;
          onPatch({ [key]: finalItems } as Partial<LibraryDatabase>);
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, collectionName);
          onError(err, collectionName);
        }
      )
    );
  };

  watchArrayCollection<Category, 'categories'>(
    FIRESTORE_COLLECTIONS.categories,
    'categories',
    (items) => [...items].sort((a, b) => a.name.localeCompare(b.name))
  );
  watchArrayCollection<Book, 'books'>(
    FIRESTORE_COLLECTIONS.books,
    'books',
    sortByCreatedDesc
  );
  watchArrayCollection<Journal, 'journals'>(
    FIRESTORE_COLLECTIONS.journals,
    'journals',
    sortByCreatedDesc
  );
  watchArrayCollection<Thesis, 'theses'>(
    FIRESTORE_COLLECTIONS.theses,
    'theses',
    sortByCreatedDesc
  );
  watchArrayCollection<Member, 'members'>(
    FIRESTORE_COLLECTIONS.members,
    'members',
    (items) => sortByDateFieldDesc(items, (m) => m.registrationDate)
  );
  watchArrayCollection<Loan, 'loans'>(
    FIRESTORE_COLLECTIONS.loans,
    'loans',
    (items) => sortByDateFieldDesc(items, (l) => l.issueDate)
  );
  watchArrayCollection<BookReservation, 'reservations'>(
    FIRESTORE_COLLECTIONS.reservations,
    'reservations',
    (items) => sortByDateFieldDesc(items, (r) => r.requestedAt)
  );
  watchArrayCollection<Payment, 'payments'>(
    FIRESTORE_COLLECTIONS.payments,
    'payments',
    (items) => sortByDateFieldDesc(items, (p) => p.paidAt || p.id)
  );
  unsubscribers.push(
    onSnapshot(
      collection(firestore, FIRESTORE_COLLECTIONS.notifications),
      (snap) => {
        const { notifications, auditLogs } = partitionNotificationsAndAuditLogs(
          snap.docs.map((d) => d.data() as Record<string, unknown>)
        );
        onPatch({ notifications, auditLogs });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.notifications);
        onError(err, FIRESTORE_COLLECTIONS.notifications);
      }
    )
  );

  unsubscribers.push(
    onSnapshot(
      collection(firestore, FIRESTORE_COLLECTIONS.wishlists),
      (snap) => {
        const wishlist: Record<string, string[]> = {};
        snap.forEach((d) => {
          const data = d.data() as { bookIds?: unknown };
          if (Array.isArray(data.bookIds)) {
            wishlist[d.id] = data.bookIds.filter((id): id is string => typeof id === 'string');
          }
        });
        onPatch({ wishlist });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, FIRESTORE_COLLECTIONS.wishlists);
        onError(err, FIRESTORE_COLLECTIONS.wishlists);
      }
    )
  );

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}
