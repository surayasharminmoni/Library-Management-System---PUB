import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import {
  deleteSessionFromCloud,
  ensureCloudSynced,
  pullAccountFromCloudByKey,
  pushOtpToCloudById,
  pushSessionToCloud,
  pushUserToCloudByUniversityId,
} from '../cloudSync.ts';
import {
  hashOpaqueToken,
  hashPassword,
  normalizeOneTimePassword,
  signOtpSetupToken,
  signSessionToken,
  verifyOtpSetupToken,
  verifyPassword,
} from '../security.ts';
import {
  extractAuthToken,
  getSanitizedUserById,
  hasValidCookieCsrf,
  requireAuth,
  requireRoles,
  revokeSessionTokenHash,
  SESSION_COOKIE_NAME,
} from '../middleware.ts';
import type { AuthedRequest } from '../middleware.ts';

export const authRouter = Router();

const SESSION_COOKIE_MAX_AGE_SEC = 12 * 60 * 60;

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwarded = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwarded === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const encoded = encodeURIComponent(token);
  const base = `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}; HttpOnly`;
  const cookieStr = isSecureRequest(req)
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
  res.setHeader('Set-Cookie', cookieStr);
}

function clearSessionCookie(req: Request, res: Response): void {
  const base = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly`;
  const cookieStr = isSecureRequest(req)
    ? `${base}; Secure; SameSite=None; Partitioned`
    : `${base}; SameSite=Lax`;
  res.setHeader('Set-Cookie', cookieStr);
}

async function pushUserWithRetry(universityId: string): Promise<boolean> {
  const first = await pushUserToCloudByUniversityId(universityId);
  if (first) return true;
  return pushUserToCloudByUniversityId(universityId);
}

function asyncHandler<TReq extends Request = Request>(
  fn: (req: TReq, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req as TReq, res, next).catch(next);
  };
}

function toSqliteUtcNow(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

const checkUmsSchema = z.object({
  role: z.enum(['student', 'teacher']),
  universityId: z.string().trim().min(3, 'Enter a valid University ID.').max(40),
});

const verifyOtpSchema = z.object({
  role: z.enum(['student', 'teacher']),
  universityId: z.string().trim().min(3, 'Enter a valid University ID.').max(40),
  otp: z.string().trim().min(4, 'Enter the One-Time Password provided by Admin.').max(32),
});

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter (A-Z).')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter (a-z).')
  .regex(/[0-9]/, 'Password must contain at least one number (0-9).')
  .regex(/[^A-Za-z0-9\s]/, 'Password must contain at least one special character (e.g., !@#$%^&*).');

const completeOtpSetupSchema = z
  .object({
    setupToken: z.string().trim().min(10, 'Verification session expired. Verify OTP again.').max(512),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(8, 'Confirm your password.').max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Enter your University ID or Email.').max(120),
  password: z.string().min(1, 'Password is required.').max(128),
  portal: z.enum(['user', 'admin']).optional(),
  role: z.enum(['student', 'teacher', 'admin']).optional(),
});

const changeAdminPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(8, 'Confirm your new password.').max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match.',
    path: ['confirmPassword'],
  });

const createAdminSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(100),
    email: z.string().trim().email('Enter a valid email address.').max(120),
    designation: z.string().trim().min(2, 'Designation is required.').max(80).optional().default('Assistant Librarian'),
    phone: z.string().trim().max(30).optional().default(''),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(8, 'Confirm the password.').max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(120).optional(),
  designation: z.string().trim().min(2, 'Designation is required.').max(80).optional(),
  phone: z.string().trim().max(30).optional(),
});

function lookupUmsStudent(studentId: string) {
  return db
    .prepare(
      `SELECT
        s.student_id,
        s.full_name,
        s.phone,
        s.email,
        s.program_id,
        s.batch_id,
        s.section,
        s.status,
        p.name AS program_name,
        d.id AS department_id,
        d.name AS department_name,
        f.id AS faculty_id,
        f.name AS faculty_name,
        b.batch_name
      FROM ums_students s
      JOIN programs p ON p.id = s.program_id
      JOIN departments d ON d.id = p.department_id
      JOIN faculties f ON f.id = d.faculty_id
      JOIN batches b ON b.id = s.batch_id
      WHERE lower(s.student_id) = lower(?)
      LIMIT 1`
    )
    .get(studentId) as
    | {
        student_id: string;
        full_name: string;
        phone: string;
        email: string;
        program_id: number;
        batch_id: number;
        section: string;
        status: string;
        program_name: string;
        department_id: number;
        department_name: string;
        faculty_id: number;
        faculty_name: string;
        batch_name: string;
      }
    | undefined;
}

function lookupUmsTeacher(teacherId: string) {
  return db
    .prepare(
      `SELECT
        t.teacher_id,
        t.full_name,
        t.department_id,
        t.designation,
        t.email,
        t.phone,
        t.status,
        d.name AS department_name,
        f.id AS faculty_id,
        f.name AS faculty_name
      FROM ums_teachers t
      JOIN departments d ON d.id = t.department_id
      JOIN faculties f ON f.id = d.faculty_id
      WHERE lower(t.teacher_id) = lower(?)
      LIMIT 1`
    )
    .get(teacherId) as
    | {
        teacher_id: string;
        full_name: string;
        department_id: number;
        designation: string;
        email: string;
        phone: string;
        status: string;
        department_name: string;
        faculty_id: number;
        faculty_name: string;
      }
    | undefined;
}

function generateNextAdminUniversityId(): string {
  const existing = db
    .prepare("SELECT university_id FROM users WHERE role = 'admin'")
    .all() as Array<{ university_id: string }>;
  let maxNum = 0;
  for (const row of existing) {
    const m = row.university_id.match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PUB-LIB-ADM-${String(maxNum + 1).padStart(2, '0')}`;
}

