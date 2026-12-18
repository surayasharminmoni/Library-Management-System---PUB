import crypto from 'node:crypto';
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import {
  deleteSessionFromCloud,
  ensureCloudSynced,
  pushOtpToCloudById,
  pushUmsStudentToCloud,
  pushUmsTeacherToCloud,
  pushUserToCloudByUniversityId,
} from '../cloudSync.ts';
import {
  generateOneTimePassword,
  hashPassword,
  normalizeOneTimePassword,
} from '../security.ts';
import { requireAuth, requireRoles, revokeSessionTokenHash } from '../middleware.ts';
import type { AuthedRequest } from '../middleware.ts';

export const umsRouter = Router();

function asyncHandler<TReq extends Request = Request>(
  fn: (req: TReq, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    void fn(req as TReq, res, next).catch(next);
  };
}

function toSqliteUtc(date: Date): string {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

const createStudentSchema = z.object({
  studentId: z.string().trim().min(5, 'Student ID must be at least 5 characters.').max(30),
  fullName: z.string().trim().min(2, 'Student name is required.').max(120),
  phone: z.string().trim().min(6, 'Phone number is required.').max(30),
  fatherName: z.string().trim().min(2, "Father's name is required.").max(120),
  fatherPhone: z.string().trim().min(6, "Father's phone number is required.").max(30),
  motherName: z.string().trim().max(120).optional().default(''),
  motherPhone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().email('Valid email address is required.').max(120),
  programId: z.coerce.number().int().positive('Select a program.'),
  batchId: z.coerce.number().int().positive('Select a batch.'),
  section: z.string().trim().min(1, 'Section is required.').max(10),
  status: z.enum(['Active', 'Inactive', 'Graduated', 'Suspended']),
});

const createTeacherSchema = z.object({
  teacherId: z.string().trim().min(4, 'Teacher ID is required.').max(30),
  shortCode: z.string().trim().max(16).optional().default(''),
  fullName: z.string().trim().min(2, 'Teacher name is required.').max(120),
  departmentId: z.coerce.number().int().positive('Select a department.'),
  designation: z.string().trim().min(2, 'Designation is required.').max(80),
  email: z.string().trim().email('Valid email address is required.').max(120),
  phone: z.string().trim().min(6, 'Phone number is required.').max(30),
  office: z.string().trim().max(160).optional().default(''),
  status: z.enum(['Active', 'On Leave', 'Inactive']),
});

const verifyUserSchema = z.object({
  verificationStatus: z.enum(['Verified', 'Pending', 'Rejected']),
});

const updateStudentStatusSchema = z.object({
  status: z.enum(['Active', 'Inactive', 'Graduated', 'Suspended']),
});

const updateTeacherStatusSchema = z.object({
  status: z.enum(['Active', 'On Leave', 'Inactive']),
});

const issueOtpSchema = z.object({
  role: z.enum(['student', 'teacher']),
  universityId: z.string().trim().min(3, 'University ID is required.').max(40),
  expiresInHours: z.coerce.number().int().min(1).max(168).default(24),
});

async function revokeAllSessionsForUser(universityId: string): Promise<void> {
  const rows = db
    .prepare('SELECT token_hash FROM auth_sessions WHERE lower(university_id) = lower(?)')
    .all(universityId) as Array<{ token_hash: string }>;
  for (const row of rows) {
    revokeSessionTokenHash(row.token_hash);
    await deleteSessionFromCloud(row.token_hash);
  }
}

// Relational academic hierarchy for cascading dropdowns (Verified users)
umsRouter.get(
  '/taxonomy',
  requireAuth,
  asyncHandler<AuthedRequest>(async (_req, res: Response) => {
    await ensureCloudSynced(false);

  const faculties = db
    .prepare('SELECT id, code, name, dean_name FROM faculties ORDER BY name ASC')
    .all();
  const departments = db
    .prepare('SELECT id, faculty_id, code, name, head_name FROM departments ORDER BY name ASC')
    .all();
  const programs = db
    .prepare(
      'SELECT id, department_id, code, name, stream, degree_level, duration_years FROM programs ORDER BY name ASC'
    )
    .all();
  const batches = db
    .prepare(
      'SELECT id, program_id, batch_name, intake_session, admission_year FROM batches ORDER BY CAST(batch_name AS INTEGER) ASC, batch_name ASC'
    )
    .all();
  const sections = (
    db.prepare('SELECT DISTINCT section FROM ums_students ORDER BY section ASC').all() as Array<{
      section: string;
    }>
  ).map((r) => r.section);

  res.json({
    faculties,
    departments,
    programs,
    batches,
    sections,
    statuses: ['Active', 'Inactive', 'Graduated', 'Suspended'],
  });
  })
);

// Batch-Wise Student Report (UMS Demo Screen) — Teacher & Admin access
umsRouter.get(
  '/students/report',
  requireAuth,
  requireRoles('teacher', 'admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(false);

    const facultyId = parsePositiveInt(req.query.facultyId);
    const departmentId = parsePositiveInt(req.query.departmentId);
    const programId = parsePositiveInt(req.query.programId);
    const batchId = parsePositiveInt(req.query.batchId);
    const section = typeof req.query.section === 'string' ? req.query.section.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (facultyId) {
      conditions.push('f.id = ?');
      params.push(facultyId);
    }
    if (departmentId) {
      conditions.push('d.id = ?');
      params.push(departmentId);
    }
    if (programId) {
      conditions.push('p.id = ?');
      params.push(programId);
    }
    if (batchId) {
      conditions.push('b.id = ?');
      params.push(batchId);
    }
    if (section && section !== 'all') {
      conditions.push('lower(s.section) = lower(?)');
      params.push(section);
    }
    if (status && status !== 'all') {
      conditions.push('s.status = ?');
      params.push(status);
    }
    if (search) {
      conditions.push(
        '(lower(s.student_id) LIKE lower(?) OR lower(s.full_name) LIKE lower(?) OR lower(s.phone) LIKE lower(?) OR lower(s.father_name) LIKE lower(?) OR lower(s.mother_name) LIKE lower(?))'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `SELECT
          s.student_id,
          s.full_name,
          s.phone,
          s.father_name,
          s.father_phone,
          s.mother_name,
          s.mother_phone,
          s.email,
          s.section,
          s.status,
          b.id AS batch_id,
          b.batch_name,
          b.intake_session,
          p.id AS program_id,
          p.name AS program_name,
          p.code AS program_code,
          d.id AS department_id,
          d.name AS department_name,
          d.code AS department_code,
          f.id AS faculty_id,
          f.name AS faculty_name,
          f.code AS faculty_code
        FROM ums_students s
        JOIN batches b ON b.id = s.batch_id
        JOIN programs p ON p.id = s.program_id
        JOIN departments d ON d.id = p.department_id
        JOIN faculties f ON f.id = d.faculty_id
        ${whereClause}
        ORDER BY s.student_id ASC`
      )
      .all(...params);

    res.json({ students: rows, total: rows.length });
  })
);

// Admin UMS Directory & Registered User Verification Overview
umsRouter.get(
  '/directory',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (_req, res: Response) => {
    await ensureCloudSynced(true);

    const users = db
      .prepare(
        `SELECT
          u.id,
          u.role,
          u.university_id,
          u.full_name,
          u.email,
          u.phone,
          u.verification_status,
          u.ums_matched,
          u.designation,
          u.section,
          u.created_at,
          u.verified_at,
          f.name AS faculty_name,
          d.name AS department_name,
          p.name AS program_name,
          b.batch_name,
          CASE
            WHEN u.role = 'student' THEN s_rec.status
            WHEN u.role = 'teacher' THEN t_rec.status
            ELSE 'Active'
          END AS ums_status,
          CASE
            WHEN u.role = 'admin' THEN 1
            WHEN u.role = 'student' AND s_rec.student_id IS NOT NULL THEN 1
            WHEN u.role = 'teacher' AND t_rec.teacher_id IS NOT NULL THEN 1
            ELSE 0
          END AS ums_record_found,
          (
            SELECT o.expires_at
            FROM one_time_passwords o
            WHERE o.role = u.role
              AND lower(o.university_id) = lower(u.university_id)
              AND o.used_at IS NULL
              AND o.attempts < o.max_attempts
              AND o.expires_at > datetime('now')
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT 1
          ) AS active_otp_expires_at
        FROM users u
        LEFT JOIN faculties f ON f.id = u.faculty_id
        LEFT JOIN departments d ON d.id = u.department_id
        LEFT JOIN programs p ON p.id = u.program_id
        LEFT JOIN batches b ON b.id = u.batch_id
        LEFT JOIN ums_students s_rec ON u.role = 'student' AND lower(s_rec.student_id) = lower(u.university_id)
        LEFT JOIN ums_teachers t_rec ON u.role = 'teacher' AND lower(t_rec.teacher_id) = lower(u.university_id)
        ORDER BY
          CASE u.verification_status WHEN 'Pending' THEN 0 WHEN 'Verified' THEN 1 ELSE 2 END,
          u.created_at DESC`
      )
      .all();

    const teachers = db
      .prepare(
        `SELECT
          t.teacher_id,
          t.short_code,
          t.full_name,
          t.designation,
          t.email,
          t.phone,
          t.office,
          t.status,
          d.id AS department_id,
          d.name AS department_name,
          f.name AS faculty_name,
          CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END AS is_registered,
          (
            SELECT o.expires_at
            FROM one_time_passwords o
            WHERE o.role = 'teacher'
              AND lower(o.university_id) = lower(t.teacher_id)
              AND o.used_at IS NULL
              AND o.attempts < o.max_attempts
              AND o.expires_at > datetime('now')
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT 1
          ) AS active_otp_expires_at
        FROM ums_teachers t
        JOIN departments d ON d.id = t.department_id
        JOIN faculties f ON f.id = d.faculty_id
        LEFT JOIN users u ON lower(u.university_id) = lower(t.teacher_id) AND u.role = 'teacher'
        ORDER BY d.code ASC, t.full_name ASC`
      )
      .all();

    const students = db
      .prepare(
        `SELECT
          s.student_id,
          s.full_name,
          s.phone,
          s.father_name,
          s.father_phone,
          s.mother_name,
          s.mother_phone,
          s.email,
          s.section,
          s.status,
          b.batch_name,
          p.name AS program_name,
          d.name AS department_name,
          f.name AS faculty_name,
          CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END AS is_registered,
          (
            SELECT o.expires_at
            FROM one_time_passwords o
            WHERE o.role = 'student'
              AND lower(o.university_id) = lower(s.student_id)
              AND o.used_at IS NULL
              AND o.attempts < o.max_attempts
              AND o.expires_at > datetime('now')
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT 1
          ) AS active_otp_expires_at
        FROM ums_students s
        JOIN batches b ON b.id = s.batch_id
        JOIN programs p ON p.id = s.program_id
        JOIN departments d ON d.id = p.department_id
        JOIN faculties f ON f.id = d.faculty_id
        LEFT JOIN users u ON lower(u.university_id) = lower(s.student_id) AND u.role = 'student'
        ORDER BY s.student_id ASC`
      )
      .all();

    res.json({ users, teachers, students });
  })
);

