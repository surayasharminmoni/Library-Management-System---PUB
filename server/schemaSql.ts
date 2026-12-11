export const SCHEMA_SQL = `-- Pundra University Central Library & UMS Relational Schema (SQLite / ANSI SQL)
-- Enforces referential integrity via PRIMARY KEY, FOREIGN KEY, UNIQUE, and CHECK constraints.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS faculties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  dean_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  faculty_id INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  head_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (faculty_id) REFERENCES faculties(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  stream TEXT NOT NULL DEFAULT 'Regular' CHECK (stream IN ('HSC', 'Diploma', 'Regular')),
  degree_level TEXT NOT NULL CHECK (degree_level IN ('Undergraduate', 'Postgraduate')),
  duration_years INTEGER NOT NULL CHECK (duration_years BETWEEN 1 AND 6),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  program_id INTEGER NOT NULL,
  batch_name TEXT NOT NULL,
  intake_session TEXT NOT NULL,
  admission_year INTEGER NOT NULL CHECK (admission_year BETWEEN 2010 AND 2100),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (program_id, batch_name),
  FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS ums_teachers (
  teacher_id TEXT PRIMARY KEY,
  short_code TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL,
  department_id INTEGER NOT NULL,
  designation TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  office TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'On Leave', 'Inactive')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS ums_students (
  student_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  father_name TEXT NOT NULL,
  father_phone TEXT NOT NULL,
  mother_name TEXT NOT NULL DEFAULT '',
  mother_phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  program_id INTEGER NOT NULL,
  batch_id INTEGER NOT NULL,
  section TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive', 'Graduated', 'Suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
  university_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'Pending' CHECK (verification_status IN ('Verified', 'Pending', 'Rejected')),
  ums_matched INTEGER NOT NULL DEFAULT 0 CHECK (ums_matched IN (0, 1)),
  faculty_id INTEGER,
  department_id INTEGER,
  program_id INTEGER,
  batch_id INTEGER,
  designation TEXT,
  section TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  verified_at TEXT,
  FOREIGN KEY (faculty_id) REFERENCES faculties(id) ON DELETE SET NULL ON UPDATE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL ON UPDATE CASCADE,
  FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE SET NULL ON UPDATE CASCADE,
  FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS digital_resources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  library_type TEXT NOT NULL CHECK (library_type IN ('e-library', 'digital-library')),
  resource_type TEXT NOT NULL CHECK (
    resource_type IN (
      'e-Book',
      'Journal',
      'Lecture Note',
      'Course Material',
      'Thesis',
      'Project Report',
      'Research Paper'
    )
  ),
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  supervisor TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  faculty_id INTEGER NOT NULL,
  department_id INTEGER NOT NULL,
  program_id INTEGER NOT NULL,
  batch_id INTEGER,
  publication_year INTEGER NOT NULL CHECK (publication_year BETWEEN 1950 AND 2100),
  file_name TEXT NOT NULL,
  stored_file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  uploaded_by INTEGER,
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (faculty_id) REFERENCES faculties(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (program_id) REFERENCES programs(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL ON UPDATE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS one_time_passwords (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL CHECK (role IN ('student', 'teacher')),
  university_id TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  issued_by INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (issued_by) REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_departments_faculty ON departments(faculty_id);
CREATE INDEX IF NOT EXISTS idx_programs_department ON programs(department_id);
CREATE INDEX IF NOT EXISTS idx_batches_program ON batches(program_id);
CREATE INDEX IF NOT EXISTS idx_ums_students_filters ON ums_students(program_id, batch_id, section, status);
CREATE INDEX IF NOT EXISTS idx_ums_teachers_department ON ums_teachers(department_id);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, verification_status);
CREATE INDEX IF NOT EXISTS idx_otp_lookup ON one_time_passwords(role, university_id, used_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_resources_library_type ON digital_resources(library_type, resource_type);
CREATE INDEX IF NOT EXISTS idx_resources_taxonomy ON digital_resources(faculty_id, department_id, program_id, batch_id);
CREATE INDEX IF NOT EXISTS idx_resources_title ON digital_resources(title);
`;
