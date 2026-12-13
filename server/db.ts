import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL } from './schemaSql.ts';
import { hashPassword } from './security.ts';

const IS_VERCEL = Boolean(process.env.VERCEL);
const CURRENT_DIR =
  typeof import.meta !== 'undefined' && typeof import.meta.dirname === 'string'
    ? import.meta.dirname
    : path.resolve(process.cwd(), 'server');
const ROOT_DIR = path.resolve(CURRENT_DIR, '..');
const STORAGE_ROOT = IS_VERCEL ? path.join(os.tmpdir(), 'pub-central-library') : ROOT_DIR;

export const DATA_DIR = path.join(STORAGE_ROOT, 'data');
export const UPLOADS_DIR = path.join(STORAGE_ROOT, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'pub_library.sqlite');
const SCHEMA_PATH = path.join(CURRENT_DIR, 'schema.sql');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
try {
  db.exec('PRAGMA journal_mode = WAL;');
} catch {
  // Fallback to default journal mode if WAL is unavailable on ephemeral storage
}

const schemaSql = fs.existsSync(SCHEMA_PATH) ? fs.readFileSync(SCHEMA_PATH, 'utf8') : SCHEMA_SQL;
db.exec(schemaSql);

// Idempotent column migrations for existing SQLite databases
const programCols = db.prepare('PRAGMA table_info(programs)').all() as Array<{ name: string }>;
if (!programCols.some((col) => col.name === 'stream')) {
  db.exec(
    "ALTER TABLE programs ADD COLUMN stream TEXT NOT NULL DEFAULT 'Regular' CHECK (stream IN ('HSC', 'Diploma', 'Regular'));"
  );
}

const teacherCols = db.prepare('PRAGMA table_info(ums_teachers)').all() as Array<{ name: string }>;
if (!teacherCols.some((col) => col.name === 'short_code')) {
  db.exec("ALTER TABLE ums_teachers ADD COLUMN short_code TEXT NOT NULL DEFAULT '';");
}
if (!teacherCols.some((col) => col.name === 'office')) {
  db.exec("ALTER TABLE ums_teachers ADD COLUMN office TEXT NOT NULL DEFAULT '';");
}

const studentCols = db.prepare('PRAGMA table_info(ums_students)').all() as Array<{ name: string }>;
if (!studentCols.some((col) => col.name === 'mother_name')) {
  db.exec("ALTER TABLE ums_students ADD COLUMN mother_name TEXT NOT NULL DEFAULT '';");
}
if (!studentCols.some((col) => col.name === 'mother_phone')) {
  db.exec("ALTER TABLE ums_students ADD COLUMN mother_phone TEXT NOT NULL DEFAULT '';");
}

const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userCols.some((col) => col.name === 'updated_at')) {
  db.exec("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';");
}

const otpCols = db.prepare('PRAGMA table_info(one_time_passwords)').all() as Array<{ name: string }>;
if (!otpCols.some((col) => col.name === 'cloud_id')) {
  db.exec("ALTER TABLE one_time_passwords ADD COLUMN cloud_id TEXT NOT NULL DEFAULT '';");
}
if (!otpCols.some((col) => col.name === 'setup_token_hash')) {
  db.exec("ALTER TABLE one_time_passwords ADD COLUMN setup_token_hash TEXT;");
}
if (!otpCols.some((col) => col.name === 'setup_token_expires_at')) {
  db.exec("ALTER TABLE one_time_passwords ADD COLUMN setup_token_expires_at TEXT;");
}
if (!otpCols.some((col) => col.name === 'updated_at')) {
  db.exec("ALTER TABLE one_time_passwords ADD COLUMN updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00.000Z';");
}