// Public status endpoint
authRouter.get(
  '/bootstrap-status',
  asyncHandler(async (_req, res: Response) => {
    await ensureCloudSynced(false);

  const adminCount = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get() as {
      count: number;
    }
  ).count;

  const sampleStudents = db
    .prepare(
      `SELECT s.student_id, s.full_name, s.status, b.batch_name, d.code AS dept_code,
              CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END AS is_registered
       FROM ums_students s
       JOIN batches b ON b.id = s.batch_id
       JOIN programs p ON p.id = s.program_id
       JOIN departments d ON d.id = p.department_id
       LEFT JOIN users u ON lower(u.university_id) = lower(s.student_id)
       ORDER BY s.student_id ASC
       LIMIT 6`
    )
    .all();

  const sampleTeachers = db
    .prepare(
      `SELECT t.teacher_id, t.full_name, t.designation, t.status, d.code AS dept_code,
              CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END AS is_registered
       FROM ums_teachers t
       JOIN departments d ON d.id = t.department_id
       LEFT JOIN users u ON lower(u.university_id) = lower(t.teacher_id)
       ORDER BY t.teacher_id ASC
       LIMIT 6`
    )
    .all();

  res.json({
    adminConfigured: adminCount > 0,
    envLocked: true,
    sampleStudents,
    sampleTeachers,
  });
  })
);

// Public unauthenticated admin setup is disabled — default admin signs in and manages passwords/admins from Settings
authRouter.post('/setup-admin', (_req, res: Response) => {
  res.status(403).json({
    error: 'Direct admin setup is disabled. Sign in as an administrator and manage admin accounts from Settings.',
  });
});

