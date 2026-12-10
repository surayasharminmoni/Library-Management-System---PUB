import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import type { Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { db, UPLOADS_DIR } from '../db.ts';
import { requireAuth, requireRoles } from '../middleware.ts';
import type { AuthedRequest } from '../middleware.ts';
import { resolveSafeUploadPath, sanitizeDownloadFilename } from '../security.ts';

export const resourcesRouter = Router();

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.txt',
  '.md',
  '.png',
  '.jpg',
  '.jpeg',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
]);

const MAX_UPLOAD_BYTES = process.env.VERCEL ? 4 * 1024 * 1024 : 15 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      cb(null, UPLOADS_DIR);
    } catch (err) {
      cb(err instanceof Error ? err : new Error('Upload directory unavailable.'), UPLOADS_DIR);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.pdf';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Unsupported file type. Upload PDF, Word, PowerPoint, TXT, PNG, or JPG files.'));
      return;
    }
    cb(null, true);
  },
});

const createResourceSchema = z.object({
  libraryType: z.enum(['e-library', 'digital-library']),
  resourceType: z.enum([
    'e-Book',
    'Journal',
    'Lecture Note',
    'Course Material',
    'Thesis',
    'Project Report',
    'Research Paper',
  ]),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(220),
  author: z.string().trim().min(2, 'Author name is required.').max(140),
  supervisor: z.string().trim().max(140).optional().default(''),
  keywords: z.string().trim().min(2, 'Enter at least one topic or keyword.').max(300),
  description: z.string().trim().max(1200).optional().default(''),
  facultyId: z.coerce.number().int().positive('Select a valid faculty.'),
  departmentId: z.coerce.number().int().positive('Select a valid department.'),
  programId: z.coerce.number().int().positive('Select a valid program.'),
  batchId: z
    .union([z.coerce.number().int().positive(), z.literal(''), z.null(), z.undefined()])
    .transform((v) => (typeof v === 'number' ? v : null)),
  publicationYear: z.coerce.number().int().min(1950).max(2100),
});

const E_LIBRARY_TYPES = new Set(['e-Book', 'Journal', 'Lecture Note', 'Course Material']);
const DIGITAL_LIBRARY_TYPES = new Set(['Thesis', 'Project Report', 'Research Paper']);

