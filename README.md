# Pundra University Central Library & UMS Digital Portal

A full-stack **Central Library Management System, UMS-Verified Portal, e-Library, and Digital Repository** built for **Pundra University of Science & Technology (PUB)**, Gokul, Bogura, Bangladesh (`https://library.pundrauniversity.ac.bd/` · `https://pundrauniversity.ac.bd/`).

The platform unifies **three role-based portals**—**Administrator (`/admin`)**, **Teacher (`/`)**, and **Student (`/`)**—combining an **Express + Node SQLite** relational backend (UMS verification, Admin OTP onboarding, strong password enforcement, e-Library & Digital Repository file management, and Batch Wise Student Reports) with **Firebase Cloud Firestore** real-time physical library circulation, automated overdue fine calculation (`৳`), Print/PDF/DOCX reporting, Follow-Up Emails, and a Bilingual (English/Bangla/Banglish) AI Help Desk.

> **Want a beginner-friendly, part-by-part walkthrough of every screen, workflow, database table, and Defense Q&A?** Read the complete [Project Description & System Guide (`PROJECT_DESCRIPTION.md`)](./PROJECT_DESCRIPTION.md).

---

## Table of Contents

1. [Key Highlights](#1-key-highlights)
2. [Official University Structure & Preloaded Data](#2-official-university-structure--preloaded-data)
3. [Portals & Role-Based Features](#3-portals--role-based-features)
4. [Authentication, Admin OTP & Strong Password Policy](#4-authentication-admin-otp--strong-password-policy)
5. [Technology Stack](#5-technology-stack)
6. [System Architecture](#6-system-architecture)
7. [Database Schema Overview](#7-database-schema-overview)
8. [REST API Reference](#8-rest-api-reference)
9. [Environment Variables & Local Setup](#9-environment-variables--local-setup)
10. [Deployment Guide](#10-deployment-guide)
11. [Project Directory Structure](#11-project-directory-structure)

---

## 1. Key Highlights

- **Separate Portals by URL:** Students & Teachers access the portal at `/`; Administrators have an isolated login URL at `/admin` (with one-time First-Run Admin Setup when no admin exists).
- **Admin One-Time Password (OTP) Onboarding:** Admins issue time-limited, single-use OTPs from the UMS Directory; Students and Teachers verify their OTP and set their own password.
- **Strict Strong Password Enforcement:** Enforced on both client and server—requires **8+ characters**, **uppercase (`A-Z`)**, **lowercase (`a-z`)**, **number (`0-9`)**, and **special character (`!@#$...`)** with a live 5-rule strength checklist.
- **Strict Sequential Unlocking UI:** Every login form, OTP flow, upload form, and 6-step UMS filter locks subsequent fields until the preceding step is validly completed.
- **Official PUB Academic Taxonomy:** All **4 Faculties**, **12 Departments**, **HSC & Diploma Streams** (CSE, EEE, CE), and exact **Batch Ranges** (CSE/EEE/CE HSC `22nd–29th`, Diploma `16th–23rd`; BBA `22nd–29th`).
- **Real Departmental Rosters Preloaded:** Includes **20 official CSE Department Teachers** (with short codes & office rooms) and **20 official B.Sc. in CSE (HSC) 22nd Batch Section A (Spring-2023) Students** (with parent contacts).
- **e-Library & Digital Repository:** Upload, filter, inline preview, and download e-Books, Journals, Lecture Notes, Course Materials, Theses, Project Reports, and Research Papers.
- **Physical Library Circulation & Reporting:** Real-time book catalog, self-borrowing, renewals, hold queues, automatic daily BDT (`৳`) fines, bKash/Nagad/Cash payments, Admin Audit Log, Follow-Up Mail, Digital Library Cards, Print/PDF/DOCX/CSV exports, Browser Push Notifications, and a Bilingual AI Help Desk.

---

## 2. Official University Structure & Preloaded Data

| Institution Field | Details |
| :--- | :--- |
| **University** | Pundra University of Science & Technology (PUB) — `https://pundrauniversity.ac.bd/` |
| **Library** | Pundra University Central Library (`PUB-LIB-01`) — `https://library.pundrauniversity.ac.bd/` |
| **Address** | Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800, Bangladesh |
| **Contact & Hours** | `library@pundrauniversity.edu.bd` · `+880 1313-377056`, `+880 1713-377076` · `09:00 AM – 05:00 PM` |

### Faculties, Departments, Streams & Official Batch Ranges

| Faculty | Departments | Streams & Batches |
| :--- | :--- | :--- |
| **Faculty of Science & Engineering (`FSE`)**<br>*Dean: Prof. Dr. Md. Rafiqul Ahsan* | **CSE** (*Head: Md. Habib Ehsanul Hoque*), **EEE**, **CE**, **MPH** | • **CSE / EEE / CE:** HSC (`22nd–29th Batch`) & Diploma (`16th–23rd Batch`)<br>• **MPH:** `10th–15th Batch` |
| **Faculty of Business Studies (`FBS`)** | **BBA** | • **BBA:** `22nd–29th Batch`<br>• **MBA / EMBA / MBA (1Y):** `10th–15th Batch` |
| **Faculty of Humanities & Social Sciences (`FHSS`)** | **ENG**, **IS**, **EDU**, **BNG**, **JMS**, **DS** | Undergraduate (`B.A. Hons.`, `B.Ed.`, `BSS Hons.`) & Postgraduate (`M.A.`, `M.Ed.`) |
| **Faculty of Law (`FL`)** | **LAW** | • **LL.B. (Hons.):** `11th–18th Batch`<br>• **LL.M.:** `6th–10th Batch` |

### Preloaded Verified CSE Data
- **20 CSE Department Faculty Members:** Loaded with University IDs (`30860176`, `48962374`, `66895024`, `01948833`, etc.), short codes (`HEH`, `MRA`, `SR`, `MZI`, `MJ`, `MRK`, `IM`, etc.), designations, emails, phone numbers, office rooms (`NB-401`–`NB-404`), and status.
- **20 B.Sc. in CSE (HSC) 22nd Batch Section A Students (`Spring-2023`):** Loaded with official 16-digit Student IDs (`0322310105101002`–`0322310205101062`), student phones, and father/mother names & contact numbers.

---

## 3. Portals & Role-Based Features

### Administrator Console (`/admin` — 18 Modules)
- **Analytics & Oversight:** `Dashboard` (KPIs, Recharts trends, Overdue/Holds panels, Real-Time **Audit Log**), `Notifications` (Broadcasts & Push Alerts), `Reports` (5 institutional reports in **Print / PDF / DOCX / CSV**).
- **UMS & Digital Library:** `e-Library`, `Digital Library`, `Academic Search`, `Student Report (UMS)` (6-step cascading report + CSV/Print), `UMS & Verification` (Registered Accounts, UMS Students, UMS Teachers, Academic Structure, **Issue OTP**).
- **Physical Library Operations:** `Books`, `Categories`, `Journals`, `Theses`, `Issue & Return` (Circulation & Hold Queue), `Members` (with **Auto-Generated English/Bangla Follow-Up Mail**), `Due & Fines`, `Payments` (`bKash`, `Nagad`, `Rocket`, `Cash`, `Bank Transfer`).
- **Administration:** `Admin Profile` (with Strong Password rotation), `Settings` (Policy rules & atomic JSON Backup/Restore).

### Teacher Portal (`/` — 6 Modules)
- `Teacher Dashboard`, `e-Library` (Browse, Preview, Download, **Upload**, Manage Own Uploads), `Digital Library` (Theses/Projects/Papers), `Academic Search`, `Student Report (UMS)` (Batch-wise report + CSV/Print), and `Teacher Profile`.

### Student Portal (`/` — 11 Modules)
- `Dashboard`, `e-Library`, `Digital Library`, `Academic Search`, `Library Catalog` (Self-Borrow, Place Hold, Wishlist), `Borrowed Books` (Self-Renew, Cancel Hold), `Borrowing History`, `Dues & Payments`, `Notifications`, **Bilingual AI Help Desk** (Full Page + Synced Floating Modal), and `Student Profile` (with **Print / PDF / DOCX Digital Library Card**).

---

## 4. Authentication, Admin OTP & Strong Password Policy

1. **First-Time Admin Setup (`/admin`):**
   - If `ADMIN_INITIAL_PASSWORD` is configured in `.env`, the Admin account is synced automatically.
   - Otherwise, visit `/admin` and complete the one-time **First-time Admin Setup** form (`Full Name → Email → Strong Password → Confirm Password`). The claim form locks permanently once configured.
2. **Issuing a User OTP (Admin → Student/Teacher):**
   - Admin opens **UMS & Verification**, locates any Student or Teacher, and clicks **Issue OTP** (configurable expiry: `1–168` hours, default `24h`).
   - OTPs are stored hashed (`scrypt`), limited to 5 attempts, and invalidated immediately upon use or reissue.
3. **Activating Account & Setting New Password (`/` → `OTP Verify`):**
   - Strict 5-step sequence: **Role** → **University ID** → **Admin OTP (+ Verify)** → **New Strong Password** → **Confirm Password**.
   - **Strong Password Rules (Client + Server Zod):**
     - Minimum **8 characters** (max 128)
     - At least 1 **uppercase** letter (`A-Z`)
     - At least 1 **lowercase** letter (`a-z`)
     - At least 1 **number** (`0-9`)
     - At least 1 **special character** (`!@#$%^&*...`)
4. **Session Security:**
   - Server issues HMAC-SHA256 signed `Bearer` tokens stored only in React memory (never in `localStorage`/`sessionStorage`), validated on every protected `/api/*` endpoint.

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion (`motion/react`), Lucide React, Recharts |
| **Backend Server** | Node.js 22+, Express 4, TSX, Multer (file uploads), Zod (strict schema validation) |
| **Databases** | Node.js built-in SQLite (`node:sqlite`, WAL mode, foreign keys) + Firebase Cloud Firestore v13 |
| **Security** | Node `crypto.scryptSync` salted password & OTP hashing, timing-safe comparison, HMAC-SHA256 signed tokens |
| **Document Export** | `jspdf` + `jspdf-autotable` (PDF), `docx` (Word `.docx`), isolated `@media print` sheet, CSV export |

---

## 6. System Architecture

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React 19 + Vite 8)                        │
│   / (Student & Teacher Auth)   |   /admin (Dedicated Admin Auth)           │
│   Admin Console (18)  ·  Teacher Portal (6)  ·  Student Portal (11)        │
└───────────────────┬────────────────────────────────────┬───────────────────┘
                    │ Authorization: Bearer <token>      │ onSnapshot / writeBatch
                    ▼                                    ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────────┐
│  EXPRESS API (server.ts / api/)      │  │  FIREBASE CLOUD FIRESTORE        │
│  • /api/auth/*     (Auth & OTP)      │  │  • Physical Books & Categories   │
│  • /api/ums/*      (UMS & Reports)   │  │  • Loans, Holds, Wishlists       │
│  • /api/resources/*(e-Lib & Uploads) │  │  • Payments, Notifications       │
│                                      │  │  • Settings & Admin Audit Log    │
│  SQLite: data/pub_library.sqlite     │  └──────────────────────────────────┘
│  Files:  uploads/                    │
└──────────────────────────────────────┘
```

---

## 7. Database Schema Overview

### SQLite Relational Tables (`server/schema.sql` — 9 Tables)
- **`faculties` → `departments` → `programs` (`stream`: `HSC`/`Diploma`/`Regular`) → `batches`**: Enforced academic hierarchy with foreign keys and unique constraints.
- **`ums_teachers`**: `teacher_id` (PK), `short_code`, `full_name`, `department_id`, `designation`, `email`, `phone`, `office`, `status`.
- **`ums_students`**: `student_id` (PK), `full_name`, `phone`, `father_name`, `father_phone`, `mother_name`, `mother_phone`, `email`, `program_id`, `batch_id`, `section`, `status`.
- **`users`**: Activated portal accounts (`role`, `university_id`, `email`, `password_hash`, `verification_status`, `ums_matched`, academic FKs).
- **`one_time_passwords`**: Hashed single-use Admin OTPs (`role`, `university_id`, `otp_hash`, `attempts`, `max_attempts`, `expires_at`, `used_at`).
- **`digital_resources`**: Metadata and stored UUID file references for all e-Library and Digital Library items, including download counts.

### Firebase Firestore Collections (11 Collections)
`categories`, `books`, `journals`, `theses`, `members`, `loans`, `reservations`, `wishlists`, `payments`, `notifications` (with `aud-` partitioned Admin Audit Log entries), and `settings`.

---

## 8. REST API Reference

| Method & Endpoint | Access | Purpose |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Server health and runtime status |
| `GET /api/auth/bootstrap-status` | Public | Checks whether initial Admin account is configured |
| `POST /api/auth/setup-admin` | Public (1-time) | Claims initial Admin account with Strong Password validation |
| `POST /api/auth/login` | Public | Portal-scoped login (`user` or `admin`) returning Bearer token |
| `POST /api/auth/otp/verify` | Public | Verifies Student/Teacher ID + Admin OTP; issues short-lived setup token |
| `POST /api/auth/otp/complete-setup` | Setup Token | Atomically consumes OTP and sets a validated Strong Password |
| `GET /api/auth/me` | Authenticated | Returns sanitized current user profile |
| `GET /api/ums/taxonomy` | Authenticated | Full Faculties, Departments, Programs/Streams, Batches, Sections, Statuses |
| `GET /api/ums/students/report` | Teacher, Admin | Filterable Batch Wise Student Report |
| `GET /api/ums/directory` | Admin | Registered users, UMS teachers, and UMS students overview |
| `POST /api/ums/students` | Admin | Add a new UMS student record |
| `POST /api/ums/teachers` | Admin | Add a new UMS teacher record |
| `PATCH /api/ums/users/:id/verification` | Admin | Update account status (`Verified`, `Pending`, `Rejected`) |
| `POST /api/ums/otp/issue` | Admin | Generate & hash a single-use Admin OTP for a Student or Teacher |
| `GET /api/resources` | Authenticated | Search & filter e-Library and Digital Library items |
| `POST /api/resources` | Teacher, Admin | Upload a digital file (`multipart/form-data`, PDF/DOCX/PPTX/TXT/PNG/JPG) |
| `GET /api/resources/:id/file` | Authenticated | Inline preview or attachment download (increments `download_count`) |
| `DELETE /api/resources/:id` | Admin / Owner | Delete a digital resource and its stored file |

---

## 9. Environment Variables & Local Setup

### Prerequisites
- **Node.js 22.x** (required for built-in `node:sqlite`)
- **npm** (or `bun`)

### Configuration (`.env`)
Copy `.env.example` to `.env` and set values as needed:

```env
PORT=3000
NODE_ENV=development

# Recommended in production: random 32+ character signing key
SESSION_SECRET=

# Optional: pre-configure Admin account (if omitted locally, claim once via /admin)
ADMIN_EMAIL=library@pundrauniversity.edu.bd
ADMIN_INITIAL_PASSWORD=

# Optional: override Firebase web client configuration
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

### Run Locally

```bash
# 1. Install dependencies
npm install

# 2. Start full-stack dev server (Express API + Vite middleware on http://localhost:3000)
npm run dev

# 3. Type-check TypeScript
npm run lint

# 4. Build production frontend bundle
npm run build

# 5. Start production server
npm start
```

- **Student & Teacher Portal:** `http://localhost:3000/`
- **Administrator Portal:** `http://localhost:3000/admin`

---

## 10. Deployment Guide

- **Node.js Server (VPS / Cloud Run / Render / Railway):**
  - Build with `npm run build`, run with `npm start` (`NODE_ENV=production`, `PORT=3000`).
  - Set `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_INITIAL_PASSWORD` in environment secrets.
  - Persist the `data/` and `uploads/` directories on durable storage.
- **Vercel (`vercel.json` + `api/index.ts`):**
  - Preconfigured to serve the Vite SPA build alongside the Express API serverless handler (`api/index.ts`).
  - Set `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_INITIAL_PASSWORD` in Vercel Project Environment Variables.

---

## 11. Project Directory Structure

```text
├── index.html                           # Entry HTML, title/meta tags, Google Fonts
├── package.json                         # Scripts & dependencies (Node 22, React 19, Express, Vite 8)
├── server.ts                            # Node.js Express entry point (mounts Vite in dev, dist/ in prod)
├── api/index.ts                         # Vercel serverless Express entry wrapper
├── vercel.json                          # Vercel routing & build configuration
├── .env.example                         # Environment variable template
├── README.md                            # Project overview, API reference & setup guide
├── PROJECT_DESCRIPTION.md               # Complete part-by-part plain-language system guide
├── public/assets/aistudio/              # Library background photography & reference data files
├── server/
│   ├── app.ts                           # Express app factory, security headers, route mounting
│   ├── db.ts                            # SQLite init, idempotent migrations, official PUB taxonomy & rosters
│   ├── schema.sql                       # Relational SQL schema (9 tables + indexes)
│   ├── schemaSql.ts                     # Embedded SQL schema string for serverless runtimes
│   ├── security.ts                      # scrypt hashing, OTP generator, HMAC tokens, safe file path checks
│   ├── middleware.ts                    # Bearer auth & role-based access control middleware
│   └── routes/
│       ├── authRoutes.ts                # Login, Admin setup, OTP verification & strong password setup
│       ├── umsRoutes.ts                 # Taxonomy, Batch Wise Student Report, Directory & Issue OTP
│       └── resourcesRoutes.ts           # e-Library / Digital Library CRUD, Multer uploads & downloads
└── src/
    ├── main.tsx                         # React root bootstrap & ErrorBoundary
    ├── App.tsx                          # Route switcher (/ vs /admin), AppShell & animated transitions
    ├── index.css                        # Tailwind CSS v4 import, global easing & print rules
    ├── types/library.ts                 # Shared TypeScript interfaces
    ├── lib/firebase.ts                  # Firebase app, Firestore & Auth initialization
    ├── services/firestoreSync.ts        # Real-time Firestore onSnapshot listeners & atomic batches
    ├── data/seedData.ts                 # Initial physical library catalog dataset
    ├── context/
    │   ├── AuthContext.tsx              # API auth session (memory token), OTP & taxonomy state
    │   ├── LibraryContext.tsx           # Physical circulation CRUD, fines, settings & audit logs
    │   ├── MemberHelpDeskContext.tsx    # Shared Bilingual AI Help Desk conversation state
    │   └── PushNotificationContext.tsx  # Browser Push Notification permission & live alerts
    ├── utils/
    │   ├── passwordStrength.ts          # Strong password rule evaluator (8+, A-Z, a-z, 0-9, special)
    │   ├── libraryHelpers.ts            # Date math, BDT currency formatter, fine calculator, CSV export
    │   ├── documentExporter.ts          # Branded Print, PDF (jsPDF), and Word (.docx) generators
    │   ├── followUpEmailBuilder.ts      # English & Bangla overdue follow-up email generator
    │   ├── memberHelpDeskEngine.ts      # Bilingual (EN/BN/Banglish) live-database Help Desk engine
    │   └── pushNotifications.ts         # Browser Web Notifications API wrapper
    ├── components/
    │   ├── PasswordStrengthChecklist.tsx # Live 5-rule password strength bar & checklist
    │   ├── Sidebar.tsx                  # Collapsible role-based sidebar with spring active indicator
    │   ├── TopBar.tsx                   # Header, Ctrl+K search trigger, push & notification controls
    │   ├── QuickSearchModal.tsx         # Instant spotlight search modal
    │   ├── AdminAuditLogSection.tsx     # Real-time Admin Dashboard Audit Log widget
    │   ├── FollowUpMailModal.tsx        # Auto-generated follow-up email composer
    │   ├── MemberHelpDesk.tsx           # Full-page Bilingual AI Help Desk
    │   ├── MemberHelpDeskFloatingModal.tsx # Synced floating AI Help Desk modal
    │   ├── HelpDeskMessageFeed.tsx      # Formatted chat transcript renderer
    │   ├── PushNotificationModal.tsx    # Push notification onboarding modal
    │   ├── Modal.tsx                    # Smooth animated accessible modal wrapper
    │   ├── ConfirmDialog.tsx            # Confirmation dialog
    │   ├── Pagination.tsx               # Reusable pagination control
    │   ├── EmptyState.tsx               # Empty-state placeholder
    │   ├── ToastContainer.tsx           # Toast notification stack
    │   └── ErrorBoundary.tsx            # Runtime crash recovery boundary
    └── pages/
        ├── LoginPage.tsx                # Student & Teacher sign-in + Admin OTP verification (/)
        ├── AdminLoginPage.tsx           # Dedicated Admin sign-in & first-run setup (/admin)
        ├── DashboardPage.tsx            # Admin analytics KPIs, Recharts & Audit Log
        ├── DigitalRepositoryPage.tsx    # e-Library & Digital Library browse, preview, upload & download
        ├── AcademicSearchPage.tsx       # Strict sequential multi-filter digital search
        ├── BatchStudentReportPage.tsx   # 6-step cascading Batch Wise Student Report (UMS)
        ├── UmsManagementPage.tsx        # Accounts, UMS Students, UMS Teachers, Structure & Issue OTP
        ├── TeacherPortalPage.tsx        # Teacher Dashboard & Profile
        ├── MemberPortalPage.tsx         # Student Portal (Catalog, Borrowed, Dues, AI Help Desk, Digital Card)
        ├── BooksPage.tsx                # Physical book inventory CRUD
        ├── CategoriesPage.tsx           # Subject categories CRUD
        ├── JournalsPage.tsx             # Academic journals CRUD
        ├── ThesesPage.tsx               # Physical theses register CRUD
        ├── IssueReturnPage.tsx          # Circulation desk & Hold Queue
        ├── MembersPage.tsx              # Physical library members directory & Follow-Up Mail
        ├── DueFinesPage.tsx             # Overdue loans & unpaid fines tracker
        ├── PaymentsPage.tsx             # Fine settlement ledger (bKash/Nagad/Cash)
        ├── NotificationsPage.tsx        # Broadcast announcements & notification center
        ├── ReportsPage.tsx              # Institutional Print / PDF / DOCX / CSV reports
        ├── AdminProfilePage.tsx         # Librarian profile & strong password rotation
        └── SettingsPage.tsx             # Library policy settings & JSON backup/restore
```
