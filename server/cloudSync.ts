import crypto from 'node:crypto';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  setDoc,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './db.ts';

const SERVER_FIREBASE_APP_NAME = 'pub-library-server-sync';

const FIREBASE_CONFIG = {
  apiKey:
    process.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyA8PKyRABIW4WYyCbHRbLA0fRuKJ6jlE9o',
  authDomain:
    process.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'final-year-defense.firebaseapp.com',
  projectId:
    process.env.VITE_FIREBASE_PROJECT_ID ||
    'final-year-defense',
  storageBucket:
    process.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'final-year-defense.firebasestorage.app',
  messagingSenderId:
    process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    '129246180014',
  appId:
    process.env.VITE_FIREBASE_APP_ID ||
    '1:129246180014:web:2cee2d044f11468be4333f',
};

export const DEDICATED_COLLECTIONS = {
  accounts: 'portal_accounts',
  otps: 'portal_otps',
  sessions: 'portal_sessions',
  students: 'ums_students_sync',
  teachers: 'ums_teachers_sync',
} as const;

type SyncKind = 'account' | 'otp' | 'session' | 'student' | 'teacher';
type SyncChannelMode = 'dedicated' | 'notifications-channel' | 'offline';

interface CloudAccountRecord {
  role: 'student' | 'teacher' | 'admin';
  universityId: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  verificationStatus: 'Verified' | 'Pending' | 'Rejected';
  umsMatched: number;
  facultyCode: string | null;
  departmentCode: string | null;
  programCode: string | null;
  batchName: string | null;
  designation: string | null;
  section: string | null;
  createdAt: string;
  verifiedAt: string | null;
  updatedAt: string;
}

interface CloudOtpRecord {
  cloudId: string;
  role: 'student' | 'teacher';
  universityId: string;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  usedAt: string | null;
  setupTokenHash: string | null;
  setupTokenExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CloudSessionRecord {
  tokenHash: string;
  role: 'student' | 'teacher' | 'admin';
  universityId: string;
  expiresAt: string;
  createdAt: string;
}

interface CloudUmsStudentRecord {
  studentId: string;
  fullName: string;
  phone: string;
  fatherName: string;
  fatherPhone: string;
  motherName: string;
  motherPhone: string;
  email: string;
  programCode: string;
  batchName: string;
  section: string;
  status: 'Active' | 'Inactive' | 'Graduated' | 'Suspended';
  updatedAt: string;
}

interface CloudUmsTeacherRecord {
  teacherId: string;
  shortCode: string;
  fullName: string;
  departmentCode: string;
  designation: string;
  email: string;
  phone: string;
  office: string;
  status: 'Active' | 'On Leave' | 'Inactive';
  updatedAt: string;
}

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestore: Firestore | null = null;
let initPromise: Promise<SyncChannelMode> | null = null;
let syncMode: SyncChannelMode = 'offline';
let lastSyncedAt: string | null = null;
let lastSyncTimestampMs = 0;
let realtimeActive = false;
let realtimeUnsubscribers: Unsubscribe[] = [];
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function isPermissionDenied(error: unknown): boolean {
  const code =
    typeof (error as { code?: unknown })?.code === 'string'
      ? String((error as { code: string }).code).toLowerCase()
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code.includes('permission-denied') || msg.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

function parseTimestampMs(raw: string | null | undefined): number {
  if (!raw || typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  // Normalize SQLite UTC format "YYYY-MM-DD HH:MM:SS" to ISO UTC
  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
      ? `${trimmed.replace(' ', 'T')}Z`
      : trimmed;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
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

function safeDocId(prefix: string, rawKey: string): string {
  const cleaned = rawKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  const digest = crypto.createHash('sha256').update(rawKey.trim().toLowerCase()).digest('hex').slice(0, 12);
  return `${prefix}-${cleaned || 'rec'}-${digest}`;
}

function getFirestoreClient(): { app: FirebaseApp; auth: Auth; fs: Firestore } {
  if (!firebaseApp) {
    const existing = getApps().find((a) => a.name === SERVER_FIREBASE_APP_NAME);
    firebaseApp = existing ?? initializeApp(FIREBASE_CONFIG, SERVER_FIREBASE_APP_NAME);
    firebaseAuth = getAuth(firebaseApp);
    try {
      // Auto-detect long-polling so Node.js on Cloud Run / serverless never stalls on idle WebChannel streams
      firestore = initializeFirestore(firebaseApp, {
        experimentalAutoDetectLongPolling: true,
      });
    } catch {
      firestore = getFirestore(firebaseApp);
    }
  }
  return { app: firebaseApp, auth: firebaseAuth!, fs: firestore! };
}

async function ensureFirebaseAuth(forceRefresh = false): Promise<void> {
  const { auth } = getFirestoreClient();
  if (!auth.currentUser) {
    await signInAnonymously(auth);
    return;
  }
  if (forceRefresh) {
    try {
      await auth.currentUser.getIdToken(true);
    } catch {
      await signInAnonymously(auth);
    }
  }
}

async function fetchCollectionFresh(q: Query): Promise<QuerySnapshot> {
  try {
    return await getDocsFromServer(q);
  } catch (err) {
    if (isPermissionDenied(err)) {
      throw err;
    }
    return await getDocs(q);
  }
}

async function fetchDocFresh(ref: DocumentReference): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch (err) {
    if (isPermissionDenied(err)) {
      throw err;
    }
    return await getDoc(ref);
  }
}

async function initCloudChannel(): Promise<SyncChannelMode> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const { fs } = getFirestoreClient();
      await ensureFirebaseAuth(false);

      // Probe whether dedicated collections are enabled in firestore.rules
      try {
        await fetchCollectionFresh(collection(fs, DEDICATED_COLLECTIONS.accounts));
        syncMode = 'dedicated';
        return syncMode;
      } catch (err) {
        if (!isPermissionDenied(err)) {
          throw err;
        }
      }

      // Seamless real-time fallback channel using existing authenticated notifications rules
      try {
        await fetchCollectionFresh(collection(fs, 'notifications'));
        syncMode = 'notifications-channel';
        return syncMode;
      } catch (err) {
        console.warn('[cloudSync] Firestore sync unavailable, using local SQLite:', err);
        syncMode = 'offline';
        return syncMode;
      }
    } catch (err) {
      console.warn('[cloudSync] Unable to initialize Firebase sync:', err);
      syncMode = 'offline';
      return syncMode;
    }
  })();

  const result = await initPromise;
  if (result === 'offline') {
    // Allow retry on next call if offline was transient
    initPromise = null;
  }
  return result;
}