// Admin approve / set pending / reject registered account (enforces real UIMS check & revokes sessions immediately)
umsRouter.patch(
  '/users/:id/verification',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const parsed = verifyUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }

    const target = db
      .prepare('SELECT id, role, university_id FROM users WHERE id = ? LIMIT 1')
      .get(id) as { id: number; role: string; university_id: string } | undefined;

    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (target.role === 'admin') {
      res.status(400).json({ error: 'Administrator verification status cannot be downgraded.' });
      return;
    }

    const { verificationStatus } = parsed.data;
    const matchedUmsRow =
      target.role === 'student'
        ? (db
            .prepare('SELECT student_id AS uid, status FROM ums_students WHERE lower(student_id) = lower(?) LIMIT 1')
            .get(target.university_id) as { uid: string; status: string } | undefined)
        : (db
            .prepare('SELECT teacher_id AS uid, status FROM ums_teachers WHERE lower(teacher_id) = lower(?) LIMIT 1')
            .get(target.university_id) as { uid: string; status: string } | undefined);

    if (verificationStatus === 'Verified') {
      if (!matchedUmsRow) {
        res.status(400).json({
          error: 'Cannot verify account: no matching record exists in the UIMS directory.',
        });
        return;
      }
      if (matchedUmsRow.status === 'Suspended') {
        res.status(400).json({
          error: 'Cannot verify account while the UIMS student status is Suspended.',
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE users
       SET verification_status = ?,
           ums_matched = ?,
           verified_at = CASE WHEN ? = 'Verified' THEN datetime('now') ELSE NULL END,
           updated_at = ?
       WHERE id = ?`
    ).run(verificationStatus, matchedUmsRow ? 1 : 0, verificationStatus, nowIso, id);

    if (verificationStatus !== 'Verified') {
      await revokeAllSessionsForUser(target.university_id);
    }

    const synced = await pushUserToCloudByUniversityId(target.university_id);
    if (!synced) {
      await pushUserToCloudByUniversityId(target.university_id);
    }

    res.json({
      message:
        verificationStatus === 'Verified'
          ? 'Account verified against UIMS and synced across all devices.'
          : `Account status updated to "${verificationStatus}" and active sessions revoked.`,
    });
  })
);

// Admin update UIMS Student enrollment status (Active / Inactive / Graduated / Suspended)
umsRouter.patch(
  '/students/:studentId/status',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);
    const studentId = String(req.params.studentId || '').trim();
    const parsed = updateStudentStatusSchema.safeParse(req.body);
    if (!studentId || !parsed.success) {
      res.status(400).json({ error: 'Invalid student status update.' });
      return;
    }

    const row = db
      .prepare('SELECT student_id, full_name FROM ums_students WHERE lower(student_id) = lower(?) LIMIT 1')
      .get(studentId) as { student_id: string; full_name: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Student record not found in UIMS.' });
      return;
    }

    db.prepare('UPDATE ums_students SET status = ? WHERE student_id = ?').run(
      parsed.data.status,
      row.student_id
    );
    await pushUmsStudentToCloud(row.student_id);

    // If suspended in UIMS, immediately downgrade linked portal account and revoke active sessions
    if (parsed.data.status === 'Suspended') {
      const nowIso = new Date().toISOString();
      const upd = db
        .prepare(
          `UPDATE users
           SET verification_status = 'Pending', verified_at = NULL, updated_at = ?
           WHERE role = 'student' AND lower(university_id) = lower(?)`
        )
        .run(nowIso, row.student_id);
      await revokeAllSessionsForUser(row.student_id);
      if (upd.changes > 0) {
        await pushUserToCloudByUniversityId(row.student_id);
      }
    }

    res.json({
      message: `UIMS status for ${row.full_name} updated to "${parsed.data.status}".`,
    });
  })
);

// Admin update UIMS Teacher status (Active / On Leave / Inactive)
umsRouter.patch(
  '/teachers/:teacherId/status',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);
    const teacherId = String(req.params.teacherId || '').trim();
    const parsed = updateTeacherStatusSchema.safeParse(req.body);
    if (!teacherId || !parsed.success) {
      res.status(400).json({ error: 'Invalid teacher status update.' });
      return;
    }

    const row = db
      .prepare('SELECT teacher_id, full_name FROM ums_teachers WHERE lower(teacher_id) = lower(?) LIMIT 1')
      .get(teacherId) as { teacher_id: string; full_name: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Teacher record not found in UIMS.' });
      return;
    }

    db.prepare('UPDATE ums_teachers SET status = ? WHERE teacher_id = ?').run(
      parsed.data.status,
      row.teacher_id
    );
    await pushUmsTeacherToCloud(row.teacher_id);

    res.json({
      message: `UIMS status for ${row.full_name} updated to "${parsed.data.status}".`,
    });
  })
);

// Admin add new UIMS Student record
umsRouter.post(
  '/students',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(false);

    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student data.' });
      return;
    }

    const d = parsed.data;
    const batch = db
      .prepare('SELECT id, program_id FROM batches WHERE id = ? LIMIT 1')
      .get(d.batchId) as { id: number; program_id: number } | undefined;
    if (!batch || batch.program_id !== d.programId) {
      res.status(400).json({ error: 'Selected batch does not belong to the selected program.' });
      return;
    }

    try {
      db.prepare(
        `INSERT INTO ums_students
         (student_id, full_name, phone, father_name, father_phone, mother_name, mother_phone, email, program_id, batch_id, section, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        d.studentId,
        d.fullName,
        d.phone,
        d.fatherName,
        d.fatherPhone,
        d.motherName,
        d.motherPhone,
        d.email.toLowerCase(),
        d.programId,
        d.batchId,
        d.section.toUpperCase(),
        d.status
      );
      await pushUmsStudentToCloud(d.studentId);
      res.status(201).json({ message: `UIMS Student ${d.fullName} (${d.studentId}) added.` });
    } catch (err) {
      console.error('[ums/students/create]', err);
      res.status(409).json({ error: 'Student ID or email already exists in UIMS.' });
    }
  })
);

