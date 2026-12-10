import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  AuditLogCategory,
  AuditLogEntry,
  AuthSession,
  Book,
  BookReservation,
  Category,
  Journal,
  LibraryDatabase,
  LibrarySettings,
  Loan,
  Member,
  NotificationRecord,
  NotificationType,
  Payment,
  Thesis,
  ToastMessage,
} from '../types/library';
import { createSeedDatabase } from '../data/seedData';
import {
  addDaysISO,
  computeLoanFine,
  diffDays,
  generateId,
  MAX_LOAN_RENEWALS,
  todayISO,
  validateLibraryBackup,
} from '../utils/libraryHelpers';
import {
  ensureFirebaseAuth,
  initFirebaseAnalytics,
  isPermissionDeniedError,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  commitFirestoreOps,
  createAuditLogWriteOp,
  FIRESTORE_COLLECTIONS,
  FirestoreWriteOp,
  loadDatabaseFromFirestore,
  replaceAllFirestoreDatabase,
  seedDatabaseToFirestore,
  SETTINGS_DOC_ID,
  subscribeToFirestoreDatabase,
} from '../services/firestoreSync';

const SESSION_STORAGE_KEY = 'folio_lms_session_v1';

interface ActionResult {
  ok: boolean;
  message: string;
}

export type DbErrorType = 'auth-disabled' | 'permission-denied' | 'connection' | null;

interface LibraryContextValue {
  db: LibraryDatabase;
  isDbLoading: boolean;
  dbError: string | null;
  dbErrorType: DbErrorType;
  retryDbConnection: () => void;
  session: AuthSession | null;
  toasts: ToastMessage[];
  showToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;

  login: (email: string, password: string) => ActionResult;
  logout: () => void;

  // Books
  addBook: (book: Omit<Book, 'id' | 'createdAt'>) => ActionResult;
  updateBook: (id: string, updates: Partial<Omit<Book, 'id' | 'createdAt'>>) => ActionResult;
  deleteBook: (id: string) => ActionResult;

  // Categories
  addCategory: (cat: Omit<Category, 'id' | 'createdAt'>) => ActionResult;
  updateCategory: (id: string, updates: Partial<Omit<Category, 'id' | 'createdAt'>>) => ActionResult;
  deleteCategory: (id: string, reassignToId?: string) => ActionResult;

  // Journals
  addJournal: (journal: Omit<Journal, 'id' | 'createdAt'>) => ActionResult;
  updateJournal: (id: string, updates: Partial<Omit<Journal, 'id' | 'createdAt'>>) => ActionResult;
  deleteJournal: (id: string) => ActionResult;

  // Theses
  addThesis: (thesis: Omit<Thesis, 'id' | 'createdAt'>) => ActionResult;
  updateThesis: (id: string, updates: Partial<Omit<Thesis, 'id' | 'createdAt'>>) => ActionResult;
  deleteThesis: (id: string) => ActionResult;

  // Members
  addMember: (member: Omit<Member, 'id'>) => ActionResult;
  updateMember: (id: string, updates: Partial<Omit<Member, 'id'>>) => ActionResult;
  toggleMemberStatus: (id: string) => ActionResult;
  deleteMember: (id: string) => ActionResult;

  // Issue, Return & Renewal
  issueBook: (payload: {
    bookId: string;
    memberId: string;
    issueDate: string;
    expectedReturnDate: string;
  }) => ActionResult;
  returnBook: (payload: { loanId: string; actualReturnDate: string }) => ActionResult;
  renewBook: (loanId: string) => ActionResult;

  // Reservations & Wishlist
  reserveBook: (bookId: string, memberId: string) => ActionResult;
  cancelReservation: (id: string) => ActionResult;
  fulfillReservation: (id: string) => ActionResult;
  toggleWishlist: (memberId: string, bookId: string) => void;

  // Fines & Payments
  payFine: (loanId: string, method: string) => ActionResult;

  // Notifications
  sendNotification: (payload: {
    title: string;
    message: string;
    type: NotificationType;
    targetRole: 'admin' | 'member' | 'all';
    memberId?: string;
  }) => ActionResult;
  markNotificationRead: (id: string, read?: boolean) => void;
  markAllNotificationsRead: () => void;
  clearReadNotifications: () => void;
  scanDeadlinesForNotifications: () => number;

  // Audit Logs
  recordAuditLog: (payload: {
    category: AuditLogCategory;
    action: string;
    details: string;
    entityLabel?: string;
  }) => void;
  clearAuditLogs: () => void;
  backfillAuditLogs: () => void;