function resolveTaxonomyIds(codes: {
  facultyCode?: string | null;
  departmentCode?: string | null;
  programCode?: string | null;
  batchName?: string | null;
}): {
  facultyId: number | null;
  departmentId: number | null;
  programId: number | null;
  batchId: number | null;
} {
  let facultyId: number | null = null;
  let departmentId: number | null = null;
  let programId: number | null = null;
  let batchId: number | null = null;

  if (codes.facultyCode) {
    const row = db
      .prepare('SELECT id FROM faculties WHERE code = ? LIMIT 1')
      .get(codes.facultyCode) as { id: number } | undefined;
    facultyId = row?.id ?? null;
  }
  if (codes.departmentCode) {
    const row = db
      .prepare('SELECT id, faculty_id FROM departments WHERE code = ? LIMIT 1')
      .get(codes.departmentCode) as { id: number; faculty_id: number } | undefined;
    if (row) {
      departmentId = row.id;
      if (!facultyId) facultyId = row.faculty_id;
    }
  }
  if (codes.programCode) {
    const row = db
      .prepare('SELECT id, department_id FROM programs WHERE code = ? LIMIT 1')
      .get(codes.programCode) as { id: number; department_id: number } | undefined;
    if (row) {
      programId = row.id;
      if (!departmentId) {
        departmentId = row.department_id;
        const dept = db
          .prepare('SELECT faculty_id FROM departments WHERE id = ? LIMIT 1')
          .get(departmentId) as { faculty_id: number } | undefined;
        if (dept && !facultyId) facultyId = dept.faculty_id;
      }
    }
  }
  if (programId && codes.batchName) {
    const row = db
      .prepare('SELECT id FROM batches WHERE program_id = ? AND batch_name = ? LIMIT 1')
      .get(programId, codes.batchName) as { id: number } | undefined;
    batchId = row?.id ?? null;
  }

  return { facultyId, departmentId, programId, batchId };
}