// Check a Student ID or Teacher ID against UMS
authRouter.post(
  '/check-ums',
  asyncHandler(async (req, res: Response) => {
    await ensureCloudSynced(true);

  const parsed = checkUmsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      status: 'Invalid ID',
      message: parsed.error.issues[0]?.message || 'Invalid ID format.',
    });
    return;
  }

  const { role, universityId } = parsed.data;
  const alreadyRegistered = db
    .prepare('SELECT id, verification_status FROM users WHERE lower(university_id) = lower(?) LIMIT 1')
    .get(universityId) as { id: number; verification_status: string } | undefined;

  if (role === 'student') {
    const student = lookupUmsStudent(universityId);
    if (!student) {
      res.status(200).json({
        status: 'Invalid ID',
        message: 'Invalid ID — No student matching this ID was found in UIMS.',
      });
      return;
    }

    const status = student.status === 'Active' ? 'Verified' : 'Pending';
    res.status(200).json({
      status,
      alreadyRegistered: Boolean(alreadyRegistered),
      existingVerificationStatus: alreadyRegistered?.verification_status ?? null,
      message: alreadyRegistered
        ? `This Student ID is already registered (Account status: ${alreadyRegistered.verification_status}).`
        : status === 'Verified'
        ? 'Verified — Active UIMS student record matched. Ready for instant verified activation.'
        : `Pending — UIMS student status is "${student.status}". Account will require Admin approval before sign-in.`,
      profile: {
        universityId: student.student_id,
        fullName: student.full_name,
        email: student.email,
        facultyName: student.faculty_name,
        departmentName: student.department_name,
        programName: student.program_name,
        batchName: student.batch_name,
        section: student.section,
        umsStatus: student.status,
      },
    });
    return;
  }

  const teacher = lookupUmsTeacher(universityId);
  if (!teacher) {
    res.status(200).json({
      status: 'Invalid ID',
      message: 'Invalid ID — No teacher matching this ID was found in UIMS.',
    });
    return;
  }

  const status = teacher.status === 'Active' ? 'Verified' : 'Pending';
  res.status(200).json({
    status,
    alreadyRegistered: Boolean(alreadyRegistered),
    existingVerificationStatus: alreadyRegistered?.verification_status ?? null,
    message: alreadyRegistered
      ? `This Teacher ID is already registered (Account status: ${alreadyRegistered.verification_status}).`
      : status === 'Verified'
      ? 'Verified — Active UIMS teacher record matched. Ready for instant verified activation.'
      : `Pending — UIMS teacher status is "${teacher.status}". Account will require Admin approval before sign-in.`,
    profile: {
      universityId: teacher.teacher_id,
      fullName: teacher.full_name,
      email: teacher.email,
      facultyName: teacher.faculty_name,
      departmentName: teacher.department_name,
      designation: teacher.designation,
      umsStatus: teacher.status,
    },
  });
  })
);

// Step 1 of user onboarding/reset: Verify Admin-issued One-Time Password (OTP)
authRouter.post(
  '/verify-otp',
  asyncHandler(async (req, res: Response) => {
    // Always pull latest cloud state so OTP issued on another device is immediately available
    await ensureCloudSynced(true);

  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      status: 'Invalid ID',
      error: parsed.error.issues[0]?.message || 'Enter your ID and One-Time Password.',
    });
    return;
  }

  const { role, universityId, otp } = parsed.data;

  let canonicalId = '';
  let profile: {
    universityId: string;
    fullName: string;
    email: string;
    facultyName: string;
    departmentName: string;
    programName?: string;
    batchName?: string;
    section?: string;
    designation?: string;
    umsStatus: string;
  };

  if (role === 'student') {
    const student = lookupUmsStudent(universityId);
    if (!student) {
      res.status(404).json({
        status: 'Invalid ID',
        error: 'Invalid ID — No student matching this ID was found in UIMS.',
      });
      return;
    }
    if (student.status === 'Suspended') {
      res.status(403).json({
        status: 'Invalid ID',
        error: 'This Student ID is currently Suspended in UIMS. Contact Library Administration.',
      });
      return;
    }
    canonicalId = student.student_id;
    profile = {
      universityId: student.student_id,
      fullName: student.full_name,
      email: student.email,
      facultyName: student.faculty_name,
      departmentName: student.department_name,
      programName: student.program_name,
      batchName: student.batch_name,
      section: student.section,
      umsStatus: student.status,
    };
  } else {
    const teacher = lookupUmsTeacher(universityId);
    if (!teacher) {
      res.status(404).json({
        status: 'Invalid ID',
        error: 'Invalid ID — No teacher matching this ID was found in UIMS.',
      });
      return;
    }
    canonicalId = teacher.teacher_id;
    profile = {
      universityId: teacher.teacher_id,
      fullName: teacher.full_name,
      email: teacher.email,
      facultyName: teacher.faculty_name,
      departmentName: teacher.department_name,
      designation: teacher.designation,
      umsStatus: teacher.status,
    };
  }

  const otpRow = db
    .prepare(
      `SELECT id, cloud_id, otp_hash, attempts, max_attempts, expires_at
       FROM one_time_passwords
       WHERE role = ? AND lower(university_id) = lower(?) AND used_at IS NULL
       ORDER BY created_at DESC, id DESC
       LIMIT 1`
    )
    .get(role, canonicalId) as
    | {
        id: number;
        cloud_id: string;
        otp_hash: string;
        attempts: number;
        max_attempts: number;
        expires_at: string;
      }
    | undefined;

  if (!otpRow) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'No active One-Time Password found. Request one from Admin.',
    });
    return;
  }

  if (otpRow.expires_at <= toSqliteUtcNow()) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'One-Time Password has expired. Request a new one from Admin.',
    });
    return;
  }

  if (otpRow.attempts >= otpRow.max_attempts) {
    res.status(429).json({
      status: 'Invalid ID',
      error: 'Too many invalid attempts. Request a new One-Time Password from Admin.',
    });
    return;
  }

  const normalizedOtp = normalizeOneTimePassword(otp);
  if (!verifyPassword(normalizedOtp, otpRow.otp_hash)) {
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE one_time_passwords SET attempts = attempts + 1, updated_at = ? WHERE id = ?').run(
      nowIso,
      otpRow.id
    );
    await pushOtpToCloudById(otpRow.id);
    const remaining = Math.max(0, otpRow.max_attempts - (otpRow.attempts + 1));
    res.status(401).json({
      status: 'Invalid ID',
      error:
        remaining > 0
          ? `Invalid One-Time Password (${remaining} attempt${remaining === 1 ? '' : 's'} remaining).`
          : 'Too many invalid attempts. Request a new One-Time Password from Admin.',
    });
    return;
  }

  const signedSetup = signOtpSetupToken(otpRow.id, role, canonicalId, otpRow.cloud_id || undefined);
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE one_time_passwords
     SET setup_token_hash = ?, setup_token_expires_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(signedSetup.tokenHash, signedSetup.expiresAtIso, nowIso, otpRow.id);
  await pushOtpToCloudById(otpRow.id);

  res.status(200).json({
    status: 'Verified',
    message: 'Verified — One-Time Password confirmed. Set your new password below.',
    setupToken: signedSetup.token,
    profile,
  });
  })
);

