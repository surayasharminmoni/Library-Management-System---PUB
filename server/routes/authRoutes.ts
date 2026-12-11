import { Router } from 'express';
import type { Response } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import {
  hashPassword,
  normalizeOneTimePassword,
  signOtpSetupToken,
  signSessionToken,
  verifyOtpSetupToken,
  verifyPassword,
} from '../security.ts';
import { getSanitizedUserById, requireAuth } from '../middleware.ts';
import type { AuthedRequest } from '../middleware.ts';

export const authRouter = Router();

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

const setupAdminSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(100),
    email: z.string().trim().email('Enter a valid email address.').max(120),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(8, 'Confirm your password.').max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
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

// Public status endpoint for first-run admin claim + non-sensitive sample UMS IDs for easy localhost testing
authRouter.get('/bootstrap-status', (_req, res: Response) => {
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
    envLocked: Boolean(process.env.ADMIN_INITIAL_PASSWORD?.trim()),
    sampleStudents,
    sampleTeachers,
  });
});

// One-time secure first-run Admin setup (locks permanently once claimed or when ADMIN_INITIAL_PASSWORD env is set)
authRouter.post('/setup-admin', (req, res: Response) => {
  if (process.env.ADMIN_INITIAL_PASSWORD?.trim()) {
    res.status(403).json({
      error: 'Administrator password is managed via server environment configuration.',
    });
    return;
  }

  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin setup input.' });
    return;
  }

  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get() as { id: number } | undefined;

  if (existingAdmin) {
    res.status(409).json({
      error: 'Administrator account has already been configured. Please sign in.',
    });
    return;
  }

  const { fullName, email, password } = parsed.data;
  const passwordHash = hashPassword(password);

  try {
    const result = db
      .prepare(
        `INSERT INTO users (
          role, university_id, full_name, email, phone, password_hash,
          verification_status, ums_matched, designation, verified_at
        ) VALUES ('admin', 'PUB-LIB-ADM-01', ?, ?, '+880 1713-377076', ?, 'Verified', 1, 'Chief Librarian', datetime('now'))`
      )
      .run(fullName, email.toLowerCase(), passwordHash);

    const userId = Number(result.lastInsertRowid);
    const user = getSanitizedUserById(userId);
    if (!user) {
      res.status(500).json({ error: 'Unable to load newly created admin profile.' });
      return;
    }

    const token = signSessionToken(user.id, user.role, user.universityId);
    res.status(201).json({
      status: 'Verified',
      message: 'Verified — Administrator account initialized and signed in.',
      token,
      user,
    });
  } catch (err) {
    console.error('[auth/setup-admin]', err);
    res.status(409).json({ error: 'An account with that email address already exists.' });
  }
});

// Check a Student ID or Teacher ID against UMS before registering
authRouter.post('/check-ums', (req, res: Response) => {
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
        message: 'Invalid ID — No student matching this ID was found in UMS.',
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
        ? 'Verified — Active UMS student record matched. Ready for instant verified registration.'
        : `Pending — UMS student status is "${student.status}". Registration will require Admin approval before login.`,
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
      message: 'Invalid ID — No teacher matching this ID was found in UMS.',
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
      ? 'Verified — Active UMS teacher record matched. Ready for instant verified registration.'
      : `Pending — UMS teacher status is "${teacher.status}". Registration will require Admin approval before login.`,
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
});