db.exec(`
  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
    university_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_otp_cloud_id ON one_time_passwords(cloud_id);
`);

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildMinimalValidPdf(title: string, lines: string[]): Buffer {
  const contentLines = [
    'BT',
    '/F1 16 Tf',
    '54 756 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 10 Tf',
    '0 -24 Td',
    '(Pundra University of Science & Technology - Central Library Digital Repository) Tj',
    '0 -18 Td',
    ...lines.flatMap((line) => [`(${escapePdfText(line)}) Tj`, '0 -16 Td']),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(contentLines, 'utf8')} >>\nstream\n${contentLines}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function ensureSamplePdf(storedFileName: string, title: string, metadataLines: string[]): number {
  const fullPath = path.join(UPLOADS_DIR, storedFileName);
  if (!fs.existsSync(fullPath)) {
    const buffer = buildMinimalValidPdf(title, metadataLines);
    fs.writeFileSync(fullPath, buffer);
    return buffer.length;
  }
  return fs.statSync(fullPath).size;
}

function ordinalBatch(num: number): string {
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th Batch`;
  const mod10 = num % 10;
  if (mod10 === 1) return `${num}st Batch`;
  if (mod10 === 2) return `${num}nd Batch`;
  if (mod10 === 3) return `${num}rd Batch`;
  return `${num}th Batch`;
}

function batchRange(start: number, end: number, baseYear: number): Array<{ name: string; session: string; year: number }> {
  const seasons = ['Spring', 'Fall'];
  const list: Array<{ name: string; session: string; year: number }> = [];
  for (let n = start; n <= end; n += 1) {
    const offset = n - start;
    const year = baseYear + Math.floor(offset / 2);
    const season = seasons[offset % 2];
    list.push({
      name: ordinalBatch(n),
      session: `${season} ${year}`,
      year,
    });
  }
  return list;
}

interface ProgramSpec {
  deptCode: string;
  code: string;
  legacyCode?: string;
  name: string;
  stream: 'HSC' | 'Diploma' | 'Regular';
  degreeLevel: 'Undergraduate' | 'Postgraduate';
  durationYears: number;
  batches: Array<{ name: string; session: string; year: number }>;
  pruneOtherBatches?: boolean;
}

// Official Pundra University of Science & Technology (https://pundrauniversity.ac.bd/) taxonomy
const OFFICIAL_FACULTIES = [
  { code: 'FSE', name: 'Faculty of Science & Engineering', dean: 'Prof. Dr. Md. Rafiqul Ahsan' },
  { code: 'FBS', name: 'Faculty of Business Studies', dean: 'Prof. Dr. Shahana Parvin' },
  { code: 'FHSS', name: 'Faculty of Humanities & Social Sciences', dean: 'Prof. Dr. Abdul Karim' },
  { code: 'FL', name: 'Faculty of Law', dean: 'Prof. Dr. Mohammad Hossain' },
];

const OFFICIAL_DEPARTMENTS = [
  { facultyCode: 'FSE', code: 'CSE', name: 'Computer Science & Engineering', head: 'Md. Habib Ehsanul Hoque' },
  { facultyCode: 'FSE', code: 'EEE', name: 'Electrical & Electronic Engineering', head: 'Dr. Md. Kamrul Hasan' },
  { facultyCode: 'FSE', code: 'CE', name: 'Civil Engineering', head: 'Engr. Md. Tareq Aziz' },
  { facultyCode: 'FSE', code: 'MPH', name: 'Public Health', head: 'Dr. Sharmin Akter' },
  { facultyCode: 'FBS', code: 'BBA', name: 'Business Administration', head: 'Dr. Nusrat Jahan' },
  { facultyCode: 'FHSS', code: 'ENG', name: 'English', head: 'Prof. Farhana Sultana' },
  { facultyCode: 'FHSS', code: 'IS', name: 'Islamic Studies', head: 'Dr. Md. Abdur Rashid' },
  { facultyCode: 'FHSS', code: 'EDU', name: 'Education', head: 'Dr. Rokeya Begum' },
  { facultyCode: 'FHSS', code: 'BNG', name: 'Bangla', head: 'Prof. Dr. Mahbubul Alam' },
  { facultyCode: 'FHSS', code: 'JMS', name: 'Journalism & Media Studies', head: 'Md. Tariqul Islam' },
  { facultyCode: 'FHSS', code: 'DS', name: 'Development Studies', head: 'Dr. Salma Khatun' },
  { facultyCode: 'FL', code: 'LAW', name: 'Law', head: 'Dr. Mohammad Hossain' },
];

const OFFICIAL_PROGRAMS: ProgramSpec[] = [
  // CSE — 2 Streams: HSC (22–29) and Diploma (16–23)
  {
    deptCode: 'CSE',
    code: 'BSC-CSE-HSC',
    legacyCode: 'BSC-CSE',
    name: 'B.Sc. in CSE (HSC)',
    stream: 'HSC',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(22, 29, 2023),
    pruneOtherBatches: true,
  },
  {
    deptCode: 'CSE',
    code: 'BSC-CSE-DIP',
    name: 'B.Sc. in CSE (Diploma)',
    stream: 'Diploma',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(16, 23, 2022),
    pruneOtherBatches: true,
  },
  // EEE — 2 Streams: HSC (22–29) and Diploma (16–23)
  {
    deptCode: 'EEE',
    code: 'BSC-EEE-HSC',
    legacyCode: 'BSC-EEE',
    name: 'B.Sc. in EEE (HSC)',
    stream: 'HSC',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(22, 29, 2022),
    pruneOtherBatches: true,
  },
  {
    deptCode: 'EEE',
    code: 'BSC-EEE-DIP',
    name: 'B.Sc. in EEE (Diploma)',
    stream: 'Diploma',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(16, 23, 2022),
    pruneOtherBatches: true,
  },
  // CE — 2 Streams: HSC (22–29) and Diploma (16–23)
  {
    deptCode: 'CE',
    code: 'BSC-CE-HSC',
    legacyCode: 'BSC-CE',
    name: 'B.Sc. in Civil Engineering (HSC)',
    stream: 'HSC',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(22, 29, 2022),
    pruneOtherBatches: true,
  },
  {
    deptCode: 'CE',
    code: 'BSC-CE-DIP',
    name: 'B.Sc. in Civil Engineering (Diploma)',
    stream: 'Diploma',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(16, 23, 2022),
    pruneOtherBatches: true,
  },
  // Public Health
  {
    deptCode: 'MPH',
    code: 'MPH',
    name: 'Master of Public Health (MPH)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 2,
    batches: batchRange(10, 15, 2023),
  },
  // Business Administration — BBA (22–29), MBA, EMBA, MBA-1Y
  {
    deptCode: 'BBA',
    code: 'BBA',
    name: 'Bachelor of Business Administration (BBA)',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(22, 29, 2022),
    pruneOtherBatches: true,
  },
  {
    deptCode: 'BBA',
    code: 'MBA',
    name: 'Master of Business Administration (MBA)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 2,
    batches: batchRange(10, 15, 2023),
  },
  {
    deptCode: 'BBA',
    code: 'EMBA',
    name: 'Executive MBA (EMBA)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 2,
    batches: batchRange(10, 15, 2023),
  },
  {
    deptCode: 'BBA',
    code: 'MBA-1Y',
    name: 'MBA (1 Year)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 1,
    batches: batchRange(10, 15, 2023),
  },
  // English
  {
    deptCode: 'ENG',
    code: 'BA-ENG',
    name: 'B.A. (Hons.) in English',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(15, 22, 2022),
  },
  {
    deptCode: 'ENG',
    code: 'MA-ENG',
    name: 'M.A. in English',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 1,
    batches: batchRange(8, 12, 2023),
  },
  // Islamic Studies
  {
    deptCode: 'IS',
    code: 'BA-IS',
    name: 'B.A. (Hons.) in Islamic Studies',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(15, 22, 2022),
  },
  {
    deptCode: 'IS',
    code: 'MA-IS-1Y',
    name: 'M.A. in Islamic Studies (1 Year)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 1,
    batches: batchRange(8, 12, 2023),
  },
  {
    deptCode: 'IS',
    code: 'MA-IS-2Y',
    name: 'M.A. in Islamic Studies (2 Years)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 2,
    batches: batchRange(8, 12, 2023),
  },
  // Education
  {
    deptCode: 'EDU',
    code: 'BED',
    name: 'Bachelor of Education (B.Ed.)',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 1,
    batches: batchRange(10, 15, 2023),
  },
  {
    deptCode: 'EDU',
    code: 'MED',
    name: 'Master of Education (M.Ed.)',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 1,
    batches: batchRange(8, 12, 2023),
  },
  // Bangla
  {
    deptCode: 'BNG',
    code: 'BA-BNG',
    name: 'B.A. (Hons.) in Bangla',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(10, 16, 2022),
  },
  // Journalism & Media Studies
  {
    deptCode: 'JMS',
    code: 'BSS-JMS',
    name: 'BSS (Hons.) in Journalism & Media Studies',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(8, 14, 2022),
  },
  // Development Studies
  {
    deptCode: 'DS',
    code: 'BSS-DS',
    name: 'BSS (Hons.) in Development Studies',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(8, 14, 2022),
  },
  // Law
  {
    deptCode: 'LAW',
    code: 'LLB',
    name: 'LL.B. (Hons.)',
    stream: 'Regular',
    degreeLevel: 'Undergraduate',
    durationYears: 4,
    batches: batchRange(11, 18, 2022),
  },
  {
    deptCode: 'LAW',
    code: 'LLM',
    name: 'LL.M.',
    stream: 'Regular',
    degreeLevel: 'Postgraduate',
    durationYears: 1,
    batches: batchRange(6, 10, 2023),
  },
];

function syncUniversityTaxonomy(): {
  facultyIds: Record<string, number>;
  deptIds: Record<string, number>;
  programIds: Record<string, number>;
  batchIds: Record<string, number>;
} {
  const facultyIds: Record<string, number> = {};
  const deptIds: Record<string, number> = {};
  const programIds: Record<string, number> = {};
  const batchIds: Record<string, number> = {};

  // 1. Upsert all 4 official faculties
  for (const fac of OFFICIAL_FACULTIES) {
    const existing = db
      .prepare('SELECT id FROM faculties WHERE code = ? LIMIT 1')
      .get(fac.code) as { id: number } | undefined;
    if (existing) {
      db.prepare('UPDATE faculties SET name = ?, dean_name = ? WHERE id = ?').run(
        fac.name,
        fac.dean,
        existing.id
      );
      facultyIds[fac.code] = existing.id;
    } else {
      const res = db
        .prepare('INSERT INTO faculties (code, name, dean_name) VALUES (?, ?, ?)')
        .run(fac.code, fac.name, fac.dean);
      facultyIds[fac.code] = Number(res.lastInsertRowid);
    }
  }

  // 2. Upsert all 12 official departments (and move Law to Faculty of Law if previously under FHSS)
  for (const dept of OFFICIAL_DEPARTMENTS) {
    const facId = facultyIds[dept.facultyCode];
    const existing = db
      .prepare('SELECT id, faculty_id FROM departments WHERE code = ? LIMIT 1')
      .get(dept.code) as { id: number; faculty_id: number } | undefined;
    if (existing) {
      db.prepare('UPDATE departments SET faculty_id = ?, name = ?, head_name = ? WHERE id = ?').run(
        facId,
        dept.name,
        dept.head,
        existing.id
      );
      if (existing.faculty_id !== facId) {
        // Keep resources and users synced to the department's updated faculty
        db.prepare('UPDATE digital_resources SET faculty_id = ? WHERE department_id = ?').run(
          facId,
          existing.id
        );
        db.prepare('UPDATE users SET faculty_id = ? WHERE department_id = ?').run(
          facId,
          existing.id
        );
      }
      deptIds[dept.code] = existing.id;
    } else {
      const res = db
        .prepare('INSERT INTO departments (faculty_id, code, name, head_name) VALUES (?, ?, ?, ?)')
        .run(facId, dept.code, dept.name, dept.head);
      deptIds[dept.code] = Number(res.lastInsertRowid);
    }
  }

  // 3. Upsert all programs (converting legacy BSC-CSE/EEE/CE -> HSC stream cleanly) & batches
  for (const prog of OFFICIAL_PROGRAMS) {
    const deptId = deptIds[prog.deptCode];
    let existing = db
      .prepare('SELECT id FROM programs WHERE code = ? LIMIT 1')
      .get(prog.code) as { id: number } | undefined;

    if (!existing && prog.legacyCode) {
      const legacy = db
        .prepare('SELECT id FROM programs WHERE code = ? LIMIT 1')
        .get(prog.legacyCode) as { id: number } | undefined;
      if (legacy) {
        db.prepare(
          'UPDATE programs SET code = ?, name = ?, stream = ?, degree_level = ?, duration_years = ? WHERE id = ?'
        ).run(prog.code, prog.name, prog.stream, prog.degreeLevel, prog.durationYears, legacy.id);
        existing = legacy;
      }
    }

    let programId: number;
    if (existing) {
      db.prepare(
        'UPDATE programs SET department_id = ?, name = ?, stream = ?, degree_level = ?, duration_years = ? WHERE id = ?'
      ).run(deptId, prog.name, prog.stream, prog.degreeLevel, prog.durationYears, existing.id);
      programId = existing.id;
    } else {
      const res = db
        .prepare(
          'INSERT INTO programs (department_id, code, name, stream, degree_level, duration_years) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(deptId, prog.code, prog.name, prog.stream, prog.degreeLevel, prog.durationYears);
      programId = Number(res.lastInsertRowid);
    }
    programIds[prog.code] = programId;

    // Ensure all configured batches exist for this program
    const validBatchNames = new Set<string>();
    for (const b of prog.batches) {
      validBatchNames.add(b.name);
      const existingBatch = db
        .prepare('SELECT id FROM batches WHERE program_id = ? AND batch_name = ? LIMIT 1')
        .get(programId, b.name) as { id: number } | undefined;
      if (existingBatch) {
        batchIds[`${prog.code}:${b.name}`] = existingBatch.id;
      } else {
        const res = db
          .prepare(
            'INSERT INTO batches (program_id, batch_name, intake_session, admission_year) VALUES (?, ?, ?, ?)'
          )
          .run(programId, b.name, b.session, b.year);
        batchIds[`${prog.code}:${b.name}`] = Number(res.lastInsertRowid);
      }
    }

    // If this program has a strict batch range (e.g., CSE/EEE/CE HSC 22-29, Diploma 16-23, BBA 22-29),
    // remap any legacy out-of-range batch references to the first valid batch and prune stale batches.
    if (prog.pruneOtherBatches && prog.batches.length > 0) {
      const fallbackBatchId = batchIds[`${prog.code}:${prog.batches[0].name}`];
      const existingBatches = db
        .prepare('SELECT id, batch_name FROM batches WHERE program_id = ?')
        .all(programId) as Array<{ id: number; batch_name: string }>;

      for (const eb of existingBatches) {
        if (!validBatchNames.has(eb.batch_name)) {
          db.prepare('UPDATE ums_students SET batch_id = ? WHERE batch_id = ?').run(
            fallbackBatchId,
            eb.id
          );
          db.prepare('UPDATE users SET batch_id = ? WHERE batch_id = ?').run(
            fallbackBatchId,
            eb.id
          );
          db.prepare('UPDATE digital_resources SET batch_id = ? WHERE batch_id = ?').run(
            fallbackBatchId,
            eb.id
          );
          db.prepare('DELETE FROM batches WHERE id = ?').run(eb.id);
        }
      }
    }
  }

  return { facultyIds, deptIds, programIds, batchIds };
}

function seedRelationalData(): void {
  const { facultyIds, deptIds, programIds, batchIds } = syncUniversityTaxonomy();

  // Ensure CSE HSC 22nd Batch intake session matches official Spring-2023 record
  const cse22BatchId = batchIds['BSC-CSE-HSC:22nd Batch'];
  if (cse22BatchId) {
    db.prepare('UPDATE batches SET intake_session = ?, admission_year = ? WHERE id = ?').run(
      'Spring-2023',
      2023,
      cse22BatchId
    );
  }

  // Remove legacy placeholder CSE teachers so CSE faculty roster reflects official records only
  db.prepare("DELETE FROM ums_teachers WHERE teacher_id IN ('PUB-T-1001', 'PUB-T-1002')").run();

  // Upsert official CSE Department faculty members (20 teachers from PUB CSE faculty directory)
  const upsertTeacher = db.prepare(
    `INSERT INTO ums_teachers (teacher_id, short_code, full_name, department_id, designation, email, phone, office, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(teacher_id) DO UPDATE SET
       short_code = excluded.short_code,
       full_name = excluded.full_name,
       department_id = excluded.department_id,
       designation = excluded.designation,
       email = excluded.email,
       phone = excluded.phone,
       office = excluded.office,
       status = excluded.status`
  );

  const officialCseTeachers: Array<
    [string, string, string, number, string, string, string, string, string]
  > = [
    ['30860176', 'HEH', 'Md. Habib Ehsanul Hoque', deptIds.CSE, 'Assistant Professor & Head', 'ehsanamil@gmail.com', '01786-044388', 'NB-404 (Head Office, 3rd Floor, New Building)', 'Active'],
    ['64350917', 'MJ', 'Moslema Jahan', deptIds.CSE, 'Assistant Professor', 'moslemajahan.math@gmail.com', '01731-557230', 'NB-402 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['99688612', 'MRK', 'Most. Rehena Khatun', deptIds.CSE, 'Assistant Professor', 'rehenak1991@gmail.com', '01571-786959', 'NB-402 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['54274516', 'MM', 'Mrittika Mahbub', deptIds.CSE, 'Assistant Professor', 'mrittikatania@gmail.com', '01701-577906', 'NB-402 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['21120539', 'IM', 'Indraneel Misra', deptIds.CSE, 'Assistant Professor', 'indraneel.misra@pub.ac.bd', '01792-047999', 'NB-402 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['02864045', 'RIC', 'Md. Riadul Islam Chowdhury', deptIds.CSE, 'Assistant Professor', 'riadul.mric@gmail.com', '01822-821083', 'NB-402 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['75058901', 'AR', 'Md. Ataur Rahman', deptIds.CSE, 'Lecturer (on Study Leave)', 'ataur4901@gmail.com', '01737-951087', 'Academic Building (Higher Studies / On Leave)', 'On Leave'],
    ['74656178', 'RRP', 'Radha Rani Paul', deptIds.CSE, 'Lecturer', 'radhapaul03@gmail.com', '01623-895008', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['66895024', 'SR', 'Mst. Sahela Rahman', deptIds.CSE, 'Lecturer & Course Coordinator', 'srtinni@gmail.com', '01780-784770', 'NB-401 (Coordinator Office, 3rd Floor, New Building)', 'Active'],
    ['73640414', 'NH', 'Nahid Hasan', deptIds.CSE, 'Lecturer', 'nahidpundra.cse@gmail.com', '01300-536083', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['01948833', 'MZI', 'M. Z. I. Juwel', deptIds.CSE, 'Lecturer & Routine Coordinator', 'mzijuwel@gmail.com', '01303-283604', 'NB-401 (Coordinator Office, 3rd Floor, New Building)', 'Active'],
    ['86347807', 'FSF', 'Md. Forhan Shahriar Fahim', deptIds.CSE, 'Lecturer', 'forhan.shahriar.fahim@gmail.com', '01318-486103', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['84101943', 'NR', 'Nafiu Rahman', deptIds.CSE, 'Lecturer', 'nafiur463@gmail.com', '01632-201717', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['16648802', 'AKS', 'Ankar Kumar Saha', deptIds.CSE, 'Lecturer', 'ankarkumarankar572@gmail.com', '01746-086052', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['60877867', 'APS', 'Sri Apurbo Saha', deptIds.CSE, 'Lecturer', 'apurbosaha.cse@gmail.com', '01980-729437', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['58291436', 'SJJ', 'Syed Jahin Jarif', deptIds.CSE, 'Lecturer', 'jj.jahinjarif@gmail.com', '01701-044230', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['41759283', 'MAA', 'Md. Abdul Alim', deptIds.CSE, 'Lecturer', 'cse.abdulalim@gmail.com', '01748-049519', 'NB-401 (Faculty Room, 3rd Floor, New Building)', 'Active'],
    ['04368441', 'DD', 'Dr. Dipankar Das', deptIds.CSE, 'Professor (Adjunct Faculty)', 'dipankar@ru.ac.bd', '01701-935297', 'Dept. of ICE, University of Rajshahi / Adjunct Faculty Room PUB', 'Active'],
    ['89547013', 'AMAR', 'Dr. Aurangzib Md. Abdur Rahman', deptIds.CSE, 'Professor (Adjunct Faculty)', 'amar_ice@ru.ac.bd', '01713-377037', 'Dept. of ICE, University of Rajshahi / Adjunct Faculty Room PUB', 'Active'],
    ['48962374', 'MRA', 'Prof. Dr. Md. Rafiqul Ahsan', deptIds.CSE, 'Dean, Faculty of Science & Engineering', 'mrahsanphy@gmail.com', '01718-822065', "NB-403 (Dean's Office, 3rd Floor)", 'Active'],
  ];
  for (const row of officialCseTeachers) {
    upsertTeacher.run(...row);
  }

  // Seed UMS Teachers for other departments (idempotent by teacher_id)
  const insertOtherTeacher = db.prepare(
    `INSERT OR IGNORE INTO ums_teachers (teacher_id, short_code, full_name, department_id, designation, email, phone, office, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const otherTeachers: Array<
    [string, string, string, number, string, string, string, string, string]
  > = [
    ['PUB-T-1003', '', 'Farjana Yasmin', deptIds.EEE, 'Lecturer', 'farjana.eee@pundrauniversity.edu.bd', '01715-456703', '', 'Active'],
    ['PUB-T-1004', '', 'Dr. Nusrat Jahan', deptIds.BBA, 'Associate Professor', 'nusrat.bba@pundrauniversity.edu.bd', '01819-567804', '', 'Active'],
    ['PUB-T-1005', '', 'Engr. Md. Tareq Aziz', deptIds.CE, 'Assistant Professor', 'tareq.ce@pundrauniversity.edu.bd', '01911-678905', '', 'Active'],
    ['PUB-T-1006', '', 'Sadia Afrin', deptIds.ENG, 'Lecturer', 'sadia.eng@pundrauniversity.edu.bd', '01718-789006', '', 'On Leave'],
    ['PUB-T-1007', '', 'Dr. Sharmin Akter', deptIds.MPH, 'Associate Professor', 'sharmin.mph@pundrauniversity.edu.bd', '01713-890107', '', 'Active'],
    ['PUB-T-1008', '', 'Dr. Md. Abdur Rashid', deptIds.IS, 'Professor', 'rashid.is@pundrauniversity.edu.bd', '01714-901208', '', 'Active'],
    ['PUB-T-1009', '', 'Dr. Mohammad Hossain', deptIds.LAW, 'Professor & Dean', 'hossain.law@pundrauniversity.edu.bd', '01716-012309', '', 'Active'],
    ['PUB-T-1010', '', 'Md. Tariqul Islam', deptIds.JMS, 'Assistant Professor', 'tariqul.jms@pundrauniversity.edu.bd', '01717-123410', '', 'Active'],
  ];
  for (const row of otherTeachers) {
    insertOtherTeacher.run(...row);
  }

  // Remove old placeholder duplicate student ID for Md. Ahsanur Rahaman (replaced by official 0322310105101042)
  db.prepare("DELETE FROM ums_students WHERE student_id = '0322310205101041'").run();

  // Upsert official B.Sc. in CSE (HSC) 22nd Batch Section A (Spring-2023) students
  const upsertStudent = db.prepare(
    `INSERT INTO ums_students
     (student_id, full_name, phone, father_name, father_phone, mother_name, mother_phone, email, program_id, batch_id, section, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
  );

  const cseHsc22Students: Array<
    [string, string, string, string, string, string, string, string, number, number, string, string]
  > = [
    ['0322310105101002', 'Md. Akash Islam', '01886966475', 'Md. Ibrahim Islam', '01742691316', 'Mst. Anjuara Begum', '01845013392', '0322310105101002@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101005', 'Md. Rimon Hossain', '01835281005', 'Md. Imdadul Haque Dhalu', '01735963763', 'Mst. Jeleda Begum', '01835281005', '0322310105101005@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101025', 'Tusar Chandra', '01301568188', 'Raton Chandra Sarkar', '01759024113', 'Kolpona Rani Sarkar', '', '0322310105101025@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101031', 'Md. Sabbir Hossain', '01770977103', 'Md. Shofiqul Islam', '0176510338', 'Mst. Salena Akter', '', '0322310105101031@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101033', 'Md. Shakil Ahmmed Moni', '01787528640', 'Md. Abu Musa Mondal', '01736597645', 'Mst. Shahinur Akter', '', '0322310105101033@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101034', 'Md. Meahadi Hasan', '01957715781', 'Md. Abdus Salam', '01728718921', 'Minara Begum', '', '0322310105101034@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101039', 'Md. Sohanur Rahman', '01724423659', 'Mst. Fazlar Rahman', '01887318329', 'Mst. Sazeda Begum', '01915228157', '0322310105101039@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101042', 'Md. Ahsanur Rahaman', '01776890648', 'Md. Zillur Rahaman', '01713700159', 'Mst. Merina Akter', '01720667231', '0322310105101042@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101045', 'Md. Atikur Rahman', '01518700594', 'Md. Rozib Uddin', '01700951708', 'Mst. Rina Sultana', '01738033151', '0322310105101045@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101046', 'Md. Mahabub-A Elahi Rahat', '01844577996', 'Md. Toufiqur Rahman Himo', '1844577996', 'Most. Selina Begum', '', '0322310105101046@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101048', 'Md. Fozle Rabbi', '01719466222', 'Md. kamal Uddin', '01718057569', 'Mst. Habiba Begum', '01767310910', '0322310105101048@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101052', 'Arafat Rahman', '01726847950', 'Rezaul Karim', '01741319918', 'Sabina Yeasmin', '', '0322310105101052@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310105101060', 'Md. Masjidul Islam', '01721527445', 'Md. Enamul Haque', '01315504037', 'Afroza Parvin', '', '0322310105101060@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101001', 'Nur-E-Tasfiya', '01307233614', 'Nur Alam', '01789385133', 'Rini Alam', '', '0322310205101001@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101014', 'Mst. Somaiya Alam Asha', '01759632906', 'Md. Ashrak Alam', '01713765919', 'Mst. Shahinur Alam', '', '0322310205101014@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101018', 'Mst. Irin Sarkar', '01986230876', 'Md. Amzad Hossain', '01740917743', 'Mst. Ferdoushi Begum', '', '0322310205101018@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101038', 'Suraya Sharmin Moni', '01788963971', 'Sahar Ali', '01725079829', 'Hasna Hena', '01759161575', '0322310205101038@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101049', 'Suraiya Akter', '01913747942', 'Lutfar Rahman', '01745226235', 'Deloura Begum', '', '0322310205101049@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101054', 'Papri Rani Das', '01704429535', 'Nipul Chandra Das', '01819643636', 'Nomita Rani Das', '', '0322310205101054@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
    ['0322310205101062', 'Priyanka Paul', '01721841806', 'Bipul Kumar Paul', '01919218898', 'Shagota Paul', '', '0322310205101062@student.pub.ac.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:22nd Batch'], 'A', 'Active'],
  ];
  for (const row of cseHsc22Students) {
    upsertStudent.run(...row);
  }

  // Seed UMS Students for other batches and departments (idempotent by student_id)
  const insertStudent = db.prepare(
    `INSERT OR IGNORE INTO ums_students
     (student_id, full_name, phone, father_name, father_phone, mother_name, mother_phone, email, program_id, batch_id, section, status)
     VALUES (?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?)`
  );
  const students: Array<[string, string, string, string, string, string, number, number, string, string]> = [
    // CSE (HSC) — Other batches (25th to 28th)
    ['0322310205101042', 'Tanvir Ahmed Chowdhury', '01842-661042', 'Md. Nazrul Islam', '01715-221042', 'tanvir.cse@pundrauniversity.edu.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:25th Batch'], 'A', 'Active'],
    ['0322310205101043', 'Nusrat Jahan Mim', '01914-773043', 'Md. Mizanur Rahman', '01716-553043', 'mim.cse@pundrauniversity.edu.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:26th Batch'], 'B', 'Active'],
    ['0322310205101044', 'Rakibul Hasan', '01763-884044', 'Md. Shafiqul Islam', '01719-664044', 'rakibul.cse@pundrauniversity.edu.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:27th Batch'], 'B', 'Active'],
    ['0322310205101045', 'Mehedi Hasan Shuvo', '01789-551045', 'Md. Habibur Rahman', '01714-112045', 'shuvo.cse@pundrauniversity.edu.bd', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:28th Batch'], 'A', 'Inactive'],
    // CSE (Diploma) — Batches 16th to 23rd
    ['0322210205101012', 'Farhana Akter', '01733-412012', 'Md. Fazlul Haque', '01711-902012', 'farhana.cse16@pundrauniversity.edu.bd', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:16th Batch'], 'A', 'Graduated'],
    ['0322210205101018', 'Sabbir Hossain', '01811-523018', 'Md. Jahangir Alam', '01712-813018', 'sabbir.cse16@pundrauniversity.edu.bd', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:18th Batch'], 'A', 'Active'],
    ['0322320205101051', 'Tasmia Tabassum', '01777-234051', 'Md. Nurul Amin', '01713-734051', 'tasmia.cse18@pundrauniversity.edu.bd', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:20th Batch'], 'A', 'Active'],
    ['0322320205101055', 'Ariful Islam', '01925-645055', 'Md. Shamsul Alam', '01718-845055', 'ariful.cse18@pundrauniversity.edu.bd', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:22nd Batch'], 'B', 'Active'],
    ['0322320205101062', 'Naimur Rahman', '01755-774062', 'Md. Mostafizur Rahman', '01719-774062', 'naimur.csedip23@pundrauniversity.edu.bd', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:23rd Batch'], 'A', 'Active'],
    // EEE (HSC & Diploma)
    ['0322310305102011', 'Ashikur Rahman', '01744-118011', 'Md. Lutfor Rahman', '01715-918011', 'ashikur.eee@pundrauniversity.edu.bd', programIds['BSC-EEE-HSC'], batchIds['BSC-EEE-HSC:24th Batch'], 'A', 'Active'],
    ['0322310305102014', 'Jannatul Ferdous', '01855-229014', 'Md. Anwar Hossain', '01717-329014', 'jannatul.eee@pundrauniversity.edu.bd', programIds['BSC-EEE-HSC'], batchIds['BSC-EEE-HSC:26th Batch'], 'A', 'Active'],
    ['0322310305102019', 'Kamrul Islam', '01762-339019', 'Md. Delwar Hossain', '01716-439019', 'kamrul.eee@pundrauniversity.edu.bd', programIds['BSC-EEE-DIP'], batchIds['BSC-EEE-DIP:19th Batch'], 'B', 'Active'],
    // CE (HSC & Diploma)
    ['0322210405103005', 'Mahfuzur Rahman', '01721-512005', 'Md. Mokhlesur Rahman', '01711-612005', 'mahfuz.ce@pundrauniversity.edu.bd', programIds['BSC-CE-HSC'], batchIds['BSC-CE-HSC:23rd Batch'], 'A', 'Active'],
    ['0322210405103009', 'Sharmin Sultana', '01933-623009', 'Md. Rezaul Karim', '01712-723009', 'sharmin.ce@pundrauniversity.edu.bd', programIds['BSC-CE-DIP'], batchIds['BSC-CE-DIP:18th Batch'], 'A', 'Active'],
    // BBA (Batches 22nd to 29th) & MBA
    ['0322410105201021', 'Nafisa Anjum', '01781-734021', 'Md. Tariqul Islam', '01713-834021', 'nafisa.bba@pundrauniversity.edu.bd', programIds.BBA, batchIds['BBA:24th Batch'], 'A', 'Active'],
    ['0322410105201026', 'Sajidul Islam', '01866-845026', 'Md. Moniruzzaman', '01714-945026', 'sajidul.bba@pundrauniversity.edu.bd', programIds.BBA, batchIds['BBA:27th Batch'], 'B', 'Active'],
    ['0322520105202003', 'Sumaiya Rahman', '01794-956003', 'Md. Golam Mostafa', '01719-156003', 'sumaiya.mba@pundrauniversity.edu.bd', programIds.MBA, batchIds['MBA:12th Batch'], 'A', 'Active'],
    // Humanities, Social Sciences & Law
    ['0322310505301010', 'Maliha Tasnim', '01752-167010', 'Md. Ekramul Haque', '01718-267010', 'maliha.eng@pundrauniversity.edu.bd', programIds['BA-ENG'], batchIds['BA-ENG:18th Batch'], 'A', 'Active'],
    ['0322310605302007', 'Imran Hossain', '01918-278007', 'Md. Solaiman Ali', '01715-378007', 'imran.law@pundrauniversity.edu.bd', programIds.LLB, batchIds['LLB:14th Batch'], 'A', 'Active'],
    ['0322310705303004', 'Tasnim Jahan', '01719-389004', 'Md. Abdul Latif', '01714-489004', 'tasnim.is@pundrauniversity.edu.bd', programIds['BA-IS'], batchIds['BA-IS:17th Batch'], 'A', 'Active'],
    ['0322310805304008', 'Farhan Sadik', '01728-490008', 'Md. Aminul Islam', '01713-590008', 'farhan.mph@pundrauniversity.edu.bd', programIds.MPH, batchIds['MPH:12th Batch'], 'A', 'Active'],
  ];
  for (const row of students) {
    insertStudent.run(...row);
  }

  // Ensure existing legacy students are placed in their intended streams/batches if previously remapped
  const studentBatchFixups: Array<[string, number, number]> = [
    ['0322310205101042', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:25th Batch']],
    ['0322310205101043', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:26th Batch']],
    ['0322310205101044', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:27th Batch']],
    ['0322310205101045', programIds['BSC-CSE-HSC'], batchIds['BSC-CSE-HSC:28th Batch']],
    ['0322210205101012', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:16th Batch']],
    ['0322210205101018', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:18th Batch']],
    ['0322320205101051', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:20th Batch']],
    ['0322320205101055', programIds['BSC-CSE-DIP'], batchIds['BSC-CSE-DIP:22nd Batch']],
    ['0322310305102019', programIds['BSC-EEE-DIP'], batchIds['BSC-EEE-DIP:19th Batch']],
    ['0322210405103009', programIds['BSC-CE-DIP'], batchIds['BSC-CE-DIP:18th Batch']],
  ];
  const updateStudentStream = db.prepare(
    'UPDATE ums_students SET program_id = ?, batch_id = ? WHERE student_id = ?'
  );
  for (const [sid, pid, bid] of studentBatchFixups) {
    updateStudentStream.run(pid, bid, sid);
  }

  // Seed initial digital resources if table is empty
  const resourceCount = (
    db.prepare('SELECT COUNT(*) AS count FROM digital_resources').get() as { count: number }
  ).count;

  if (resourceCount === 0) {
    const insertResource = db.prepare(
      `INSERT INTO digital_resources (
        library_type, resource_type, title, author, supervisor, keywords, description,
        faculty_id, department_id, program_id, batch_id, publication_year,
        file_name, stored_file_name, mime_type, file_size, uploaded_by, download_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const sampleResources = [
      {
        libraryType: 'digital-library',
        resourceType: 'Thesis',
        title: 'AI-Driven Crop Disease Detection for Northern Bangladesh Agriculture Using Deep Learning',
        author: 'Suraya Sharmin Moni Sinthia',
        supervisor: 'Dr. Md. Ashraful Islam',
        keywords: 'Deep Learning, Computer Vision, CNN, Agriculture, Plant Disease, Bogura',
        description: 'Undergraduate final-year thesis proposing a lightweight convolutional neural network trained on regional paddy and potato leaf datasets.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.CSE,
        programId: programIds['BSC-CSE-HSC'],
        batchId: batchIds['BSC-CSE-HSC:24th Batch'],
        year: 2026,
        fileName: 'CSE24_Thesis_Crop_Disease_Detection_CNN.pdf',
        storedFileName: 'seed_cse17_thesis_crop_disease.pdf',
        downloads: 42,
      },
      {
        libraryType: 'digital-library',
        resourceType: 'Project Report',
        title: 'Smart University Library & UMS Verification Portal with Role-Based Access Control',
        author: 'Md. Ahsanur Rahaman',
        supervisor: 'Md. Mahmudul Hasan',
        keywords: 'Library Management System, UMS Verification, SQL, RBAC, Digital Repository, Web Engineering',
        description: 'Software engineering capstone project report detailing relational database architecture, scrypt password security, and digital archiving.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.CSE,
        programId: programIds['BSC-CSE-HSC'],
        batchId: batchIds['BSC-CSE-HSC:24th Batch'],
        year: 2026,
        fileName: 'CSE24_Project_Smart_UMS_Library_Portal.pdf',
        storedFileName: 'seed_cse17_project_ums_library.pdf',
        downloads: 58,
      },
      {
        libraryType: 'digital-library',
        resourceType: 'Thesis',
        title: 'IoT-Based Solar Microgrid Load Balancing for Rural Communities in Rajshahi Division',
        author: 'Ashikur Rahman',
        supervisor: 'Farjana Yasmin',
        keywords: 'IoT, Solar Microgrid, Smart Energy, Power Electronics, Renewable Energy',
        description: 'Experimental study on microcontroller-based power routing and battery health monitoring for off-grid solar installations.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.EEE,
        programId: programIds['BSC-EEE-HSC'],
        batchId: batchIds['BSC-EEE-HSC:24th Batch'],
        year: 2025,
        fileName: 'EEE24_Thesis_IoT_Solar_Microgrid.pdf',
        storedFileName: 'seed_eee14_thesis_solar_microgrid.pdf',
        downloads: 29,
      },
      {
        libraryType: 'digital-library',
        resourceType: 'Research Paper',
        title: 'Seismic Performance Evaluation of Reinforced Concrete Frames with Brick Masonry Infill in Bogura',
        author: 'Mahfuzur Rahman',
        supervisor: 'Engr. Md. Tareq Aziz',
        keywords: 'Seismic Analysis, Structural Engineering, Concrete Frames, BNBC 2020, Finite Element',
        description: 'Peer-reviewed departmental research paper analyzing lateral stiffness and drift limits under BNBC 2020 seismic zone provisions.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.CE,
        programId: programIds['BSC-CE-HSC'],
        batchId: batchIds['BSC-CE-HSC:23rd Batch'],
        year: 2025,
        fileName: 'CE23_Research_Seismic_RC_Frames_Bogura.pdf',
        storedFileName: 'seed_ce12_research_seismic.pdf',
        downloads: 34,
      },
      {
        libraryType: 'digital-library',
        resourceType: 'Thesis',
        title: 'Adoption of Mobile Financial Services (bKash & Nagad) Among SME Entrepreneurs in Bogura',
        author: 'Nafisa Anjum',
        supervisor: 'Dr. Nusrat Jahan',
        keywords: 'FinTech, bKash, Nagad, SME Finance, Digital Banking, Bangladesh Economy',
        description: 'Empirical survey of 240 local small business owners evaluating transaction cost, liquidity access, and mobile banking trust.',
        facultyId: facultyIds.FBS,
        departmentId: deptIds.BBA,
        programId: programIds.BBA,
        batchId: batchIds['BBA:24th Batch'],
        year: 2026,
        fileName: 'BBA24_Thesis_MFS_SME_Bogura.pdf',
        storedFileName: 'seed_bba20_thesis_mfs_sme.pdf',
        downloads: 31,
      },
      {
        libraryType: 'digital-library',
        resourceType: 'Research Paper',
        title: 'Postcolonial Identity and Eco-Criticism in Contemporary South Asian English Fiction',
        author: 'Maliha Tasnim',
        supervisor: 'Sadia Afrin',
        keywords: 'Postcolonial Literature, Eco-Criticism, South Asian Fiction, Literary Theory',
        description: 'Comparative literary study examining ecological memory and identity politics across modern South Asian novels.',
        facultyId: facultyIds.FHSS,
        departmentId: deptIds.ENG,
        programId: programIds['BA-ENG'],
        batchId: batchIds['BA-ENG:18th Batch'],
        year: 2025,
        fileName: 'ENG18_Research_Postcolonial_Ecocriticism.pdf',
        storedFileName: 'seed_eng15_research_ecocriticism.pdf',
        downloads: 19,
      },
      {
        libraryType: 'e-library',
        resourceType: 'e-Book',
        title: 'Database System Concepts & Relational Normalization — PUB Course Edition',
        author: 'Dr. Md. Ashraful Islam',
        supervisor: '',
        keywords: 'SQL, Relational Database, Normalization, Primary Key, Foreign Key, ACID, Indexing',
        description: 'Comprehensive e-book covering ER modeling, 1NF to BCNF normalization, parameterized queries, and transaction concurrency.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.CSE,
        programId: programIds['BSC-CSE-HSC'],
        batchId: batchIds['BSC-CSE-HSC:24th Batch'],
        year: 2026,
        fileName: 'PUB_CSE_Database_System_Concepts_eBook.pdf',
        storedFileName: 'seed_elib_dbms_ebook.pdf',
        downloads: 112,
      },
      {
        libraryType: 'e-library',
        resourceType: 'Lecture Note',
        title: 'CSE-321 Software Engineering & Secure Web Architecture Lecture Notes',
        author: 'Md. Mahmudul Hasan',
        supervisor: '',
        keywords: 'Software Engineering, SDLC, REST API, OWASP, Password Hashing, SQL Injection',
        description: 'Complete semester lecture slides and lab handouts for Software Engineering and Secure Application Development.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.CSE,
        programId: programIds['BSC-CSE-DIP'],
        batchId: batchIds['BSC-CSE-DIP:20th Batch'],
        year: 2026,
        fileName: 'CSE321_Software_Engineering_Lecture_Notes.pdf',
        storedFileName: 'seed_elib_cse321_notes.pdf',
        downloads: 87,
      },
      {
        libraryType: 'e-library',
        resourceType: 'Journal',
        title: 'Pundra University Journal of Science & Technology (Vol. 8, Issue 2)',
        author: 'PUB Editorial Board',
        supervisor: '',
        keywords: 'Academic Journal, Applied Science, Engineering Research, Computing, Bogura',
        description: 'Biannual peer-reviewed multidisciplinary engineering and science journal published by Pundra University.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.CSE,
        programId: programIds['BSC-CSE-HSC'],
        batchId: null,
        year: 2026,
        fileName: 'PUB_Journal_Science_Tech_Vol8_Issue2.pdf',
        storedFileName: 'seed_elib_pub_journal_v8.pdf',
        downloads: 64,
      },
      {
        libraryType: 'e-library',
        resourceType: 'Course Material',
        title: 'EEE-215 Signals, Systems & Digital Signal Processing Lab Manual',
        author: 'Farjana Yasmin',
        supervisor: '',
        keywords: 'DSP, Fourier Transform, MATLAB, Signals and Systems, Lab Manual',
        description: 'Structured laboratory experiments covering LTI systems, Z-transform, FIR/IIR digital filters, and spectrum estimation.',
        facultyId: facultyIds.FSE,
        departmentId: deptIds.EEE,
        programId: programIds['BSC-EEE-HSC'],
        batchId: batchIds['BSC-EEE-HSC:24th Batch'],
        year: 2025,
        fileName: 'EEE215_DSP_Lab_Manual.pdf',
        storedFileName: 'seed_elib_eee215_manual.pdf',
        downloads: 49,
      },
      {
        libraryType: 'e-library',
        resourceType: 'Course Material',
        title: 'FIN-304 Corporate Finance & Investment Analysis Case Compendium',
        author: 'Dr. Nusrat Jahan',
        supervisor: '',
        keywords: 'Corporate Finance, Capital Budgeting, NPV, DSE, Portfolio Management, Case Studies',
        description: 'Bangladesh capital market case studies and spreadsheet valuation models prepared for BBA and MBA cohorts.',
        facultyId: facultyIds.FBS,
        departmentId: deptIds.BBA,
        programId: programIds.BBA,
        batchId: batchIds['BBA:24th Batch'],
        year: 2026,
        fileName: 'FIN304_Corporate_Finance_Cases.pdf',
        storedFileName: 'seed_elib_fin304_cases.pdf',
        downloads: 53,
      },
      {
        libraryType: 'e-library',
        resourceType: 'e-Book',
        title: 'Constitutional Law & Administrative Justice in Bangladesh — Study Guide',
        author: 'Dr. Mohammad Hossain',
        supervisor: '',
        keywords: 'Constitutional Law, Bangladesh Law, Judicial Review, Fundamental Rights, LLB',
        description: 'Structured casebook and statutory commentary tailored for LL.B. (Hons.) undergraduate coursework.',
        facultyId: facultyIds.FL,
        departmentId: deptIds.LAW,
        programId: programIds.LLB,
        batchId: batchIds['LLB:14th Batch'],
        year: 2025,
        fileName: 'LAW_Constitutional_Law_Study_Guide.pdf',
        storedFileName: 'seed_elib_law_guide.pdf',
        downloads: 37,
      },
    ];

    for (const item of sampleResources) {
      const size = ensureSamplePdf(item.storedFileName, item.title, [
        `Category: ${item.libraryType === 'e-library' ? 'e-Library' : 'Digital Library'} (${item.resourceType})`,
        `Author: ${item.author}`,
        item.supervisor ? `Supervisor: ${item.supervisor}` : 'Published Resource',
        `Keywords: ${item.keywords}`,
        `Publication Year: ${item.year}`,
        `Summary: ${item.description}`,
      ]);
      insertResource.run(
        item.libraryType,
        item.resourceType,
        item.title,
        item.author,
        item.supervisor,
        item.keywords,
        item.description,
        item.facultyId,
        item.departmentId,
        item.programId,
        item.batchId,
        item.year,
        item.fileName,
        item.storedFileName,
        'application/pdf',
        size,
        null,
        item.downloads
      );
    }
  } else {
    // Ensure any seeded PDF files exist on disk if uploads folder was cleaned
    const seededRows = db
      .prepare(
        `SELECT title, library_type, resource_type, author, supervisor, keywords, publication_year, description, stored_file_name
         FROM digital_resources WHERE stored_file_name LIKE 'seed_%'`
      )
      .all() as Array<{
      title: string;
      library_type: string;
      resource_type: string;
      author: string;
      supervisor: string;
      keywords: string;
      publication_year: number;
      description: string;
      stored_file_name: string;
    }>;

    for (const row of seededRows) {
      ensureSamplePdf(row.stored_file_name, row.title, [
        `Category: ${row.library_type === 'e-library' ? 'e-Library' : 'Digital Library'} (${row.resource_type})`,
        `Author: ${row.author}`,
        row.supervisor ? `Supervisor: ${row.supervisor}` : 'Published Resource',
        `Keywords: ${row.keywords}`,
        `Publication Year: ${row.publication_year}`,
        `Summary: ${row.description}`,
      ]);
    }
  }

  // Ensure a default Administrator account exists out of the box (never overwrites an existing admin's changed password)
  const defaultAdminEmail = (
    process.env.ADMIN_EMAIL?.trim() || 'library@pundrauniversity.edu.bd'
  ).toLowerCase();
  const initialAdminPassword =
    process.env.ADMIN_INITIAL_PASSWORD?.trim() || 'Admin@123';

  const existingAdminCount = (
    db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get() as {
      count: number;
    }
  ).count;

  if (existingAdminCount === 0) {
    const hash = hashPassword(initialAdminPassword);
    db.prepare(
      `INSERT OR IGNORE INTO users (
        role, university_id, full_name, email, phone, password_hash,
        verification_status, ums_matched, designation, verified_at, updated_at
      ) VALUES (
        'admin', 'PUB-LIB-ADM-01', 'Md. Rafiqul Islam', ?, '+880 1713-377076', ?,
        'Verified', 1, 'Chief Librarian', datetime('now'), '2026-01-01T00:00:00.000Z'
      )`
    ).run(defaultAdminEmail, hash);
  }
}

seedRelationalData();