// Step 2 of user onboarding/reset: Consume OTP atomically & set new password + confirm password
authRouter.post(
  '/complete-otp-setup',
  asyncHandler(async (req, res: Response) => {
    await ensureCloudSynced(true);

  const parsed = completeOtpSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      status: 'Invalid ID',
      error: parsed.error.issues[0]?.message || 'Invalid password details.',
    });
    return;
  }

  const { setupToken, password } = parsed.data;
  const setupTokenHash = hashOpaqueToken(setupToken);
  const tokenPayload = verifyOtpSetupToken(setupToken);

  // Resolve OTP row via signed HMAC payload OR cross-instance synced setup_token_hash
  let targetOtp:
    | { id: number; role: 'student' | 'teacher'; university_id: string }
    | undefined;

  if (tokenPayload) {
    targetOtp = db
      .prepare(
        `SELECT id, role, university_id
         FROM one_time_passwords
         WHERE (id = ? OR (cloud_id <> '' AND cloud_id = ?))
           AND role = ?
           AND lower(university_id) = lower(?)
           AND used_at IS NULL
           AND attempts < max_attempts
           AND expires_at > datetime('now')
         LIMIT 1`
      )
      .get(
        tokenPayload.otpId,
        tokenPayload.otpCloudId || '',
        tokenPayload.role,
        tokenPayload.universityId
      ) as { id: number; role: 'student' | 'teacher'; university_id: string } | undefined;
  }

  if (!targetOtp) {
    targetOtp = db
      .prepare(
        `SELECT id, role, university_id
         FROM one_time_passwords
         WHERE setup_token_hash = ?
           AND setup_token_expires_at > ?
           AND used_at IS NULL
           AND attempts < max_attempts
           AND expires_at > datetime('now')
         LIMIT 1`
      )
      .get(setupTokenHash, new Date().toISOString()) as
      | { id: number; role: 'student' | 'teacher'; university_id: string }
      | undefined;
  }

  if (!targetOtp) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'OTP verification session expired or already used. Please verify your One-Time Password again.',
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const consumeResult = db
    .prepare(
      `UPDATE one_time_passwords
       SET used_at = datetime('now'), setup_token_hash = NULL, setup_token_expires_at = NULL, updated_at = ?
       WHERE id = ?
         AND used_at IS NULL
         AND attempts < max_attempts
         AND expires_at > datetime('now')`
    )
    .run(nowIso, targetOtp.id);

  if (consumeResult.changes !== 1) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'One-Time Password has already been used or expired. Request a new one from Admin.',
    });
    return;
  }

  await pushOtpToCloudById(targetOtp.id);

  const passwordHash = hashPassword(password);
  const existingUser = db
    .prepare('SELECT id, role, university_id FROM users WHERE lower(university_id) = lower(?) LIMIT 1')
    .get(targetOtp.university_id) as { id: number; role: string; university_id: string } | undefined;

  const studentRecord =
    targetOtp.role === 'student' ? lookupUmsStudent(targetOtp.university_id) : undefined;
  const teacherRecord =
    targetOtp.role === 'teacher' ? lookupUmsTeacher(targetOtp.university_id) : undefined;

  if (targetOtp.role === 'student' && !studentRecord) {
    res.status(404).json({
      status: 'Invalid ID',
      error: 'Invalid ID — Student record no longer exists in UIMS.',
    });
    return;
  }
  if (targetOtp.role === 'teacher' && !teacherRecord) {
    res.status(404).json({
      status: 'Invalid ID',
      error: 'Invalid ID — Teacher record no longer exists in UIMS.',
    });
    return;
  }

  const liveUmsStatus =
    targetOtp.role === 'student' ? studentRecord!.status : teacherRecord!.status;
  const nextVerificationStatus: 'Verified' | 'Pending' =
    liveUmsStatus === 'Active' ? 'Verified' : 'Pending';

  if (existingUser) {
    if (existingUser.role !== targetOtp.role) {
      res.status(403).json({
        status: 'Invalid ID',
        error: 'Account role mismatch. Contact Library Administration.',
      });
      return;
    }

    db.prepare(
      `UPDATE users
       SET password_hash = ?,
           verification_status = ?,
           ums_matched = 1,
           verified_at = CASE WHEN ? = 'Verified' THEN datetime('now') ELSE NULL END,
           updated_at = ?
       WHERE id = ?`
    ).run(passwordHash, nextVerificationStatus, nextVerificationStatus, nowIso, existingUser.id);

    await pushUserWithRetry(existingUser.university_id);

    res.status(200).json({
      status: nextVerificationStatus,
      message:
        nextVerificationStatus === 'Verified'
          ? 'Verified — New password set and synced across all devices. You can now sign in.'
          : `Pending — Password saved, but your UIMS status is "${liveUmsStatus}". Admin approval is required before sign-in.`,
    });
    return;
  }

  if (targetOtp.role === 'student' && studentRecord) {
    const student = studentRecord;
    try {
      db.prepare(
        `INSERT INTO users (
          role, university_id, full_name, email, phone, password_hash,
          verification_status, ums_matched, faculty_id, department_id,
          program_id, batch_id, section, verified_at, updated_at
        ) VALUES ('student', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, CASE WHEN ? = 'Verified' THEN datetime('now') ELSE NULL END, ?)`
      ).run(
        student.student_id,
        student.full_name,
        student.email.toLowerCase(),
        student.phone,
        passwordHash,
        nextVerificationStatus,
        student.faculty_id,
        student.department_id,
        student.program_id,
        student.batch_id,
        student.section,
        nextVerificationStatus,
        nowIso
      );

      await pushUserWithRetry(student.student_id);

      res.status(201).json({
        status: nextVerificationStatus,
        message:
          nextVerificationStatus === 'Verified'
            ? `Verified — Account activated for ${student.full_name}. You can now sign in from any device.`
            : `Pending — Password saved for ${student.full_name}, but UIMS status is "${student.status}". Admin approval is required before sign-in.`,
      });
      return;
    } catch (err) {
      console.error('[auth/complete-otp-setup/student]', err);
      res.status(409).json({ error: 'Unable to activate account. Email or ID may already be in use.' });
      return;
    }
  }

  const teacher = teacherRecord!;
  try {
    db.prepare(
      `INSERT INTO users (
        role, university_id, full_name, email, phone, password_hash,
        verification_status, ums_matched, faculty_id, department_id,
        designation, verified_at, updated_at
      ) VALUES ('teacher', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, CASE WHEN ? = 'Verified' THEN datetime('now') ELSE NULL END, ?)`
    ).run(
      teacher.teacher_id,
      teacher.full_name,
      teacher.email.toLowerCase(),
      teacher.phone,
      passwordHash,
      nextVerificationStatus,
      teacher.faculty_id,
      teacher.department_id,
      teacher.designation,
      nextVerificationStatus,
      nowIso
    );

    await pushUserWithRetry(teacher.teacher_id);

    res.status(201).json({
      status: nextVerificationStatus,
      message:
        nextVerificationStatus === 'Verified'
          ? `Verified — Account activated for ${teacher.full_name}. You can now sign in from any device.`
          : `Pending — Password saved for ${teacher.full_name}, but UIMS status is "${teacher.status}". Admin approval is required before sign-in.`,
    });
  } catch (err) {
    console.error('[auth/complete-otp-setup/teacher]', err);
    res.status(409).json({ error: 'Unable to activate account. Email or ID may already be in use.' });
  }
  })
);