  // Settings & Data Management
  updateSettings: (updates: Partial<LibrarySettings>) => ActionResult;
  updateAdminPassword: (currentPassword: string, newPassword: string) => ActionResult;
  importBackup: (rawData: unknown) => ActionResult;
  resetToDemoData: () => void;
  clearAllData: () => void;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

const LEGACY_MEMBER_MIGRATIONS: Record<
  string,
  { fullName: string; email: string; phone: string }
> = {
  'Elena Vance': {
    fullName: 'Suraya Sharmin Moni Sinthia',
    email: 'suraya.sinthia@pundrauniversity.edu.bd',
    phone: '+880 1712-348910',
  },
  'Tanvir Ahmed': {
    fullName: 'Suraya Sharmin Moni Sinthia',
    email: 'suraya.sinthia@pundrauniversity.edu.bd',
    phone: '+880 1712-348910',
  },
  'Marcus Sterling': {
    fullName: 'Nusrat Jahan',
    email: 'nusrat.jahan@pundrauniversity.edu.bd',
    phone: '+880 1819-394420',
  },
  'Priya Nair': {
    fullName: 'Farhana Rahman',
    email: 'farhana.rahman@pundrauniversity.edu.bd',
    phone: '+880 1914-487731',
  },
  'Lucas Moretti': {
    fullName: 'Mehedi Hasan',
    email: 'mehedi.hasan@pundrauniversity.edu.bd',
    phone: '+880 1615-613392',
  },
  'Nadia Al-Mansoor': {
    fullName: 'Sadia Afrin',
    email: 'sadia.afrin@pundrauniversity.edu.bd',
    phone: '+880 1756-721145',
  },
  'Daniel Osei': {
    fullName: 'Rafiqul Islam',
    email: 'rafiqul.islam@pundrauniversity.edu.bd',
    phone: '+880 1534-849023',
  },
};

const LEGACY_DEPARTMENT_MIGRATIONS: Record<string, string> = {
  'Computer Science & Engineering': 'Computer Science & Engineering (CSE)',
  'Economics': 'Business Administration (BBA)',
  'Applied Sciences': 'Department of Public Health',
  'History & Archives': 'Electrical & Electronic Engineering (EEE)',
  'Philosophy & Ethics': 'Department of Law',
  'English Literature': 'Department of English',
};

const LEGACY_PERSON_NAME_MAP: Record<string, string> = {
  'Elena Vance': 'Suraya Sharmin Moni Sinthia',
  'Tanvir Ahmed': 'Suraya Sharmin Moni Sinthia',
  'Marcus Sterling': 'Nusrat Jahan',
  'Priya Nair': 'Farhana Rahman',
  'Lucas Moretti': 'Mehedi Hasan',
  'Nadia Al-Mansoor': 'Sadia Afrin',
  'Daniel Osei': 'Rafiqul Islam',
  'Sora Watanabe': 'Tasnim Tabassum',
  'Prof. Arthur Pendelton': 'Prof. Dr. Kamrul Islam',
  'Prof. David Chen': 'Prof. Dr. Ashraful Alam',
  'Dr. Evelyn Thorne': 'Dr. Farzana Yasmin',
  'Prof. Dr. Mahmudul Hasan': 'Md. Abdul Karim',
};

function normalizeDatabase(raw: LibraryDatabase): LibraryDatabase {
  const settings = { ...raw.settings };
  const wasLegacyDollar = settings.currencySymbol === '$';

  if (
    settings.libraryName === 'Folio Central Library' ||
    settings.libraryName === 'PUB Central Library'
  ) {
    settings.libraryName = 'Pundra University Central Library';
  }
  if (settings.libraryCode === 'FCL-01' || settings.libraryCode === 'PUB-CL-01') {
    settings.libraryCode = 'PUB-LIB-01';
  }
  if (
    settings.contactEmail === 'desk@foliolibrary.org' ||
    settings.contactEmail === 'desk@publibrary.edu' ||
    settings.contactEmail === 'desk@publibrary.edu.bd'
  ) {
    settings.contactEmail = 'library@pundrauniversity.edu.bd';
  }
  if (
    settings.adminEmail === 'admin@foliolibrary.org' ||
    settings.adminEmail === 'admin@publibrary.edu'
  ) {
    settings.adminEmail = 'library@pundrauniversity.edu.bd';
  }
  if (
    !settings.contactPhone ||
    settings.contactPhone === '+1 (555) 200-4800' ||
    settings.contactPhone === '+880 1711-204800'
  ) {
    settings.contactPhone = '+880 1313-377056, +880 1713-377076';
  }
  if (
    !settings.address ||
    settings.address === '420 University Way, Academic Commons' ||
    settings.address === 'House 42, Road 11, Banani, Dhaka-1213, Bangladesh'
  ) {
    settings.address =
      'Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800, Bangladesh';
  }
  if (
    settings.adminName === 'Dr. Clara Hayes' ||
    settings.adminName === 'Prof. Dr. Mahmudul Hasan'
  ) {
    settings.adminName = 'Md. Abdul Karim';
  }
  if (!settings.adminId || settings.adminId === 'PUB-ADM-001') {
    settings.adminId = 'PUB-LIB-ADM-01';
  }
  if (
    !settings.adminDesignation ||
    settings.adminDesignation === 'Chief University Librarian'
  ) {
    settings.adminDesignation = 'Assistant Librarian';
  }
  if (
    !settings.adminPhone ||
    settings.adminPhone === '+1 (555) 200-4810' ||
    settings.adminPhone === '+880 1711-204810'
  ) {
    settings.adminPhone = '+880 1313-377056';
  }
  if (
    !settings.adminOffice ||
    settings.adminOffice === 'Central Wing, Room 204' ||
    settings.adminOffice === 'Academic Building, 2nd Floor, Room 204'
  ) {
    settings.adminOffice = 'Central Digital Library, Main Building, Gokul, Bogura';
  }
  if (!settings.adminJoinedDate) {
    settings.adminJoinedDate = '2021-08-15';
  }
  if (
    !settings.adminBio ||
    settings.adminBio.includes('for PUB Central Library.')
  ) {
    settings.adminBio =
      'Oversees circulation desk operations, OPAC catalog governance, printed & e-book acquisitions, academic journals, and thesis archiving at Pundra University of Science & Technology Central Library (library.pundrauniversity.ac.bd). Library Office Administrator: Most. Rehena Khatun (+880 1571-786959).';
  }
  if (!settings.adminPassword) {
    settings.adminPassword = 'admin123';
  }
  if (wasLegacyDollar || !settings.currencySymbol) {
    settings.currencySymbol = '৳';
    if (settings.fineRatePerDay === 2) {
      settings.fineRatePerDay = 20;
    }
  }
  if (settings.notifications?.smsProvider === 'Twilio SMS (Demo Mode)') {
    settings.notifications = {
      ...settings.notifications,
      smsProvider: 'BD Bulk SMS Gateway (Configured)',
    };
  }
  if (
    settings.notifications?.emailProvider === 'SMTP Relay (Demo Mode)' ||
    settings.notifications?.emailProvider === 'SMTP Relay (PUB Mail Server)'
  ) {
    settings.notifications = {
      ...settings.notifications,
      emailProvider: 'PUB Mail Server (library@pundrauniversity.edu.bd)',
    };
  }

  const members = (raw.members ?? []).map((m) => {
    const isInitialLegacyMember =
      m.id === 'mem-01' &&
      (m.fullName === 'Elena Vance' ||
        m.fullName === 'Tanvir Ahmed' ||
        m.memberCode === 'MEM-1001');
    if (isInitialLegacyMember) {
      return {
        ...m,
        memberCode: '0322310205101038',
        fullName: 'Suraya Sharmin Moni Sinthia',
        email:
          m.email.endsWith('@university.edu') ||
          m.email.startsWith('tanvir.ahmed@') ||
          m.email.startsWith('elena.')
            ? 'suraya.sinthia@pundrauniversity.edu.bd'
            : m.email,
        phone: m.phone.startsWith('+1 (555)') ? '+880 1712-348910' : m.phone,
        department: 'Department of CSE, PUB',
        semester: m.semester || '8th',
        currentSession: m.currentSession || 'Summer 26',
      };
    }

    const legacy = LEGACY_MEMBER_MIGRATIONS[m.fullName];
    let nextEmail = m.email;
    if (legacy && nextEmail.endsWith('@university.edu')) {
      nextEmail = legacy.email;
    } else if (nextEmail.endsWith('@pub.edu.bd')) {
      nextEmail = nextEmail.replace('@pub.edu.bd', '@pundrauniversity.edu.bd');
    }
    const nextDept = LEGACY_DEPARTMENT_MIGRATIONS[m.department] ?? m.department;
    if (!legacy && nextEmail === m.email && nextDept === m.department) return m;
    return {
      ...m,
      fullName: legacy ? legacy.fullName : m.fullName,
      email: nextEmail,
      phone: legacy && m.phone.startsWith('+1 (555)') ? legacy.phone : m.phone,
      department: nextDept,
    };
  });

  const theses = (raw.theses ?? []).map((t) => ({
    ...t,
    researcher: LEGACY_PERSON_NAME_MAP[t.researcher] ?? t.researcher,
    supervisor: LEGACY_PERSON_NAME_MAP[t.supervisor] ?? t.supervisor,
    department: LEGACY_DEPARTMENT_MIGRATIONS[t.department] ?? t.department,
  }));

  const loans = (raw.loans ?? []).map((l) => {
    if (
      wasLegacyDollar &&
      (l.id === 'ln-07' || l.id === 'ln-08' || l.id === 'ln-12') &&
      (l.fineAmount === 4 || l.fineAmount === 2)
    ) {
      return { ...l, fineAmount: l.fineAmount * 10 };
    }
    return l;
  });

  const payments = (raw.payments ?? []).map((p) => {
    let next = p;
    if (next.method === 'Demo Card') {
      next = { ...next, method: 'bKash (01712-348910)' };
    }
    if (
      wasLegacyDollar &&
      (next.id === 'pay-01' || next.id === 'pay-02' || next.id === 'pay-03') &&
      (next.amount === 4 || next.amount === 2)
    ) {
      next = { ...next, amount: next.amount * 10 };
    }
    return next;
  });

  const notifications = (raw.notifications ?? []).map((n) => {
    let msg = n.message;
    for (const [oldName, newName] of Object.entries(LEGACY_PERSON_NAME_MAP)) {
      if (msg.includes(oldName)) {
        msg = msg.split(oldName).join(newName);
      }
    }
    if (wasLegacyDollar && msg.includes('$4.00')) {
      msg = msg.split('$4.00').join('৳40.00');
    }
    return msg === n.message ? n : { ...n, message: msg };
  });

  const auditLogs = (Array.isArray(raw.auditLogs) ? raw.auditLogs : []).map((a) => {
    const nextActor = LEGACY_PERSON_NAME_MAP[a.actorName] ?? a.actorName;
    let nextDetails = a.details;
    for (const [oldName, newName] of Object.entries(LEGACY_PERSON_NAME_MAP)) {
      if (nextDetails.includes(oldName)) {
        nextDetails = nextDetails.split(oldName).join(newName);
      }
    }
    if (nextDetails.includes('(MEM-1001)')) {
      nextDetails = nextDetails.split('(MEM-1001)').join('(0322310205101038)');
    }
    if (nextActor === a.actorName && nextDetails === a.details) return a;
    return { ...a, actorName: nextActor, details: nextDetails };
  });

  const seedDefaults = createSeedDatabase();
  const LEGACY_CATEGORY_NAMES = new Set([
    'Computer Science',
    'Literature & Fiction',
    'History & Archives',
    'Economics & Policy',
    'Applied Sciences',
    'Philosophy & Ethics',
  ]);
  const categories = (raw.categories ?? []).map((c) => {
    if (!LEGACY_CATEGORY_NAMES.has(c.name)) return c;
    const match = seedDefaults.categories.find((sc) => sc.id === c.id);
    return match ? { ...c, name: match.name, description: match.description, shelfPrefix: match.shelfPrefix } : c;
  });

  const LEGACY_JOURNAL_TITLES = new Set([
    'Journal of Distributed Computing Systems',
    'Quarterly Review of Macroeconomic Policy',
    'Comparative Literary Modernism',
    'Frontiers in Computational Biology',
    'Archives of Contemporary Ethics',
  ]);
  const journals = (raw.journals ?? []).map((j) => {
    if (!LEGACY_JOURNAL_TITLES.has(j.title)) return j;
    const match = seedDefaults.journals.find((sj) => sj.id === j.id);
    return match
      ? {
          ...j,
          title: match.title,
          author: match.author,
          publisher: match.publisher,
          volume: match.volume,
          issue: match.issue,
          publicationYear: match.publicationYear,
        }
      : j;
  });

  return {
    ...raw,
    settings,
    categories,
    journals,
    members,
    theses,
    loans,
    payments,
    notifications,
    auditLogs,
    reservations: Array.isArray(raw.reservations) ? raw.reservations : [],
    wishlist:
      raw.wishlist && typeof raw.wishlist === 'object' && !Array.isArray(raw.wishlist)
        ? raw.wishlist
        : {},
  };
}

function createEmptyShellDatabase(): LibraryDatabase {
  const base = normalizeDatabase(createSeedDatabase());
  return {
    ...base,
    categories: [],
    books: [],
    journals: [],
    theses: [],
    members: [],
    loans: [],
    reservations: [],
    wishlist: {},
    payments: [],
    notifications: [],
    auditLogs: [],
  };
}

function loadInitialSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && (parsed.role === 'admin' || parsed.role === 'member')) {
        return parsed;
      }
    }
  } catch {
    // Ignore invalid session
  }
  return null;
}

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<LibraryDatabase>(createEmptyShellDatabase);
  const [isDbLoading, setIsDbLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [dbErrorType, setDbErrorType] = useState<DbErrorType>(null);
  const [reconnectTick, setReconnectTick] = useState(0);
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const dbReadyRef = useRef(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastMessage['type'], message: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => {
        dismissToast(id);
      }, 3600);
    },
    [dismissToast]
  );

  const retryDbConnection = useCallback(() => {
    setDbError(null);
    setDbErrorType(null);
    setIsDbLoading(true);
    setReconnectTick((n) => n + 1);
  }, []);

  // Helper to persist direct atomic Firestore mutations sequentially
  const persistOps = useCallback(
    (ops: FirestoreWriteOp[], errorContext = 'Database write failed.') => {
      if (ops.length === 0) return;
      writeQueueRef.current = writeQueueRef.current
        .then(() => commitFirestoreOps(ops))
        .catch((error) => {
          const msg = isPermissionDeniedError(error)
            ? 'Firestore permission denied. Verify your Firestore Security Rules & Anonymous Auth in Firebase Console.'
            : `${errorContext} Please check your connection and try again.`;
          showToast('error', msg);
          // Re-fetch authoritative state from Firestore on failed write
          void loadDatabaseFromFirestore()
            .then((fresh) => {
              if (fresh) {
                setDb(normalizeDatabase(fresh));
              }
            })
            .catch(() => {
              // Ignore follow-up read error
            });
        });
    },
    [showToast]
  );

  // Build structured real-time audit log record
  const buildAuditEntry = useCallback(
    (
      category: AuditLogCategory,
      action: string,
      details: string,
      entityLabel?: string,
      actorOverride?: { name: string; role: AuditLogEntry['actorRole'] }
    ): AuditLogEntry => ({
      id: generateId('aud'),
      category,
      action,
      details,
      actorName: actorOverride?.name ?? session?.name ?? db.settings.adminName ?? 'Administrator',
      actorRole: actorOverride?.role ?? session?.role ?? 'admin',
      entityLabel,
      timestamp: new Date().toISOString(),
    }),
    [db.settings.adminName, session?.name, session?.role]
  );

  const recordAuditLog = useCallback(
    (payload: {
      category: AuditLogCategory;
      action: string;
      details: string;
      entityLabel?: string;
    }) => {
      const entry = buildAuditEntry(
        payload.category,
        payload.action,
        payload.details,
        payload.entityLabel
      );
      setDb((prev) => ({
        ...prev,
        auditLogs: [entry, ...(prev.auditLogs ?? [])],
      }));
      persistOps([createAuditLogWriteOp(entry)], 'Failed to save audit log to Firestore.');
    },
    [buildAuditEntry, persistOps]
  );

  const clearAuditLogs = useCallback(() => {
    const existing = db.auditLogs ?? [];
    if (existing.length === 0) {
      showToast('info', 'Audit log is already empty.');
      return;
    }
    setDb((prev) => ({
      ...prev,
      auditLogs: [],
    }));
    persistOps(
      existing.map((entry) => ({
        type: 'delete',
        collectionName: FIRESTORE_COLLECTIONS.notifications,
        docId: entry.id,
      })),
      'Failed to clear audit logs in Firestore.'
    );
    showToast('info', `Cleared ${existing.length} audit log record(s).`);
  }, [db.auditLogs, persistOps, showToast]);

  const backfillAuditLogs = useCallback(() => {
    const generated: AuditLogEntry[] = [];
    const adminName = db.settings.adminName || 'Administrator';

    db.loans.slice(0, 6).forEach((loan, idx) => {
      const book = db.books.find((b) => b.id === loan.bookId);
      const member = db.members.find((m) => m.id === loan.memberId);
      const isReturned = loan.status === 'Returned';
      const dateStr = (isReturned ? loan.actualReturnDate : loan.issueDate) || todayISO();
      generated.push({
        id: generateId(`audbf${idx}`),
        category: 'circulation',
        action: isReturned ? 'Book Returned' : 'Book Issued',
        details: isReturned
          ? `Checked in "${book?.title ?? 'Book'}" from ${member?.fullName ?? 'Member'} (${member?.memberCode ?? loan.memberId}).`
          : `Issued "${book?.title ?? 'Book'}" to ${member?.fullName ?? 'Member'} (${member?.memberCode ?? loan.memberId}), due ${loan.expectedReturnDate}.`,
        actorName: adminName,
        actorRole: 'admin',
        entityLabel: book?.title ?? loan.bookId,
        timestamp: `${dateStr}T10:${String(10 + idx).padStart(2, '0')}:00`,
      });
    });

    db.members.slice(0, 3).forEach((member, idx) => {
      generated.push({
        id: generateId(`audmb${idx}`),
        category: 'members',
        action: 'Member Registered',
        details: `Registered member ${member.fullName} (${member.memberCode}) in ${member.department}.`,
        actorName: adminName,
        actorRole: 'admin',
        entityLabel: member.memberCode,
        timestamp: `${member.registrationDate || todayISO()}T09:${String(15 + idx).padStart(2, '0')}:00`,
      });
    });

    db.payments
      .filter((p) => p.status === 'Paid')
      .slice(0, 2)
      .forEach((p, idx) => {
        const member = db.members.find((m) => m.id === p.memberId);
        const book = db.books.find((b) => b.id === p.bookId);
        generated.push({
          id: generateId(`audpy${idx}`),
          category: 'payments',
          action: 'Fine Payment Settled',
          details: `Settled ${db.settings.currencySymbol}${p.amount.toFixed(2)} for ${member?.fullName ?? 'Member'} on "${book?.title ?? 'Book'}" via ${p.method} (${p.referenceCode}).`,
          actorName: adminName,
          actorRole: 'admin',
          entityLabel: p.referenceCode,
          timestamp: `${p.paidAt || todayISO()}T12:${String(20 + idx).padStart(2, '0')}:00`,
        });
      });

    if (generated.length === 0) {
      showToast('info', 'No historical records available to backfill.');
      return;
    }

    const sorted = [...generated].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    setDb((prev) => ({
      ...prev,
      auditLogs: [...sorted, ...(prev.auditLogs ?? [])],
    }));
    persistOps(
      sorted.map((entry) => createAuditLogWriteOp(entry)),
      'Failed to backfill audit logs to Firestore.'
    );
    showToast('success', `Imported ${sorted.length} baseline audit event(s) from database records.`);
  }, [
    db.books,
    db.loans,
    db.members,
    db.payments,
    db.settings.adminName,
    db.settings.currencySymbol,
    persistOps,
    showToast,
  ]);

  // Full real-time Firestore bootstrap (Admin + Member single source of truth)
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    dbReadyRef.current = false;

    async function bootstrapFirestore() {
      setIsDbLoading(true);
      setDbError(null);
      setDbErrorType(null);

      let authResult: { ok: boolean; code?: string; message?: string } = { ok: false };

      try {
        void initFirebaseAnalytics();
        authResult = await ensureFirebaseAuth();
        await testFirestoreConnection();

        const remoteDb = await loadDatabaseFromFirestore();
        if (cancelled) return;

        if (remoteDb) {
          const normalized = normalizeDatabase(remoteDb);
          if (JSON.stringify(normalized) !== JSON.stringify(remoteDb)) {
            await seedDatabaseToFirestore(normalized);
            if (cancelled) return;
          }
          setDb(normalized);
        } else {
          // Brand new Firestore database: seed PUB Central Library once
          const initialSeed = normalizeDatabase(createSeedDatabase());
          await seedDatabaseToFirestore(initialSeed);
          if (cancelled) return;
          setDb(initialSeed);
        }

        unsubscribe = subscribeToFirestoreDatabase(
          (patch) => {
            if (cancelled) return;
            setDb((prev) => normalizeDatabase({ ...prev, ...patch }));
          },
          (error) => {
            if (cancelled) return;
            if (isPermissionDeniedError(error)) {
              setDbErrorType(authResult.ok ? 'permission-denied' : 'auth-disabled');
              setDbError(
                authResult.ok
                  ? 'Firestore rejected real-time sync (permission denied). Check that your Firestore Rules are published for all library collections.'
                  : `Firebase Anonymous Authentication is not enabled yet (${authResult.code || 'auth/not-enabled'}), so Firestore blocked access to settings/library because your rules require request.auth != null.`
              );
            }
          }
        );

        dbReadyRef.current = true;
        setIsDbLoading(false);
      } catch (error) {
        if (cancelled) return;
        if (isPermissionDeniedError(error)) {
          if (!authResult.ok) {
            setDbErrorType('auth-disabled');
            setDbError(
              `Firebase Anonymous Sign-In is not enabled yet in your "final-year-defense" project (${authResult.code || 'auth/operation-not-allowed'}). Because your Firestore Rules check request.auth != null, Firestore blocked reading settings/library.`
            );
          } else {
            setDbErrorType('permission-denied');
            setDbError(
              'Cloud Firestore returned "Missing or insufficient permissions" for settings/library. Please verify and publish the Firestore Security Rules in Firebase Console.'
            );
          }
        } else {
          setDbErrorType('connection');
          setDbError(
            error instanceof Error
              ? error.message
              : 'Unable to connect to the Firebase Firestore database.'
          );
        }
        setIsDbLoading(false);
      }
    }

    void bootstrapFirestore();

    return () => {
      cancelled = true;
      dbReadyRef.current = false;
      unsubscribe?.();
    };
  }, [reconnectTick]);

  // Keep current session synced in real time with live Firestore changes
  useEffect(() => {
    if (isDbLoading || dbError || !session) return;

    if (session.role === 'admin') {
      if (
        session.name !== db.settings.adminName ||
        session.email !== db.settings.adminEmail
      ) {
        setSession({
          role: 'admin',
          name: db.settings.adminName,
          email: db.settings.adminEmail,
        });
      }
      return;
    }

    if (session.role === 'member') {
      const liveMember = db.members.find((m) => m.id === session.memberId);
      if (!liveMember) {
        setSession(null);
        showToast('error', 'Your member account is no longer active in the database.');
        return;
      }
      if (liveMember.status === 'Inactive') {
        setSession(null);
        showToast('error', 'Your member account was deactivated by an administrator.');
        return;
      }
      if (session.name !== liveMember.fullName || session.email !== liveMember.email) {
        setSession({
          role: 'member',
          name: liveMember.fullName,
          email: liveMember.email,
          memberId: liveMember.id,
        });
      }
    }
  }, [
    isDbLoading,
    dbError,
    session,
    db.members,
    db.settings.adminName,
    db.settings.adminEmail,
    showToast,
  ]);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, [session]);

  const login = useCallback(
    (identifier: string, password: string): ActionResult => {
      if (isDbLoading) {
        return { ok: false, message: 'Still connecting to Firebase database. Please wait.' };
      }
      if (dbError) {
        return { ok: false, message: 'Database is unavailable. Please reconnect first.' };
      }

      const cleanId = identifier.trim().toLowerCase();
      const cleanPass = password.trim();

      if (!cleanId || !cleanPass) {
        return {
          ok: false,
          message: 'Email / Member ID and password are required.',
        };
      }

      const expectedAdminPass = db.settings.adminPassword || 'admin123';
      if (
        (cleanId === 'library@pundrauniversity.edu.bd' ||
          cleanId === 'library@pundrauniversity.ac.bd' ||
          cleanId === 'karimlid77@gmail.com' ||
          cleanId === 'admin@publibrary.edu' ||
          cleanId === 'admin@foliolibrary.org' ||
          cleanId === db.settings.adminEmail.toLowerCase() ||
          (db.settings.adminId && cleanId === db.settings.adminId.toLowerCase())) &&
        cleanPass === expectedAdminPass
      ) {
        const nextSession: AuthSession = {
          role: 'admin',
          name: db.settings.adminName,
          email: db.settings.adminEmail,
        };
        setSession(nextSession);
        showToast('success', `Signed in as ${db.settings.adminName}`);
        return { ok: true, message: 'Signed in as Administrator.' };
      }

      const matchedMember = db.members.find(
        (m) =>
          m.email.toLowerCase() === cleanId ||
          m.memberCode.toLowerCase() === cleanId
      );
      const expectedMemberPass = matchedMember?.password || 'member123';
      if (matchedMember && cleanPass === expectedMemberPass) {
        if (matchedMember.status === 'Inactive') {
          return {
            ok: false,
            message:
              'This member account is currently deactivated. Contact an administrator.',
          };
        }
        const nextSession: AuthSession = {
          role: 'member',
          name: matchedMember.fullName,
          email: matchedMember.email,
          memberId: matchedMember.id,
        };
        setSession(nextSession);
        showToast('success', `Welcome back, ${matchedMember.fullName}`);
        return { ok: true, message: 'Signed in as Member.' };
      }

      return { ok: false, message: 'Invalid Member ID / Email or password.' };
    },
    [
      isDbLoading,
      dbError,
      db.members,
      db.settings.adminEmail,
      db.settings.adminId,
      db.settings.adminName,
      db.settings.adminPassword,
      showToast,
    ]
  );

  const logout = useCallback(() => {
    setSession(null);
    showToast('info', 'Signed out successfully.');
  }, [showToast]);

  // Books CRUD
  const addBook = useCallback(
    (book: Omit<Book, 'id' | 'createdAt'>): ActionResult => {
      const duplicateIsbn = db.books.some(
        (b) => b.isbn.trim().toLowerCase() === book.isbn.trim().toLowerCase()
      );
      if (duplicateIsbn) {
        return { ok: false, message: 'A book with this ISBN already exists.' };
      }
      if (book.availableCopies > book.totalCopies) {
        return { ok: false, message: 'Available copies cannot exceed total copies.' };
      }
      const newBook: Book = {
        ...book,
        id: generateId('bk'),
        createdAt: todayISO(),
      };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Book Added',
        `Added "${newBook.title}" by ${newBook.author} (ISBN ${newBook.isbn}, ${newBook.totalCopies} cop${newBook.totalCopies === 1 ? 'y' : 'ies'}, Shelf ${newBook.shelfNumber}).`,
        newBook.title
      );
      setDb((prev) => ({
        ...prev,
        books: [newBook, ...prev.books],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.books,
            docId: newBook.id,
            data: newBook as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to save new book to Firestore.'
      );
      showToast('success', `"${newBook.title}" added to catalog.`);
      return { ok: true, message: 'Book added.' };
    },
    [buildAuditEntry, db.books, persistOps, showToast]
  );

  const updateBook = useCallback(
    (id: string, updates: Partial<Omit<Book, 'id' | 'createdAt'>>): ActionResult => {
      const existing = db.books.find((b) => b.id === id);
      if (!existing) return { ok: false, message: 'Book not found.' };

      if (updates.isbn) {
        const dup = db.books.some(
          (b) =>
            b.id !== id &&
            b.isbn.trim().toLowerCase() === updates.isbn!.trim().toLowerCase()
        );
        if (dup) return { ok: false, message: 'Another book already uses this ISBN.' };
      }

      const activeIssuedCount = db.loans.filter(
        (l) => l.bookId === id && l.status === 'Issued'
      ).length;

      const nextTotal = updates.totalCopies ?? existing.totalCopies;
      let nextAvailable = updates.availableCopies ?? existing.availableCopies;

      if (nextTotal < activeIssuedCount) {
        return {
          ok: false,
          message: `Cannot reduce total copies below ${activeIssuedCount} currently issued copies.`,
        };
      }
      if (nextAvailable > nextTotal) {
        nextAvailable = nextTotal;
      }

      const updatedBook: Book = {
        ...existing,
        ...updates,
        totalCopies: nextTotal,
        availableCopies: nextAvailable,
      };

      const auditEntry = buildAuditEntry(
        'catalog',
        'Book Updated',
        `Updated "${updatedBook.title}" (${updatedBook.availableCopies}/${updatedBook.totalCopies} copies available, Shelf ${updatedBook.shelfNumber}).`,
        updatedBook.title
      );

      setDb((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === id ? updatedBook : b)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.books,
            docId: updatedBook.id,
            data: updatedBook as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update book in Firestore.'
      );
      showToast('success', 'Book record updated.');
      return { ok: true, message: 'Book updated.' };
    },
    [buildAuditEntry, db.books, db.loans, persistOps, showToast]
  );

  const deleteBook = useCallback(
    (id: string): ActionResult => {
      const hasActiveLoans = db.loans.some(
        (l) => l.bookId === id && l.status === 'Issued'
      );
      if (hasActiveLoans) {
        showToast('error', 'Cannot delete a book with active issued loans.');
        return { ok: false, message: 'Cannot delete a book with active issued loans.' };
      }

      const ops: FirestoreWriteOp[] = [
        {
          type: 'delete',
          collectionName: FIRESTORE_COLLECTIONS.books,
          docId: id,
        },
      ];

      // Clean up any reservations and wishlist references for the deleted book
      const affectedReservations = (db.reservations ?? []).filter((r) => r.bookId === id);
      affectedReservations.forEach((r) => {
        ops.push({
          type: 'delete',
          collectionName: FIRESTORE_COLLECTIONS.reservations,
          docId: r.id,
        });
      });

      const nextWishlist: Record<string, string[]> = { ...(db.wishlist ?? {}) };
      for (const [memberId, ids] of Object.entries(nextWishlist)) {
        if (ids.includes(id)) {
          const filtered = ids.filter((bid) => bid !== id);
          if (filtered.length === 0) {
            delete nextWishlist[memberId];
            ops.push({
              type: 'delete',
              collectionName: FIRESTORE_COLLECTIONS.wishlists,
              docId: memberId,
            });
          } else {
            nextWishlist[memberId] = filtered;
            ops.push({
              type: 'set',
              collectionName: FIRESTORE_COLLECTIONS.wishlists,
              docId: memberId,
              data: { memberId, bookIds: filtered },
            });
          }
        }
      }

      const targetBook = db.books.find((b) => b.id === id);
      const auditEntry = buildAuditEntry(
        'catalog',
        'Book Removed',
        `Removed "${targetBook?.title ?? 'Book'}"${targetBook?.isbn ? ` (ISBN ${targetBook.isbn})` : ''} from catalog.`,
        targetBook?.title ?? id
      );
      ops.push(createAuditLogWriteOp(auditEntry));

      setDb((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== id),
        reservations: (prev.reservations ?? []).filter((r) => r.bookId !== id),
        wishlist: nextWishlist,
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(ops, 'Failed to delete book from Firestore.');
      showToast('success', 'Book removed from catalog.');
      return { ok: true, message: 'Book deleted.' };
    },
    [buildAuditEntry, db.books, db.loans, db.reservations, db.wishlist, persistOps, showToast]
  );

  // Categories CRUD
  const addCategory = useCallback(
    (cat: Omit<Category, 'id' | 'createdAt'>): ActionResult => {
      const dup = db.categories.some(
        (c) => c.name.trim().toLowerCase() === cat.name.trim().toLowerCase()
      );
      if (dup) {
        return { ok: false, message: 'A category with this name already exists.' };
      }
      const next: Category = {
        ...cat,
        id: generateId('cat'),
        createdAt: todayISO(),
      };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Category Created',
        `Created catalog category "${next.name}" (Shelf prefix: ${next.shelfPrefix}).`,
        next.name
      );
      setDb((prev) => ({
        ...prev,
        categories: [...prev.categories, next],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.categories,
            docId: next.id,
            data: next as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to save category to Firestore.'
      );
      showToast('success', `Category "${next.name}" created.`);
      return { ok: true, message: 'Category created.' };
    },
    [buildAuditEntry, db.categories, persistOps, showToast]
  );

  const updateCategory = useCallback(
    (id: string, updates: Partial<Omit<Category, 'id' | 'createdAt'>>): ActionResult => {
      const existing = db.categories.find((c) => c.id === id);
      if (!existing) return { ok: false, message: 'Category not found.' };
      if (updates.name) {
        const dup = db.categories.some(
          (c) =>
            c.id !== id &&
            c.name.trim().toLowerCase() === updates.name!.trim().toLowerCase()
        );
        if (dup) return { ok: false, message: 'Category name already exists.' };
      }
      const updated: Category = { ...existing, ...updates };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Category Updated',
        `Updated category "${updated.name}" (Shelf prefix: ${updated.shelfPrefix}).`,
        updated.name
      );
      setDb((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? updated : c)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.categories,
            docId: updated.id,
            data: updated as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update category in Firestore.'
      );
      showToast('success', 'Category updated.');
      return { ok: true, message: 'Category updated.' };
    },
    [buildAuditEntry, db.categories, persistOps, showToast]
  );

  const deleteCategory = useCallback(
    (id: string, reassignToId?: string): ActionResult => {
      const targetCat = db.categories.find((c) => c.id === id);
      const booksInCat = db.books.filter((b) => b.categoryId === id);
      const journalsInCat = db.journals.filter((j) => j.categoryId === id);
      const totalInUse = booksInCat.length + journalsInCat.length;

      if (totalInUse > 0 && !reassignToId) {
        return {
          ok: false,
          message: `Category is assigned to ${booksInCat.length} book(s) and ${journalsInCat.length} journal(s). Reassign items before deleting.`,
        };
      }

      if (reassignToId && reassignToId === id) {
        return { ok: false, message: 'Select a different category for reassignment.' };
      }

      const ops: FirestoreWriteOp[] = [
        {
          type: 'delete',
          collectionName: FIRESTORE_COLLECTIONS.categories,
          docId: id,
        },
      ];

      if (reassignToId) {
        booksInCat.forEach((b) => {
          ops.push({
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.books,
            docId: b.id,
            data: { ...b, categoryId: reassignToId } as unknown as Record<string, unknown>,
          });
        });
        journalsInCat.forEach((j) => {
          ops.push({
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.journals,
            docId: j.id,
            data: { ...j, categoryId: reassignToId } as unknown as Record<string, unknown>,
          });
        });
      }

      const auditEntry = buildAuditEntry(
        'catalog',
        'Category Deleted',
        `Deleted category "${targetCat?.name ?? id}"${reassignToId ? ` and reassigned ${totalInUse} item(s)` : ''}.`,
        targetCat?.name ?? id
      );
      ops.push(createAuditLogWriteOp(auditEntry));

      setDb((prev) => ({
        ...prev,
        books: reassignToId
          ? prev.books.map((b) =>
              b.categoryId === id ? { ...b, categoryId: reassignToId } : b
            )
          : prev.books,
        journals: reassignToId
          ? prev.journals.map((j) =>
              j.categoryId === id ? { ...j, categoryId: reassignToId } : j
            )
          : prev.journals,
        categories: prev.categories.filter((c) => c.id !== id),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(ops, 'Failed to delete category in Firestore.');
      showToast(
        'success',
        reassignToId
          ? 'Items reassigned and category deleted.'
          : 'Category deleted.'
      );
      return { ok: true, message: 'Category deleted.' };
    },
    [buildAuditEntry, db.books, db.categories, db.journals, persistOps, showToast]
  );

  // Journals CRUD
  const addJournal = useCallback(
    (journal: Omit<Journal, 'id' | 'createdAt'>): ActionResult => {
      const dup = db.journals.some(
        (j) =>
          j.title.trim().toLowerCase() === journal.title.trim().toLowerCase() &&
          j.volume.trim().toLowerCase() === journal.volume.trim().toLowerCase() &&
          j.issue.trim().toLowerCase() === journal.issue.trim().toLowerCase()
      );
      if (dup) {
        return { ok: false, message: 'This journal volume and issue already exists.' };
      }
      const next: Journal = {
        ...journal,
        id: generateId('jrn'),
        createdAt: todayISO(),
      };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Journal Added',
        `Added academic journal "${next.title}" (${next.volume}, ${next.issue}, ${next.publicationYear}).`,
        next.title
      );
      setDb((prev) => ({
        ...prev,
        journals: [next, ...prev.journals],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.journals,
            docId: next.id,
            data: next as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to save journal to Firestore.'
      );
      showToast('success', 'Journal added.');
      return { ok: true, message: 'Journal added.' };
    },
    [buildAuditEntry, db.journals, persistOps, showToast]
  );

  const updateJournal = useCallback(
    (id: string, updates: Partial<Omit<Journal, 'id' | 'createdAt'>>): ActionResult => {
      const existing = db.journals.find((j) => j.id === id);
      if (!existing) return { ok: false, message: 'Journal not found.' };
      const updated: Journal = { ...existing, ...updates };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Journal Updated',
        `Updated journal "${updated.title}" (${updated.volume}, ${updated.issue}).`,
        updated.title
      );
      setDb((prev) => ({
        ...prev,
        journals: prev.journals.map((j) => (j.id === id ? updated : j)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.journals,
            docId: updated.id,
            data: updated as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update journal in Firestore.'
      );
      showToast('success', 'Journal updated.');
      return { ok: true, message: 'Journal updated.' };
    },
    [buildAuditEntry, db.journals, persistOps, showToast]
  );

  const deleteJournal = useCallback(
    (id: string): ActionResult => {
      const target = db.journals.find((j) => j.id === id);
      const auditEntry = buildAuditEntry(
        'catalog',
        'Journal Deleted',
        `Removed journal "${target?.title ?? id}" from repository.`,
        target?.title ?? id
      );
      setDb((prev) => ({
        ...prev,
        journals: prev.journals.filter((j) => j.id !== id),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'delete',
            collectionName: FIRESTORE_COLLECTIONS.journals,
            docId: id,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to delete journal from Firestore.'
      );
      showToast('success', 'Journal deleted.');
      return { ok: true, message: 'Journal deleted.' };
    },
    [buildAuditEntry, db.journals, persistOps, showToast]
  );

  // Theses CRUD
  const addThesis = useCallback(
    (thesis: Omit<Thesis, 'id' | 'createdAt'>): ActionResult => {
      const dup = db.theses.some(
        (t) =>
          t.title.trim().toLowerCase() === thesis.title.trim().toLowerCase() &&
          t.researcher.trim().toLowerCase() === thesis.researcher.trim().toLowerCase()
      );
      if (dup) {
        return { ok: false, message: 'A thesis with this title and researcher already exists.' };
      }
      const next: Thesis = {
        ...thesis,
        id: generateId('ths'),
        createdAt: todayISO(),
      };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Thesis Archived',
        `Archived thesis "${next.title}" by ${next.researcher} (${next.department}, ${next.publicationYear}).`,
        next.title
      );
      setDb((prev) => ({
        ...prev,
        theses: [next, ...prev.theses],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.theses,
            docId: next.id,
            data: next as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to save thesis to Firestore.'
      );
      showToast('success', 'Thesis record added.');
      return { ok: true, message: 'Thesis added.' };
    },
    [buildAuditEntry, db.theses, persistOps, showToast]
  );

  const updateThesis = useCallback(
    (id: string, updates: Partial<Omit<Thesis, 'id' | 'createdAt'>>): ActionResult => {
      const existing = db.theses.find((t) => t.id === id);
      if (!existing) return { ok: false, message: 'Thesis not found.' };
      const updated: Thesis = { ...existing, ...updates };
      const auditEntry = buildAuditEntry(
        'catalog',
        'Thesis Updated',
        `Updated thesis record "${updated.title}" by ${updated.researcher}.`,
        updated.title
      );
      setDb((prev) => ({
        ...prev,
        theses: prev.theses.map((t) => (t.id === id ? updated : t)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.theses,
            docId: updated.id,
            data: updated as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update thesis in Firestore.'
      );
      showToast('success', 'Thesis record updated.');
      return { ok: true, message: 'Thesis updated.' };
    },
    [buildAuditEntry, db.theses, persistOps, showToast]
  );

  const deleteThesis = useCallback(
    (id: string): ActionResult => {
      const target = db.theses.find((t) => t.id === id);
      const auditEntry = buildAuditEntry(
        'catalog',
        'Thesis Removed',
        `Removed thesis "${target?.title ?? id}" from archives.`,
        target?.title ?? id
      );
      setDb((prev) => ({
        ...prev,
        theses: prev.theses.filter((t) => t.id !== id),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'delete',
            collectionName: FIRESTORE_COLLECTIONS.theses,
            docId: id,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to delete thesis from Firestore.'
      );
      showToast('success', 'Thesis removed.');
      return { ok: true, message: 'Thesis deleted.' };
    },
    [buildAuditEntry, db.theses, persistOps, showToast]
  );

  // Members CRUD
  const addMember = useCallback(
    (member: Omit<Member, 'id'>): ActionResult => {
      const dupCode = db.members.some(
        (m) => m.memberCode.trim().toLowerCase() === member.memberCode.trim().toLowerCase()
      );
      if (dupCode) {
        return { ok: false, message: 'Member ID already exists.' };
      }
      const dupEmail = db.members.some(
        (m) => m.email.trim().toLowerCase() === member.email.trim().toLowerCase()
      );
      if (dupEmail) {
        return { ok: false, message: 'A member with this email address already exists.' };
      }
      const cleanPass = member.password?.trim() || 'member123';
      if (cleanPass.length < 4) {
        return { ok: false, message: 'Password must be at least 4 characters.' };
      }
      const next: Member = {
        ...member,
        password: cleanPass,
        id: generateId('mem'),
      };
      const auditEntry = buildAuditEntry(
        'members',
        'Member Registered',
        `Registered new member ${next.fullName} (${next.memberCode}) in ${next.department} · ${next.email}.`,
        next.memberCode
      );
      setDb((prev) => ({
        ...prev,
        members: [next, ...prev.members],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.members,
            docId: next.id,
            data: next as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to register member in Firestore.'
      );
      showToast(
        'success',
        `Member "${next.fullName}" (${next.memberCode}) registered.`
      );
      return { ok: true, message: 'Member added.' };
    },
    [buildAuditEntry, db.members, persistOps, showToast]
  );

  const updateMember = useCallback(
    (id: string, updates: Partial<Omit<Member, 'id'>>): ActionResult => {
      const existing = db.members.find((m) => m.id === id);
      if (!existing) return { ok: false, message: 'Member not found.' };

      if (updates.memberCode) {
        const dup = db.members.some(
          (m) =>
            m.id !== id &&
            m.memberCode.trim().toLowerCase() === updates.memberCode!.trim().toLowerCase()
        );
        if (dup) return { ok: false, message: 'Member ID already exists.' };
      }
      if (updates.email) {
        const dup = db.members.some(
          (m) =>
            m.id !== id &&
            m.email.trim().toLowerCase() === updates.email!.trim().toLowerCase()
        );
        if (dup) return { ok: false, message: 'Email address already in use.' };
      }
      if (
        updates.password !== undefined &&
        updates.password.trim() !== '' &&
        updates.password.trim().length < 4
      ) {
        return { ok: false, message: 'Password must be at least 4 characters.' };
      }

      const nextPassword =
        updates.password && updates.password.trim() !== ''
          ? updates.password.trim()
          : existing.password;
      const updatedMember: Member = {
        ...existing,
        ...updates,
        password: nextPassword,
      };

      const changedFields: string[] = [];
      if (updates.fullName && updates.fullName !== existing.fullName) changedFields.push('name');
      if (updates.email && updates.email !== existing.email) changedFields.push('email');
      if (updates.phone && updates.phone !== existing.phone) changedFields.push('phone');
      if (updates.department && updates.department !== existing.department) changedFields.push('department');
      if (updates.semester !== undefined && updates.semester !== existing.semester) changedFields.push('semester');
      if (updates.currentSession !== undefined && updates.currentSession !== existing.currentSession) changedFields.push('session');
      if (updates.status && updates.status !== existing.status) changedFields.push(`status (${updates.status})`);
      if (updates.password && updates.password.trim() !== '' && updates.password.trim() !== existing.password) {
        changedFields.push('password');
      }

      const auditEntry = buildAuditEntry(
        'members',
        'Member Updated',
        `Updated profile for ${updatedMember.fullName} (${updatedMember.memberCode})${changedFields.length > 0 ? ` — modified ${changedFields.join(', ')}` : ''}.`,
        updatedMember.memberCode
      );

      setDb((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === id ? updatedMember : m)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.members,
            docId: updatedMember.id,
            data: updatedMember as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update member in Firestore.'
      );
      showToast('success', 'Member profile & credentials updated.');
      return { ok: true, message: 'Member updated.' };
    },
    [buildAuditEntry, db.members, persistOps, showToast]
  );

  const toggleMemberStatus = useCallback(
    (id: string): ActionResult => {
      const target = db.members.find((m) => m.id === id);
      if (!target) return { ok: false, message: 'Member not found.' };
      const nextStatus: Member['status'] = target.status === 'Active' ? 'Inactive' : 'Active';
      const updated: Member = { ...target, status: nextStatus };

      const auditEntry = buildAuditEntry(
        'members',
        'Member Status Changed',
        `Changed member ${target.fullName} (${target.memberCode}) status from ${target.status} to ${nextStatus}.`,
        target.memberCode
      );

      setDb((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === id ? updated : m)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.members,
            docId: updated.id,
            data: updated as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update member status in Firestore.'
      );
      showToast('success', `${target.fullName} marked as ${nextStatus}.`);
      return { ok: true, message: 'Status updated.' };
    },
    [buildAuditEntry, db.members, persistOps, showToast]
  );

  const deleteMember = useCallback(
    (id: string): ActionResult => {
      const targetMember = db.members.find((m) => m.id === id);
      const activeLoans = db.loans.filter(
        (l) => l.memberId === id && l.status === 'Issued'
      );
      if (activeLoans.length > 0) {
        showToast(
          'error',
          'Cannot delete member with active borrowed books.'
        );
        return {
          ok: false,
          message: 'Resolve all active borrowed books before removing this member.',
        };
      }

      const unpaidDues = db.loans
        .filter((l) => l.memberId === id && !l.finePaid && l.fineAmount > 0)
        .reduce((sum, l) => sum + l.fineAmount, 0);

      const pendingPayments = db.payments
        .filter((p) => p.memberId === id && p.status === 'Pending')
        .reduce((sum, p) => sum + p.amount, 0);

      if (unpaidDues > 0 || pendingPayments > 0) {
        showToast('error', 'Cannot delete member with unpaid dues.');
        return {
          ok: false,
          message: 'Settle all unpaid fines before removing this member.',
        };
      }

      const ops: FirestoreWriteOp[] = [
        {
          type: 'delete',
          collectionName: FIRESTORE_COLLECTIONS.members,
          docId: id,
        },
      ];

      if (db.wishlist?.[id]) {
        ops.push({
          type: 'delete',
          collectionName: FIRESTORE_COLLECTIONS.wishlists,
          docId: id,
        });
      }

      const memberReservations = (db.reservations ?? []).filter((r) => r.memberId === id);
      memberReservations.forEach((r) => {
        ops.push({
          type: 'delete',
          collectionName: FIRESTORE_COLLECTIONS.reservations,
          docId: r.id,
        });
      });

      const auditEntry = buildAuditEntry(
        'members',
        'Member Removed',
        `Removed member account ${targetMember?.fullName ?? id}${targetMember?.memberCode ? ` (${targetMember.memberCode})` : ''} from directory.`,
        targetMember?.memberCode ?? id
      );
      ops.push(createAuditLogWriteOp(auditEntry));

      const nextWishlist = { ...(db.wishlist ?? {}) };
      delete nextWishlist[id];

      setDb((prev) => ({
        ...prev,
        members: prev.members.filter((m) => m.id !== id),
        reservations: (prev.reservations ?? []).filter((r) => r.memberId !== id),
        wishlist: nextWishlist,
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(ops, 'Failed to remove member from Firestore.');
      showToast('success', 'Member removed.');
      return { ok: true, message: 'Member deleted.' };
    },
    [buildAuditEntry, db.loans, db.members, db.payments, db.reservations, db.wishlist, persistOps, showToast]
  );

  // Issue & Return (used by BOTH Admin & Member Self-Borrow)
  const issueBook = useCallback(
    ({
      bookId,
      memberId,
      issueDate,
      expectedReturnDate,
    }: {
      bookId: string;
      memberId: string;
      issueDate: string;
      expectedReturnDate: string;
    }): ActionResult => {
      const book = db.books.find((b) => b.id === bookId);
      const member = db.members.find((m) => m.id === memberId);

      if (!book) return { ok: false, message: 'Please select a valid book.' };
      if (!member) return { ok: false, message: 'Please select a valid member.' };

      if (member.status !== 'Active') {
        return { ok: false, message: 'Cannot issue books to an inactive member.' };
      }

      if (book.availableCopies <= 0) {
        return { ok: false, message: 'No copies of this book are currently available.' };
      }

      if (diffDays(issueDate, expectedReturnDate) < 1) {
        return {
          ok: false,
          message: 'Expected return date must be after the issue date.',
        };
      }

      const memberActiveLoans = db.loans.filter(
        (l) => l.memberId === memberId && l.status === 'Issued'
      );
      if (memberActiveLoans.length >= db.settings.maxBooksPerMember) {
        return {
          ok: false,
          message: `${member.fullName} has reached the maximum limit of ${db.settings.maxBooksPerMember} borrowed books.`,
        };
      }

      const duplicateLoan = memberActiveLoans.some((l) => l.bookId === bookId);
      if (duplicateLoan) {
        return {
          ok: false,
          message: `${member.fullName} already has an active loan for "${book.title}".`,
        };
      }

      const updatedBook: Book = {
        ...book,
        availableCopies: Math.max(0, book.availableCopies - 1),
      };

      const newLoan: Loan = {
        id: generateId('ln'),
        bookId,
        memberId,
        issueDate,
        expectedReturnDate,
        actualReturnDate: null,
        status: 'Issued',
        fineAmount: 0,
        finePaid: true,
      };

      const matchingHold = (db.reservations ?? []).find(
        (r) => r.bookId === bookId && r.memberId === memberId && r.status === 'Active'
      );
      const fulfilledHold: BookReservation | null = matchingHold
        ? { ...matchingHold, status: 'Fulfilled' }
        : null;

      const shouldNotify = db.settings.notifications.notifyOnIssueReturn;
      const newNotif: NotificationRecord | null = shouldNotify
        ? {
            id: generateId('ntf'),
            type: 'issue',
            title: 'Book Issued',
            message: `"${book.title}" was issued to ${member.fullName} (Due ${expectedReturnDate}).`,
            timestamp: new Date().toISOString(),
            read: false,
            targetRole: 'all',
            memberId,
          }
        : null;

      const ops: FirestoreWriteOp[] = [
        {
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.books,
          docId: updatedBook.id,
          data: updatedBook as unknown as Record<string, unknown>,
        },
        {
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.loans,
          docId: newLoan.id,
          data: newLoan as unknown as Record<string, unknown>,
        },
      ];

      if (fulfilledHold) {
        ops.push({
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.reservations,
          docId: fulfilledHold.id,
          data: fulfilledHold as unknown as Record<string, unknown>,
        });
      }
      if (newNotif) {
        ops.push({
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.notifications,
          docId: newNotif.id,
          data: newNotif as unknown as Record<string, unknown>,
        });
      }

      const auditEntry = buildAuditEntry(
        'circulation',
        'Book Issued',
        `Issued "${book.title}" to ${member.fullName} (${member.memberCode}), due ${expectedReturnDate}${fulfilledHold ? ' (hold fulfilled)' : ''}.`,
        book.title
      );
      ops.push(createAuditLogWriteOp(auditEntry));

      setDb((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === bookId ? updatedBook : b)),
        loans: [newLoan, ...prev.loans],
        reservations: fulfilledHold
          ? (prev.reservations ?? []).map((r) =>
              r.id === fulfilledHold.id ? fulfilledHold : r
            )
          : prev.reservations ?? [],
        notifications: newNotif ? [newNotif, ...prev.notifications] : prev.notifications,
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));

      persistOps(ops, 'Failed to record book issue in Firestore.');
      showToast('success', `Issued "${book.title}" to ${member.fullName}.`);
      return { ok: true, message: 'Book issued.' };
    },
    [
      buildAuditEntry,
      db.books,
      db.loans,
      db.members,
      db.reservations,
      db.settings.maxBooksPerMember,
      db.settings.notifications.notifyOnIssueReturn,
      persistOps,
      showToast,
    ]
  );

  const returnBook = useCallback(
    ({
      loanId,
      actualReturnDate,
    }: {
      loanId: string;
      actualReturnDate: string;
    }): ActionResult => {
      const loan = db.loans.find((l) => l.id === loanId);
      if (!loan) return { ok: false, message: 'Loan record not found.' };
      if (loan.status === 'Returned') {
        return { ok: false, message: 'This book has already been returned.' };
      }

      if (diffDays(loan.issueDate, actualReturnDate) < 0) {
        return {
          ok: false,
          message: 'Return date cannot be earlier than the issue date.',
        };
      }

      const book = db.books.find((b) => b.id === loan.bookId);
      const member = db.members.find((m) => m.id === loan.memberId);

      const overdueDays = Math.max(
        0,
        diffDays(loan.expectedReturnDate, actualReturnDate)
      );
      const calculatedFine = Number(
        (overdueDays * db.settings.fineRatePerDay).toFixed(2)
      );

      const updatedLoan: Loan = {
        ...loan,
        status: 'Returned',
        actualReturnDate,
        fineAmount: calculatedFine,
        finePaid: calculatedFine === 0,
      };

      const updatedBook: Book | null = book
        ? {
            ...book,
            availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
          }
        : null;

      const nextNotifications: NotificationRecord[] = [];
      if (db.settings.notifications.notifyOnIssueReturn) {
        nextNotifications.push({
          id: generateId('ntf'),
          type: 'return',
          title: 'Book Returned',
          message: `${member?.fullName ?? 'Member'} returned "${
            book?.title ?? 'Book'
          }"${overdueDays > 0 ? ` (${overdueDays} day(s) overdue)` : ' on time'}.`,
          timestamp: new Date().toISOString(),
          read: false,
          targetRole: 'all',
          memberId: loan.memberId,
        });
      }

      let newPayment: Payment | null = null;
      if (calculatedFine > 0) {
        newPayment = {
          id: generateId('pay'),
          loanId: loan.id,
          memberId: loan.memberId,
          bookId: loan.bookId,
          amount: calculatedFine,
          status: 'Pending',
          paidAt: null,
          method: 'Unpaid',
          referenceCode: `INV-${Math.floor(10000 + Math.random() * 90000)}`,
        };
        nextNotifications.push({
          id: generateId('ntf'),
          type: 'fine',
          title: 'Overdue Fine Assessed',
          message: `${db.settings.currencySymbol}${calculatedFine.toFixed(
            2
          )} fine generated for ${member?.fullName ?? 'Member'} on "${
            book?.title ?? 'Book'
          }".`,
          timestamp: new Date().toISOString(),
          read: false,
          targetRole: 'all',
          memberId: loan.memberId,
        });
      }

      const waitingHolds = (db.reservations ?? []).filter(
        (r) => r.bookId === loan.bookId && r.status === 'Active'
      );
      if (waitingHolds.length > 0) {
        const firstHold = waitingHolds[0];
        const holdMember = db.members.find((m) => m.id === firstHold.memberId);
        nextNotifications.push({
          id: generateId('ntf'),
          type: 'reservation',
          title: 'Reserved Book Available',
          message: `"${book?.title ?? 'Book'}" has been returned and is ready for ${
            holdMember?.fullName ?? 'the next queued member'
          }.`,
          timestamp: new Date().toISOString(),
          read: false,
          targetRole: 'all',
          memberId: firstHold.memberId,
        });
      }

      const ops: FirestoreWriteOp[] = [
        {
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.loans,
          docId: updatedLoan.id,
          data: updatedLoan as unknown as Record<string, unknown>,
        },
      ];
      if (updatedBook) {
        ops.push({
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.books,
          docId: updatedBook.id,
          data: updatedBook as unknown as Record<string, unknown>,
        });
      }
      if (newPayment) {
        ops.push({
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.payments,
          docId: newPayment.id,
          data: newPayment as unknown as Record<string, unknown>,
        });
      }
      nextNotifications.forEach((n) => {
        ops.push({
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.notifications,
          docId: n.id,
          data: n as unknown as Record<string, unknown>,
        });
      });

      const auditEntry = buildAuditEntry(
        'circulation',
        'Book Returned',
        `Checked in "${book?.title ?? 'Book'}" from ${member?.fullName ?? 'Member'}${member?.memberCode ? ` (${member.memberCode})` : ''} — ${
          overdueDays > 0
            ? `${overdueDays} day(s) overdue, fine ${db.settings.currencySymbol}${calculatedFine.toFixed(2)} assessed`
            : 'returned on time'
        }.`,
        book?.title ?? loan.bookId
      );
      ops.push(createAuditLogWriteOp(auditEntry));

      setDb((prev) => ({
        ...prev,
        books: updatedBook
          ? prev.books.map((b) => (b.id === updatedBook.id ? updatedBook : b))
          : prev.books,
        loans: prev.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
        payments: newPayment ? [newPayment, ...prev.payments] : prev.payments,
        notifications: [...nextNotifications, ...prev.notifications],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));

      persistOps(ops, 'Failed to record book return in Firestore.');
      showToast(
        'success',
        calculatedFine > 0
          ? `Book returned. Fine assessed: ${db.settings.currencySymbol}${calculatedFine.toFixed(2)}.`
          : 'Book returned on time.'
      );
      return { ok: true, message: 'Book returned.' };
    },
    [
      buildAuditEntry,
      db.books,
      db.loans,
      db.members,
      db.reservations,
      db.settings.currencySymbol,
      db.settings.fineRatePerDay,
      db.settings.notifications.notifyOnIssueReturn,
      persistOps,
      showToast,
    ]
  );

  // Renew active loan
  const renewBook = useCallback(
    (loanId: string): ActionResult => {
      const loan = db.loans.find((l) => l.id === loanId);
      if (!loan) return { ok: false, message: 'Loan record not found.' };
      if (loan.status !== 'Issued') {
        return { ok: false, message: 'Only active loans can be renewed.' };
      }
      const today = todayISO();
      if (diffDays(loan.expectedReturnDate, today) > 0) {
        showToast('error', 'Overdue books cannot be renewed. Please return the book.');
        return { ok: false, message: 'Overdue loans cannot be renewed.' };
      }
      const currentRenewals = loan.renewedCount ?? 0;
      if (currentRenewals >= MAX_LOAN_RENEWALS) {
        showToast('error', `Maximum of ${MAX_LOAN_RENEWALS} renewals reached for this loan.`);
        return {
          ok: false,
          message: `Maximum limit of ${MAX_LOAN_RENEWALS} renewals reached.`,
        };
      }

      const nextExpected = addDaysISO(
        loan.expectedReturnDate,
        db.settings.borrowingDurationDays
      );
      const book = db.books.find((b) => b.id === loan.bookId);
      const member = db.members.find((m) => m.id === loan.memberId);

      const updatedLoan: Loan = {
        ...loan,
        expectedReturnDate: nextExpected,
        renewedCount: currentRenewals + 1,
      };

      const notif: NotificationRecord = {
        id: generateId('ntf'),
        type: 'renewal',
        title: 'Loan Renewed',
        message: `${member?.fullName ?? 'Member'} renewed "${
          book?.title ?? 'Book'
        }". New due date: ${nextExpected}.`,
        timestamp: new Date().toISOString(),
        read: false,
        targetRole: 'all',
        memberId: loan.memberId,
      };

      const auditEntry = buildAuditEntry(
        'circulation',
        'Loan Renewed',
        `Renewed "${book?.title ?? 'Book'}" for ${member?.fullName ?? 'Member'} — extended due date to ${nextExpected}.`,
        book?.title ?? loan.bookId
      );

      setDb((prev) => ({
        ...prev,
        loans: prev.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
        notifications: [notif, ...prev.notifications],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));

      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.loans,
            docId: updatedLoan.id,
            data: updatedLoan as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.notifications,
            docId: notif.id,
            data: notif as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to renew loan in Firestore.'
      );

      showToast('success', `Renewed "${book?.title ?? 'Book'}" until ${nextExpected}.`);
      return { ok: true, message: 'Loan renewed.' };
    },
    [buildAuditEntry, db.books, db.loans, db.members, db.settings.borrowingDurationDays, persistOps, showToast]
  );

  // Book Reservations & Holds
  const reserveBook = useCallback(
    (bookId: string, memberId: string): ActionResult => {
      const book = db.books.find((b) => b.id === bookId);
      const member = db.members.find((m) => m.id === memberId);
      if (!book) return { ok: false, message: 'Book not found.' };
      if (!member) return { ok: false, message: 'Member not found.' };
      if (member.status !== 'Active') {
        showToast('error', 'Inactive members cannot place book holds.');
        return { ok: false, message: 'Inactive members cannot place holds.' };
      }
      const alreadyBorrowing = db.loans.some(
        (l) => l.bookId === bookId && l.memberId === memberId && l.status === 'Issued'
      );
      if (alreadyBorrowing) {
        showToast('info', 'You already have this book checked out.');
        return { ok: false, message: 'Member already has an active loan for this book.' };
      }
      const duplicateHold = (db.reservations ?? []).some(
        (r) => r.bookId === bookId && r.memberId === memberId && r.status === 'Active'
      );
      if (duplicateHold) {
        showToast('info', 'A hold for this book is already active.');
        return { ok: false, message: 'Hold already exists for this book.' };
      }

      const newReservation: BookReservation = {
        id: generateId('res'),
        bookId,
        memberId,
        requestedAt: todayISO(),
        status: 'Active',
      };

      const notif: NotificationRecord = {
        id: generateId('ntf'),
        type: 'reservation',
        title: 'Book Hold Placed',
        message: `${member.fullName} placed a hold on "${book.title}".`,
        timestamp: new Date().toISOString(),
        read: false,
        targetRole: 'all',
        memberId,
      };

      const auditEntry = buildAuditEntry(
        'circulation',
        'Book Hold Placed',
        `${member.fullName} (${member.memberCode}) queued a reservation hold for "${book.title}".`,
        book.title
      );

      setDb((prev) => ({
        ...prev,
        reservations: [newReservation, ...(prev.reservations ?? [])],
        notifications: [notif, ...prev.notifications],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));

      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.reservations,
            docId: newReservation.id,
            data: newReservation as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.notifications,
            docId: notif.id,
            data: notif as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to save book hold in Firestore.'
      );

      showToast('success', `Hold placed for "${book.title}".`);
      return { ok: true, message: 'Book hold placed.' };
    },
    [buildAuditEntry, db.books, db.loans, db.members, db.reservations, persistOps, showToast]
  );

  const cancelReservation = useCallback(
    (id: string): ActionResult => {
      const resv = (db.reservations ?? []).find((r) => r.id === id);
      if (!resv) return { ok: false, message: 'Reservation not found.' };
      const book = db.books.find((b) => b.id === resv.bookId);
      const member = db.members.find((m) => m.id === resv.memberId);
      const updated: BookReservation = { ...resv, status: 'Cancelled' };

      const auditEntry = buildAuditEntry(
        'circulation',
        'Book Hold Cancelled',
        `Cancelled reservation hold on "${book?.title ?? 'Book'}" for ${member?.fullName ?? 'Member'}.`,
        book?.title ?? resv.bookId
      );

      setDb((prev) => ({
        ...prev,
        reservations: (prev.reservations ?? []).map((r) => (r.id === id ? updated : r)),
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.reservations,
            docId: updated.id,
            data: updated as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to cancel hold in Firestore.'
      );
      showToast('info', `Cancelled hold for "${book?.title ?? 'Book'}".`);
      return { ok: true, message: 'Reservation cancelled.' };
    },
    [buildAuditEntry, db.books, db.members, db.reservations, persistOps, showToast]
  );

  const fulfillReservation = useCallback(
    (id: string): ActionResult => {
      const resv = (db.reservations ?? []).find((r) => r.id === id);
      if (!resv || resv.status !== 'Active') {
        return { ok: false, message: 'Active reservation not found.' };
      }
      const book = db.books.find((b) => b.id === resv.bookId);
      const member = db.members.find((m) => m.id === resv.memberId);
      if (!book || !member) return { ok: false, message: 'Book or member missing.' };
      if (member.status !== 'Active') {
        showToast('error', 'Cannot fulfill hold for an inactive member.');
        return { ok: false, message: 'Member account is inactive.' };
      }
      if (book.availableCopies <= 0) {
        showToast('error', 'No copy is available yet to fulfill this hold.');
        return { ok: false, message: 'No available copies yet.' };
      }
      const activeLoans = db.loans.filter(
        (l) => l.memberId === member.id && l.status === 'Issued'
      );
      if (activeLoans.length >= db.settings.maxBooksPerMember) {
        showToast('error', `${member.fullName} is at the maximum borrowing quota.`);
        return { ok: false, message: 'Member has reached borrowing limit.' };
      }
      if (activeLoans.some((l) => l.bookId === book.id)) {
        showToast('error', `${member.fullName} already holds an active loan for this book.`);
        return { ok: false, message: 'Duplicate active loan.' };
      }

      const today = todayISO();
      const expectedReturnDate = addDaysISO(today, db.settings.borrowingDurationDays);
      const updatedBook: Book = {
        ...book,
        availableCopies: Math.max(0, book.availableCopies - 1),
      };
      const updatedReservation: BookReservation = {
        ...resv,
        status: 'Fulfilled',
      };
      const newLoan: Loan = {
        id: generateId('ln'),
        bookId: book.id,
        memberId: member.id,
        issueDate: today,
        expectedReturnDate,
        actualReturnDate: null,
        status: 'Issued',
        fineAmount: 0,
        finePaid: true,
      };
      const notif: NotificationRecord = {
        id: generateId('ntf'),
        type: 'issue',
        title: 'Hold Fulfilled & Book Issued',
        message: `Reserved copy of "${book.title}" was issued to ${member.fullName} (Due ${expectedReturnDate}).`,
        timestamp: new Date().toISOString(),
        read: false,
        targetRole: 'all',
        memberId: member.id,
      };

      const auditEntry = buildAuditEntry(
        'circulation',
        'Hold Fulfilled',
        `Fulfilled reservation and issued "${book.title}" to ${member.fullName} (${member.memberCode}), due ${expectedReturnDate}.`,
        book.title
      );

      setDb((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === book.id ? updatedBook : b)),
        loans: [newLoan, ...prev.loans],
        reservations: (prev.reservations ?? []).map((r) =>
          r.id === id ? updatedReservation : r
        ),
        notifications: [notif, ...prev.notifications],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));

      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.books,
            docId: updatedBook.id,
            data: updatedBook as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.loans,
            docId: newLoan.id,
            data: newLoan as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.reservations,
            docId: updatedReservation.id,
            data: updatedReservation as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.notifications,
            docId: notif.id,
            data: notif as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to fulfill hold in Firestore.'
      );

      showToast('success', `Issued reserved "${book.title}" to ${member.fullName}.`);
      return { ok: true, message: 'Reservation fulfilled.' };
    },
    [
      buildAuditEntry,
      db.books,
      db.loans,
      db.members,
      db.reservations,
      db.settings.borrowingDurationDays,
      db.settings.maxBooksPerMember,
      persistOps,
      showToast,
    ]
  );

  // Member Reading Wishlist
  const toggleWishlist = useCallback(
    (memberId: string, bookId: string) => {
      const book = db.books.find((b) => b.id === bookId);
      const currentList = db.wishlist?.[memberId] ?? [];
      const exists = currentList.includes(bookId);
      const nextList = exists
        ? currentList.filter((id) => id !== bookId)
        : [bookId, ...currentList];

      setDb((prev) => {
        const nextWishlist = { ...(prev.wishlist ?? {}) };
        if (nextList.length === 0) {
          delete nextWishlist[memberId];
        } else {
          nextWishlist[memberId] = nextList;
        }
        return { ...prev, wishlist: nextWishlist };
      });

      persistOps(
        [
          nextList.length === 0
            ? {
                type: 'delete',
                collectionName: FIRESTORE_COLLECTIONS.wishlists,
                docId: memberId,
              }
            : {
                type: 'set',
                collectionName: FIRESTORE_COLLECTIONS.wishlists,
                docId: memberId,
                data: { memberId, bookIds: nextList },
              },
        ],
        'Failed to sync reading list to Firestore.'
      );

      showToast(
        exists ? 'info' : 'success',
        exists
          ? `Removed "${book?.title ?? 'Book'}" from your reading list.`
          : `Saved "${book?.title ?? 'Book'}" to your reading list.`
      );
    },
    [db.books, db.wishlist, persistOps, showToast]
  );

  // Pay fine (Member & Admin)
  const payFine = useCallback(
    (loanId: string, method: string): ActionResult => {
      const loan = db.loans.find((l) => l.id === loanId);
      if (!loan) {
        showToast('error', 'Loan record not found.');
        return { ok: false, message: 'Loan record not found.' };
      }
      if (loan.status !== 'Returned') {
        showToast('error', 'Please return the book first to finalize and settle its fine.');
        return {
          ok: false,
          message: 'Please return the book first to finalize and settle its fine.',
        };
      }
      const existingPayment = db.payments.find((p) => p.loanId === loanId);
      const amount = existingPayment?.amount ?? computeLoanFine(loan, db.settings.fineRatePerDay);
      if (amount <= 0) {
        showToast('info', 'No fine balance is due for this loan.');
        return { ok: false, message: 'No fine balance is due for this loan.' };
      }

      const paidDate = todayISO();
      const book = db.books.find((b) => b.id === loan.bookId);
      const member = db.members.find((m) => m.id === loan.memberId);

      const updatedLoan: Loan = { ...loan, finePaid: true };
      const finalPayment: Payment = existingPayment
        ? {
            ...existingPayment,
            status: 'Paid',
            paidAt: paidDate,
            method,
            referenceCode: existingPayment.referenceCode.startsWith('PAY-')
              ? existingPayment.referenceCode
              : `PAY-${Math.floor(10000 + Math.random() * 90000)}`,
          }
        : {
            id: generateId('pay'),
            loanId,
            memberId: loan.memberId,
            bookId: loan.bookId,
            amount,
            status: 'Paid',
            paidAt: paidDate,
            method,
            referenceCode: `PAY-${Math.floor(10000 + Math.random() * 90000)}`,
          };

      const notif: NotificationRecord = {
        id: generateId('ntf'),
        type: 'fine',
        title: 'Fine Payment Recorded',
        message: `${member?.fullName ?? 'Member'} settled ${
          db.settings.currencySymbol
        }${amount.toFixed(2)} for "${book?.title ?? 'Book'}" via ${method}.`,
        timestamp: new Date().toISOString(),
        read: false,
        targetRole: 'all',
        memberId: loan.memberId,
      };

      const auditEntry = buildAuditEntry(
        'payments',
        'Fine Payment Settled',
        `Settled ${db.settings.currencySymbol}${amount.toFixed(2)} fine for ${member?.fullName ?? 'Member'}${member?.memberCode ? ` (${member.memberCode})` : ''} on "${book?.title ?? 'Book'}" via ${method} (Ref: ${finalPayment.referenceCode}).`,
        finalPayment.referenceCode
      );

      setDb((prev) => ({
        ...prev,
        loans: prev.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
        payments: existingPayment
          ? prev.payments.map((p) => (p.id === finalPayment.id ? finalPayment : p))
          : [finalPayment, ...prev.payments],
        notifications: [notif, ...prev.notifications],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));

      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.loans,
            docId: updatedLoan.id,
            data: updatedLoan as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.payments,
            docId: finalPayment.id,
            data: finalPayment as unknown as Record<string, unknown>,
          },
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.notifications,
            docId: notif.id,
            data: notif as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to record fine payment in Firestore.'
      );

      showToast('success', 'Fine payment recorded.');
      return { ok: true, message: 'Fine paid.' };
    },
    [
      buildAuditEntry,
      db.books,
      db.loans,
      db.members,
      db.payments,
      db.settings.currencySymbol,
      db.settings.fineRatePerDay,
      persistOps,
      showToast,
    ]
  );

  // Notifications
  const sendNotification = useCallback(
    (payload: {
      title: string;
      message: string;
      type: NotificationType;
      targetRole: 'admin' | 'member' | 'all';
      memberId?: string;
    }): ActionResult => {
      const cleanTitle = payload.title.trim();
      const cleanMessage = payload.message.trim();
      if (!cleanTitle || !cleanMessage) {
        return { ok: false, message: 'Notice title and message are required.' };
      }
      const nextNotif: NotificationRecord = {
        id: generateId('ntf'),
        type: payload.type,
        title: cleanTitle,
        message: cleanMessage,
        timestamp: new Date().toISOString(),
        read: false,
        targetRole: payload.targetRole,
        memberId: payload.memberId || undefined,
      };
      const targetMember = payload.memberId
        ? db.members.find((m) => m.id === payload.memberId)
        : null;
      const auditEntry = buildAuditEntry(
        'system',
        'Notice Dispatched',
        targetMember
          ? `Sent "${cleanTitle}" notice to ${targetMember.fullName} (${targetMember.memberCode}).`
          : `Broadcast "${cleanTitle}" announcement to ${payload.targetRole === 'all' ? 'all users' : payload.targetRole + 's'}.`,
        targetMember?.memberCode ?? cleanTitle
      );
      setDb((prev) => ({
        ...prev,
        notifications: [nextNotif, ...prev.notifications],
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.notifications,
            docId: nextNotif.id,
            data: nextNotif as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to send notification to Firestore.'
      );
      showToast(
        'success',
        targetMember
          ? `Notice sent to ${targetMember.fullName}.`
          : 'Announcement broadcast to all members.'
      );
      return { ok: true, message: 'Notice sent.' };
    },
    [buildAuditEntry, db.members, persistOps, showToast]
  );

  const markNotificationRead = useCallback(
    (id: string, read = true) => {
      const target = db.notifications.find((n) => n.id === id);
      if (!target || target.read === read) return;
      const updated: NotificationRecord = { ...target, read };
      setDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? updated : n)),
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.notifications,
            docId: updated.id,
            data: updated as unknown as Record<string, unknown>,
          },
        ],
        'Failed to update notification status.'
      );
    },
    [db.notifications, persistOps]
  );

  const markAllNotificationsRead = useCallback(() => {
    const isAdminSession = session?.role === 'admin';
    const activeMemberId = session?.memberId;
    const ops: FirestoreWriteOp[] = [];

    const nextNotifications = db.notifications.map((n) => {
      if (n.read) return n;
      if (!isAdminSession) {
        if (n.targetRole === 'admin') return n;
        if (n.memberId && n.memberId !== activeMemberId) return n;
      }
      const updated = { ...n, read: true };
      ops.push({
        type: 'set',
        collectionName: FIRESTORE_COLLECTIONS.notifications,
        docId: updated.id,
        data: updated as unknown as Record<string, unknown>,
      });
      return updated;
    });

    if (ops.length > 0) {
      setDb((prev) => ({ ...prev, notifications: nextNotifications }));
      persistOps(ops, 'Failed to mark notifications as read in Firestore.');
    }
    showToast('info', 'All notifications marked as read.');
  }, [db.notifications, persistOps, session?.memberId, session?.role, showToast]);

  const clearReadNotifications = useCallback(() => {
    const readItems = db.notifications.filter((n) => n.read);
    if (readItems.length === 0) {
      showToast('info', 'No read notifications to clear.');
      return;
    }
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => !n.read),
    }));
    persistOps(
      readItems.map((n) => ({
        type: 'delete',
        collectionName: FIRESTORE_COLLECTIONS.notifications,
        docId: n.id,
      })),
      'Failed to clear read notifications in Firestore.'
    );
    showToast('info', 'Cleared read notifications.');
  }, [db.notifications, persistOps, showToast]);

  const scanDeadlinesForNotifications = useCallback(() => {
    const today = todayISO();
    const reminderWindow = db.settings.notifications.reminderDaysBeforeDue;
    const added: NotificationRecord[] = [];

    db.loans
      .filter((l) => l.status === 'Issued')
      .forEach((loan) => {
        const book = db.books.find((b) => b.id === loan.bookId);
        const member = db.members.find((m) => m.id === loan.memberId);
        const daysUntilDue = diffDays(today, loan.expectedReturnDate);

        if (daysUntilDue < 0) {
          const overdueDays = Math.abs(daysUntilDue);
          const msg = `${book?.title ?? 'Book'} borrowed by ${
            member?.fullName ?? 'Member'
          } is ${overdueDays} day(s) overdue.`;
          const alreadyExists = db.notifications.some(
            (n) => n.type === 'overdue' && n.message === msg
          );
          if (!alreadyExists) {
            added.push({
              id: generateId('ntf'),
              type: 'overdue',
              title: 'Overdue Book Alert',
              message: msg,
              timestamp: new Date().toISOString(),
              read: false,
              targetRole: 'all',
              memberId: loan.memberId,
            });
          }
        } else if (daysUntilDue <= reminderWindow) {
          const msg = `${book?.title ?? 'Book'} borrowed by ${
            member?.fullName ?? 'Member'
          } is due on ${loan.expectedReturnDate}.`;
          const alreadyExists = db.notifications.some(
            (n) => n.type === 'deadline' && n.message === msg
          );
          if (!alreadyExists) {
            added.push({
              id: generateId('ntf'),
              type: 'deadline',
              title: 'Upcoming Return Deadline',
              message: msg,
              timestamp: new Date().toISOString(),
              read: false,
              targetRole: 'all',
              memberId: loan.memberId,
            });
          }
        }
      });

    if (added.length > 0) {
      setDb((prev) => ({
        ...prev,
        notifications: [...added, ...prev.notifications],
      }));
      persistOps(
        added.map((n) => ({
          type: 'set',
          collectionName: FIRESTORE_COLLECTIONS.notifications,
          docId: n.id,
          data: n as unknown as Record<string, unknown>,
        })),
        'Failed to save deadline alerts to Firestore.'
      );
      showToast('success', `Generated ${added.length} new deadline/overdue alert(s).`);
    } else {
      showToast('info', 'All deadline and overdue alerts are up to date.');
    }
    return added.length;
  }, [
    db.books,
    db.loans,
    db.members,
    db.notifications,
    db.settings.notifications.reminderDaysBeforeDue,
    persistOps,
    showToast,
  ]);

  // Settings & Full Database Operations
  const updateSettings = useCallback(
    (updates: Partial<LibrarySettings>): ActionResult => {
      const nextSettings: LibrarySettings = { ...db.settings, ...updates };

      const changeNotes: string[] = [];
      if (
        updates.borrowingDurationDays !== undefined &&
        updates.borrowingDurationDays !== db.settings.borrowingDurationDays
      ) {
        changeNotes.push(
          `loan duration ${db.settings.borrowingDurationDays}d → ${updates.borrowingDurationDays}d`
        );
      }
      if (
        updates.fineRatePerDay !== undefined &&
        updates.fineRatePerDay !== db.settings.fineRatePerDay
      ) {
        changeNotes.push(
          `fine rate ${db.settings.currencySymbol}${db.settings.fineRatePerDay}/day → ${nextSettings.currencySymbol}${updates.fineRatePerDay}/day`
        );
      }
      if (
        updates.maxBooksPerMember !== undefined &&
        updates.maxBooksPerMember !== db.settings.maxBooksPerMember
      ) {
        changeNotes.push(
          `max books ${db.settings.maxBooksPerMember} → ${updates.maxBooksPerMember}`
        );
      }
      if (
        updates.currencySymbol !== undefined &&
        updates.currencySymbol !== db.settings.currencySymbol
      ) {
        changeNotes.push(`currency ${db.settings.currencySymbol} → ${updates.currencySymbol}`);
      }
      if (
        (updates.libraryName && updates.libraryName !== db.settings.libraryName) ||
        (updates.contactEmail && updates.contactEmail !== db.settings.contactEmail) ||
        (updates.contactPhone && updates.contactPhone !== db.settings.contactPhone) ||
        (updates.address && updates.address !== db.settings.address)
      ) {
        changeNotes.push('library identity & contact details');
      }
      if (
        (updates.adminName && updates.adminName !== db.settings.adminName) ||
        (updates.adminEmail && updates.adminEmail !== db.settings.adminEmail) ||
        (updates.adminDesignation && updates.adminDesignation !== db.settings.adminDesignation) ||
        (updates.adminPhone && updates.adminPhone !== db.settings.adminPhone) ||
        (updates.adminOffice && updates.adminOffice !== db.settings.adminOffice)
      ) {
        changeNotes.push('administrator profile');
      }
      if (updates.notifications) {
        changeNotes.push('notification & reminder rules');
      }

      const isAdminProfileOnly =
        changeNotes.length === 1 && changeNotes[0] === 'administrator profile';
      const auditEntry = buildAuditEntry(
        'settings',
        isAdminProfileOnly ? 'Admin Profile Updated' : 'Library Settings Updated',
        changeNotes.length > 0
          ? `Updated ${changeNotes.join('; ')}.`
          : `Saved configuration changes for ${nextSettings.libraryName}.`,
        nextSettings.libraryCode || nextSettings.libraryName
      );

      setDb((prev) => ({
        ...prev,
        settings: nextSettings,
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      if (updates.adminName || updates.adminEmail) {
        setSession((prev) =>
          prev && prev.role === 'admin'
            ? {
                ...prev,
                name: updates.adminName ?? prev.name,
                email: updates.adminEmail ?? prev.email,
              }
            : prev
        );
      }
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.settings,
            docId: SETTINGS_DOC_ID,
            data: nextSettings as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to save library settings to Firestore.'
      );
      showToast('success', 'Changes saved to database.');
      return { ok: true, message: 'Settings updated.' };
    },
    [buildAuditEntry, db.settings, persistOps, showToast]
  );

  const updateAdminPassword = useCallback(
    (currentPassword: string, newPassword: string): ActionResult => {
      const expected = db.settings.adminPassword || 'admin123';
      if (currentPassword.trim() !== expected) {
        return { ok: false, message: 'Current administrator password is incorrect.' };
      }
      const cleanNew = newPassword.trim();
      if (cleanNew.length < 4) {
        return { ok: false, message: 'New password must be at least 4 characters.' };
      }
      const nextSettings: LibrarySettings = { ...db.settings, adminPassword: cleanNew };
      const auditEntry = buildAuditEntry(
        'settings',
        'Admin Password Changed',
        `Administrator credentials rotated for ${db.settings.adminEmail}.`,
        db.settings.adminId || 'Admin Security'
      );
      setDb((prev) => ({
        ...prev,
        settings: nextSettings,
        auditLogs: [auditEntry, ...(prev.auditLogs ?? [])],
      }));
      persistOps(
        [
          {
            type: 'set',
            collectionName: FIRESTORE_COLLECTIONS.settings,
            docId: SETTINGS_DOC_ID,
            data: nextSettings as unknown as Record<string, unknown>,
          },
          createAuditLogWriteOp(auditEntry),
        ],
        'Failed to update administrator password in Firestore.'
      );
      showToast('success', 'Administrator password updated.');
      return { ok: true, message: 'Administrator password updated.' };
    },
    [buildAuditEntry, db.settings, persistOps, showToast]
  );

  const queueFullReplacement = useCallback(
    (nextDb: LibraryDatabase, errorMsg: string) => {
      writeQueueRef.current = writeQueueRef.current
        .then(() => replaceAllFirestoreDatabase(nextDb))
        .catch(() => {
          showToast('error', errorMsg);
        });
    },
    [showToast]
  );

  const importBackup = useCallback(
    (rawData: unknown): ActionResult => {
      if (!validateLibraryBackup(rawData)) {
        showToast('error', 'Invalid backup file format.');
        return { ok: false, message: 'Invalid JSON backup structure.' };
      }
      const normalized = normalizeDatabase(rawData);
      const auditEntry = buildAuditEntry(
        'system',
        'Database Backup Imported',
        `Restored JSON backup (${normalized.books.length} books, ${normalized.members.length} members, ${normalized.loans.length} loans).`,
        'JSON Restore'
      );
      const withAudit: LibraryDatabase = {
        ...normalized,
        auditLogs: [auditEntry, ...(normalized.auditLogs ?? [])],
      };
      setDb(withAudit);
      queueFullReplacement(withAudit, 'Failed to sync restored backup to Firestore.');
      showToast('success', 'Library database restored from backup.');
      return { ok: true, message: 'Backup restored.' };
    },
    [buildAuditEntry, queueFullReplacement, showToast]
  );

  const resetToDemoData = useCallback(() => {
    const fresh = normalizeDatabase(createSeedDatabase());
    const auditEntry = buildAuditEntry(
      'system',
      'Demo Data Restored',
      `Reset library database to Pundra University Central Library seed dataset (${fresh.books.length} books, ${fresh.members.length} members).`,
      'System Reset'
    );
    const withAudit: LibraryDatabase = {
      ...fresh,
      auditLogs: [auditEntry, ...(fresh.auditLogs ?? [])],
    };
    setDb(withAudit);
    setSession((prev) =>
      prev && prev.role === 'admin'
        ? {
            ...prev,
            name: fresh.settings.adminName,
            email: fresh.settings.adminEmail,
          }
        : prev
    );
    queueFullReplacement(withAudit, 'Failed to reset Firestore database to demo data.');
    showToast('success', 'Demo library data restored to Firestore.');
  }, [buildAuditEntry, queueFullReplacement, showToast]);

  const clearAllData = useCallback(() => {
    const auditEntry = buildAuditEntry(
      'system',
      'Database Records Cleared',
      'Cleared all catalog, member, loan, payment, and notification records.',
      'Full Purge'
    );
    const cleared: LibraryDatabase = {
      ...db,
      categories: [],
      books: [],
      journals: [],
      theses: [],
      members: [],
      loans: [],
      reservations: [],
      wishlist: {},
      payments: [],
      notifications: [],
      auditLogs: [auditEntry],
    };
    setDb(cleared);
    queueFullReplacement(cleared, 'Failed to clear Firestore records.');
    showToast('info', 'All catalog, member, and transaction records cleared.');
  }, [buildAuditEntry, db, queueFullReplacement, showToast]);

  return (
    <LibraryContext.Provider
      value={{
        db,
        isDbLoading,
        dbError,
        dbErrorType,
        retryDbConnection,
        session,
        toasts,
        showToast,
        dismissToast,
        login,
        logout,
        addBook,
        updateBook,
        deleteBook,
        addCategory,
        updateCategory,
        deleteCategory,
        addJournal,
        updateJournal,
        deleteJournal,
        addThesis,
        updateThesis,
        deleteThesis,
        addMember,
        updateMember,
        toggleMemberStatus,
        deleteMember,
        issueBook,
        returnBook,
        renewBook,
        reserveBook,
        cancelReservation,
        fulfillReservation,
        toggleWishlist,
        payFine,
        sendNotification,
        markNotificationRead,
        markAllNotificationsRead,
        clearReadNotifications,
        scanDeadlinesForNotifications,
        recordAuditLog,
        clearAuditLogs,
        backfillAuditLogs,
        updateSettings,
        updateAdminPassword,
        importBackup,
        resetToDemoData,
        clearAllData,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within a LibraryProvider');
  }
  return ctx;
}
