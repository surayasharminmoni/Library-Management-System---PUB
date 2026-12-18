# Pundra University Central Library Management System (PUB-LMS)

A full-stack, role-based **University Library Management System, e-Library, Digital Library, and Real-Time UIMS Verification Platform** built for **Pundra University of Science & Technology (PUB), Gokul, Bogura**.

The system unifies physical library operations (books, journals, thesis archive, circulation, reservations, overdue fines, payments, reports) with a secure digital repository (e-Library & Digital Library PDFs), official **University Information Management System (UIMS)** identity verification, **Admin-issued One-Time Password (OTP)** account activation, and **real-time cross-device synchronization** backed by **SQLite + Firebase Firestore**.

---

## Table of Contents

1. [System Portals & Default Access](#1-system-portals--default-access)
2. [How the System Works (A to Z Architecture)](#2-how-the-system-works-a-to-z-architecture)
3. [Technology Stack](#3-technology-stack)
4. [Complete Project Structure (Where Everything Lives)](#4-complete-project-structure-where-everything-lives)
5. [User Roles & Portal Features](#5-user-roles--portal-features)
6. [Authentication, Real UIMS Verification & Security Flow](#6-authentication-real-uims-verification--security-flow)
7. [Database Schema (SQLite + Firestore)](#7-database-schema-sqlite--firestore)
8. [REST API Reference](#8-rest-api-reference)
9. [Local Setup & Installation](#9-local-setup--installation)
10. [Firestore Security Rules Setup](#10-firestore-security-rules-setup)
11. [Deployment Guide (Node.js & Vercel)](#11-deployment-guide-nodejs--vercel)
12. [Quick Step-by-Step Testing Walkthrough](#12-quick-step-by-step-testing-walkthrough)

---

## 1. System Portals & Default Access

The application exposes **two separate login routes** so student/teacher workflows and administrative controls remain strictly separated:

| Portal | URL Route | Who Can Sign In | How Accounts Are Activated |
| :--- | :--- | :--- | :--- |
| **Student & Teacher Portal** | `/` | UIMS-verified Students & Faculty Members | Verify UIMS ID → Verify Admin-issued OTP → Set Strong Password |
| **Administrator Console** | `/admin` | Library Administrators | Pre-configured default Admin account; additional Admins added inside **Settings** |

### Default Administrator Credentials
- **Portal URL:** `/admin`
- **Email:** `library@pundrauniversity.edu.bd`
- **Password:** `Admin@123`
- **Admin ID:** `PUB-LIB-ADM-01`
- **Post-Login Controls:** Inside **Settings**, an authenticated Administrator can change their password (enforcing the strong password policy) and create additional Administrator accounts. Direct public admin self-registration is disabled.

---

## 2. How the System Works (A to Z Architecture)

```text
+------------------------------------------------------------------------------+
|                         CLIENT BROWSER (React 19 SPA)                        |
|                                                                              |
|  Public Routes:                                                              |
|   - "/"       -> LoginPage (Student / Teacher: UIMS Check + OTP + Sign In)   |
|   - "/admin"  -> AdminLoginPage (Admin Email + Password Sign In)             |
|                                                                              |
|  Authenticated Shells (restored automatically on refresh via /api/auth/me):  |
|   - Admin Console (18 modules)                                               |
|   - Teacher Portal (6 modules)                                               |
|   - Student Portal (11 modules + AI Help Desk)                               |
|                                                                              |
|  State & Real-Time Layers:                                                   |
|   - AuthContext          -> Cookie/Bearer API auth & taxonomy                |
|   - LibraryContext       -> Physical catalog, loans, fines, Firestore sync   |
|   - PushNotificationCtx  -> Browser & in-app push alerts                     |
|   - MemberHelpDeskCtx    -> Student library assistant chat                   |
+--------------------------------------+---------------------------------------+
                                       |
               HTTPS / REST API (HttpOnly Session Cookie + CSRF Header)
                                       |
                                       v
+------------------------------------------------------------------------------+
|                   EXPRESS BACKEND SERVER (server.ts / api/)                  |
|                                                                              |
|   - /api/auth/*      -> UIMS lookup, Admin OTP, strong password, login,      |
|                         logout, profile updates, multi-admin management      |
|   - /api/ums/*       -> Academic taxonomy, live UIMS directory, batch        |
|                         student report, live verification & status updates   |
|   - /api/resources/* -> e-Library & Digital Library PDF upload/view/download |
|   - /api/health      -> Server & real-time cloud sync health status          |
+-----------------+--------------------------------------------+---------------+
                  |                                            |
                  v                                            v
+-----------------------------------+      +-----------------------------------+
|  LOCAL RELATIONAL DB (SQLite)     |      |   CLOUD REAL-TIME DB (Firestore)  |
|  data/pub_library.sqlite          |<---->|   server/cloudSync.ts             |
|                                   |      |   src/services/firestoreSync.ts   |
|  10 Relational Tables:            | Sync |                                   |
|  faculties, departments,          | via  |  - Real-time onSnapshot listeners |
|  programs, batches, ums_teachers, | Live |  - Direct fresh server reads      |
|  ums_students, users,             | Pull |  - Cross-device password, OTP,    |
|  digital_resources,               |  &   |    session, profile & UIMS sync   |
|  one_time_passwords,              | Push |  - Physical library collections   |
|  auth_sessions                    |      |    (books, loans, fines, etc.)    |
+-----------------------------------+      +-----------------------------------+
```

### End-to-End Lifecycle Summary
1. **Startup & Seeding:** When `server.ts` starts, `server/db.ts` initializes `data/pub_library.sqlite`, runs idempotent migrations, and seeds Pundra University's official taxonomy (**4 Faculties, 12 Departments, 23 Programs, 156 Batches**), **28 UIMS Teachers** (including 20 CSE faculty), **41 UIMS Students** (including 20 CSE HSC 22nd Batch students), **12 sample PDF resources**, and the default Administrator (`PUB-LIB-ADM-01`).
2. **Real-Time Cloud Sync Boot:** `server/cloudSync.ts` connects to Firebase Firestore via Anonymous Auth, attaches live `onSnapshot` listeners, and merges any cross-device updates (passwords, OTPs, sessions, UIMS status updates, admin profiles) into local SQLite.
3. **Session Restoration:** On every browser load or page refresh, `AuthContext` calls `GET /api/auth/me` with the browser's `HttpOnly` cookie. The server validates the signed token against `auth_sessions` (local + cloud) and re-checks live UIMS status so users stay logged in across refreshes unless they sign out, expire, or get suspended/revoked.
4. **Cross-Device Sync:** Whenever a user sets/changes a password, updates a profile, issues/verifies an OTP, or changes a UIMS status on **Device A**, the server writes to SQLite and immediately pushes the updated record to Firestore. When **Device B** logs in or refreshes, the server pulls the fresh record directly from Firestore before checking credentials.

---

## 3. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion (animations), Lucide Icons, Recharts |
| **Backend** | Node.js 22 (`node:sqlite`), Express 4, Zod (schema validation), Multer (PDF upload handling), `tsx` |
| **Databases** | Relational SQLite (`data/pub_library.sqlite`) + Firebase Firestore (real-time cloud sync) |
| **Exports & Docs** | `jspdf` & `jspdf-autotable` (PDF reports/ID cards), `docx` (Word reports), native CSV export |
| **Security** | Node `crypto.scryptSync` (salted password & OTP hashing), HMAC-SHA256 signed session tokens, `HttpOnly` cookies, CSRF header validation, Zod input sanitization |
| **Deployment** | Express + Vite dev/prod server (`server.ts`) & Vercel Serverless API entry (`api/index.ts`) |

---

## 4. Complete Project Structure (Where Everything Lives)

```text
PUB-Library-Management-System/
│
├── server.ts                         # Main Express + Vite (dev) / static dist (prod) server on port 3000
├── api/
│   └── index.ts                      # Vercel Serverless entry point wrapping Express API app
├── vercel.json                       # Vercel routing config (/api/* -> serverless, /* -> SPA)
├── firestore.rules                   # Firebase Firestore security rules for all collections
├── firebase-blueprint.json           # Firestore schema & collection metadata blueprint
├── .env.example                      # Environment variable template (PORT, SESSION_SECRET, ADMIN_*, FIREBASE)
├── index.html                        # HTML entry point & page metadata
├── package.json                      # Dependencies & npm scripts (dev, build, start, lint)
├── README.md                         # This complete A-to-Z project guide
├── PROJECT_DESCRIPTION.md            # Deep academic & architectural documentation (Part 1 - Part 14)
│
├── server/                           # Backend API, Database, Security & Real-Time Cloud Sync
│   ├── app.ts                        # Express app factory, security headers, /api/health, route mounting
│   ├── db.ts                         # SQLite initialization, migrations, & Pundra University data seeding
│   ├── schema.sql                    # Relational SQLite schema (tables, foreign keys, CHECKs, indexes)
│   ├── schemaSql.ts                  # Embedded SQL schema fallback for serverless environments
│   ├── security.ts                   # scrypt password/OTP hashing, HMAC-SHA256 session & OTP tokens, safe paths
│   ├── middleware.ts                 # Cookie/Bearer auth extraction, CSRF check, live UIMS status guard, RBAC
│   ├── cloudSync.ts                  # Real-time Firestore <-> SQLite bidirectional sync engine
│   └── routes/
│       ├── authRoutes.ts             # /api/auth/* (UIMS check, OTP verify/setup, login, logout, profile, admins)
│       ├── umsRoutes.ts              # /api/ums/* (taxonomy, directory, student report, OTP issue, status control)
│       └── resourcesRoutes.ts        # /api/resources/* (e-Library & Digital Library PDF CRUD, view, download)
│
├── public/assets/aistudio/           # Static visual assets & imported CSE faculty/student JSON datasets
├── data/                             # Runtime SQLite database file (data/pub_library.sqlite)
├── uploads/                          # Stored PDF files for e-Library and Digital Library
│
└── src/                              # React 19 + TypeScript Frontend SPA
    ├── main.tsx                      # React root mount + ErrorBoundary
    ├── App.tsx                       # Route splitter (/ vs /admin) & role-based portal shell
    ├── index.css                     # Tailwind v4 styles, dark autofill fixes, & A4 print stylesheet
    ├── lib/
    │   └── firebase.ts               # Browser Firebase SDK initialization & Anonymous Auth helper
    ├── types/
    │   └── library.ts                # Shared TypeScript interfaces for API, UIMS, Catalog, Loans, Fines
    ├── data/
    │   └── seedData.ts               # Initial physical library catalog, loans, payments, & settings seed
    ├── services/
    │   └── firestoreSync.ts          # Frontend real-time Firestore sync for physical library records
    ├── context/
    │   ├── AuthContext.tsx           # Session restore (/me), login/logout, OTP flows, authenticated fetch
    │   ├── LibraryContext.tsx        # Physical library state (books, journals, thesis, loans, fines, members)
    │   ├── PushNotificationContext.tsx # Browser Notification API & in-app push alert dispatcher
    │   └── MemberHelpDeskContext.tsx # Student AI Help Desk chat state & quick prompts
    ├── utils/
    │   ├── passwordStrength.ts       # Strong password rule checker (8+, A-Z, a-z, 0-9, special char)
    │   ├── libraryHelpers.ts         # Fine calculation, overdue checks, status & date helpers
    │   ├── documentExporter.ts       # PDF (jsPDF), Word (docx), CSV & A4 print export engine
    │   ├── followUpEmailBuilder.ts   # Overdue reminder & notice email composer
    │   ├── memberHelpDeskEngine.ts   # Smart student library query responder
    │   └── pushNotifications.ts      # Notification permission & payload utilities
    ├── components/
    │   ├── Sidebar.tsx               # Role-aware collapsible navigation sidebar
    │   ├── TopBar.tsx                # Page title, Quick Search (Ctrl/Cmd+K), Alerts, Profile, Sign Out
    │   ├── PasswordStrengthChecklist.tsx # Live interactive strong-password checklist widget
    │   ├── QuickSearchModal.tsx      # Command-palette global search modal
    │   ├── Modal.tsx                 # Reusable accessible modal dialog
    │   ├── ConfirmDialog.tsx         # Confirmation modal for destructive actions
    │   ├── Pagination.tsx            # Reusable table pagination controls
    │   ├── EmptyState.tsx            # Clean empty-state placeholders
    │   ├── ToastContainer.tsx        # Global toast feedback stack
    │   ├── ErrorBoundary.tsx         # Runtime React error boundary
    │   ├── AdminAuditLogSection.tsx  # Admin activity & audit log viewer
    │   ├── FollowUpMailModal.tsx     # Overdue follow-up email preview/copy modal
    │   ├── PushNotificationModal.tsx # Push notification subscription & test panel
    │   ├── MemberHelpDesk.tsx        # Full-page Student Help Desk view
    │   ├── MemberHelpDeskFloatingModal.tsx # Floating Help Desk drawer for students
    │   └── HelpDeskMessageFeed.tsx   # Chat bubble renderer for Help Desk
    └── pages/                        # All 21 Application Pages
        ├── LoginPage.tsx             # Student & Teacher portal login + UIMS Check + OTP Activation
        ├── AdminLoginPage.tsx        # Dedicated /admin portal sign-in page
        ├── DashboardPage.tsx         # Admin KPI overview, circulation charts & quick navigation
        ├── DigitalRepositoryPage.tsx # e-Library & Digital Library PDF browser, viewer & uploader
        ├── AcademicSearchPage.tsx    # Multi-filter search across e-Library & Digital Library
        ├── BatchStudentReportPage.tsx# Official UIMS Batch-Wise Student Report with PDF/DOCX/CSV export
        ├── UmsManagementPage.tsx     # UIMS Directory, Live ID Lookup, Admin OTP Issuance & Verification
        ├── BooksPage.tsx             # Physical book catalog CRUD, ISBN & copy availability
        ├── CategoriesPage.tsx        # Shelf categories & call-number prefix management
        ├── JournalsPage.tsx          # Academic journals catalog CRUD
        ├── ThesesPage.tsx            # Research Thesis repository CRUD & sub-category filtering
        ├── IssueReturnPage.tsx       # Book issuing, returns, renewals, & reservation holds
        ├── MembersPage.tsx           # Library member directory & membership management
        ├── DueFinesPage.tsx          # Overdue tracking, auto fine calculation & follow-up notices
        ├── PaymentsPage.tsx          # Fine payment ledger, receipts & settlement tracking
        ├── NotificationsPage.tsx     # Targeted library alerts & announcement center
        ├── ReportsPage.tsx           # Printable & downloadable operational analytics reports
        ├── AdminProfilePage.tsx      # Unified Admin Profile synced live with backend & TopBar
        ├── SettingsPage.tsx          # Library policies, Admin password change & Multi-Admin creation
        ├── TeacherPortalPage.tsx     # Teacher Dashboard & Profile (UIMS verified)
        └── MemberPortalPage.tsx      # Student Dashboard, Catalog, Borrowed, History, Dues, Digital ID & Profile
```

---

## 5. User Roles & Portal Features

### A. Administrator Console (`/admin` — 18 Modules)
1. **Dashboard:** Live KPIs (books, members, active circulation, overdue fines, revenue) + Recharts analytics.
2. **e-Library:** Upload, view inline, download, and delete e-Books, Journals, Lecture Notes, and Course Materials.
3. **Digital Library:** Manage institutional Theses, Project Reports, and Research Papers mapped to Faculty → Department → Program → Batch.
4. **Academic Search:** Unified keyword, author, supervisor, year, and taxonomy search across all digital collections.
5. **Student Report (UIMS):** Filter official UIMS students by Faculty, Department, Program (HSC/Diploma), Batch, Section, and Status; export to PDF, Word (`.docx`), or CSV.
6. **UIMS & Verification:**
   - **Live UIMS Verification Lookup:** Enter any Student or Teacher ID to inspect their real-time UIMS record, status, and account activation state.
   - **One-Time Password (OTP) Issuance:** Issue single-use 8-character OTPs (24-hour expiry) for UIMS-verified students/teachers to activate or reset accounts.
   - **Registered Accounts Moderation:** View real UIMS match status; Approve (`Verified`), set `Pending`, or `Reject` accounts (cannot verify suspended/unmatched records; downgrading revokes active sessions immediately).
   - **UIMS Directory Management:** Add new UIMS students/teachers and update live UIMS statuses (`Active`, `Inactive`, `Graduated`, `Suspended`, `On Leave`).
7. **Books:** Full catalog CRUD with ISBN, category, rack location, total copies, and available copies.
8. **Categories:** Manage book categories and shelf call-number prefixes.
9. **Journals:** Track printed/subscribed academic journals by publisher, ISSN, volume, and year.
10. **Thesis:** Manage research thesis records with researcher, supervisor, department, sub-category topic filters, and CSV export.
11. **Issue & Return:** Issue books to active members, process returns with automatic overdue fine computation, and manage book reservation holds.
12. **Members:** Register, edit, activate/deactivate, and filter physical library members.
13. **Due & Fines:** Monitor overdue loans, calculate daily fines, send follow-up emails, and settle dues.
14. **Payments:** Full fine settlement ledger with paid/pending status and printable receipts.
15. **Notifications:** Create and dispatch targeted notices to All Users, Students, or Admins.
16. **Reports:** Generate printable A4, PDF, Word, and CSV reports across inventory, circulation, and revenue.
17. **Admin Profile:** Edit administrator name, email, designation, and phone—syncs instantly across TopBar, Settings, SQLite, and Firestore.
18. **Settings:** Configure borrowing duration, daily fine rate, max books per member, **Change Admin Password**, and **Add New Administrators**.

### B. Teacher Portal (`/` — 6 Modules)
1. **Teacher Dashboard:** UIMS-verified faculty summary (Department, Designation, Short Code, Office) and quick shortcuts.
2. **e-Library:** Browse, preview, download, and **upload** course materials, lecture notes, e-Books, and journals.
3. **Digital Library:** Browse, preview, download, and **upload** theses, project reports, and research papers.
4. **Academic Search:** Cross-department academic resource discovery.
5. **Student Report (UIMS):** View and export batch-wise UIMS student directories.
6. **Teacher Profile:** View official UIMS faculty details and change personal account password.

### C. Student Portal (`/` — 11 Modules)
1. **Dashboard:** Personal summary of borrowed books, due dates, active holds, pending fines, and quick actions.
2. **e-Library:** Read inline and download approved e-Books, journals, and lecture notes.
3. **Digital Library:** Access theses, project reports, and research papers.
4. **Academic Search:** Multi-filter academic document search.
5. **Library Catalog:** Browse physical library books, check live copy availability, place holds, and save to wishlist.
6. **Borrowed Books:** Track currently borrowed titles, due dates, and overdue alerts.
7. **Borrowing History:** View complete past circulation records.
8. **Dues & Payments:** View fine breakdown, payment status, and receipts.
9. **Notifications:** Read library notices and overdue alerts.
10. **AI Help Desk:** Interactive library assistant (full-page and floating drawer) for catalog, fine policy, and account questions.
11. **Student Profile:** Official UIMS student info, printable **Digital Library ID Card**, and password change.

---

## 6. Authentication, Real UIMS Verification & Security Flow

### Step-by-Step Student / Teacher Onboarding (No Unverified Self-Signup)
1. **Step 1 — UIMS ID Check (`POST /api/auth/check-ums`):** User selects Student or Teacher on `/` and enters their University ID. The backend checks the live `ums_students` or `ums_teachers` table:
   - Not found → returns `Invalid ID`.
   - Student is `Suspended` → blocked immediately.
   - Found & active → returns verified academic profile and whether a password is already active.
2. **Step 2 — Admin OTP Issuance (`POST /api/ums/otp/issue`):** An Admin generates an 8-character OTP (e.g., `ABCD-EF23`) in **UIMS & Verification**. Only the salted `scrypt` hash of the OTP is stored (in SQLite + Firestore) with a 24-hour expiry and 5-attempt limit.
3. **Step 3 — OTP Verification (`POST /api/auth/verify-otp`):** User enters the OTP. On success, the server issues a short-lived (10-minute) signed `setupToken`.
4. **Step 4 — Strong Password Setup (`POST /api/auth/complete-otp-setup`):** User sets a new password validated against strict strength rules:
   - Minimum **8 characters**
   - At least **1 uppercase letter (`A-Z`)**
   - At least **1 lowercase letter (`a-z`)**
   - At least **1 number (`0-9`)**
   - At least **1 special character** (e.g. `!@#$%^&*`)
   The OTP is marked used, the password is hashed with salted `scrypt`, saved to SQLite, and pushed immediately to Firestore.
5. **Step 5 — Cross-Device Sign In (`POST /api/auth/login`):** On any device, the server pulls fresh account data from Firestore, verifies the `scrypt` hash, enforces live UIMS status + `Verified` status, issues a 12-hour HMAC-SHA256 signed token stored in `auth_sessions` (SQLite + Firestore), and sets an `HttpOnly` cookie (`pub_lib_session`).
6. **Step 6 — Instant Revocation:** If an Admin downgrades a user to `Pending`/`Rejected` or marks a student `Suspended` in UIMS, all of that user's active sessions are immediately deleted from SQLite and Firestore.

---

## 7. Database Schema (SQLite + Firestore)

### Relational SQLite Tables (`data/pub_library.sqlite`)
| Table | Purpose |
| :--- | :--- |
| `faculties` | 4 university faculties (`FSE`, `FBS`, `FHSS`, `FL`) |
| `departments` | 12 academic departments linked to faculties |
| `programs` | 23 degree programs including `HSC`, `Diploma`, and `Regular` streams |
| `batches` | 156 intake batches linked to programs |
| `ums_teachers` | Official UIMS faculty directory (28 seeded, including 20 CSE teachers) |
| `ums_students` | Official UIMS student directory (41 seeded, including 20 CSE HSC 22nd Batch students) |
| `users` | Registered portal accounts (`admin`, `teacher`, `student`) with salted `scrypt` password hashes |
| `one_time_passwords` | Admin-issued OTP hashes, attempt counters, expiry, and `setupToken` hashes |
| `auth_sessions` | Active server-side session token hashes (SHA-256) with 12-hour TTL |
| `digital_resources` | Metadata & stored PDF paths for e-Library and Digital Library files |

### Firebase Firestore Collections (`firestore.rules`)
- **Physical Library Sync (`src/services/firestoreSync.ts`):** `settings`, `categories`, `books`, `journals`, `theses`, `members`, `loans`, `reservations`, `wishlists`, `payments`, `notifications`
- **Cross-Device Auth & UIMS Sync (`server/cloudSync.ts`):** `portal_accounts`, `portal_otps`, `portal_sessions`, `ums_students_sync`, `ums_teachers_sync` (with automatic seamless fallback to `notifications` sync channel if dedicated rules are not yet published in Firebase Console)

---

## 8. REST API Reference

### Health
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns server status, runtime mode, and real-time Firestore sync status |

### Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/bootstrap-status` | Public | Returns admin readiness and sample UIMS records |
| `POST` | `/api/auth/check-ums` | Public | Live UIMS lookup for Student or Teacher ID |
| `POST` | `/api/auth/verify-otp` | Public | Validates Admin OTP and issues 10-minute password `setupToken` |
| `POST` | `/api/auth/complete-otp-setup` | Public (`setupToken`) | Sets strong password, activates verified account, syncs to Firestore |
| `POST` | `/api/auth/login` | Public | Authenticates Student/Teacher/Admin, sets `HttpOnly` cookie & cloud session |
| `POST` | `/api/auth/logout` | Authenticated | Revokes session in SQLite + Firestore and clears cookie |
| `GET` | `/api/auth/me` | Authenticated | Restores & validates current session against live UIMS status |
| `PATCH` | `/api/auth/profile` | Authenticated | Updates user/admin profile and syncs across all devices |
| `POST` | `/api/auth/change-password` | Authenticated | Changes current user's password (strong password required) |
| `POST` | `/api/auth/admin/change-password` | Admin | Changes authenticated admin's password & syncs to Firestore |
| `GET` | `/api/auth/admins` | Admin | Lists all administrator accounts |
| `POST` | `/api/auth/admins` | Admin | Creates a new administrator account with strong password |

### UIMS & Verification (`/api/ums`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/ums/taxonomy` | Authenticated | Returns full Faculty → Department → Program → Batch tree |
| `GET` | `/api/ums/students/report` | Admin / Teacher | Filtered batch-wise UIMS student report |
| `GET` | `/api/ums/directory` | Admin | Returns UIMS students, UIMS teachers, and registered accounts with live match state |
| `POST` | `/api/ums/students` | Admin | Adds a new student record to UIMS + syncs to cloud |
| `POST` | `/api/ums/teachers` | Admin | Adds a new teacher record to UIMS + syncs to cloud |
| `PATCH` | `/api/ums/students/:studentId/status` | Admin | Updates UIMS student status; revokes sessions immediately if `Suspended` |
| `PATCH` | `/api/ums/teachers/:teacherId/status` | Admin | Updates UIMS teacher status (`Active`, `On Leave`, `Inactive`) |
| `PATCH` | `/api/ums/users/:id/verification` | Admin | Updates account verification status (`Verified`/`Pending`/`Rejected`) with live UIMS guard |
| `POST` | `/api/ums/otp/issue` | Admin | Issues a single-use 8-character OTP (24h expiry) for a UIMS student or teacher |

### Digital Repository (`/api/resources`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/resources` | Authenticated | Lists & filters e-Library / Digital Library resources |
| `POST` | `/api/resources` | Admin / Teacher | Uploads PDF resource (Multer multipart, validated PDF magic header) |
| `GET` | `/api/resources/:id/view` | Authenticated | Streams PDF inline for in-browser reading |
| `GET` | `/api/resources/:id/download` | Authenticated | Downloads sanitized PDF and increments `download_count` |
| `DELETE` | `/api/resources/:id` | Admin / Owner | Deletes resource metadata and stored PDF file |

---

## 9. Local Setup & Installation

### Prerequisites
- **Node.js 22.x** (required for built-in `node:sqlite`)
- **npm** (comes with Node.js)

### Steps
```bash
# 1. Install dependencies
npm install

# 2. Copy environment template and configure values
cp .env.example .env

# 3. Start full-stack development server (Express API + Vite SPA on http://localhost:3000)
npm run dev
```

### Available Scripts
| Command | Action |
| :--- | :--- |
| `npm run dev` | Runs Express + Vite development server on port `3000` |
| `npm run build` | Builds production React frontend into `dist/` |
| `npm run start` | Runs production Express server serving `dist/` and `/api/*` |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes the `dist/` build directory |

### Environment Variables (`.env`)
- `PORT` — Server port (default `3000`)
- `SESSION_SECRET` — Strong 32+ character random string for signing session tokens (required in production/Vercel)
- `ADMIN_EMAIL` — Default initial administrator email (`library@pundrauniversity.edu.bd`)
- `ADMIN_INITIAL_PASSWORD` — Optional initial administrator password override (defaults to `Admin@123`)
- `VITE_FIREBASE_*` — Firebase web project configuration overrides

---

## 10. Firestore Security Rules Setup

To enable dedicated cross-device sync collections (`portal_accounts`, `portal_otps`, `portal_sessions`, `ums_students_sync`, `ums_teachers_sync`) in Firebase:

1. Open **Firebase Console** → **Authentication** → **Sign-in method** and ensure **Anonymous** sign-in is enabled.
2. Open **Firestore Database** → **Rules**.
3. Copy the entire contents of `firestore.rules` from this repository, paste it into the Rules editor, and click **Publish**.

> Even before dedicated collection rules are published, `server/cloudSync.ts` automatically falls back to an authenticated sync channel so cross-device login and password updates continue to work without interruption.

---

## 11. Deployment Guide (Node.js & Vercel)

### Option A: Standard Node.js Server (VPS / Cloud Run / Render)
1. Set `NODE_ENV=production` and `SESSION_SECRET=<32+ random chars>`.
2. Run `npm install && npm run build`.
3. Start with `npm run start` (`node server.ts`).

### Option B: Vercel Serverless
- `vercel.json` automatically routes `/api/*` to `api/index.ts` and serves the built Vite SPA for all frontend routes.
- Add `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_INITIAL_PASSWORD` in **Vercel Project Settings → Environment Variables**.
- Because serverless `/tmp` storage is ephemeral, Firestore real-time cloud sync automatically persists accounts, OTPs, sessions, and UIMS changes across cold starts and multiple regions.

---

## 12. Quick Step-by-Step Testing Walkthrough

1. **Admin Login:** Visit `/admin` → sign in with `library@pundrauniversity.edu.bd` and `Admin@123`.
2. **Issue Student OTP:** Open **UIMS & Verification**, select a seeded student (e.g., CSE HSC 22nd Batch ID `0322310205101038`), and click **Issue OTP**. Copy the generated 8-character OTP.
3. **Activate Student Account:** Open `/` (in another tab/device), select **Student**, click **Activate with OTP**, enter the Student ID + OTP, and set a strong password (e.g., `Student@2026`).
4. **Cross-Device & Refresh Persistence:** Sign in with the new student credentials, refresh the browser (`F5`) to confirm the session persists, and test signing in from a second browser/device.
5. **Live UIMS Revocation Check:** As Admin, change that student's UIMS status to `Suspended` in **UIMS & Verification** → the student's active session is immediately revoked on next request.
6. **Admin Profile & Multi-Admin:** Update the Admin name in **Admin Profile** (syncs instantly to the TopBar and Firestore) and test **Change Password** or **Add Admin** in **Settings**.

---

*For deep architectural explanations, entity relationships, RBAC tables, and module-by-module specifications, see [`PROJECT_DESCRIPTION.md`](./PROJECT_DESCRIPTION.md).*