function parsePositiveInt(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

// Search & list e-Library and Digital Library items (Verified users only)
resourcesRouter.get('/', requireAuth, (req: AuthedRequest, res: Response) => {
  const libraryType = typeof req.query.libraryType === 'string' ? req.query.libraryType.trim() : '';
  const resourceType = typeof req.query.resourceType === 'string' ? req.query.resourceType.trim() : '';
  const titleQuery = typeof req.query.title === 'string' ? req.query.title.trim() : '';
  const keywordQuery = typeof req.query.keyword === 'string' ? req.query.keyword.trim() : '';
  const generalQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const facultyId = parsePositiveInt(req.query.facultyId);
  const departmentId = parsePositiveInt(req.query.departmentId);
  const programId = parsePositiveInt(req.query.programId);
  const batchId = parsePositiveInt(req.query.batchId);
  const year = parsePositiveInt(req.query.year);

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (libraryType === 'e-library' || libraryType === 'digital-library') {
    conditions.push('r.library_type = ?');
    params.push(libraryType);
  }
  if (resourceType && resourceType !== 'all') {
    conditions.push('r.resource_type = ?');
    params.push(resourceType);
  }
  if (titleQuery) {
    conditions.push('(lower(r.title) LIKE lower(?) OR lower(r.author) LIKE lower(?))');
    params.push(`%${titleQuery}%`, `%${titleQuery}%`);
  }
  if (keywordQuery) {
    conditions.push(
      '(lower(r.keywords) LIKE lower(?) OR lower(r.description) LIKE lower(?) OR lower(r.title) LIKE lower(?))'
    );
    params.push(`%${keywordQuery}%`, `%${keywordQuery}%`, `%${keywordQuery}%`);
  }
  if (generalQuery) {
    conditions.push(
      '(lower(r.title) LIKE lower(?) OR lower(r.author) LIKE lower(?) OR lower(r.keywords) LIKE lower(?) OR lower(r.supervisor) LIKE lower(?))'
    );
    const pattern = `%${generalQuery}%`;
    params.push(pattern, pattern, pattern, pattern);
  }
  if (facultyId) {
    conditions.push('r.faculty_id = ?');
    params.push(facultyId);
  }
  if (departmentId) {
    conditions.push('r.department_id = ?');
    params.push(departmentId);
  }
  if (programId) {
    conditions.push('r.program_id = ?');
    params.push(programId);
  }
  if (batchId) {
    conditions.push('r.batch_id = ?');
    params.push(batchId);
  }
  if (year) {
    conditions.push('r.publication_year = ?');
    params.push(year);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
        r.id,
        r.library_type,
        r.resource_type,
        r.title,
        r.author,
        r.supervisor,
        r.keywords,
        r.description,
        r.faculty_id,
        f.name AS faculty_name,
        f.code AS faculty_code,
        r.department_id,
        d.name AS department_name,
        d.code AS department_code,
        r.program_id,
        p.name AS program_name,
        p.code AS program_code,
        r.batch_id,
        b.batch_name,
        r.publication_year,
        r.file_name,
        r.mime_type,
        r.file_size,
        r.uploaded_by,
        COALESCE(u.full_name, 'Central Library Archive') AS uploaded_by_name,
        r.download_count,
        r.created_at
      FROM digital_resources r
      JOIN faculties f ON f.id = r.faculty_id
      JOIN departments d ON d.id = r.department_id
      JOIN programs p ON p.id = r.program_id
      LEFT JOIN batches b ON b.id = r.batch_id
      LEFT JOIN users u ON u.id = r.uploaded_by
      ${whereClause}
      ORDER BY r.created_at DESC, r.id DESC`
    )
    .all(...params);

  res.json({ items: rows });
});

// Upload a new e-Library or Digital Library file (Teacher & Admin only)
resourcesRouter.post(
  '/',
  requireAuth,
  requireRoles('teacher', 'admin'),
  (req: AuthedRequest, res: Response) => {
    upload.single('file')(req, res, (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({
          error: uploadErr instanceof Error ? uploadErr.message : 'File upload failed.',
        });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please attach a document file to upload.' });
        return;
      }

      const cleanupUploadedFile = () => {
        const safePath = resolveSafeUploadPath(UPLOADS_DIR, file.filename);
        if (safePath && fs.existsSync(safePath)) {
          fs.unlinkSync(safePath);
        }
      };

      const parsed = createResourceSchema.safeParse(req.body);
      if (!parsed.success) {
        cleanupUploadedFile();
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid resource metadata.',
        });
        return;
      }

      const data = parsed.data;
      if (data.libraryType === 'e-library' && !E_LIBRARY_TYPES.has(data.resourceType)) {
        cleanupUploadedFile();
        res.status(400).json({
          error: 'e-Library accepts e-Book, Journal, Lecture Note, or Course Material.',
        });
        return;
      }
      if (
        data.libraryType === 'digital-library' &&
        !DIGITAL_LIBRARY_TYPES.has(data.resourceType)
      ) {
        cleanupUploadedFile();
        res.status(400).json({
          error: 'Digital Library accepts Thesis, Project Report, or Research Paper.',
        });
        return;
      }

      // Verify relational hierarchy consistency across foreign keys
      const dept = db
        .prepare('SELECT id, faculty_id FROM departments WHERE id = ? LIMIT 1')
        .get(data.departmentId) as { id: number; faculty_id: number } | undefined;
      if (!dept || dept.faculty_id !== data.facultyId) {
        cleanupUploadedFile();
        res.status(400).json({ error: 'Selected department does not belong to the chosen faculty.' });
        return;
      }

      const prog = db
        .prepare('SELECT id, department_id FROM programs WHERE id = ? LIMIT 1')
        .get(data.programId) as { id: number; department_id: number } | undefined;
      if (!prog || prog.department_id !== data.departmentId) {
        cleanupUploadedFile();
        res.status(400).json({ error: 'Selected program does not belong to the chosen department.' });
        return;
      }

      if (data.batchId !== null) {
        const batch = db
          .prepare('SELECT id, program_id FROM batches WHERE id = ? LIMIT 1')
          .get(data.batchId) as { id: number; program_id: number } | undefined;
        if (!batch || batch.program_id !== data.programId) {
          cleanupUploadedFile();
          res.status(400).json({ error: 'Selected batch does not belong to the chosen program.' });
          return;
        }
      }

      try {
        const result = db
          .prepare(
            `INSERT INTO digital_resources (
              library_type, resource_type, title, author, supervisor, keywords, description,
              faculty_id, department_id, program_id, batch_id, publication_year,
              file_name, stored_file_name, mime_type, file_size, uploaded_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            data.libraryType,
            data.resourceType,
            data.title,
            data.author,
            data.supervisor,
            data.keywords,
            data.description,
            data.facultyId,
            data.departmentId,
            data.programId,
            data.batchId,
            data.publicationYear,
            sanitizeDownloadFilename(file.originalname),
            file.filename,
            file.mimetype,
            file.size,
            req.user!.id
          );

        res.status(201).json({
          id: Number(result.lastInsertRowid),
          message: `"${data.title}" uploaded successfully.`,
        });
      } catch (err) {
        cleanupUploadedFile();
        console.error('[resources/upload]', err);
        res.status(500).json({ error: 'Failed to save uploaded resource record.' });
      }
    });
  }
);