// Step 1 of user onboarding/reset: Verify Admin-issued One-Time Password (OTP)
authRouter.post('/verify-otp', (req, res: Response) => {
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
        error: 'Invalid ID — No student matching this ID was found in UMS.',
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
        error: 'Invalid ID — No teacher matching this ID was found in UMS.',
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
      `SELECT id, otp_hash, attempts, max_attempts, expires_at
       FROM one_time_passwords
       WHERE role = ? AND lower(university_id) = lower(?) AND used_at IS NULL
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(role, canonicalId) as
    | {
        id: number;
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
    db.prepare('UPDATE one_time_passwords SET attempts = attempts + 1 WHERE id = ?').run(otpRow.id);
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

  const setupToken = signOtpSetupToken(otpRow.id, role, canonicalId);
  res.status(200).json({
    status: 'Verified',
    message: 'Verified — One-Time Password confirmed. Set your new password below.',
    setupToken,
    profile,
  });
});

// Step 2 of user onboarding/reset: Consume OTP atomically & set new password + confirm password
authRouter.post('/complete-otp-setup', (req, res: Response) => {
  const parsed = completeOtpSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      status: 'Invalid ID',
      error: parsed.error.issues[0]?.message || 'Invalid password details.',
    });
    return;
  }

  const { setupToken, password } = parsed.data;
  const tokenPayload = verifyOtpSetupToken(setupToken);
  if (!tokenPayload) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'OTP verification session expired. Please verify your One-Time Password again.',
    });
    return;
  }

  const consumeResult = db
    .prepare(
      `UPDATE one_time_passwords
       SET used_at = datetime('now')
       WHERE id = ?
         AND role = ?
         AND lower(university_id) = lower(?)
         AND used_at IS NULL
         AND attempts < max_attempts
         AND expires_at > datetime('now')`
    )
    .run(tokenPayload.otpId, tokenPayload.role, tokenPayload.universityId);

  if (consumeResult.changes !== 1) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'One-Time Password has already been used or expired. Request a new one from Admin.',
    });
    return;
  }

  const passwordHash = hashPassword(password);
  const existingUser = db
    .prepare('SELECT id, role FROM users WHERE lower(university_id) = lower(?) LIMIT 1')
    .get(tokenPayload.universityId) as { id: number; role: string } | undefined;

  if (existingUser) {
    if (existingUser.role !== tokenPayload.role) {
      res.status(403).json({
        status: 'Invalid ID',
        error: 'Account role mismatch. Contact Library Administration.',
      });
      return;
    }

    db.prepare(
      `UPDATE users
       SET password_hash = ?, verification_status = 'Verified', ums_matched = 1, verified_at = datetime('now')
       WHERE id = ?`
    ).run(passwordHash, existingUser.id);

    res.status(200).json({
      status: 'Verified',
      message: 'Verified — New password set successfully. You can now sign in.',
    });
    return;
  }

  if (tokenPayload.role === 'student') {
    const student = lookupUmsStudent(tokenPayload.universityId);
    if (!student) {
      res.status(404).json({
        status: 'Invalid ID',
        error: 'Invalid ID — Student record no longer exists in UMS.',
      });
      return;
    }

    try {
      db.prepare(
        `INSERT INTO users (
          role, university_id, full_name, email, phone, password_hash,
          verification_status, ums_matched, faculty_id, department_id,
          program_id, batch_id, section, verified_at
        ) VALUES ('student', ?, ?, ?, ?, ?, 'Verified', 1, ?, ?, ?, ?, ?, datetime('now'))`
      ).run(
        student.student_id,
        student.full_name,
        student.email.toLowerCase(),
        student.phone,
        passwordHash,
        student.faculty_id,
        student.department_id,
        student.program_id,
        student.batch_id,
        student.section
      );

      res.status(201).json({
        status: 'Verified',
        message: `Verified — Account activated for ${student.full_name}. You can now sign in with your new password.`,
      });
      return;
    } catch (err) {
      console.error('[auth/complete-otp-setup/student]', err);
      res.status(409).json({ error: 'Unable to activate account. Email or ID may already be in use.' });
      return;
    }
  }

  const teacher = lookupUmsTeacher(tokenPayload.universityId);
  if (!teacher) {
    res.status(404).json({
      status: 'Invalid ID',
      error: 'Invalid ID — Teacher record no longer exists in UMS.',
    });
    return;
  }

  try {
    db.prepare(
      `INSERT INTO users (
        role, university_id, full_name, email, phone, password_hash,
        verification_status, ums_matched, faculty_id, department_id,
        designation, verified_at
      ) VALUES ('teacher', ?, ?, ?, ?, ?, 'Verified', 1, ?, ?, ?, datetime('now'))`
    ).run(
      teacher.teacher_id,
      teacher.full_name,
      teacher.email.toLowerCase(),
      teacher.phone,
      passwordHash,
      teacher.faculty_id,
      teacher.department_id,
      teacher.designation
    );

    res.status(201).json({
      status: 'Verified',
      message: `Verified — Account activated for ${teacher.full_name}. You can now sign in with your new password.`,
    });
  } catch (err) {
    console.error('[auth/complete-otp-setup/teacher]', err);
    res.status(409).json({ error: 'Unable to activate account. Email or ID may already be in use.' });
  }
});

// Direct self-registration without an Admin OTP is disabled
authRouter.post('/register', (_req, res: Response) => {
  res.status(403).json({
    status: 'Pending',
    error: 'Admin One-Time Password is required. Verify your Admin OTP to set a new password.',
  });
});

// Unified Verified Login for Student, Teacher, and Admin
authRouter.post('/login', (req, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Enter your ID/email and password.',
    });
    return;
  }

  const { identifier, password, portal, role } = parsed.data;
  const userRow = (
    portal === 'admin'
      ? db
          .prepare(
            `SELECT id, role, university_id, password_hash, verification_status
             FROM users
             WHERE role = 'admin' AND lower(email) = lower(?)
             LIMIT 1`
          )
          .get(identifier)
      : db
          .prepare(
            `SELECT id, role, university_id, password_hash, verification_status
             FROM users
             WHERE lower(university_id) = lower(?) OR lower(email) = lower(?)
             LIMIT 1`
          )
          .get(identifier, identifier)
  ) as
    | {
        id: number;
        role: 'student' | 'teacher' | 'admin';
        university_id: string;
        password_hash: string;
        verification_status: 'Verified' | 'Pending' | 'Rejected';
      }
    | undefined;

  if (
    !userRow ||
    (portal === 'user' && userRow.role === 'admin') ||
    (portal === 'admin' && userRow.role !== 'admin') ||
    (role && userRow.role !== role) ||
    !verifyPassword(password, userRow.password_hash)
  ) {
    res.status(401).json({
      status: 'Invalid ID',
      error:
        portal === 'admin'
          ? 'Invalid admin email or password.'
          : 'Invalid credentials. Check your ID and password.',
    });
    return;
  }

  if (userRow.verification_status === 'Pending') {
    res.status(403).json({
      status: 'Pending',
      error: 'Pending — Your account is awaiting UMS / Admin verification. Login is only allowed after verification.',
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

  const token = signSessionToken(user.id, user.role, user.universityId);
  res.json({
    status: 'Verified',
    message: `Verified — Welcome back, ${user.fullName}.`,
    token,
    user,
  });
});

// Return active verified session profile
authRouter.get('/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user });
});
