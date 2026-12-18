# Project Description — Pundra University Central Library Management System (PUB-LMS)

**Institution:** Pundra University of Science & Technology (PUB), Gokul, Bogura, Bangladesh  
**System Name:** Pundra University Central Library Management System (PUB-LMS)  
**Document Scope:** Complete A-to-Z Functional, Architectural, Security, Database, API, and Codebase Specification  

---

## Table of Contents

- [Part 1: Executive Overview, Problem Statement & Objectives](#part-1-executive-overview-problem-statement--objectives)
- [Part 2: High-Level System Architecture & Data Flow](#part-2-high-level-system-architecture--data-flow)
- [Part 3: University Academic Hierarchy & Official Seeded Dataset](#part-3-university-academic-hierarchy--official-seeded-dataset)
- [Part 4: User Roles, Portals & Access Control Matrix (RBAC)](#part-4-user-roles-portals--access-control-matrix-rbac)
- [Part 5: Authentication, Real UIMS Verification & Admin OTP Lifecycle](#part-5-authentication-real-uims-verification--admin-otp-lifecycle)
- [Part 6: Cryptography, Strong Password Policy & Security Hardening](#part-6-cryptography-strong-password-policy--security-hardening)
- [Part 7: Real-Time Cross-Device Synchronization Engine](#part-7-real-time-cross-device-synchronization-engine)
- [Part 8: Administrator Console — Complete Module Breakdown (18 Modules)](#part-8-administrator-console--complete-module-breakdown-18-modules)
- [Part 9: Teacher Portal (6 Modules) & Student Portal (11 Modules)](#part-9-teacher-portal-6-modules--student-portal-11-modules)
- [Part 10: e-Library, Digital Library & Academic Search Engine](#part-10-e-library-digital-library--academic-search-engine)
- [Part 11: Database Design (Relational SQLite + Cloud Firestore)](#part-11-database-design-relational-sqlite--cloud-firestore)
- [Part 12: Complete REST API Specification](#part-12-complete-rest-api-specification)
- [Part 13: Complete Source Code Map (File-by-File Guide)](#part-13-complete-source-code-map-file-by-file-guide)
- [Part 14: End-to-End Verification Checklist & Deployment Model](#part-14-end-to-end-verification-checklist--deployment-model)

---

## Part 1: Executive Overview, Problem Statement & Objectives

### 1.1 Project Overview
The **Pundra University Central Library Management System (PUB-LMS)** is a full-stack web platform engineered to digitize and unify every operation of a modern university library. Instead of separating physical book circulation, digital thesis/e-book repositories, and student/faculty identity verification into disconnected tools, PUB-LMS brings them together into one cohesive system with three role-specific portals (**Administrator**, **Teacher**, and **Student**) backed by a relational SQLite database and real-time Firebase Firestore cloud synchronization.

### 1.2 Problems Solved
1. **Unverified Library Accounts:** Traditional library portals allow open sign-up with fake IDs. PUB-LMS enforces **real-time University Information Management System (UIMS)** lookup combined with **Admin-issued One-Time Passwords (OTPs)**.
2. **Disconnected Physical & Digital Holdings:** Books, printed journals, and theses are often tracked separately from downloadable e-Books, lecture notes, and research PDFs. PUB-LMS manages both physical circulation and digital PDF repositories under one unified taxonomy.
3. **Manual Fine & Overdue Tracking:** Librarians spend hours tracking late returns, computing daily fines, and contacting borrowers. PUB-LMS automates fine calculation, tracks payment ledgers, and generates follow-up notices.
4. **Device & Refresh Friction:** Single-machine databases fail when a user activates an account on one device and signs in on another, or refreshes the browser. PUB-LMS solves this with `HttpOnly` server-verified cookies and bidirectional SQLite ↔ Firestore real-time synchronization.
5. **Slow Academic Reporting:** Generating batch-wise student directories or circulation reports manually is error-prone. PUB-LMS exports formatted **PDF**, **Microsoft Word (`.docx`)**, **CSV**, and **A4 Print** reports on demand.

### 1.3 Core Objectives
- Enforce institutional identity verification against live UIMS records before granting portal access.
- Provide dedicated, clutter-free portals for **Admins (`/admin`)**, **Teachers (`/`)**, and **Students (`/`)**.
- Maintain strong security standards: salted `scrypt` hashing, strict password complexity, single-use OTPs, `HttpOnly` session cookies, CSRF protection, and immediate session revocation.
- Deliver real-time synchronization across multiple devices and browsers without data drift.
- Reflect Pundra University's authentic academic structure (Faculties, Departments, HSC/Diploma Programs, Batches, CSE Faculty, and CSE HSC 22nd Batch Students).

---

## Part 2: High-Level System Architecture & Data Flow

PUB-LMS follows a **three-tier hybrid architecture** combining fast local relational SQL queries with cloud-backed real-time persistence:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                     PRESENTATION TIER (React 19 SPA)                    │
│  • Vite 8 + TypeScript + Tailwind CSS v4 + Motion + Recharts            │
│  • Route Split: "/" (Student/Teacher)  |  "/admin" (Administrator)      │
│  • Context Providers: AuthContext, LibraryContext, PushNotification,    │
│    MemberHelpDeskContext                                                │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
          JSON REST API + Multipart PDF Upload + HttpOnly Cookie
                                    │
┌───────────────────────────────────▼─────────────────────────────────────┐
│                  APPLICATION TIER (Express 4 + Node 22)                 │
│  • server.ts (Node dev/prod)  |  api/index.ts (Vercel Serverless)       │
│  • Middleware: Cookie/Bearer Auth, CSRF Header Guard, Live UIMS Guard   │
│  • Route Modules: authRoutes.ts, umsRoutes.ts, resourcesRoutes.ts       │
│  • Validation: Strict Zod Schemas + Multer PDF Verification             │
└───────────────┬─────────────────────────────────────────┬───────────────┘
                │                                         │
                ▼                                         ▼
┌───────────────────────────────┐         ┌───────────────────────────────┐
│   LOCAL RELATIONAL ENGINE     │         │   REAL-TIME CLOUD SYNC        │
│   Node built-in SQLite        │◄───────►│   Firebase Firestore          │
│   data/pub_library.sqlite     │ Live    │   • server/cloudSync.ts       │
│   • 10 normalized SQL tables  │ Sync    │   • src/services/firestoreSync│
│   • Foreign keys + CHECKs     │ Listeners   • onSnapshot + fresh pulls  │
│   • Fast SQL filtering/joins  │ & Push  │   • Cross-device consistency  │
└───────────────────────────────┘         └───────────────────────────────┘
```

### How Requests Flow from Start to Finish
1. **Page Load:** The browser loads the React SPA from Express/Vite (`server.ts`).
2. **Session Restore:** `AuthContext` sends `GET /api/auth/me` with `credentials: 'include'`. Express reads the `pub_lib_session` cookie, checks `auth_sessions` (syncing from Firestore if needed), verifies the user is still `Verified` and not `Suspended` in UIMS, and returns the sanitized user object.
3. **Protected Action:** Any state-changing request (e.g., issuing an OTP, changing password, uploading a PDF, updating UIMS status) passes through `requireAuth`, `requireRoles(...)`, and `Zod` validation.
4. **Atomic Write + Cloud Push:** The backend updates SQLite immediately and pushes the updated record to Firestore (`pushUserToCloudByUniversityId`, `pushOtpToCloudById`, `pushSessionToCloud`, `pushUmsStudentToCloud`, `pushUmsTeacherToCloud`).
5. **Real-Time Propagation:** Other running instances or browser clients receive the change via Firestore `onSnapshot` listeners or fresh server-side pulls on login.

---

## Part 3: University Academic Hierarchy & Official Seeded Dataset

The relational database (`server/db.ts`) is pre-seeded with Pundra University of Science & Technology's real academic taxonomy and departmental rosters:

| Academic Entity | Seeded Count | Key Details |
| :--- | :---: | :--- |
| **Faculties** | **4** | Faculty of Science & Engineering (`FSE`), Business Studies (`FBS`), Humanities & Social Sciences (`FHSS`), Law (`FL`) |
| **Departments** | **12** | `CSE`, `EEE`, `CE`, `MPH`, `BBA`, `ENG`, `IS`, `EDU`, `BNG`, `JMS`, `DS`, `LAW` |
| **Programs** | **23** | Separate **HSC** and **Diploma** streams for Engineering (`BSC-CSE-HSC`, `BSC-CSE-DIP`, `BSC-EEE-HSC`, `BSC-EEE-DIP`, `BSC-CE-HSC`, `BSC-CE-DIP`), plus Undergraduate & Postgraduate (`Regular`) programs |
| **Batches** | **156** | Structured intake cohorts (e.g., HSC 22nd–29th Batches, Diploma 16th–23rd Batches) with intake sessions and admission years |
| **UIMS Teachers** | **28** | Includes **20 official CSE Faculty Members** (imported from `CSE Faculties.json`) with short codes, designations, emails, phones, and office numbers, plus faculty from other departments |
| **UIMS Students** | **41** | Includes **20 official CSE HSC 22nd Batch Students** (imported from `22th_batch.json`) with Student ID, full name, phone, father/mother contact info, email, section, and status, plus students across other departments |
| **Digital Resources** | **12** | Pre-generated valid PDF files in `uploads/` spanning both **e-Library** and **Digital Library** categories |
| **Default Admin** | **1** | `PUB-LIB-ADM-01` — Md. Rafiqul Islam (`library@pundrauniversity.edu.bd`, Chief Librarian) |

---

## Part 4: User Roles, Portals & Access Control Matrix (RBAC)

| Capability / Module | Administrator (`/admin`) | Teacher (`/`) | Student (`/`) |
| :--- | :---: | :---: | :---: |
| Sign In via Dedicated Admin Portal (`/admin`) | ✅ | ❌ | ❌ |
| Sign In / Activate via Student & Teacher Portal (`/`) | ❌ | ✅ | ✅ |
| View & Download e-Library & Digital Library PDFs | ✅ | ✅ | ✅ |
| Upload New PDFs to e-Library & Digital Library | ✅ | ✅ | ❌ |
| Delete Digital Resources | ✅ (Any) | ✅ (Own) | ❌ |
| Academic Search Engine | ✅ | ✅ | ✅ |
| Batch-Wise UIMS Student Report & Exports | ✅ | ✅ | ❌ |
| UIMS Directory Management (Add Student/Teacher, Status Control) | ✅ | ❌ | ❌ |
| Live UIMS ID Verification Lookup & Account Moderation | ✅ | ❌ | ❌ |
| Issue Admin One-Time Passwords (OTPs) | ✅ | ❌ | ❌ |
| Manage Physical Books, Categories, Journals, Thesis | ✅ | ❌ | ❌ |
| Issue Books, Process Returns, Manage Fines & Payments | ✅ | ❌ | ❌ |
| Manage Library Members & Broadcast Notifications | ✅ | ❌ | ❌ |
| Browse Physical Catalog, Wishlist & Place Holds | ✅ | ❌ | ✅ |
| View Personal Borrowed Books, History, Dues & Digital ID Card | ❌ | ❌ | ✅ |
| Student AI Help Desk Assistant | ❌ | ❌ | ✅ |
| Edit Own Profile / Change Own Password | ✅ | ✅ (Password) | ✅ (Password) |
| Configure Library Policies & Add New Administrators | ✅ | ❌ | ❌ |

---

## Part 5: Authentication, Real UIMS Verification & Admin OTP Lifecycle

PUB-LMS completely disables unverified public self-registration (`POST /api/auth/register` and `POST /api/auth/setup-admin` intentionally return `403 Forbidden`). Every account follows a strict institutional verification workflow:

### 5.1 Student & Teacher Account Activation Flow
```text
[1. Enter University ID on "/"]
        │
        ▼  POST /api/auth/check-ums
[2. Backend queries live ums_students / ums_teachers]
        ├── Not found ──► "Invalid ID" (Blocked)
        ├── Student Status == "Suspended" ──► Blocked
        └── Active match ──► Displays official UIMS profile
                                │
   ┌────────────────────────────┴────────────────────────────┐
   ▼ (Already Activated)                                     ▼ (First Time / Reset)
[Sign In with Password]                     [Admin issues 8-char OTP in UIMS & Verification]
                                                             │  POST /api/ums/otp/issue
                                                             ▼
                                            [User enters OTP on "/" -> POST /api/auth/verify-otp]
                                                             │  Validates scrypt hash, expiry (24h),
                                                             │  max attempts (5), live UIMS match
                                                             ▼
                                            [Server issues 10-min signed setupToken]
                                                             │
                                                             ▼
                                            [User sets Strong Password -> POST /api/auth/complete-otp-setup]
                                                             │  Enforces 8+, A-Z, a-z, 0-9, special char
                                                             │  Marks OTP used + hashes password (scrypt)
                                                             │  Saves to SQLite + pushes to Firestore
                                                             ▼
                                            [Account is Verified & Ready to Sign In on Any Device]
```

### 5.2 Administrator Authentication & Multi-Admin Lifecycle
- **Login Route:** Administrators sign in exclusively at `/admin`.
- **Clean Login Input:** The email input uses a neutral placeholder (`Enter admin email address`) without exposing internal credentials in the UI, and protects against browser autofill inserting stale saved passwords or washing out the password visibility toggle.
- **Default Account:** Seeded automatically on first boot (`library@pundrauniversity.edu.bd` / `Admin@123`, ID `PUB-LIB-ADM-01`) without ever overwriting an existing admin's updated password.
- **Settings Management:** Inside **Settings**, logged-in administrators can:
  1. Change their own password (requires current password + strong new password).
  2. Add new Administrator accounts (auto-generates sequential IDs like `PUB-LIB-ADM-02`, enforces strong password, syncs instantly to Firestore).

### 5.3 Real-Time UIMS Enforcement & Session Revocation
- **During Account Moderation (`PATCH /api/ums/users/:id/verification`):** An account can only be marked `Verified` if a live, non-suspended matching record exists in `ums_students` or `ums_teachers`.
- **During Login (`POST /api/auth/login`) & Active Session Checks (`middleware.ts`):** On every authenticated request, the server verifies that the session token hash exists in `auth_sessions`, the user's status is `Verified`, and (for students) the live UIMS status is not `Suspended`.
- **Instant Revocation:** If an Admin downgrades a user to `Pending` or `Rejected`, or changes a student's UIMS status to `Suspended`, all active session hashes for that user are immediately deleted from both SQLite and Firestore across all devices.

---

## Part 6: Cryptography, Strong Password Policy & Security Hardening

| Security Control | Implementation Details |
| :--- | :--- |
| **Password Hashing** | Node `crypto.scryptSync` with 16-byte random salt and 64-byte derived key (`scrypt$<salt>$<hex>`), verified via `crypto.timingSafeEqual`. Plaintext passwords are never stored in SQLite or Firestore. |
| **Strong Password Enforcement** | Enforced identically on both frontend (`src/utils/passwordStrength.ts` + `PasswordStrengthChecklist.tsx`) and backend (`strongPasswordSchema` in `authRoutes.ts`): minimum 8 characters, at least 1 uppercase (`A-Z`), 1 lowercase (`a-z`), 1 digit (`0-9`), and 1 special character. |
| **OTP Hashing & Rate Limiting** | Admin-issued 8-character OTPs are normalized and hashed with salted `scrypt`. Each OTP expires in 24 hours, locks after 5 failed attempts, and is invalidated immediately upon password setup. |
| **Session Tokens & Cookies** | 12-hour HMAC-SHA256 signed tokens stored as SHA-256 hashes in `auth_sessions`. Delivered in `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS; `SameSite=Lax` on localhost) so JavaScript cannot read session cookies and page refresh never logs users out. |
| **CSRF Protection** | Cookie-authenticated mutations require the `X-Requested-With: XMLHttpRequest` header (`hasValidCookieCsrf` in `server/middleware.ts`). |
| **Input & Upload Safety** | All JSON payloads are validated with `Zod`. PDF uploads are restricted by `Multer` size limits, sanitized filenames (`sanitizeDownloadFilename`), path-traversal protection (`resolveSafeUploadPath`), and PDF header validation. |
| **SQL Injection Prevention** | 100% of SQLite queries use parameterized prepared statements (`db.prepare(...).get/all/run(...)`). |
| **Security Headers** | Express sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `1mb` JSON body limits. |

---

## Part 7: Real-Time Cross-Device Synchronization Engine

PUB-LMS uses a dual-layer synchronization architecture so data stays consistent across different browsers, devices, and serverless cold starts:

### 7.1 Backend Auth & UIMS Sync (`server/cloudSync.ts`)
- **Firestore Client:** Authenticates via Firebase Anonymous Auth with `experimentalAutoDetectLongPolling: true` so Node.js connections stay reliable in cloud/container environments.
- **Dual-Channel Resilience:**
  1. **Dedicated Mode (Preferred):** Syncs directly to `portal_accounts`, `portal_otps`, `portal_sessions`, `ums_students_sync`, and `ums_teachers_sync` when `firestore.rules` are published.
  2. **Automatic Fallback Channel:** If dedicated collection rules are not yet deployed in Firebase Console, automatically uses an authenticated fallback sync channel inside `notifications` (`isSystemSync: true`) so cross-device passwords, OTPs, and sessions still work immediately without failing.
- **Timestamp Conflict Resolution:** Every account and OTP update carries an ISO UTC `updatedAt` timestamp. Newer cloud updates safely win over older local rows (`incomingMs >= localMs`).
- **Guaranteed Fresh Login Reads:** On `POST /api/auth/login`, the backend performs both a direct server-side document fetch (`pullAccountFromCloudByKey` using both identifier and resolved `university_id`) and a forced collection sync (`ensureCloudSynced(true)`), guaranteeing sub-second cross-device login right after a password is set or changed on another device.

### 7.2 Frontend Physical Library Sync (`src/services/firestoreSync.ts`)
- Synchronizes physical library collections (`settings`, `categories`, `books`, `journals`, `theses`, `members`, `loans`, `reservations`, `wishlists`, `payments`, `notifications`) in real time using Firestore `onSnapshot` listeners so book availability, issued loans, fines, and notifications update live across admin and student sessions.

---

## Part 8: Administrator Console — Complete Module Breakdown (18 Modules)

| # | Sidebar Label | Source File | What It Does |
| :-: | :--- | :--- | :--- |
| 1 | **Dashboard** | `src/pages/DashboardPage.tsx` | Executive KPI summary cards, interactive Recharts circulation & fine analytics, overdue alerts, and one-click shortcuts to key modules. |
| 2 | **e-Library** | `src/pages/DigitalRepositoryPage.tsx` (`scope="e-library"`) | Manage and read e-Books, Journals, Lecture Notes, and Course Materials with PDF upload, inline reading, download tracking, and taxonomy filters. |
| 3 | **Digital Library** | `src/pages/DigitalRepositoryPage.tsx` (`scope="digital-library"`) | Manage institutional Theses, Project Reports, and Research Papers organized by Faculty, Department, Program, and Batch. |
| 4 | **Academic Search** | `src/pages/AcademicSearchPage.tsx` | Unified multi-criteria search across both e-Library and Digital Library by keyword, author, supervisor, year, and academic hierarchy. |
| 5 | **Student Report (UIMS)** | `src/pages/BatchStudentReportPage.tsx` | Official UIMS batch-wise student directory with cascading Faculty → Department → Program → Batch → Section → Status filters and PDF, Word (`.docx`), CSV, and Print exports. |
| 6 | **UIMS & Verification** | `src/pages/UmsManagementPage.tsx` | Real-time UIMS control center: Live UIMS ID lookup, Admin OTP issuance, Registered Account verification (`Verified`/`Pending`/`Rejected`) with real UIMS match status, inline live Student/Teacher UIMS status updates, and forms to add new UIMS records. |
| 7 | **Books** | `src/pages/BooksPage.tsx` | Physical book inventory CRUD: title, author, ISBN, publisher, edition, category, rack/shelf code, total copies, available copies, and availability filters. |
| 8 | **Categories** | `src/pages/CategoriesPage.tsx` | Manage library subject categories, descriptions, and call-number shelf prefixes. |
| 9 | **Journals** | `src/pages/JournalsPage.tsx` | Catalog printed and subscribed academic journals with publisher, ISSN, volume/issue, subject, and year. |
| 10 | **Thesis** | `src/pages/ThesesPage.tsx` | Research thesis catalog with researcher, supervisor, department, topic sub-category filtering, full CRUD, and CSV export. |
| 11 | **Issue & Return** | `src/pages/IssueReturnPage.tsx` | Issue physical books to verified members (respecting max borrowing limits and available copies), process book returns with automatic overdue fine calculation, and fulfill/cancel reservation holds. |
| 12 | **Members** | `src/pages/MembersPage.tsx` | Manage physical library member records, member codes, department affiliation, contact details, and Active/Inactive status. |
| 13 | **Due & Fines** | `src/pages/DueFinesPage.tsx` | Track overdue loans, auto-calculate per-day fines from library settings, open Follow-Up Mail composer (`FollowUpMailModal.tsx`), and record fine settlements. |
| 14 | **Payments** | `src/pages/PaymentsPage.tsx` | Financial ledger of all paid and pending fine transactions with search, totals, and printable receipts. |
| 15 | **Notifications** | `src/pages/NotificationsPage.tsx` | Send and manage library announcements targeted to All Users, Members, or Admins, with unread counters and mark-as-read controls. |
| 16 | **Reports** | `src/pages/ReportsPage.tsx` | Operational reporting suite generating inventory, circulation, member, and fine revenue summaries in PDF, Word (`.docx`), CSV, and A4 Print formats. |
| 17 | **Admin Profile** | `src/pages/AdminProfilePage.tsx` | Unified administrator identity profile (`PATCH /api/auth/profile`) keeping TopBar, Profile, Settings, SQLite, and Firestore 100% synchronized without exposing editable system IDs. |
| 18 | **Settings** | `src/pages/SettingsPage.tsx` | Configure library name, borrowing duration, daily fine rate, max books per member, audit log, **Change Admin Password**, and **Add Administrator Accounts**. |

---

## Part 9: Teacher Portal (6 Modules) & Student Portal (11 Modules)

### 9.1 Teacher Portal (`/` when signed in as Teacher)
1. **Teacher Dashboard (`TeacherPortalPage.tsx`):** Verified UIMS faculty card (Teacher ID, Short Code, Department, Designation, Office) and quick navigation into digital collections and student reports.
2. **e-Library (`DigitalRepositoryPage.tsx`):** Browse, read, download, and **upload** course materials, lecture notes, e-Books, and journals.
3. **Digital Library (`DigitalRepositoryPage.tsx`):** Browse, read, download, and **upload** theses, project reports, and research papers.
4. **Academic Search (`AcademicSearchPage.tsx`):** Search all digital holdings by topic, author, supervisor, or department.
5. **Student Report (UIMS) (`BatchStudentReportPage.tsx`):** View and export batch-wise UIMS student rosters.
6. **Teacher Profile (`TeacherPortalPage.tsx`):** Inspect verified UIMS credentials and update personal password securely (`POST /api/auth/change-password`).

### 9.2 Student Portal (`/` when signed in as Student)
1. **Dashboard (`MemberPortalPage.tsx`):** Personalized overview of active loans, upcoming due dates, active book holds, pending fines, and quick actions.
2. **e-Library (`DigitalRepositoryPage.tsx`):** Inline PDF reader and download access to e-Books, journals, lecture notes, and course materials.
3. **Digital Library (`DigitalRepositoryPage.tsx`):** Read and download approved research papers, project reports, and theses.
4. **Academic Search (`AcademicSearchPage.tsx`):** Multi-filter search across all digital collections.
5. **Library Catalog (`MemberPortalPage.tsx`):** Search physical books, check live copy counts, add books to personal **Wishlist**, and place **Reservation Holds** when copies are checked out.
6. **Borrowed Books (`MemberPortalPage.tsx`):** View active loans, issue/due dates, days remaining, and overdue alerts.
7. **Borrowing History (`MemberPortalPage.tsx`):** Complete historical record of returned books and borrowing activity.
8. **Dues & Payments (`MemberPortalPage.tsx`):** Breakdown of accrued overdue fines, settled receipts, and pending balances.
9. **Notifications (`MemberPortalPage.tsx`):** Library announcements, hold updates, and due reminders.
10. **AI Help Desk (`MemberHelpDesk.tsx` & `MemberHelpDeskFloatingModal.tsx`):** Built-in conversational library help desk answering catalog availability, borrowing rules, fine calculations, and account guidance.
11. **Student Profile (`MemberPortalPage.tsx`):** Verified UIMS student record, printable **Digital Library ID Card**, and personal strong-password update.

---

## Part 10: e-Library, Digital Library & Academic Search Engine

- **Two Distinct Digital Scopes:**
  - **e-Library (`e-library`):** `e-Book`, `Journal`, `Lecture Note`, `Course Material`
  - **Digital Library (`digital-library`):** `Thesis`, `Project Report`, `Research Paper`
- **Upload Workflow (`POST /api/resources`):** Authorized Admins and Teachers select the scope, resource type, title, author, optional supervisor, keywords, publication year, and Faculty → Department → Program → Batch taxonomy, then attach a PDF file. Multer stores the file safely under `uploads/` and records metadata in `digital_resources`.
- **Inline Reading & Download Tracking:**
  - `GET /api/resources/:id/view` streams the PDF inline (`Content-Disposition: inline`) for viewing right inside the portal.
  - `GET /api/resources/:id/download` sends a sanitized attachment filename and atomically increments `download_count`.
- **Academic Search (`AcademicSearchPage.tsx`):** Allows all verified roles to filter across both scopes simultaneously using full-text query matching (title, author, supervisor, keywords) combined with cascading academic filters.

---

## Part 11: Database Design (Relational SQLite + Cloud Firestore)

### 11.1 Relational Entity Relationships (SQLite — `server/schema.sql`)
```text
faculties (1) ──< (N) departments (1) ──< (N) programs (1) ──< (N) batches
                         │                      │                     │
                         │                      └────< (N) ums_students (N) >───┘
                         └────< (N) ums_teachers

users (role: admin | teacher | student)
  ├── optionally references faculties, departments, programs, batches
  ├── (1) ──< (N) digital_resources (uploaded_by)
  └── (1) ──< (N) one_time_passwords (issued_by)

auth_sessions (token_hash PK, role, university_id, expires_at)
```

### 11.2 SQLite Tables Summary
1. **`faculties`**: `id`, `code` (UNIQUE), `name` (UNIQUE), `dean_name`, `created_at`
2. **`departments`**: `id`, `faculty_id` (FK), `code` (UNIQUE), `name` (UNIQUE), `head_name`, `created_at`
3. **`programs`**: `id`, `department_id` (FK), `code` (UNIQUE), `name`, `stream` (`HSC`/`Diploma`/`Regular`), `degree_level`, `duration_years`, `created_at`
4. **`batches`**: `id`, `program_id` (FK), `batch_name`, `intake_session`, `admission_year`, `created_at` (`UNIQUE(program_id, batch_name)`)
5. **`ums_teachers`**: `teacher_id` (PK), `short_code`, `full_name`, `department_id` (FK), `designation`, `email` (UNIQUE), `phone`, `office`, `status` (`Active`/`On Leave`/`Inactive`), `created_at`
6. **`ums_students`**: `student_id` (PK), `full_name`, `phone`, `father_name`, `father_phone`, `mother_name`, `mother_phone`, `email` (UNIQUE), `program_id` (FK), `batch_id` (FK), `section`, `status` (`Active`/`Inactive`/`Graduated`/`Suspended`), `created_at`
7. **`users`**: `id` (PK), `role`, `university_id` (UNIQUE), `full_name`, `email` (UNIQUE), `phone`, `password_hash`, `verification_status` (`Verified`/`Pending`/`Rejected`), `ums_matched`, taxonomy FKs, `designation`, `section`, `created_at`, `verified_at`, `updated_at`
8. **`one_time_passwords`**: `id` (PK), `cloud_id`, `role`, `university_id`, `otp_hash`, `issued_by` (FK), `attempts`, `max_attempts`, `expires_at`, `used_at`, `setup_token_hash`, `setup_token_expires_at`, `created_at`, `updated_at`
9. **`auth_sessions`**: `token_hash` (PK), `role`, `university_id`, `expires_at`, `created_at`
10. **`digital_resources`**: `id` (PK), `library_type`, `resource_type`, `title`, `author`, `supervisor`, `keywords`, `description`, taxonomy FKs, `publication_year`, `file_name`, `stored_file_name`, `mime_type`, `file_size`, `uploaded_by` (FK), `download_count`, `created_at`

### 11.3 Firestore Collections (`firestore.rules`)
- **Physical Library Collections:** `settings`, `categories`, `books`, `journals`, `theses`, `members`, `loans`, `reservations`, `wishlists`, `payments`, `notifications`
- **Cloud Sync Collections:** `portal_accounts`, `portal_otps`, `portal_sessions`, `ums_students_sync`, `ums_teachers_sync`
- **Security Rules Design:** Every collection requires Firebase Authentication (`request.auth != null`), validates strict document ID formats, enforces field types/enums/lengths, prevents plaintext password storage, blocks destructive deletes on `settings`, `portal_accounts`, `ums_students_sync`, and `ums_teachers_sync`, and denies all unmatched paths by default.

---

## Part 12: Complete REST API Specification

### 12.1 Health & Diagnostics
- `GET /api/health` — Returns `{ status: "ok", service, runtime, cloudSync: { mode, realtimeActive, lastSyncedAt } }`.

### 12.2 Authentication & Accounts (`/api/auth`)
- `GET /api/auth/bootstrap-status` — Checks admin configuration readiness and returns sample UIMS IDs.
- `POST /api/auth/check-ums` — Validates `{ role, universityId }` against live UIMS tables; returns status (`Verified`/`Invalid ID`), academic profile, and activation state.
- `POST /api/auth/verify-otp` — Validates `{ role, universityId, otp }`; checks expiry, attempts, and live UIMS eligibility; returns short-lived `setupToken`.
- `POST /api/auth/complete-otp-setup` — Validates `{ setupToken, password, confirmPassword }` against strong password rules; saves salted `scrypt` hash; activates account as `Verified`; pushes to Firestore.
- `POST /api/auth/login` — Syncs fresh from Firestore, verifies password + portal/role match + live UIMS status + `Verified` status, persists session in SQLite + Firestore, and sets `HttpOnly` cookie.
- `POST /api/auth/logout` — Revokes active session hash in SQLite & Firestore and clears the cookie.
- `GET /api/auth/me` — Validates active session cookie/token and returns live user profile.
- `PATCH /api/auth/profile` — Updates authenticated user/admin profile (`fullName`, `email`, `designation`, `phone`), enforces unique email, and syncs to Firestore.
- `POST /api/auth/change-password` — Changes any authenticated user's password after verifying current password and strong-password rules.
- `POST /api/auth/admin/change-password` — Admin-specific password change endpoint with cloud sync.
- `GET /api/auth/admins` — Lists all Administrator accounts (Admin only).
- `POST /api/auth/admins` — Creates a new Administrator account with strong password and sequential `PUB-LIB-ADM-XX` ID (Admin only).
- `POST /api/auth/register` & `POST /api/auth/setup-admin` — Permanently disabled (`403`) to prevent unverified self-registration.

### 12.3 UIMS Directory, Reports & Verification (`/api/ums`)
- `GET /api/ums/taxonomy` — Returns nested Faculties, Departments, Programs, and Batches.
- `GET /api/ums/students/report` — Returns filtered UIMS students with joined Faculty, Department, Program, and Batch details (Admin/Teacher).
- `GET /api/ums/directory` — Returns full UIMS students, UIMS teachers, and registered portal accounts annotated with live UIMS match status (Admin only).
- `POST /api/ums/students` — Inserts a new UIMS student and syncs to Firestore (Admin only).
- `POST /api/ums/teachers` — Inserts a new UIMS teacher and syncs to Firestore (Admin only).
- `PATCH /api/ums/students/:studentId/status` — Updates a student's UIMS status (`Active`/`Inactive`/`Graduated`/`Suspended`); immediately revokes active sessions if `Suspended` (Admin only).
- `PATCH /api/ums/teachers/:teacherId/status` — Updates a teacher's UIMS status (`Active`/`On Leave`/`Inactive`) (Admin only).
- `PATCH /api/ums/users/:id/verification` — Updates an account's verification status (`Verified`/`Pending`/`Rejected`); blocks verifying unmatched/suspended users and revokes sessions when downgraded (Admin only).
- `POST /api/ums/otp/issue` — Generates and returns a one-time 8-character OTP (24-hour validity) for an eligible UIMS student or teacher and syncs its salted hash to Firestore (Admin only).

### 12.4 Digital Repository (`/api/resources`)
- `GET /api/resources` — Lists resources filtered by `libraryType`, `resourceType`, `facultyId`, `departmentId`, `programId`, `batchId`, `year`, and text `q`.
- `POST /api/resources` — Multipart PDF upload (`file` + metadata) restricted to Admins and Teachers.
- `GET /api/resources/:id/view` — Streams stored PDF inline for authenticated users.
- `GET /api/resources/:id/download` — Downloads stored PDF with sanitized filename and increments `download_count`.
- `DELETE /api/resources/:id` — Deletes resource record and file (Admin or uploading Teacher).

---

## Part 13: Complete Source Code Map (File-by-File Guide)

### Root & Entry Points
- `server.ts` — Main Express server (mounts Vite middleware in development, serves built `dist/` in production, listens on port `3000`).
- `api/index.ts` — Serverless adapter exposing Express API routes for Vercel deployments.
- `index.html` — Application HTML shell, fonts (`Plus Jakarta Sans`, `JetBrains Mono`), and metadata.
- `firestore.rules` & `firebase-blueprint.json` — Firestore access rules and schema blueprint.

### Backend (`server/`)
- `server/app.ts` — Express initialization, `trust proxy`, security headers, real-time sync bootstrap, `/api/health`, route registration, and global error handler.
- `server/db.ts` — SQLite connection (`WAL` mode + `PRAGMA foreign_keys = ON`), idempotent column migrations, and complete Pundra University data seeding.
- `server/schema.sql` & `server/schemaSql.ts` — Relational schema definitions and serverless fallback SQL.
- `server/security.ts` — `scrypt` password/OTP hashing, HMAC-SHA256 session & OTP setup tokens, SHA-256 token hashing, filename & upload path sanitization.
- `server/middleware.ts` — Session extraction (cookie + bearer), CSRF header verification, server-side session lookup, live UIMS status guard, and `requireAuth` / `requireRoles` middleware.
- `server/cloudSync.ts` — Bidirectional SQLite ↔ Firestore real-time synchronization engine (accounts, OTPs, sessions, UIMS students/teachers).
- `server/routes/authRoutes.ts` — Complete authentication, OTP onboarding, profile, password, and multi-admin API.
- `server/routes/umsRoutes.ts` — Taxonomy, batch student report, UIMS directory CRUD, status control, verification moderation, and OTP issuance API.
- `server/routes/resourcesRoutes.ts` — Digital repository PDF upload, filtering, inline streaming, download counting, and deletion API.

### Frontend (`src/`)
- `src/main.tsx` — React 19 root renderer wrapped in `ErrorBoundary`.
- `src/App.tsx` — Path detection (`/` vs `/admin`), session restoration loader, `Ctrl/Cmd+K` Quick Search shortcut, and role-based portal shell.
- `src/index.css` — Tailwind v4 configuration, dark glass autofill overrides, animations, and A4 print styling.
- `src/lib/firebase.ts` — Firebase client SDK setup and Anonymous Auth initialization.
- `src/services/firestoreSync.ts` — Real-time Firestore listener and write layer for physical library collections.
- `src/context/AuthContext.tsx` — Auth state, `/api/auth/me` session restore, UIMS/OTP/login/logout helpers, and authenticated `apiFetch` / `apiFetchBlob`.
- `src/context/LibraryContext.tsx` — Physical library state, loan/fine/reservation business logic, and Firestore synchronization.
- `src/context/PushNotificationContext.tsx` & `src/context/MemberHelpDeskContext.tsx` — Push alert state and Student AI Help Desk state.
- `src/pages/` (21 files) — All login screens, Admin Console pages, Teacher Portal, and Student Portal views.
- `src/components/` (16 files) — Sidebar, TopBar, PasswordStrengthChecklist, QuickSearchModal, Modal, ConfirmDialog, Pagination, ToastContainer, Help Desk UI, Audit Log, Follow-Up Mail, and Push Notification UI.
- `src/utils/` (6 files) — Strong password validator, library fine/date helpers, PDF/DOCX/CSV exporter, follow-up email builder, Help Desk engine, and push notification helpers.

---

## Part 14: End-to-End Verification Checklist & Deployment Model

### 14.1 Functional Verification Checklist
- [x] **Admin Portal (`/admin`):** Default account (`library@pundrauniversity.edu.bd` / `Admin@123`) signs in cleanly, persists across page refresh, supports password change & multi-admin creation in Settings, and syncs profile edits live across TopBar, Profile, Settings, SQLite, and Firestore.
- [x] **Real UIMS Verification:** Non-existent IDs return `Invalid ID`; suspended students are blocked at OTP, login, and active session checks; accounts cannot be verified without a live matching non-suspended UIMS record; downgrading or suspending immediately revokes active sessions.
- [x] **Strong Password Enforcement:** Weak passwords missing uppercase, lowercase, number, special character, or 8+ length are rejected on both UI and API across Student/Teacher OTP setup, personal password changes, Admin password change, and New Admin creation.
- [x] **Cross-Device Real-Time Sync:** Passwords set or changed on one device immediately work on any other device via Firestore sync.
- [x] **Physical & Digital Library Operations:** Book catalog, categories, journals, thesis archive, issue/return, reservation holds, fines, payments, PDF upload/view/download, and PDF/DOCX/CSV/Print exports all operate end-to-end.

### 14.2 Deployment Modes
- **Local Development:** `npm install && npm run dev` → Express + Vite unified server on `http://localhost:3000`.
- **Production Node.js:** `npm run build && NODE_ENV=production SESSION_SECRET=<secret> npm run start` → Serves compiled SPA + API on port `3000`.
- **Vercel Serverless:** Configured via `vercel.json` + `api/index.ts`; configure `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_INITIAL_PASSWORD` in Vercel Environment Variables and publish `firestore.rules` in Firebase Console.