// Direct self-registration without an Admin OTP is disabled
authRouter.post('/register', (_req, res: Response) => {
  res.status(403).json({
    status: 'Pending',
    error: 'Admin One-Time Password is required. Verify your Admin OTP to set a new password.',
  });
});

// Unified Verified Login for Student, Teacher, and Admin (syncs fresh from Firestore for cross-device real-time logins)
authRouter.post(
  '/login',
  asyncHandler(async (req, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Enter your ID/email and password.',
      });
      return;
    }

    const { identifier, password, portal, role } = parsed.data;
    const cleanIdentifier = identifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();

    // If identifier matches an existing local row by email, also pull its exact cloud doc key (university_id) directly
    const localPreLookup = db
      .prepare(
        `SELECT university_id FROM users WHERE lower(email) = lower(?) OR lower(university_id) = lower(?) LIMIT 1`
      )
      .get(cleanIdentifier, cleanIdentifier) as { university_id: string } | undefined;

    // Direct single-doc fetch + fresh collection sync so passwords set on another device work immediately
    const syncTasks: Promise<unknown>[] = [
      pullAccountFromCloudByKey(cleanIdentifier),
      ensureCloudSynced(true),
    ];
    if (localPreLookup?.university_id && localPreLookup.university_id.toLowerCase() !== cleanIdentifier.toLowerCase()) {
      syncTasks.push(pullAccountFromCloudByKey(localPreLookup.university_id));
    }
    await Promise.all(syncTasks);

    type LoginUserRow = {
      id: number;
      role: 'student' | 'teacher' | 'admin';
      university_id: string;
      password_hash: string;
      verification_status: 'Verified' | 'Pending' | 'Rejected';
    };

    const queryUserRow = (): LoginUserRow | undefined =>
      (portal === 'admin'
        ? db
            .prepare(
              `SELECT id, role, university_id, password_hash, verification_status
               FROM users
               WHERE role = 'admin' AND (lower(email) = lower(?) OR lower(university_id) = lower(?))
               LIMIT 1`
            )
            .get(cleanIdentifier, cleanIdentifier)
        : db
            .prepare(
              `SELECT id, role, university_id, password_hash, verification_status
               FROM users
               WHERE lower(university_id) = lower(?) OR lower(email) = lower(?)
               LIMIT 1`
            )
            .get(cleanIdentifier, cleanIdentifier)) as LoginUserRow | undefined;

    let userRow = queryUserRow();
    let passwordMatches = Boolean(userRow && verifyPassword(password, userRow.password_hash));

    // If missing or password mismatch, retry once with a fresh direct Firestore server fetch
    if (!passwordMatches) {
      if (userRow?.university_id) {
        await pullAccountFromCloudByKey(userRow.university_id);
      }
      await pullAccountFromCloudByKey(cleanIdentifier);
      await ensureCloudSynced(true);
      userRow = queryUserRow();
      passwordMatches = Boolean(userRow && verifyPassword(password, userRow.password_hash));
    }

    if (!userRow || !passwordMatches) {
      res.status(401).json({
        status: 'Invalid ID',
        error:
          portal === 'admin'
            ? 'Invalid admin email or password.'
            : 'Invalid credentials. Check your ID and password.',
      });
      return;
    }

    // Password is verified — provide accurate guidance if user used the wrong portal or role tab
    if (portal === 'user' && userRow.role === 'admin') {
      res.status(403).json({
        status: 'Invalid ID',
        error: 'Administrator accounts must sign in through the Admin Portal (/admin).',
      });
      return;
    }

    if (portal === 'admin' && userRow.role !== 'admin') {
      res.status(403).json({
        status: 'Invalid ID',
        error: 'Invalid admin email or password.',
      });
      return;
    }

    if (role && userRow.role !== role) {
      const expectedLabel =
        userRow.role === 'teacher' ? 'Teacher' : userRow.role === 'student' ? 'Student' : 'Admin';
      res.status(403).json({
        status: 'Invalid ID',
        error: `This ID belongs to a ${expectedLabel} account. Select "${expectedLabel}" and try again.`,
      });
      return;
    }

    if (userRow.role === 'student') {
      const liveStudent = lookupUmsStudent(userRow.university_id);
      if (liveStudent && liveStudent.status === 'Suspended') {
        res.status(403).json({
          status: 'Invalid ID',
          error: 'Account suspended in UIMS. Please contact the Library Administration.',
        });
        return;
      }
    }

    if (userRow.verification_status === 'Pending') {
      res.status(403).json({
        status: 'Pending',
        error: 'Pending — Your account is awaiting UIMS / Admin verification. Login is only allowed after verification.',
      });
      return;
    }

    if (userRow.verification_status === 'Rejected') {
      res.status(403).json({
        status: 'Invalid ID',
        error: 'Invalid ID — Your account verification was rejected. Please contact the Library Administration.',
      });
      return;
    }

    const user = getSanitizedUserById(userRow.id);
    if (!user) {
      res.status(500).json({ error: 'Unable to load user account.' });
      return;
    }

    const signed = signSessionToken(user.id, user.role, user.universityId);
    await pushSessionToCloud({
      tokenHash: signed.tokenHash,
      role: user.role,
      universityId: user.universityId,
      expiresAt: signed.expiresAtIso,
    });

    setSessionCookie(req, res, signed.token);

    res.json({
      status: 'Verified',
      message: `Verified — Welcome back, ${user.fullName}.`,
      token: signed.token,
      user,
    });
  })
);

