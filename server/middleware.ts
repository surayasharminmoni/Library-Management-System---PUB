import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';
import { ensureCloudSynced } from './cloudSync.ts';
import { hashOpaqueToken, verifySessionToken } from './security.ts';

export interface AuthenticatedUser {
  id: number;
  role: 'student' | 'teacher' | 'admin';
  universityId: string;
  fullName: string;
  email: string;
  phone: string;
  verificationStatus: 'Verified' | 'Pending' | 'Rejected';
  facultyId: number | null;
  facultyName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  programId: number | null;
  programName: string | null;
  batchId: number | null;
  batchName: string | null;
  designation: string | null;
  section: string | null;
}

export const SESSION_COOKIE_NAME = 'pub_lib_session';

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
  authToken?: string;
  authSource?: 'bearer' | 'cookie';
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function isMutatingMethod(method: string): boolean {
  const upper = method.toUpperCase();
  return upper === 'POST' || upper === 'PUT' || upper === 'PATCH' || upper === 'DELETE';
}

const revokedTokenHashes = new Set<string>();

export function revokeSessionTokenHash(tokenHash: string): void {
  revokedTokenHashes.add(tokenHash);
  if (revokedTokenHashes.size > 5000) {
    const oldest = revokedTokenHashes.values().next().value;
    if (oldest) revokedTokenHashes.delete(oldest);
  }
}

export function hasValidCookieCsrf(req: Request): boolean {
  // Custom request header cannot be set cross-origin without CORS preflight
  const xRequestedWith = req.headers['x-requested-with'];
  if (typeof xRequestedWith === 'string' && xRequestedWith.trim().length > 0) {
    return true;
  }
  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  const expectedHost = hostHeader.split(',')[0].trim().toLowerCase();
  if (typeof origin === 'string' && expectedHost) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host.toLowerCase() === expectedHost) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

const USER_SELECT_SQL = `SELECT
  u.id,
  u.role,
  u.university_id,
  u.full_name,
  u.email,
  u.phone,
  u.verification_status,
  u.faculty_id,
  f.name AS faculty_name,
  u.department_id,
  d.name AS department_name,
  u.program_id,
  p.name AS program_name,
  u.batch_id,
  b.batch_name,
  u.designation,
  u.section
FROM users u
LEFT JOIN faculties f ON f.id = u.faculty_id
LEFT JOIN departments d ON d.id = u.department_id
LEFT JOIN programs p ON p.id = u.program_id
LEFT JOIN batches b ON b.id = u.batch_id`;

type RawUserRow = {
  id: number;
  role: 'student' | 'teacher' | 'admin';
  university_id: string;
  full_name: string;
  email: string;
  phone: string;
  verification_status: 'Verified' | 'Pending' | 'Rejected';
  faculty_id: number | null;
  faculty_name: string | null;
  department_id: number | null;
  department_name: string | null;
  program_id: number | null;
  program_name: string | null;
  batch_id: number | null;
  batch_name: string | null;
  designation: string | null;
  section: string | null;
};

function mapUserRow(row: RawUserRow | undefined): AuthenticatedUser | null {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    universityId: row.university_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    verificationStatus: row.verification_status,
    facultyId: row.faculty_id,
    facultyName: row.faculty_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    programId: row.program_id,
    programName: row.program_name,
    batchId: row.batch_id,
    batchName: row.batch_name,
    designation: row.designation,
    section: row.section,
  };
}

export function getSanitizedUserById(userId: number): AuthenticatedUser | null {
  const row = db
    .prepare(`${USER_SELECT_SQL} WHERE u.id = ? LIMIT 1`)
    .get(userId) as RawUserRow | undefined;
  return mapUserRow(row);
}

export function getSanitizedUserByUniversityId(
  universityId: string,
  role?: 'student' | 'teacher' | 'admin'
): AuthenticatedUser | null {
  const row = (
    role
      ? db
          .prepare(`${USER_SELECT_SQL} WHERE lower(u.university_id) = lower(?) AND u.role = ? LIMIT 1`)
          .get(universityId, role)
      : db
          .prepare(`${USER_SELECT_SQL} WHERE lower(u.university_id) = lower(?) LIMIT 1`)
          .get(universityId)
  ) as RawUserRow | undefined;
  return mapUserRow(row);
}

export function extractAuthToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice('Bearer '.length).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME]?.trim();
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token, source } = extractAuthToken(req);
    if (!token || !source) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    if (source === 'cookie' && isMutatingMethod(req.method) && !hasValidCookieCsrf(req)) {
      res.status(403).json({ error: 'Cross-site request blocked. Please reload and try again.' });
      return;
    }

    const tokenHash = hashOpaqueToken(token);
    if (revokedTokenHashes.has(tokenHash)) {
      res.status(401).json({ error: 'Session has been signed out. Please sign in again.' });
      return;
    }

    const payload = verifySessionToken(token);

    let resolvedRole: 'student' | 'teacher' | 'admin' | null = payload?.role ?? null;
    let resolvedUniversityId: string | null = payload?.universityId ?? null;

    // Cross-instance & restart-safe session verification via SHA-256 hash in SQLite + Firestore
    if (!resolvedUniversityId) {
      let sessionRow = db
        .prepare('SELECT role, university_id, expires_at FROM auth_sessions WHERE token_hash = ? LIMIT 1')
        .get(tokenHash) as
        | { role: 'student' | 'teacher' | 'admin'; university_id: string; expires_at: string }
        | undefined;

      if (!sessionRow) {
        await ensureCloudSynced(true);
        sessionRow = db
          .prepare('SELECT role, university_id, expires_at FROM auth_sessions WHERE token_hash = ? LIMIT 1')
          .get(tokenHash) as
          | { role: 'student' | 'teacher' | 'admin'; university_id: string; expires_at: string }
          | undefined;
      }

      if (sessionRow && sessionRow.expires_at > new Date().toISOString()) {
        resolvedRole = sessionRow.role;
        resolvedUniversityId = sessionRow.university_id;
      }
    }

    if (!resolvedUniversityId || !resolvedRole) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    let user = getSanitizedUserByUniversityId(resolvedUniversityId, resolvedRole);
    if (!user) {
      await ensureCloudSynced(true);
      user = getSanitizedUserByUniversityId(resolvedUniversityId, resolvedRole);
    }
    if (!user && payload) {
      user = getSanitizedUserById(payload.sub);
    }

    if (!user) {
      res.status(401).json({ error: 'User account not found.' });
      return;
    }

    if (user.verificationStatus !== 'Verified') {
      res.status(403).json({
        status: user.verificationStatus,
        error:
          user.verificationStatus === 'Pending'
            ? 'Pending — Account verification is required before accessing this resource.'
            : 'Invalid ID — Account verification was declined.',
      });
      return;
    }

    if (user.role === 'student') {
      const studentStatusRow = db
        .prepare('SELECT status FROM ums_students WHERE lower(student_id) = lower(?) LIMIT 1')
        .get(user.universityId) as { status: string } | undefined;
      if (studentStatusRow?.status === 'Suspended') {
        res.status(403).json({
          status: 'Invalid ID',
          error: 'Account suspended in UIMS. Contact Library Administration.',
        });
        return;
      }
    }

    req.user = user;
    req.authToken = token;
    req.authSource = source;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles: Array<'student' | 'teacher' | 'admin'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
