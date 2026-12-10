import { Router } from 'express';
import type { Response } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { hashPassword, signSessionToken, verifyPassword } from '../security.ts';
import { getSanitizedUserById, requireAuth } from '../middleware.ts';
import type { AuthedRequest } from '../middleware.ts';

export const authRouter = Router();

const checkUmsSchema = z.object({
  role: z.enum(['student', 'teacher']),
  universityId: z.string().trim().min(3, 'Enter a valid University ID.').max(40),
});

const registerSchema = z
  .object({
    role: z.enum(['student', 'teacher']),
    universityId: z.string().trim().min(3, 'University ID is required.').max(40),
    password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
    confirmPassword: z.string().min(6).max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Enter your University ID or Email.').max(120),
  password: z.string().min(1, 'Password is required.').max(128),
});

const setupAdminSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(100),
    email: z.string().trim().email('Enter a valid email address.').max(120),
    password: z.string().min(8, 'Admin password must be at least 8 characters.').max(128),
    confirmPassword: z.string().min(8).max(128),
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

// Student & Teacher registration with UMS verification + scrypt password hashing
authRouter.post('/register', (req, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid registration details.',
    });
    return;
  }

  const { role, universityId, password } = parsed.data;

  const existingUser = db
    .prepare('SELECT id, verification_status FROM users WHERE lower(university_id) = lower(?) LIMIT 1')
    .get(universityId) as { id: number; verification_status: string } | undefined;

  if (existingUser) {
    res.status(409).json({
      status: existingUser.verification_status,
      error: `Account already registered for ID "${universityId}" (Status: ${existingUser.verification_status}).`,
    });
    return;
  }

  const passwordHash = hashPassword(password);

  if (role === 'student') {
    const student = lookupUmsStudent(universityId);
    if (!student) {
      res.status(400).json({
        status: 'Invalid ID',
        error: 'Invalid ID — Student ID does not exist in UMS records.',
      });
      return;
    }

    const verificationStatus: 'Verified' | 'Pending' =
      student.status === 'Active' ? 'Verified' : 'Pending';

    try {
      db.prepare(
        `INSERT INTO users (
          role, university_id, full_name, email, phone, password_hash,
          verification_status, ums_matched, faculty_id, department_id,
          program_id, batch_id, section, verified_at
        ) VALUES ('student', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`
      ).run(
        student.student_id,
        student.full_name,
        student.email.toLowerCase(),
        student.phone,
        passwordHash,
        verificationStatus,
        student.faculty_id,
        student.department_id,
        student.program_id,
        student.batch_id,
        student.section,
        verificationStatus === 'Verified' ? new Date().toISOString() : null
      );

      res.status(201).json({
        status: verificationStatus,
        message:
          verificationStatus === 'Verified'
            ? `Verified — Student account for ${student.full_name} (${student.student_id}) is verified through UMS. You can now sign in.`
            : `Pending — Student ID ${student.student_id} matched UMS (${student.status}), so your account is pending Library Admin approval before login is enabled.`,
      });
      return;
    } catch (err) {
      console.error('[auth/register/student]', err);
      res.status(409).json({ error: 'Unable to complete registration. Email or ID may already be in use.' });
      return;
    }
  }

  // Teacher registration
  const teacher = lookupUmsTeacher(universityId);
  if (!teacher) {
    res.status(400).json({
      status: 'Invalid ID',
      error: 'Invalid ID — Teacher ID does not exist in UMS records.',
    });
    return;
  }

  const verificationStatus: 'Verified' | 'Pending' =
    teacher.status === 'Active' ? 'Verified' : 'Pending';

  try {
    db.prepare(
      `INSERT INTO users (
        role, university_id, full_name, email, phone, password_hash,
        verification_status, ums_matched, faculty_id, department_id,
        designation, verified_at
      ) VALUES ('teacher', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
    ).run(
      teacher.teacher_id,
      teacher.full_name,
      teacher.email.toLowerCase(),
      teacher.phone,
      passwordHash,
      verificationStatus,
      teacher.faculty_id,
      teacher.department_id,
      teacher.designation,
      verificationStatus === 'Verified' ? new Date().toISOString() : null
    );

    res.status(201).json({
      status: verificationStatus,
      message:
        verificationStatus === 'Verified'
          ? `Verified — Teacher account for ${teacher.full_name} (${teacher.teacher_id}) is verified through UMS. You can now sign in.`
          : `Pending — Teacher ID ${teacher.teacher_id} matched UMS (${teacher.status}), so your account is pending Library Admin approval before login is enabled.`,
    });
  } catch (err) {
    console.error('[auth/register/teacher]', err);
    res.status(409).json({ error: 'Unable to complete registration. Email or ID may already be in use.' });
  }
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

  const { identifier, password } = parsed.data;
  const userRow = db
    .prepare(
      `SELECT id, role, university_id, password_hash, verification_status
       FROM users
       WHERE lower(university_id) = lower(?) OR lower(email) = lower(?)
       LIMIT 1`
    )
    .get(identifier, identifier) as
    | {
        id: number;
        role: 'student' | 'teacher' | 'admin';
        university_id: string;
        password_hash: string;
        verification_status: 'Verified' | 'Pending' | 'Rejected';
      }
    | undefined;

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    res.status(401).json({
      status: 'Invalid ID',
      error: 'Invalid credentials. Verify your Student/Teacher ID (or Email) and password.',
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