// Sign out — revokes server session and clears HttpOnly cookie
authRouter.post(
  '/logout',
  asyncHandler(async (req, res: Response) => {
    const { token, source } = extractAuthToken(req);
    if (source === 'cookie' && !hasValidCookieCsrf(req)) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    if (token) {
      const tokenHash = hashOpaqueToken(token);
      revokeSessionTokenHash(tokenHash);
      await deleteSessionFromCloud(tokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true, message: 'Signed out successfully.' });
  })
);

// Authenticated Admin: Change own password (enforces strong password + real-time Firestore sync)
authRouter.post(
  '/admin/change-password',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);

    const parsed = changeAdminPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid password update input.',
      });
      return;
    }

    const adminUser = req.user!;
    const row = db
      .prepare("SELECT id, university_id, password_hash FROM users WHERE role = 'admin' AND lower(university_id) = lower(?) LIMIT 1")
      .get(adminUser.universityId) as
      | { id: number; university_id: string; password_hash: string }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Administrator account not found.' });
      return;
    }

    if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = hashPassword(parsed.data.newPassword);
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash,
      nowIso,
      row.id
    );

    await pushUserWithRetry(row.university_id);

    res.json({
      message: 'Admin password updated and synced across all devices.',
    });
  })
);

// Authenticated User (Student / Teacher / Admin): Change own password with strong rules + Firestore sync
authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);

    const parsed = changeAdminPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid password update input.',
      });
      return;
    }

    const currentUser = req.user!;
    const row = db
      .prepare('SELECT id, university_id, password_hash FROM users WHERE id = ? LIMIT 1')
      .get(currentUser.id) as
      | { id: number; university_id: string; password_hash: string }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = hashPassword(parsed.data.newPassword);
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash,
      nowIso,
      row.id
    );

    await pushUserWithRetry(row.university_id);

    res.json({
      message: 'Password updated and synced across all devices.',
    });
  })
);