// View file inline (Verified users only)
resourcesRouter.get('/:id/view', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }

  const row = db
    .prepare(
      'SELECT file_name, stored_file_name, mime_type FROM digital_resources WHERE id = ? LIMIT 1'
    )
    .get(id) as
    | { file_name: string; stored_file_name: string; mime_type: string }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Resource not found.' });
    return;
  }

  const safePath = resolveSafeUploadPath(UPLOADS_DIR, row.stored_file_name);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Document file is not available on disk.' });
    return;
  }

  const stat = fs.statSync(safePath);
  res.setHeader('Content-Type', row.mime_type || 'application/pdf');
  res.setHeader('Content-Length', String(stat.size));
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${sanitizeDownloadFilename(row.file_name)}"`
  );
  fs.createReadStream(safePath).pipe(res);
});

// Download file as attachment + increment download counter (Verified users only)
resourcesRouter.get('/:id/download', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }

  const row = db
    .prepare(
      'SELECT file_name, stored_file_name, mime_type FROM digital_resources WHERE id = ? LIMIT 1'
    )
    .get(id) as
    | { file_name: string; stored_file_name: string; mime_type: string }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Resource not found.' });
    return;
  }

  const safePath = resolveSafeUploadPath(UPLOADS_DIR, row.stored_file_name);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Document file is not available on disk.' });
    return;
  }

  db.prepare('UPDATE digital_resources SET download_count = download_count + 1 WHERE id = ?').run(
    id
  );

  const stat = fs.statSync(safePath);
  res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
  res.setHeader('Content-Length', String(stat.size));
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizeDownloadFilename(row.file_name)}"`
  );
  fs.createReadStream(safePath).pipe(res);
});

// Delete a resource (Admin or original Teacher uploader only)
resourcesRouter.delete(
  '/:id',
  requireAuth,
  requireRoles('teacher', 'admin'),
  (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid resource ID.' });
      return;
    }

    const row = db
      .prepare('SELECT id, stored_file_name, uploaded_by FROM digital_resources WHERE id = ? LIMIT 1')
      .get(id) as { id: number; stored_file_name: string; uploaded_by: number | null } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }

    if (req.user!.role !== 'admin' && row.uploaded_by !== req.user!.id) {
      res.status(403).json({
        error: 'Teachers can only delete items they uploaded. Contact an Admin for other items.',
      });
      return;
    }

    db.prepare('DELETE FROM digital_resources WHERE id = ?').run(id);

    if (!row.stored_file_name.startsWith('seed_')) {
      const safePath = resolveSafeUploadPath(UPLOADS_DIR, row.stored_file_name);
      if (safePath && fs.existsSync(safePath)) {
        fs.unlinkSync(safePath);
      }
    }

    res.json({ message: 'Resource deleted.' });
  }
);