// Admin add new UIMS Teacher record
umsRouter.post(
  '/teachers',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(false);

    const parsed = createTeacherSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid teacher data.' });
      return;
    }

    const d = parsed.data;
    const dept = db
      .prepare('SELECT id FROM departments WHERE id = ? LIMIT 1')
      .get(d.departmentId) as { id: number } | undefined;
    if (!dept) {
      res.status(400).json({ error: 'Selected department does not exist.' });
      return;
    }

    try {
      db.prepare(
        `INSERT INTO ums_teachers
         (teacher_id, short_code, full_name, department_id, designation, email, phone, office, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        d.teacherId,
        d.shortCode.toUpperCase(),
        d.fullName,
        d.departmentId,
        d.designation,
        d.email.toLowerCase(),
        d.phone,
        d.office,
        d.status
      );
      await pushUmsTeacherToCloud(d.teacherId);
      res.status(201).json({ message: `UIMS Teacher ${d.fullName} (${d.teacherId}) added.` });
    } catch (err) {
      console.error('[ums/teachers/create]', err);
      res.status(409).json({ error: 'Teacher ID or email already exists in UIMS.' });
    }
  })
);

// Admin issue a One-Time Password (OTP) for a UMS Student or Teacher
umsRouter.post(
  '/otp/issue',
  requireAuth,
  requireRoles('admin'),
  asyncHandler<AuthedRequest>(async (req, res: Response) => {
    await ensureCloudSynced(true);

    const parsed = issueOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP request.' });
      return;
    }

    const { role, universityId, expiresInHours } = parsed.data;

    let canonicalId = '';
    let fullName = '';
    let email = '';
    let departmentName = '';

    if (role === 'student') {
      const student = db
        .prepare(
          `SELECT s.student_id, s.full_name, s.email, d.name AS department_name
           FROM ums_students s
           JOIN programs p ON p.id = s.program_id
           JOIN departments d ON d.id = p.department_id
           WHERE lower(s.student_id) = lower(?)
           LIMIT 1`
        )
        .get(universityId) as
        | { student_id: string; full_name: string; email: string; department_name: string }
        | undefined;

      if (!student) {
        res.status(404).json({ error: 'No matching UIMS student found for this Student ID.' });
        return;
      }
      canonicalId = student.student_id;
      fullName = student.full_name;
      email = student.email;
      departmentName = student.department_name;
    } else {
      const teacher = db
        .prepare(
          `SELECT t.teacher_id, t.full_name, t.email, d.name AS department_name
           FROM ums_teachers t
           JOIN departments d ON d.id = t.department_id
           WHERE lower(t.teacher_id) = lower(?)
           LIMIT 1`
        )
        .get(universityId) as
        | { teacher_id: string; full_name: string; email: string; department_name: string }
        | undefined;

      if (!teacher) {
        res.status(404).json({ error: 'No matching UIMS teacher found for this Teacher ID.' });
        return;
      }
      canonicalId = teacher.teacher_id;
      fullName = teacher.full_name;
      email = teacher.email;
      departmentName = teacher.department_name;
    }

    // Invalidate any previous unused OTPs for this user and sync invalidation to cloud
    const prevOtps = db
      .prepare(
        `SELECT id FROM one_time_passwords
         WHERE role = ? AND lower(university_id) = lower(?) AND used_at IS NULL`
      )
      .all(role, canonicalId) as Array<{ id: number }>;

    const nowIso = new Date().toISOString();
    if (prevOtps.length > 0) {
      db.prepare(
        `UPDATE one_time_passwords
         SET used_at = datetime('now'), setup_token_hash = NULL, setup_token_expires_at = NULL, updated_at = ?
         WHERE role = ? AND lower(university_id) = lower(?) AND used_at IS NULL`
      ).run(nowIso, role, canonicalId);
      for (const prev of prevOtps) {
        await pushOtpToCloudById(prev.id);
      }
    }

    const otp = generateOneTimePassword();
    const otpHash = hashPassword(normalizeOneTimePassword(otp));
    const expiresDate = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
    const expiresAtSqlite = toSqliteUtc(expiresDate);
    const cloudId = crypto.randomUUID().replace(/-/g, '');

    const insertRes = db
      .prepare(
        `INSERT INTO one_time_passwords (cloud_id, role, university_id, otp_hash, issued_by, expires_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(cloudId, role, canonicalId, otpHash, req.user?.id ?? null, expiresAtSqlite, nowIso);

    await pushOtpToCloudById(Number(insertRes.lastInsertRowid));

    res.status(201).json({
      otp,
      role,
      universityId: canonicalId,
      fullName,
      email,
      departmentName,
      expiresAt: expiresDate.toISOString(),
      expiresInHours,
      message: `One-Time Password issued and synced for ${fullName} (${canonicalId}).`,
    });
  })
);