// Authenticated Admin: List all Administrator accounts
authRouter.get(
  '/admins',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (_req, res: Response) => {
    await ensureCloudSynced(true);

    const admins = db
      .prepare(
        `SELECT id, university_id, full_name, email, phone, designation, created_at, updated_at
         FROM users
         WHERE role = 'admin'
         ORDER BY created_at ASC, id ASC`
      )
      .all() as Array<{
      id: number;
      university_id: string;
      full_name: string;
      email: string;
      phone: string;
      designation: string | null;
      created_at: string;
      updated_at: string;
    }>;

    res.json({
      admins: admins.map((a) => ({
        id: a.id,
        universityId: a.university_id,
        fullName: a.full_name,
        email: a.email,
        phone: a.phone,
        designation: a.designation || 'Library Administrator',
        createdAt: a.created_at,
      })),
    });
  })
);

// Authenticated Admin: Add another Administrator account (strong password + real-time Firestore sync)
authRouter.post(
  '/admins',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);

    const parsed = createAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid administrator details.',
      });
      return;
    }

    const { fullName, email, designation, phone, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const duplicate = db
      .prepare('SELECT id FROM users WHERE lower(email) = lower(?) LIMIT 1')
      .get(normalizedEmail) as { id: number } | undefined;

    if (duplicate) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    const universityId = generateNextAdminUniversityId();
    const passwordHash = hashPassword(password);
    const nowIso = new Date().toISOString();

    try {
      const result = db
        .prepare(
          `INSERT INTO users (
            role, university_id, full_name, email, phone, password_hash,
            verification_status, ums_matched, designation, verified_at, updated_at
          ) VALUES ('admin', ?, ?, ?, ?, ?, 'Verified', 1, ?, datetime('now'), ?)`
        )
        .run(
          universityId,
          fullName,
          normalizedEmail,
          phone || '',
          passwordHash,
          designation || 'Assistant Librarian',
          nowIso
        );

      await pushUserWithRetry(universityId);

      const created = getSanitizedUserById(Number(result.lastInsertRowid));
      res.status(201).json({
        message: `Administrator account created for ${fullName} (${normalizedEmail}).`,
        admin: created
          ? {
              id: created.id,
              universityId: created.universityId,
              fullName: created.fullName,
              email: created.email,
              phone: created.phone,
              designation: created.designation || 'Assistant Librarian',
            }
          : null,
      });
    } catch (err) {
      console.error('[auth/admins/create]', err);
      res.status(409).json({ error: 'Unable to create administrator account. Email may already exist.' });
    }
  })
);