function applyAccountToSqlite(rec: CloudAccountRecord): void {
  if (!rec || !rec.universityId || !rec.email || !rec.passwordHash || !rec.role) return;

  const incomingUpdatedAt = rec.updatedAt || '2026-01-01T00:00:00.000Z';
  const incomingMs = parseTimestampMs(incomingUpdatedAt);
  const normalizedEmail = rec.email.trim().toLowerCase();
  const normalizedUid = rec.universityId.trim();

  const byUid = db
    .prepare('SELECT id, updated_at FROM users WHERE lower(university_id) = lower(?) LIMIT 1')
    .get(normalizedUid) as { id: number; updated_at: string } | undefined;

  const byEmail = db
    .prepare('SELECT id, updated_at FROM users WHERE lower(email) = lower(?) LIMIT 1')
    .get(normalizedEmail) as { id: number; updated_at: string } | undefined;

  // Resolve conflicting duplicate row if email and university_id point to different local rows
  const existing = byUid ?? byEmail;
  if (byUid && byEmail && byUid.id !== byEmail.id) {
    const emailRowMs = parseTimestampMs(byEmail.updated_at);
    if (incomingMs >= emailRowMs) {
      try {
        db.prepare('DELETE FROM users WHERE id = ?').run(byEmail.id);
      } catch {
        // Fallback when referenced by foreign key: free the unique email slot safely
        try {
          db.prepare('UPDATE users SET email = ? WHERE id = ?').run(
            `archived-${byEmail.id}-${Date.now()}@local.invalid`,
            byEmail.id
          );
        } catch {
          // Ignore
        }
      }
    }
  }

  const ids = resolveTaxonomyIds({
    facultyCode: rec.facultyCode,
    departmentCode: rec.departmentCode,
    programCode: rec.programCode,
    batchName: rec.batchName,
  });

  if (existing) {
    const localMs = parseTimestampMs(existing.updated_at || '2026-01-01T00:00:00.000Z');
    if (incomingMs >= localMs) {
      try {
        db.prepare(
          `UPDATE users
           SET role = ?,
               university_id = ?,
               full_name = ?,
               email = ?,
               phone = ?,
               password_hash = ?,
               verification_status = ?,
               ums_matched = ?,
               faculty_id = ?,
               department_id = ?,
               program_id = ?,
               batch_id = ?,
               designation = ?,
               section = ?,
               verified_at = ?,
               updated_at = ?
           WHERE id = ?`
        ).run(
          rec.role,
          normalizedUid,
          rec.fullName,
          normalizedEmail,
          rec.phone || '',
          rec.passwordHash,
          rec.verificationStatus,
          rec.umsMatched ? 1 : 0,
          ids.facultyId,
          ids.departmentId,
          ids.programId,
          ids.batchId,
          rec.designation ?? null,
          rec.section ?? null,
          rec.verifiedAt ?? null,
          incomingUpdatedAt,
          existing.id
        );
      } catch (err) {
        console.warn('[cloudSync] Account update skipped:', err);
      }
    }
    return;
  }

  try {
    db.prepare(
      `INSERT INTO users (
        role, university_id, full_name, email, phone, password_hash,
        verification_status, ums_matched, faculty_id, department_id,
        program_id, batch_id, designation, section, created_at, verified_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      rec.role,
      normalizedUid,
      rec.fullName,
      normalizedEmail,
      rec.phone || '',
      rec.passwordHash,
      rec.verificationStatus,
      rec.umsMatched ? 1 : 0,
      ids.facultyId,
      ids.departmentId,
      ids.programId,
      ids.batchId,
      rec.designation ?? null,
      rec.section ?? null,
      rec.createdAt || new Date().toISOString().replace('T', ' ').slice(0, 19),
      rec.verifiedAt ?? null,
      incomingUpdatedAt
    );
  } catch (err) {
    console.warn('[cloudSync] Account insert skipped:', err);
  }
}

function applyOtpToSqlite(rec: CloudOtpRecord): void {
  if (!rec || !rec.cloudId || !rec.universityId || !rec.otpHash) return;

  const existing = db
    .prepare('SELECT id, updated_at FROM one_time_passwords WHERE cloud_id = ? LIMIT 1')
    .get(rec.cloudId) as { id: number; updated_at: string } | undefined;

  const incomingUpdatedAt = rec.updatedAt || '2026-01-01T00:00:00.000Z';
  const incomingMs = parseTimestampMs(incomingUpdatedAt);

  if (existing) {
    const localMs = parseTimestampMs(existing.updated_at || '2026-01-01T00:00:00.000Z');
    if (incomingMs >= localMs) {
      db.prepare(
        `UPDATE one_time_passwords
         SET attempts = ?,
             max_attempts = ?,
             expires_at = ?,
             used_at = ?,
             setup_token_hash = ?,
             setup_token_expires_at = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(
        rec.attempts ?? 0,
        rec.maxAttempts ?? 5,
        rec.expiresAt,
        rec.usedAt ?? null,
        rec.setupTokenHash ?? null,
        rec.setupTokenExpiresAt ?? null,
        incomingUpdatedAt,
        existing.id
      );
    }
    return;
  }

  db.prepare(
    `INSERT INTO one_time_passwords (
      cloud_id, role, university_id, otp_hash, attempts, max_attempts,
      expires_at, used_at, setup_token_hash, setup_token_expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    rec.cloudId,
    rec.role,
    rec.universityId,
    rec.otpHash,
    rec.attempts ?? 0,
    rec.maxAttempts ?? 5,
    rec.expiresAt,
    rec.usedAt ?? null,
    rec.setupTokenHash ?? null,
    rec.setupTokenExpiresAt ?? null,
    rec.createdAt || new Date().toISOString().replace('T', ' ').slice(0, 19),
    incomingUpdatedAt
  );
}

function applySessionToSqlite(rec: CloudSessionRecord): void {
  if (!rec || !rec.tokenHash || !rec.universityId || !rec.role || !rec.expiresAt) return;
  if (rec.expiresAt <= new Date().toISOString()) return;

  db.prepare(
    `INSERT INTO auth_sessions (token_hash, role, university_id, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(token_hash) DO UPDATE SET
       role = excluded.role,
       university_id = excluded.university_id,
       expires_at = excluded.expires_at`
  ).run(
    rec.tokenHash,
    rec.role,
    rec.universityId,
    rec.expiresAt,
    rec.createdAt || new Date().toISOString()
  );
}

function applyStudentToSqlite(rec: CloudUmsStudentRecord): void {
  if (!rec || !rec.studentId || !rec.programCode || !rec.batchName) return;
  const ids = resolveTaxonomyIds({ programCode: rec.programCode, batchName: rec.batchName });
  if (!ids.programId || !ids.batchId) return;

  try {
    db.prepare(
      `INSERT INTO ums_students (
        student_id, full_name, phone, father_name, father_phone, mother_name, mother_phone,
        email, program_id, batch_id, section, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(student_id) DO UPDATE SET
        full_name = excluded.full_name,
        phone = excluded.phone,
        father_name = excluded.father_name,
        father_phone = excluded.father_phone,
        mother_name = excluded.mother_name,
        mother_phone = excluded.mother_phone,
        email = excluded.email,
        program_id = excluded.program_id,
        batch_id = excluded.batch_id,
        section = excluded.section,
        status = excluded.status`
    ).run(
      rec.studentId,
      rec.fullName,
      rec.phone,
      rec.fatherName,
      rec.fatherPhone,
      rec.motherName || '',
      rec.motherPhone || '',
      rec.email.toLowerCase(),
      ids.programId,
      ids.batchId,
      rec.section,
      rec.status
    );
  } catch (err) {
    console.warn('[cloudSync] Student upsert skipped:', err);
  }
}

function applyTeacherToSqlite(rec: CloudUmsTeacherRecord): void {
  if (!rec || !rec.teacherId || !rec.departmentCode) return;
  const ids = resolveTaxonomyIds({ departmentCode: rec.departmentCode });
  if (!ids.departmentId) return;

  try {
    db.prepare(
      `INSERT INTO ums_teachers (
        teacher_id, short_code, full_name, department_id, designation, email, phone, office, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(teacher_id) DO UPDATE SET
        short_code = excluded.short_code,
        full_name = excluded.full_name,
        department_id = excluded.department_id,
        designation = excluded.designation,
        email = excluded.email,
        phone = excluded.phone,
        office = excluded.office,
        status = excluded.status`
    ).run(
      rec.teacherId,
      rec.shortCode || '',
      rec.fullName,
      ids.departmentId,
      rec.designation,
      rec.email.toLowerCase(),
      rec.phone,
      rec.office || '',
      rec.status
    );
  } catch (err) {
    console.warn('[cloudSync] Teacher upsert skipped:', err);
  }
}

function applySyncPayload(kind: SyncKind, payload: unknown): void {
  if (!payload || typeof payload !== 'object') return;
  switch (kind) {
    case 'account':
      applyAccountToSqlite(payload as CloudAccountRecord);
      break;
    case 'otp':
      applyOtpToSqlite(payload as CloudOtpRecord);
      break;
    case 'session':
      applySessionToSqlite(payload as CloudSessionRecord);
      break;
    case 'student':
      applyStudentToSqlite(payload as CloudUmsStudentRecord);
      break;
    case 'teacher':
      applyTeacherToSqlite(payload as CloudUmsTeacherRecord);
      break;
  }
}

async function writeCloudRecord(
  kind: SyncKind,
  key: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const mode = await initCloudChannel();
  if (mode === 'offline') return false;
  const { fs } = getFirestoreClient();

  const sanitizedPayload = stripUndefinedDeep(payload);
  const updatedAt =
    typeof sanitizedPayload.updatedAt === 'string' && sanitizedPayload.updatedAt
      ? sanitizedPayload.updatedAt
      : new Date().toISOString();

  const writeToNotificationsChannel = async () => {
    const docId = safeDocId(`sync-${kind.slice(0, 3)}`, key);
    await setDoc(doc(fs, 'notifications', docId), {
      id: docId,
      type: 'announcement',
      title: `System Sync (${kind})`,
      message: 'system-sync-record',
      timestamp: updatedAt,
      read: true,
      targetRole: 'admin',
      isSystemSync: true,
      syncKind: kind,
      syncPayload: sanitizedPayload,
      updatedAt,
    });
  };

  const executeWrite = async () => {
    await ensureFirebaseAuth(false);
    if (mode === 'dedicated') {
      const colMap: Record<SyncKind, string> = {
        account: DEDICATED_COLLECTIONS.accounts,
        otp: DEDICATED_COLLECTIONS.otps,
        session: DEDICATED_COLLECTIONS.sessions,
        student: DEDICATED_COLLECTIONS.students,
        teacher: DEDICATED_COLLECTIONS.teachers,
      };
      const docId = safeDocId(kind.slice(0, 3), key);
      await setDoc(doc(fs, colMap[kind], docId), {
        id: docId,
        ...sanitizedPayload,
        updatedAt,
      });
      // Mirror auth-critical records to notifications channel so any older instance stays synced
      if (kind === 'account' || kind === 'otp' || kind === 'session') {
        try {
          await writeToNotificationsChannel();
        } catch {
          // Best-effort mirror
        }
      }
      return;
    }

    // Notifications channel (works immediately with existing Firestore rules)
    await writeToNotificationsChannel();
  };

  try {
    await executeWrite();
    return true;
  } catch (firstErr) {
    // Force-refresh Firebase auth token and retry once on transient auth/network glitches
    try {
      await ensureFirebaseAuth(true);
      await executeWrite();
      return true;
    } catch {
      throw firstErr;
    }
  }
}

function readLocalAccountRecord(universityId: string): CloudAccountRecord | null {
  const row = db
    .prepare(
      `SELECT
        u.role,
        u.university_id,
        u.full_name,
        u.email,
        u.phone,
        u.password_hash,
        u.verification_status,
        u.ums_matched,
        f.code AS faculty_code,
        d.code AS department_code,
        p.code AS program_code,
        b.batch_name,
        u.designation,
        u.section,
        u.created_at,
        u.verified_at,
        u.updated_at
       FROM users u
       LEFT JOIN faculties f ON f.id = u.faculty_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN programs p ON p.id = u.program_id
       LEFT JOIN batches b ON b.id = u.batch_id
       WHERE lower(u.university_id) = lower(?)
       LIMIT 1`
    )
    .get(universityId) as
    | {
        role: 'student' | 'teacher' | 'admin';
        university_id: string;
        full_name: string;
        email: string;
        phone: string;
        password_hash: string;
        verification_status: 'Verified' | 'Pending' | 'Rejected';
        ums_matched: number;
        faculty_code: string | null;
        department_code: string | null;
        program_code: string | null;
        batch_name: string | null;
        designation: string | null;
        section: string | null;
        created_at: string;
        verified_at: string | null;
        updated_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    role: row.role,
    universityId: row.university_id,
    fullName: row.full_name,
    email: row.email.toLowerCase(),
    phone: row.phone || '',
    passwordHash: row.password_hash,
    verificationStatus: row.verification_status,
    umsMatched: row.ums_matched,
    facultyCode: row.faculty_code,
    departmentCode: row.department_code,
    programCode: row.program_code,
    batchName: row.batch_name,
    designation: row.designation,
    section: row.section,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

export async function pushUserToCloudByUniversityId(universityId: string): Promise<boolean> {
  const rec = readLocalAccountRecord(universityId);
  if (!rec) return false;
  try {
    return await writeCloudRecord(
      'account',
      rec.universityId,
      rec as unknown as Record<string, unknown>
    );
  } catch (err) {
    console.warn('[cloudSync] Failed to push user:', err);
    return false;
  }
}

export async function pushOtpToCloudById(otpId: number): Promise<void> {
  const row = db
    .prepare(
      `SELECT id, cloud_id, role, university_id, otp_hash, attempts, max_attempts,
              expires_at, used_at, setup_token_hash, setup_token_expires_at, created_at, updated_at
       FROM one_time_passwords WHERE id = ? LIMIT 1`
    )
    .get(otpId) as
    | {
        id: number;
        cloud_id: string;
        role: 'student' | 'teacher';
        university_id: string;
        otp_hash: string;
        attempts: number;
        max_attempts: number;
        expires_at: string;
        used_at: string | null;
        setup_token_hash: string | null;
        setup_token_expires_at: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;

  if (!row) return;
  let cloudId = row.cloud_id;
  if (!cloudId) {
    cloudId = crypto.randomUUID().replace(/-/g, '');
    db.prepare('UPDATE one_time_passwords SET cloud_id = ? WHERE id = ?').run(cloudId, row.id);
  }

  const payload: CloudOtpRecord = {
    cloudId,
    role: row.role,
    universityId: row.university_id,
    otpHash: row.otp_hash,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
    setupTokenHash: row.setup_token_hash,
    setupTokenExpiresAt: row.setup_token_expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at || new Date().toISOString(),
  };

  try {
    await writeCloudRecord('otp', cloudId, payload as unknown as Record<string, unknown>);
  } catch (err) {
    console.warn('[cloudSync] Failed to push OTP:', err);
  }
}

export async function pushSessionToCloud(session: {
  tokenHash: string;
  role: 'student' | 'teacher' | 'admin';
  universityId: string;
  expiresAt: string;
}): Promise<void> {
  const createdAt = new Date().toISOString();
  applySessionToSqlite({ ...session, createdAt });
  try {
    await writeCloudRecord('session', session.tokenHash.slice(0, 24), {
      ...session,
      createdAt,
      updatedAt: createdAt,
    });
  } catch (err) {
    console.warn('[cloudSync] Failed to push session:', err);
  }
}

export async function deleteSessionFromCloud(tokenHash: string): Promise<void> {
  try {
    db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(tokenHash);
  } catch {
    // ignore local delete errors
  }

  const mode = await initCloudChannel();
  if (mode === 'offline') return;
  const { fs } = getFirestoreClient();
  const key = tokenHash.slice(0, 24);

  try {
    await ensureFirebaseAuth(false);
    if (mode === 'dedicated') {
      const docId = safeDocId('ses', key);
      await deleteDoc(doc(fs, DEDICATED_COLLECTIONS.sessions, docId)).catch(() => undefined);
    }
    const notifDocId = safeDocId('sync-ses', key);
    await deleteDoc(doc(fs, 'notifications', notifDocId)).catch(() => undefined);
  } catch {
    // Best-effort cloud revocation
  }
}

/**
 * Direct server-side document fetch for a specific University ID.
 * Guarantees sub-second cross-device password visibility bypassing collection caches.
 */
export async function pullAccountFromCloudByKey(universityId: string): Promise<boolean> {
  const cleanKey = universityId.trim();
  if (!cleanKey) return false;

  const mode = await initCloudChannel();
  if (mode === 'offline') return false;
  const { fs } = getFirestoreClient();

  const tryFetch = async (): Promise<boolean> => {
    await ensureFirebaseAuth(false);
    let found = false;

    if (mode === 'dedicated') {
      const docId = safeDocId('acc', cleanKey);
      const snap = await fetchDocFresh(doc(fs, DEDICATED_COLLECTIONS.accounts, docId));
      if (snap.exists()) {
        applyAccountToSqlite(snap.data() as CloudAccountRecord);
        found = true;
      }
    }

    const notifDocId = safeDocId('sync-acc', cleanKey);
    const notifSnap = await fetchDocFresh(doc(fs, 'notifications', notifDocId));
    if (notifSnap.exists()) {
      const data = notifSnap.data() as Record<string, unknown>;
      if (data.isSystemSync === true && data.syncKind === 'account' && data.syncPayload) {
        applyAccountToSqlite(data.syncPayload as CloudAccountRecord);
        found = true;
      }
    }

    return found;
  };

  try {
    return await tryFetch();
  } catch {
    try {
      await ensureFirebaseAuth(true);
      return await tryFetch();
    } catch {
      return false;
    }
  }
}

export async function pushUmsStudentToCloud(studentId: string): Promise<void> {
  const row = db
    .prepare(
      `SELECT
        s.student_id, s.full_name, s.phone, s.father_name, s.father_phone,
        s.mother_name, s.mother_phone, s.email, s.section, s.status,
        p.code AS program_code, b.batch_name
       FROM ums_students s
       JOIN programs p ON p.id = s.program_id
       JOIN batches b ON b.id = s.batch_id
       WHERE lower(s.student_id) = lower(?)
       LIMIT 1`
    )
    .get(studentId) as
    | {
        student_id: string;
        full_name: string;
        phone: string;
        father_name: string;
        father_phone: string;
        mother_name: string;
        mother_phone: string;
        email: string;
        section: string;
        status: 'Active' | 'Inactive' | 'Graduated' | 'Suspended';
        program_code: string;
        batch_name: string;
      }
    | undefined;

  if (!row) return;
  const payload: CloudUmsStudentRecord = {
    studentId: row.student_id,
    fullName: row.full_name,
    phone: row.phone,
    fatherName: row.father_name,
    fatherPhone: row.father_phone,
    motherName: row.mother_name || '',
    motherPhone: row.mother_phone || '',
    email: row.email.toLowerCase(),
    programCode: row.program_code,
    batchName: row.batch_name,
    section: row.section,
    status: row.status,
    updatedAt: new Date().toISOString(),
  };

  try {
    await writeCloudRecord('student', row.student_id, payload as unknown as Record<string, unknown>);
  } catch (err) {
    console.warn('[cloudSync] Failed to push UMS student:', err);
  }
}

export async function pushUmsTeacherToCloud(teacherId: string): Promise<void> {
  const row = db
    .prepare(
      `SELECT
        t.teacher_id, t.short_code, t.full_name, t.designation, t.email, t.phone, t.office, t.status,
        d.code AS department_code
       FROM ums_teachers t
       JOIN departments d ON d.id = t.department_id
       WHERE lower(t.teacher_id) = lower(?)
       LIMIT 1`
    )
    .get(teacherId) as
    | {
        teacher_id: string;
        short_code: string;
        full_name: string;
        designation: string;
        email: string;
        phone: string;
        office: string;
        status: 'Active' | 'On Leave' | 'Inactive';
        department_code: string;
      }
    | undefined;

  if (!row) return;
  const payload: CloudUmsTeacherRecord = {
    teacherId: row.teacher_id,
    shortCode: row.short_code || '',
    fullName: row.full_name,
    departmentCode: row.department_code,
    designation: row.designation,
    email: row.email.toLowerCase(),
    phone: row.phone,
    office: row.office || '',
    status: row.status,
    updatedAt: new Date().toISOString(),
  };

  try {
    await writeCloudRecord('teacher', row.teacher_id, payload as unknown as Record<string, unknown>);
  } catch (err) {
    console.warn('[cloudSync] Failed to push UMS teacher:', err);
  }
}

async function seedDefaultAdminToCloudIfMissing(cloudHasAnyAdmin: boolean): Promise<void> {
  if (cloudHasAnyAdmin) return;
  const localAdmins = db
    .prepare("SELECT university_id FROM users WHERE role = 'admin'")
    .all() as Array<{ university_id: string }>;
  for (const adm of localAdmins) {
    await pushUserToCloudByUniversityId(adm.university_id);
  }
}

let inFlightSync: Promise<void> | null = null;

async function executeFreshCloudPull(): Promise<void> {
  const mode = await initCloudChannel();
  if (mode === 'offline') return;
  const { fs } = getFirestoreClient();

  let cloudHasAnyAdmin = false;

  const runPull = async () => {
    await ensureFirebaseAuth(false);
    if (mode === 'dedicated') {
      const [accSnap, otpSnap, sessSnap, stuSnap, tchSnap] = await Promise.all([
        fetchCollectionFresh(collection(fs, DEDICATED_COLLECTIONS.accounts)),
        fetchCollectionFresh(collection(fs, DEDICATED_COLLECTIONS.otps)),
        fetchCollectionFresh(collection(fs, DEDICATED_COLLECTIONS.sessions)),
        fetchCollectionFresh(collection(fs, DEDICATED_COLLECTIONS.students)),
        fetchCollectionFresh(collection(fs, DEDICATED_COLLECTIONS.teachers)),
      ]);

      stuSnap.forEach((d) => applyStudentToSqlite(d.data() as CloudUmsStudentRecord));
      tchSnap.forEach((d) => applyTeacherToSqlite(d.data() as CloudUmsTeacherRecord));
      accSnap.forEach((d) => {
        const rec = d.data() as CloudAccountRecord;
        if (rec.role === 'admin') cloudHasAnyAdmin = true;
        applyAccountToSqlite(rec);
      });
      otpSnap.forEach((d) => applyOtpToSqlite(d.data() as CloudOtpRecord));
      sessSnap.forEach((d) => applySessionToSqlite(d.data() as CloudSessionRecord));

      // Also check notifications channel to stay seamlessly compatible with any pre-rules sync docs
      try {
        const legacySnap = await fetchCollectionFresh(collection(fs, 'notifications'));
        legacySnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          if (data.isSystemSync === true && typeof data.syncKind === 'string' && data.syncPayload) {
            const kind = data.syncKind as SyncKind;
            if (kind === 'account' && (data.syncPayload as CloudAccountRecord).role === 'admin') {
              cloudHasAnyAdmin = true;
            }
            applySyncPayload(kind, data.syncPayload);
          }
        });
      } catch {
        // Ignore legacy check errors
      }
    } else {
      const notifSnap = await fetchCollectionFresh(collection(fs, 'notifications'));
      const pendingByKind: Record<SyncKind, unknown[]> = {
        student: [],
        teacher: [],
        account: [],
        otp: [],
        session: [],
      };

      notifSnap.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        if (data.isSystemSync === true && typeof data.syncKind === 'string' && data.syncPayload) {
          const kind = data.syncKind as SyncKind;
          if (kind in pendingByKind) {
            pendingByKind[kind].push(data.syncPayload);
          }
        }
      });

      for (const s of pendingByKind.student) applyStudentToSqlite(s as CloudUmsStudentRecord);
      for (const t of pendingByKind.teacher) applyTeacherToSqlite(t as CloudUmsTeacherRecord);
      for (const a of pendingByKind.account) {
        const rec = a as CloudAccountRecord;
        if (rec.role === 'admin') cloudHasAnyAdmin = true;
        applyAccountToSqlite(rec);
      }
      for (const o of pendingByKind.otp) applyOtpToSqlite(o as CloudOtpRecord);
      for (const se of pendingByKind.session) applySessionToSqlite(se as CloudSessionRecord);
    }
  };

  try {
    await runPull();
    await seedDefaultAdminToCloudIfMissing(cloudHasAnyAdmin);
    lastSyncTimestampMs = Date.now();
    lastSyncedAt = new Date(lastSyncTimestampMs).toISOString();
  } catch (firstErr) {
    try {
      await ensureFirebaseAuth(true);
      await runPull();
      await seedDefaultAdminToCloudIfMissing(cloudHasAnyAdmin);
      lastSyncTimestampMs = Date.now();
      lastSyncedAt = new Date(lastSyncTimestampMs).toISOString();
    } catch (retryErr) {
      console.warn('[cloudSync] Sync pull failed:', retryErr || firstErr);
    }
  }
}

export async function ensureCloudSynced(force = false): Promise<void> {
  const now = Date.now();
  const isServerless = Boolean(process.env.VERCEL);

  // If live listener is running on a persistent server and no forced refresh was requested, use real-time cache
  if (!force && realtimeActive && lastSyncTimestampMs > 0) {
    return;
  }

  // Throttle repeated reads within 1.5s unless forced
  if (!force && !isServerless && now - lastSyncTimestampMs < 1500) {
    return;
  }

  if (inFlightSync) {
    await inFlightSync;
    // If caller demanded a forced fresh read, never settle for an earlier in-flight snapshot
    if (!force) {
      return;
    }
  }

  const currentRun = executeFreshCloudPull();
  inFlightSync = currentRun;
  try {
    await currentRun;
  } finally {
    if (inFlightSync === currentRun) {
      inFlightSync = null;
    }
  }
}

function scheduleRealtimeReconnect(): void {
  if (process.env.VERCEL || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void (async () => {
      try {
        await ensureFirebaseAuth(true);
      } catch {
        // Ignore
      }
      startCloudRealtimeSync();
    })();
  }, 5000);
}

export function startCloudRealtimeSync(): void {
  if (process.env.VERCEL || realtimeActive) return;

  void (async () => {
    await ensureCloudSynced(true);
    const mode = await initCloudChannel();
    if (mode === 'offline' || realtimeActive) return;

    const { fs } = getFirestoreClient();
    realtimeActive = true;

    const handleListenerError = (label: string, err: Error) => {
      console.warn(`[cloudSync] Realtime listener error (${label}):`, err.message);
      stopCloudRealtimeSync();
      scheduleRealtimeReconnect();
    };

    try {
      if (mode === 'dedicated') {
        const pairs: Array<[string, SyncKind]> = [
          [DEDICATED_COLLECTIONS.students, 'student'],
          [DEDICATED_COLLECTIONS.teachers, 'teacher'],
          [DEDICATED_COLLECTIONS.accounts, 'account'],
          [DEDICATED_COLLECTIONS.otps, 'otp'],
          [DEDICATED_COLLECTIONS.sessions, 'session'],
        ];
        for (const [colName, kind] of pairs) {
          const unsub = onSnapshot(
            collection(fs, colName),
            (snap) => {
              snap.docChanges().forEach((change) => {
                if (change.type === 'added' || change.type === 'modified') {
                  applySyncPayload(kind, change.doc.data());
                } else if (change.type === 'removed' && kind === 'session') {
                  const data = change.doc.data() as Partial<CloudSessionRecord>;
                  if (data.tokenHash) {
                    db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(data.tokenHash);
                  }
                }
              });
              lastSyncTimestampMs = Date.now();
              lastSyncedAt = new Date(lastSyncTimestampMs).toISOString();
            },
            (err) => handleListenerError(colName, err)
          );
          realtimeUnsubscribers.push(unsub);
        }
      } else {
        const unsub = onSnapshot(
          collection(fs, 'notifications'),
          (snap) => {
            snap.docChanges().forEach((change) => {
              const data = change.doc.data() as Record<string, unknown>;
              if (data.isSystemSync !== true || typeof data.syncKind !== 'string' || !data.syncPayload) {
                return;
              }
              if (change.type === 'added' || change.type === 'modified') {
                applySyncPayload(data.syncKind as SyncKind, data.syncPayload);
              } else if (change.type === 'removed' && data.syncKind === 'session') {
                const sess = data.syncPayload as Partial<CloudSessionRecord>;
                if (sess.tokenHash) {
                  db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(sess.tokenHash);
                }
              }
            });
            lastSyncTimestampMs = Date.now();
            lastSyncedAt = new Date(lastSyncTimestampMs).toISOString();
          },
          (err) => handleListenerError('notifications', err)
        );
        realtimeUnsubscribers.push(unsub);
      }
    } catch (err) {
      realtimeActive = false;
      console.warn('[cloudSync] Failed to attach realtime listeners:', err);
      scheduleRealtimeReconnect();
    }
  })();
}

export function stopCloudRealtimeSync(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  for (const unsub of realtimeUnsubscribers) {
    try {
      unsub();
    } catch {
      // ignore
    }
  }
  realtimeUnsubscribers = [];
  realtimeActive = false;
}

export function getCloudSyncStatus(): {
  mode: SyncChannelMode;
  realtimeActive: boolean;
  lastSyncedAt: string | null;
} {
  return {
    mode: syncMode,
    realtimeActive,
    lastSyncedAt,
  };
}
