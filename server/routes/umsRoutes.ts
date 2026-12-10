import { Router } from 'express';
import type { Response } from 'express';
import { z } from 'zod';
import { db } from '../db.ts';
import { requireAuth, requireRoles } from '../middleware.ts';
import type { AuthedRequest } from '../middleware.ts';

export const umsRouter = Router();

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
  email: z.string().trim().email('Valid email address is required.').max(120),
  programId: z.coerce.number().int().positive('Select a program.'),
  batchId: z.coerce.number().int().positive('Select a batch.'),
  section: z.string().trim().min(1, 'Section is required.').max(10),
  status: z.enum(['Active', 'Inactive', 'Graduated', 'Suspended']),
});

const createTeacherSchema = z.object({
  teacherId: z.string().trim().min(4, 'Teacher ID is required.').max(30),
  fullName: z.string().trim().min(2, 'Teacher name is required.').max(120),
  departmentId: z.coerce.number().int().positive('Select a department.'),
  designation: z.string().trim().min(2, 'Designation is required.').max(80),
  email: z.string().trim().email('Valid email address is required.').max(120),
  phone: z.string().trim().min(6, 'Phone number is required.').max(30),
  status: z.enum(['Active', 'On Leave', 'Inactive']),
});

const verifyUserSchema = z.object({
  verificationStatus: z.enum(['Verified', 'Pending', 'Rejected']),
});

// Relational academic hierarchy for cascading dropdowns (Verified users)
umsRouter.get('/taxonomy', requireAuth, (_req: AuthedRequest, res: Response) => {
  const faculties = db
    .prepare('SELECT id, code, name, dean_name FROM faculties ORDER BY name ASC')
    .all();
  const departments = db
    .prepare('SELECT id, faculty_id, code, name, head_name FROM departments ORDER BY name ASC')
    .all();
  const programs = db
    .prepare(
      'SELECT id, department_id, code, name, degree_level, duration_years FROM programs ORDER BY name ASC'
    )
    .all();
  const batches = db
    .prepare(
      'SELECT id, program_id, batch_name, intake_session, admission_year FROM batches ORDER BY admission_year DESC, batch_name ASC'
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
});

// Batch-Wise Student Report (UMS Demo Screen) — Teacher & Admin access
umsRouter.get(
  '/students/report',
  requireAuth,
  requireRoles('teacher', 'admin'),
  (req: AuthedRequest, res: Response) => {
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
        '(lower(s.student_id) LIKE lower(?) OR lower(s.full_name) LIKE lower(?) OR lower(s.phone) LIKE lower(?) OR lower(s.father_name) LIKE lower(?))'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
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
  }
);

// Admin UMS Directory & Registered User Verification Overview
umsRouter.get(
  '/directory',
  requireAuth,
  requireRoles('admin'),
  (_req: AuthedRequest, res: Response) => {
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
          b.batch_name
        FROM users u
        LEFT JOIN faculties f ON f.id = u.faculty_id
        LEFT JOIN departments d ON d.id = u.department_id
        LEFT JOIN programs p ON p.id = u.program_id
        LEFT JOIN batches b ON b.id = u.batch_id
        ORDER BY
          CASE u.verification_status WHEN 'Pending' THEN 0 WHEN 'Verified' THEN 1 ELSE 2 END,
          u.created_at DESC`
      )
      .all();

    const teachers = db
      .prepare(
        `SELECT
          t.teacher_id,
          t.full_name,
          t.designation,
          t.email,
          t.phone,
          t.status,
          d.id AS department_id,
          d.name AS department_name,
          f.name AS faculty_name
        FROM ums_teachers t
        JOIN departments d ON d.id = t.department_id
        JOIN faculties f ON f.id = d.faculty_id
        ORDER BY t.teacher_id ASC`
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
          s.email,
          s.section,
          s.status,
          b.batch_name,
          p.name AS program_name,
          d.name AS department_name,
          f.name AS faculty_name
        FROM ums_students s
        JOIN batches b ON b.id = s.batch_id
        JOIN programs p ON p.id = s.program_id
        JOIN departments d ON d.id = p.department_id
        JOIN faculties f ON f.id = d.faculty_id
        ORDER BY s.student_id ASC`
      )
      .all();

    res.json({ users, teachers, students });
  }
);

// Admin approve / set pending / reject registered account
umsRouter.patch(
  '/users/:id/verification',
  requireAuth,
  requireRoles('admin'),
  (req: AuthedRequest, res: Response) => {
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
      .prepare('SELECT id, role FROM users WHERE id = ? LIMIT 1')
      .get(id) as { id: number; role: string } | undefined;

    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (target.role === 'admin') {
      res.status(400).json({ error: 'Administrator verification status cannot be downgraded.' });
      return;
    }

    const { verificationStatus } = parsed.data;
    db.prepare(
      `UPDATE users
       SET verification_status = ?, verified_at = CASE WHEN ? = 'Verified' THEN datetime('now') ELSE NULL END
       WHERE id = ?`
    ).run(verificationStatus, verificationStatus, id);

    res.json({ message: `Account verification status updated to "${verificationStatus}".` });
  }
);

// Admin add new UMS Student record
umsRouter.post(
  '/students',
  requireAuth,
  requireRoles('admin'),
  (req: AuthedRequest, res: Response) => {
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
         (student_id, full_name, phone, father_name, father_phone, email, program_id, batch_id, section, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        d.studentId,
        d.fullName,
        d.phone,
        d.fatherName,
        d.fatherPhone,
        d.email.toLowerCase(),
        d.programId,
        d.batchId,
        d.section.toUpperCase(),
        d.status
      );
      res.status(201).json({ message: `UMS Student ${d.fullName} (${d.studentId}) added.` });
    } catch (err) {
      console.error('[ums/students/create]', err);
      res.status(409).json({ error: 'Student ID or email already exists in UMS.' });
    }
  }
);

// Admin add new UMS Teacher record
umsRouter.post(
  '/teachers',
  requireAuth,
  requireRoles('admin'),
  (req: AuthedRequest, res: Response) => {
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
         (teacher_id, full_name, department_id, designation, email, phone, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        d.teacherId,
        d.fullName,
        d.departmentId,
        d.designation,
        d.email.toLowerCase(),
        d.phone,
        d.status
      );
      res.status(201).json({ message: `UMS Teacher ${d.fullName} (${d.teacherId}) added.` });
    } catch (err) {
      console.error('[ums/teachers/create]', err);
      res.status(409).json({ error: 'Teacher ID or email already exists in UMS.' });
    }
  }
);
