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

function seedRelationalData(): void {
  const facultyCount = (
    db.prepare('SELECT COUNT(*) AS count FROM faculties').get() as { count: number }
  ).count;

  if (facultyCount === 0) {
    // 1. Faculties
    const insertFaculty = db.prepare(
      'INSERT INTO faculties (code, name, dean_name) VALUES (?, ?, ?)'
    );
    const fseId = Number(
      insertFaculty.run(
        'FSE',
        'Faculty of Science & Engineering',
        'Prof. Dr. Md. Rafiqul Islam'
      ).lastInsertRowid
    );
    const fbsId = Number(
      insertFaculty.run(
        'FBS',
        'Faculty of Business Studies',
        'Prof. Dr. Shahana Parvin'
      ).lastInsertRowid
    );
    const fhssId = Number(
      insertFaculty.run(
        'FHSS',
        'Faculty of Humanities & Social Sciences',
        'Prof. Dr. Abdul Karim'
      ).lastInsertRowid
    );

    // 2. Departments
    const insertDept = db.prepare(
      'INSERT INTO departments (faculty_id, code, name, head_name) VALUES (?, ?, ?, ?)'
    );
    const cseDeptId = Number(
      insertDept.run(
        fseId,
        'CSE',
        'Computer Science & Engineering',
        'Dr. Md. Ashraful Islam'
      ).lastInsertRowid
    );
    const eeeDeptId = Number(
      insertDept.run(
        fseId,
        'EEE',
        'Electrical & Electronic Engineering',
        'Dr. Md. Kamrul Hasan'
      ).lastInsertRowid
    );
    const ceDeptId = Number(
      insertDept.run(
        fseId,
        'CE',
        'Civil Engineering',
        'Engr. Md. Tareq Aziz'
      ).lastInsertRowid
    );
    const bbaDeptId = Number(
      insertDept.run(
        fbsId,
        'BBA',
        'Business Administration',
        'Dr. Nusrat Jahan'
      ).lastInsertRowid
    );
    const engDeptId = Number(
      insertDept.run(
        fhssId,
        'ENG',
        'English',
        'Prof. Farhana Sultana'
      ).lastInsertRowid
    );
    const lawDeptId = Number(
      insertDept.run(
        fhssId,
        'LAW',
        'Law',
        'Dr. Mohammad Hossain'
      ).lastInsertRowid
    );

    // 3. Programs
    const insertProgram = db.prepare(
      'INSERT INTO programs (department_id, code, name, degree_level, duration_years) VALUES (?, ?, ?, ?, ?)'
    );
    const bscCseId = Number(
      insertProgram.run(
        cseDeptId,
        'BSC-CSE',
        'B.Sc. in Computer Science & Engineering',
        'Undergraduate',
        4
      ).lastInsertRowid
    );
    const bscEeeId = Number(
      insertProgram.run(
        eeeDeptId,
        'BSC-EEE',
        'B.Sc. in Electrical & Electronic Engineering',
        'Undergraduate',
        4
      ).lastInsertRowid
    );
    const bscCeId = Number(
      insertProgram.run(
        ceDeptId,
        'BSC-CE',
        'B.Sc. in Civil Engineering',
        'Undergraduate',
        4
      ).lastInsertRowid
    );
    const bbaProgId = Number(
      insertProgram.run(
        bbaDeptId,
        'BBA',
        'Bachelor of Business Administration (BBA)',
        'Undergraduate',
        4
      ).lastInsertRowid
    );
    const mbaProgId = Number(
      insertProgram.run(
        bbaDeptId,
        'MBA',
        'Master of Business Administration (MBA)',
        'Postgraduate',
        2
      ).lastInsertRowid
    );
    const baEngId = Number(
      insertProgram.run(
        engDeptId,
        'BA-ENG',
        'B.A. (Hons.) in English',
        'Undergraduate',
        4
      ).lastInsertRowid
    );
    const llbProgId = Number(
      insertProgram.run(
        lawDeptId,
        'LLB',
        'LL.B. (Hons.)',
        'Undergraduate',
        4
      ).lastInsertRowid
    );

    // 4. Batches
    const insertBatch = db.prepare(
      'INSERT INTO batches (program_id, batch_name, intake_session, admission_year) VALUES (?, ?, ?, ?)'
    );
    const cse16Id = Number(insertBatch.run(bscCseId, '16th Batch', 'Fall 2022', 2022).lastInsertRowid);
    const cse17Id = Number(insertBatch.run(bscCseId, '17th Batch', 'Spring 2023', 2023).lastInsertRowid);
    const cse18Id = Number(insertBatch.run(bscCseId, '18th Batch', 'Summer 2023', 2023).lastInsertRowid);
    const eee14Id = Number(insertBatch.run(bscEeeId, '14th Batch', 'Spring 2023', 2023).lastInsertRowid);
    const ce12Id = Number(insertBatch.run(bscCeId, '12th Batch', 'Fall 2022', 2022).lastInsertRowid);
    const bba20Id = Number(insertBatch.run(bbaProgId, '20th Batch', 'Spring 2024', 2024).lastInsertRowid);
    const mba10Id = Number(insertBatch.run(mbaProgId, '10th Batch', 'Summer 2025', 2025).lastInsertRowid);
    const eng15Id = Number(insertBatch.run(baEngId, '15th Batch', 'Fall 2023', 2023).lastInsertRowid);
    const law11Id = Number(insertBatch.run(llbProgId, '11th Batch', 'Spring 2023', 2023).lastInsertRowid);

    // 5. UMS Teachers
    const insertTeacher = db.prepare(
      `INSERT INTO ums_teachers (teacher_id, full_name, department_id, designation, email, phone, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const teachers: Array<[string, string, number, string, string, string, string]> = [
      ['PUB-T-1001', 'Dr. Md. Ashraful Islam', cseDeptId, 'Professor & Head', 'ashraful.cse@pundrauniversity.edu.bd', '01711-234501', 'Active'],
      ['PUB-T-1002', 'Md. Mahmudul Hasan', cseDeptId, 'Assistant Professor', 'mahmudul.cse@pundrauniversity.edu.bd', '01712-345602', 'Active'],
      ['PUB-T-1003', 'Farjana Yasmin', eeeDeptId, 'Lecturer', 'farjana.eee@pundrauniversity.edu.bd', '01715-456703', 'Active'],
      ['PUB-T-1004', 'Dr. Nusrat Jahan', bbaDeptId, 'Associate Professor', 'nusrat.bba@pundrauniversity.edu.bd', '01819-567804', 'Active'],
      ['PUB-T-1005', 'Engr. Md. Tareq Aziz', ceDeptId, 'Assistant Professor', 'tareq.ce@pundrauniversity.edu.bd', '01911-678905', 'Active'],
      ['PUB-T-1006', 'Sadia Afrin', engDeptId, 'Lecturer', 'sadia.eng@pundrauniversity.edu.bd', '01718-789006', 'On Leave'],
    ];
    for (const row of teachers) {
      insertTeacher.run(...row);
    }

    // 6. UMS Students
    const insertStudent = db.prepare(
      `INSERT INTO ums_students
       (student_id, full_name, phone, father_name, father_phone, email, program_id, batch_id, section, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const students: Array<[string, string, string, string, string, string, number, number, string, string]> = [
      ['0322310205101038', 'Suraya Sharmin Moni Sinthia', '01724-881038', 'Md. Shahinur Rahman', '01712-441038', 'sinthia.cse@pundrauniversity.edu.bd', bscCseId, cse17Id, 'A', 'Active'],
      ['0322310205101041', 'Md. Ahsanur Rahaman', '01751-992041', 'Md. Abdur Rahim', '01711-332041', 'ahsanur.cse@pundrauniversity.edu.bd', bscCseId, cse17Id, 'A', 'Active'],
      ['0322310205101042', 'Tanvir Ahmed Chowdhury', '01842-661042', 'Md. Nazrul Islam', '01715-221042', 'tanvir.cse@pundrauniversity.edu.bd', bscCseId, cse17Id, 'A', 'Active'],
      ['0322310205101043', 'Nusrat Jahan Mim', '01914-773043', 'Md. Mizanur Rahman', '01716-553043', 'mim.cse@pundrauniversity.edu.bd', bscCseId, cse17Id, 'B', 'Active'],
      ['0322310205101044', 'Rakibul Hasan', '01763-884044', 'Md. Shafiqul Islam', '01719-664044', 'rakibul.cse@pundrauniversity.edu.bd', bscCseId, cse17Id, 'B', 'Active'],
      ['0322310205101045', 'Mehedi Hasan Shuvo', '01789-551045', 'Md. Habibur Rahman', '01714-112045', 'shuvo.cse@pundrauniversity.edu.bd', bscCseId, cse17Id, 'B', 'Inactive'],
      ['0322210205101012', 'Farhana Akter', '01733-412012', 'Md. Fazlul Haque', '01711-902012', 'farhana.cse16@pundrauniversity.edu.bd', bscCseId, cse16Id, 'A', 'Graduated'],
      ['0322210205101018', 'Sabbir Hossain', '01811-523018', 'Md. Jahangir Alam', '01712-813018', 'sabbir.cse16@pundrauniversity.edu.bd', bscCseId, cse16Id, 'A', 'Active'],
      ['0322320205101051', 'Tasmia Tabassum', '01777-234051', 'Md. Nurul Amin', '01713-734051', 'tasmia.cse18@pundrauniversity.edu.bd', bscCseId, cse18Id, 'A', 'Active'],
      ['0322320205101055', 'Ariful Islam', '01925-645055', 'Md. Shamsul Alam', '01718-845055', 'ariful.cse18@pundrauniversity.edu.bd', bscCseId, cse18Id, 'B', 'Active'],
      ['0322310305102011', 'Ashikur Rahman', '01744-118011', 'Md. Lutfor Rahman', '01715-918011', 'ashikur.eee@pundrauniversity.edu.bd', bscEeeId, eee14Id, 'A', 'Active'],
      ['0322310305102014', 'Jannatul Ferdous', '01855-229014', 'Md. Anwar Hossain', '01717-329014', 'jannatul.eee@pundrauniversity.edu.bd', bscEeeId, eee14Id, 'A', 'Active'],
      ['0322310305102019', 'Kamrul Islam', '01762-339019', 'Md. Delwar Hossain', '01716-439019', 'kamrul.eee@pundrauniversity.edu.bd', bscEeeId, eee14Id, 'B', 'Suspended'],
      ['0322210405103005', 'Mahfuzur Rahman', '01721-512005', 'Md. Mokhlesur Rahman', '01711-612005', 'mahfuz.ce@pundrauniversity.edu.bd', bscCeId, ce12Id, 'A', 'Active'],
      ['0322210405103009', 'Sharmin Sultana', '01933-623009', 'Md. Rezaul Karim', '01712-723009', 'sharmin.ce@pundrauniversity.edu.bd', bscCeId, ce12Id, 'A', 'Active'],
      ['0322410105201021', 'Nafisa Anjum', '01781-734021', 'Md. Tariqul Islam', '01713-834021', 'nafisa.bba@pundrauniversity.edu.bd', bbaProgId, bba20Id, 'A', 'Active'],
      ['0322410105201026', 'Sajidul Islam', '01866-845026', 'Md. Moniruzzaman', '01714-945026', 'sajidul.bba@pundrauniversity.edu.bd', bbaProgId, bba20Id, 'B', 'Active'],
      ['0322520105202003', 'Sumaiya Rahman', '01794-956003', 'Md. Golam Mostafa', '01719-156003', 'sumaiya.mba@pundrauniversity.edu.bd', mbaProgId, mba10Id, 'A', 'Active'],
      ['0322310505301010', 'Maliha Tasnim', '01752-167010', 'Md. Ekramul Haque', '01718-267010', 'maliha.eng@pundrauniversity.edu.bd', baEngId, eng15Id, 'A', 'Active'],
      ['0322310605302007', 'Imran Hossain', '01918-278007', 'Md. Solaiman Ali', '01715-378007', 'imran.law@pundrauniversity.edu.bd', llbProgId, law11Id, 'A', 'Active'],
    ];
    for (const row of students) {
      insertStudent.run(...row);
    }

    // 7. Seed initial verified sample e-Library & Digital Library resources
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
        facultyId: fseId,
        departmentId: cseDeptId,
        programId: bscCseId,
        batchId: cse17Id,
        year: 2026,
        fileName: 'CSE17_Thesis_Crop_Disease_Detection_CNN.pdf',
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
        facultyId: fseId,
        departmentId: cseDeptId,
        programId: bscCseId,
        batchId: cse17Id,
        year: 2026,
        fileName: 'CSE17_Project_Smart_UMS_Library_Portal.pdf',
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
        facultyId: fseId,
        departmentId: eeeDeptId,
        programId: bscEeeId,
        batchId: eee14Id,
        year: 2025,
        fileName: 'EEE14_Thesis_IoT_Solar_Microgrid.pdf',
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
        facultyId: fseId,
        departmentId: ceDeptId,
        programId: bscCeId,
        batchId: ce12Id,
        year: 2025,
        fileName: 'CE12_Research_Seismic_RC_Frames_Bogura.pdf',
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
        facultyId: fbsId,
        departmentId: bbaDeptId,
        programId: bbaProgId,
        batchId: bba20Id,
        year: 2026,
        fileName: 'BBA20_Thesis_MFS_SME_Bogura.pdf',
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
        facultyId: fhssId,
        departmentId: engDeptId,
        programId: baEngId,
        batchId: eng15Id,
        year: 2025,
        fileName: 'ENG15_Research_Postcolonial_Ecocriticism.pdf',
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
        facultyId: fseId,
        departmentId: cseDeptId,
        programId: bscCseId,
        batchId: cse17Id,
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
        facultyId: fseId,
        departmentId: cseDeptId,
        programId: bscCseId,
        batchId: cse18Id,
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
        facultyId: fseId,
        departmentId: cseDeptId,
        programId: bscCseId,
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
        facultyId: fseId,
        departmentId: eeeDeptId,
        programId: bscEeeId,
        batchId: eee14Id,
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
        facultyId: fbsId,
        departmentId: bbaDeptId,
        programId: bbaProgId,
        batchId: bba20Id,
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
        facultyId: fhssId,
        departmentId: lawDeptId,
        programId: llbProgId,
        batchId: law11Id,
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

  // If ADMIN_INITIAL_PASSWORD is provided via server env, ensure admin user is synced securely
  const envAdminPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  const envAdminEmail = (
    process.env.ADMIN_EMAIL?.trim() || 'library@pundrauniversity.edu.bd'
  ).toLowerCase();

  if (envAdminPass && envAdminPass.length >= 6) {
    const existingAdmin = db
      .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
      .get() as { id: number } | undefined;
    const hash = hashPassword(envAdminPass);
    if (!existingAdmin) {
      db.prepare(
        `INSERT INTO users (
          role, university_id, full_name, email, phone, password_hash,
          verification_status, ums_matched, designation, verified_at
        ) VALUES ('admin', 'PUB-LIB-ADM-01', 'Md. Rafiqul Islam', ?, '+880 1713-377076', ?, 'Verified', 1, 'Chief Librarian', datetime('now'))`
      ).run(envAdminEmail, hash);
    } else {
      db.prepare(
        `UPDATE users SET email = ?, password_hash = ?, verification_status = 'Verified' WHERE id = ?`
      ).run(envAdminEmail, hash, existingAdmin.id);
    }
  }
}

seedRelationalData();