// Update authenticated user's profile (keeps TopBar, Profile, Settings & Firestore 100% synced)
authRouter.patch(
  '/profile',
  requireAuth,
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid profile details.',
      });
      return;
    }

    const currentUser = req.user!;
    const { fullName, email, designation, phone } = parsed.data;
    const nextEmail =
      currentUser.role === 'admin' && email ? email.trim().toLowerCase() : currentUser.email.toLowerCase();

    if (nextEmail !== currentUser.email.toLowerCase()) {
      const conflict = db
        .prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id <> ? LIMIT 1')
        .get(nextEmail, currentUser.id) as { id: number } | undefined;
      if (conflict) {
        res.status(409).json({ error: 'Another account already uses this email address.' });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE users
       SET full_name = ?,
           email = ?,
           phone = ?,
           designation = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      fullName.trim(),
      nextEmail,
      phone !== undefined ? phone.trim() : currentUser.phone,
      designation !== undefined ? designation.trim() : currentUser.designation,
      nowIso,
      currentUser.id
    );

    await pushUserWithRetry(currentUser.universityId);
    const updatedUser = getSanitizedUserById(currentUser.id);
    res.json({
      message: 'Profile updated and synced across all devices.',
      user: updatedUser,
    });
  })
);

// Return active verified session profile
authRouter.get('/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user });
});
