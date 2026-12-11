# Pundra University Central Library — Complete Project Description & System Guide

> **A clear, part-by-part guide from start to finish explaining every concept, user portal, security flow, database table, and real-world workflow in the Pundra University Central Library & UMS Digital Portal (`PUB-LIB-01`).**

---

## Table of Contents

- [Part 1: Project Overview & Purpose](#part-1-project-overview--purpose)
- [Part 2: Official University Identity & Preloaded Academic Data](#part-2-official-university-identity--preloaded-academic-data)
- [Part 3: User Roles, Separate Portals & Access Matrix](#part-3-user-roles-separate-portals--access-matrix)
- [Part 4: Step-by-Step Authentication, Admin OTP & Strong Password Flow](#part-4-step-by-step-authentication-admin-otp--strong-password-flow)
- [Part 5: Complete Module-by-Module Feature Guide](#part-5-complete-module-by-module-feature-guide)
  - [5A. Global Shell & Shared UI Experience](#5a-global-shell--shared-ui-experience)
  - [5B. Administrator Console (18 Modules)](#5b-administrator-console-18-modules)
  - [5C. Teacher Portal (6 Modules)](#5c-teacher-portal-6-modules)
  - [5D. Student / Member Portal (11 Modules)](#5d-student--member-portal-11-modules)
- [Part 6: End-to-End Real-World User Walkthroughs](#part-6-end-to-end-real-world-user-walkthroughs)
- [Part 7: System Architecture (How Everything Connects)](#part-7-system-architecture-how-everything-connects)
- [Part 8: Complete Database Design (SQLite + Firestore)](#part-8-complete-database-design-sqlite--firestore)
- [Part 9: Security Architecture & Safeguards](#part-9-security-architecture--safeguards)
- [Part 10: Presentation & Defense Q&A Cheat Sheet](#part-10-presentation--defense-qa-cheat-sheet)

---

## Part 1: Project Overview & Purpose

### What Is This System?
The **Pundra University Central Library & UMS Digital Portal** is a full-stack web application built for **Pundra University of Science & Technology (PUB)** in Gokul, Bogura, Bangladesh (`https://library.pundrauniversity.ac.bd/` & `https://pundrauniversity.ac.bd/`).

It brings together **three core university services** inside one unified platform:
1. **UMS-Verified Identity & Onboarding:** Every student and teacher is verified against the university's relational UMS directory (Faculties, Departments, HSC/Diploma Streams, Programs, and Batches) and activates their account using an **Admin-issued One-Time Password (OTP)** plus a **strong personal password**.
2. **e-Library & Digital Repository:** A searchable digital archive of e-Books, Academic Journals, Lecture Notes, Course Materials, Theses, Project Reports, and Research Papers—with inline document preview, upload, and download tracking.
3. **Physical Library Circulation & Management:** Complete print catalog management, real-time book borrowing/returning/renewals, reservation hold queues, automatic Bangladeshi Taka (`৳`) overdue fine tracking, bKash/Nagad/Cash settlement, Print/PDF/DOCX reporting, Digital Library Cards, Follow-Up Emails, Audit Logging, and a Bilingual (English/Bangla/Banglish) AI Help Desk.

### Real-World Problems Solved

| Everyday University Library Challenge | How This Platform Solves It |
| :--- | :--- |
| Unauthorized or fake account registrations | Only official UMS-listed Students & Teachers can activate accounts using a single-use, time-limited **Admin OTP** and a strictly validated **Strong Password**. |
| Mixing Admin and Student login screens | **Separate routes:** Students & Teachers sign in at `/`, while Administrators have a dedicated portal at `/admin`. |
| Confusing academic dropdowns (wrong batches/streams) | **Strict sequential cascading filters:** Every dropdown (Faculty → Department → Program/Stream → Batch → Section → Status) stays locked until the previous step is selected. |
| Scattered lecture notes, theses, and project reports | Dedicated **e-Library** and **Digital Library** modules with Faculty/Department/Program/Batch tagging, inline preview, upload, and download counters. |
| Manual batch-wise student lists & Excel formatting | Built-in **Batch Wise Student Report (UMS)** with 6-step sequential filtering, parent contact details, formatted printing, and CSV export. |
| Book stock errors & late fine disputes | Real-time copy count tracking, automatic `overdueDays × fineRatePerDay` (`৳`) calculation, transparent payment history, and a live Admin Audit Log. |
| Repetitive student questions at the library desk | Built-in **Bilingual AI Help Desk** (English, Bangla, Banglish) answering directly from live library records without requiring external paid API keys. |

---

## Part 2: Official University Identity & Preloaded Academic Data

All institutional branding, academic structure, and core rosters are grounded in official Pundra University data:

- **University:** Pundra University of Science & Technology (PUB) — `https://pundrauniversity.ac.bd/`
- **Library:** Pundra University Central Library (`PUB-LIB-01`) — `https://library.pundrauniversity.ac.bd/`
- **Location:** Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800, Bangladesh
- **Official Contact:** `library@pundrauniversity.edu.bd` · `+880 1313-377056`, `+880 1713-377076`
- **Service Hours:** `09:00 AM – 05:00 PM`
- **Localization:** Bangladeshi Taka (`৳`), `+880` phone formatting, local payment methods (`bKash`, `Nagad`, `Rocket`, `Cash at Desk`, `Bank Transfer`).

### Official 4 Faculties, 12 Departments, Streams & Batch Ranges

| Faculty | Dean | Departments | Programs / Streams & Official Batches |
| :--- | :--- | :--- | :--- |
| **Faculty of Science & Engineering (`FSE`)** | Prof. Dr. Md. Rafiqul Ahsan | **CSE** (Head: Md. Habib Ehsanul Hoque)<br>**EEE** (Electrical & Electronic Engineering)<br>**CE** (Civil Engineering)<br>**MPH** (Public Health) | • **CSE / EEE / CE — 2 Streams each:**<br>&nbsp;&nbsp;– **HSC Stream:** `22nd Batch` to `29th Batch`<br>&nbsp;&nbsp;– **Diploma Stream:** `16th Batch` to `23rd Batch`<br>• **MPH:** `10th` to `15th Batch` |
| **Faculty of Business Studies (`FBS`)** | Prof. Dr. Shahana Parvin | **BBA** (Business Administration) | • **BBA:** `22nd Batch` to `29th Batch`<br>• **MBA / EMBA / MBA (1 Year):** `10th` to `15th Batch` |
| **Faculty of Humanities & Social Sciences (`FHSS`)** | Prof. Dr. Abdul Karim | **ENG** (English), **IS** (Islamic Studies), **EDU** (Education), **BNG** (Bangla), **JMS** (Journalism & Media Studies), **DS** (Development Studies) | Undergraduate (`B.A. (Hons.)`, `B.Ed.`, `BSS (Hons.)`) & Postgraduate (`M.A.`, `M.Ed.`) programs with official batches |
| **Faculty of Law (`FL`)** | Prof. Dr. Mohammad Hossain | **LAW** (Law) | • **LL.B. (Hons.):** `11th` to `18th Batch`<br>• **LL.M.:** `6th` to `10th Batch` |

### Preloaded Real Departmental Rosters
- **Official CSE Department Faculty (20 Teachers):** Loaded with authentic University IDs (e.g., `30860176` Md. Habib Ehsanul Hoque, `48962374` Prof. Dr. Md. Rafiqul Ahsan, `66895024` Mst. Sahela Rahman, `01948833` M. Z. I. Juwel, etc.), Faculty Short Codes (`HEH`, `MRA`, `SR`, `MZI`, `MJ`, `MRK`, `IM`, etc.), designations, emails, phone numbers, office rooms (`NB-401`–`NB-404`), and status (`Active` / `On Leave`).
- **Official B.Sc. in CSE (HSC) 22nd Batch — Section A, Spring-2023 (20 Students):** Loaded with exact 16-digit Student IDs (`0322310105101002` through `0322310205101062`), full names, student phone numbers, father's name & phone, and mother's name & phone.

---

## Part 3: User Roles, Separate Portals & Access Matrix

The application strictly separates **Admin** access from **Student & Teacher** access:

- **User Portal URL (`/`):** Exclusively for **Students** and **Teachers** (Sign In + Admin OTP Verification & Password Setup). No Admin login option or demo credentials are shown here.
- **Administrator Portal URL (`/admin`):** Dedicated sign-in portal for **Library Administrators** (Email + Password, plus one-time First-Run Admin Setup if no admin account exists yet).

| Capability | Administrator (`/admin`) | Teacher (`/`) | Student (`/`) |
| :--- | :---: | :---: | :---: |
| Manage UMS Directory (Add Students/Teachers, Approve/Reject Accounts) | Yes | — | — |
| Issue Single-Use Admin One-Time Passwords (OTPs) | Yes | — | — |
| View & Search **e-Library** and **Digital Library** (Preview & Download) | Yes | Yes | Yes |
| Upload New Digital Resources (e-Books, Notes, Theses, Research Papers) | Yes | Yes | — |
| Delete Digital Resources | Yes | Own uploads | — |
| **Academic Search** (Strict Cascading Multi-Filter Search) | Yes | Yes | Yes |
| **Batch Wise Student Report (UMS)** + CSV Export + Print | Yes | Yes | — |
| Physical Library Catalog CRUD (Books, Categories, Journals, Theses) | Yes | — | Read/Browse |
| Physical Circulation Desk (Issue, Return, Renew, Hold Queue) | Yes | — | Self-Borrow / Renew / Hold |
| Overdue Fines, Payment Settlement (`bKash`/`Nagad`/Cash) & Follow-Up Mail | Yes | — | View Own Dues & Receipts |
| Institutional Reports (Print / PDF / DOCX / CSV) & Admin Audit Log | Yes | — | Digital Library Card Export |
| Bilingual AI Help Desk (Full Page + Synced Floating Modal) | — | — | Yes |
| Library Settings & JSON Backup/Restore | Yes | — | — |

---

## Part 4: Step-by-Step Authentication, Admin OTP & Strong Password Flow

Every authentication screen follows **strict sequential unlocking**—you cannot skip ahead to the next input until the current step is validly completed.

### Flow 1: User Onboarding / Password Reset via Admin OTP (On `/`)
1. **Admin Issues OTP:** From **UMS & Verification**, the Admin clicks **Issue OTP** next to any Student or Teacher (or enters their role + University ID in the OTP modal). The backend generates a secure random 8-character OTP (e.g., `AB3K-9M2P`), hashes it with `scrypt`, sets an expiration window (1–168 hours, default 24h), and displays the plain OTP once so the Admin can hand it to the user.
2. **User Opens `OTP Verify` Tab (or clicks the amber "Have an Admin OTP?" action card):**
   - **Step 1 — Role:** Choose **Student** or **Teacher** (unlocks Step 2).
   - **Step 2 — University ID:** Enter official Student ID (e.g., `0322310105101042`) or Teacher ID (e.g., `30860176`) (unlocks Step 3).
   - **Step 3 — Admin OTP + Verify:** Enter the OTP and click **Verify**. The server verifies the OTP against the hashed record (max 5 attempts, expiry check) and returns the verified UMS profile plus a short-lived signed setup token (unlocks Step 4).
   - **Step 4 — New Password (Strong Password Required):** A live 5-rule strength meter checks:
     - Minimum **8 characters**
     - At least **1 Uppercase letter (`A-Z`)**
     - At least **1 Lowercase letter (`a-z`)**
     - At least **1 Number (`0-9`)**
     - At least **1 Special character (`!@#$%^&*...`)**
     Step 5 remains **locked** until all 5 rules pass!
   - **Step 5 — Confirm Password:** Re-enter the exact same strong password. Clicking **Set New Password** consumes the OTP atomically on the server, hashes the new password with salted `scrypt`, marks the user `Verified`, and enables instant Sign In!

### Flow 2: Standard Student / Teacher Sign In (On `/`)
- **Step 1:** Select **Student** or **Teacher** → unlocks Step 2.
- **Step 2:** Enter **University ID** → unlocks Step 3.
- **Step 3:** Enter **Password** → unlocks **Sign In**.
- On success, the server returns a signed HMAC-SHA256 `Bearer` token stored strictly in React memory (never persisted to `localStorage`).

### Flow 3: Administrator Portal & First-Run Setup (On `/admin`)
- **Sign In:** Step 1 (**Admin Email**) → Step 2 (**Password**) → **Sign In**.
- **First-Time Admin Setup (only visible if no admin exists and no `ADMIN_INITIAL_PASSWORD` env var is set):** Step 1 (**Full Name**) → Step 2 (**Admin Email**) → Step 3 (**Strong Password** with live 5-rule checklist) → Step 4 (**Confirm Password**) → **Create Admin Account**. Locks permanently once claimed.

---

## Part 5: Complete Module-by-Module Feature Guide

### 5A. Global Shell & Shared UI Experience
- **Sapphire-Glass Auth Experience (`LoginPage.tsx`, `AdminLoginPage.tsx`):** Full-bleed photograph of the real Pundra University Central Library interior paired with a frosted sapphire-glass card, sliding animated mode tabs, warm-amber OTP action bar, and clear step badges (`1`, `2`, `3`...).
- **Smooth Motion System (`motion/react`):** Silky expo-out transitions across auth tabs, auth-to-dashboard swaps, sidebar active spring indicator, page changes, and modals—while automatically honoring OS `prefers-reduced-motion`.
- **Responsive Navigation (`Sidebar.tsx`, `TopBar.tsx`):** Collapsible desktop sidebar + mobile drawer tailored to each role, live unread notification counter, browser push notification bell, Quick Search trigger (`Ctrl+K` / `Cmd+K`), profile link, and sign-out confirmation.
- **Global Quick Search (`QuickSearchModal.tsx`):** Instant spotlight search across Books, Journals, Theses, Categories, and (for Admins) Members.
- **Browser Push Notifications (`PushNotificationContext.tsx`, `PushNotificationModal.tsx`):** Clean permission onboarding modal and live desktop/browser alerts for newly arriving library notifications.

---

### 5B. Administrator Console (18 Modules)

1. **Dashboard (`DashboardPage.tsx`) + Real-Time Audit Log (`AdminAuditLogSection.tsx`)**
   - 5 live KPI cards (Total Books & Copies, Active Members, Active Loans, Overdue Books & Accruing Fines, Fine Revenue in `৳`).
   - Recharts interactive charts (Monthly Issued vs. Returned Trends, Catalog Distribution by Category).
   - Overdue Alerts & Pending Hold Queue widgets.
   - Live searchable, filterable **Admin Audit Log** tracking Circulation, Members, Catalog, Payments, Settings, and System actions.
2. **e-Library (`DigitalRepositoryPage.tsx` — `e-library` scope)**
   - Manage, search, filter, preview, upload, and download **e-Books, Academic Journals, Lecture Notes, and Course Materials** tagged by Faculty, Department, Program/Stream, Batch, and Year.
3. **Digital Library (`DigitalRepositoryPage.tsx` — `digital-library` scope)**
   - Institutional research archive for **Theses, Project Reports, and Research Papers** with author, supervisor, keywords, inline PDF/document preview, upload, and download tracking.
4. **Academic Search (`AcademicSearchPage.tsx`)**
   - Unified search across both e-Library and Digital Library using strict sequential academic filters (Faculty → Department → Program/Stream → Batch) plus keyword, resource type, and publication year filters.
5. **Student Report (UMS) (`BatchStudentReportPage.tsx`)**
   - Official **Batch Wise Student Report** with 6-step sequential cascading filters: **Faculty → Department → Program/Stream → Batch → Section → Status**.
   - Displays Student ID, Student Name, Phone, Father's & Mother's Name/Phone, Batch/Session, and Status, with **CSV Export** and **Print Report**.
6. **UMS & Verification (`UmsManagementPage.tsx`)**
   - 4 organized tabs:
     - **Registered Accounts:** Approve (`Verified`), set `Pending`, `Reject`, or **Issue/Reissue OTP** for any user.
     - **UMS Students:** Searchable directory showing Student ID, Name, Email, Phone, Parents' Details (Father & Mother), Program/Batch/Section, Status, **Add UMS Student** (strict cascading modal), and 1-click **Issue OTP**.
     - **UMS Teachers:** Searchable directory showing Teacher ID + Short Code (`HEH`, `MRA`, etc.), Name & Designation, Department & Office Room, Email, Phone, Status, **Add UMS Teacher**, and 1-click **Issue OTP**.
     - **Academic Structure:** Visual overview of all 4 Faculties, 12 Departments, HSC/Diploma Streams, Programs, and official Batches.
7. **Books (`BooksPage.tsx`)** — Full CRUD for physical book inventory with ISBN uniqueness validation, shelf numbers, total/available copy guards, filters, pagination, and CSV export.
8. **Categories (`CategoriesPage.tsx`)** — Subject classifications (`CSE`, `LIT`, `HIS`, `BBA`, `SCI`, `LAW`) with shelf prefixes and live item counts.
9. **Journals (`JournalsPage.tsx`)** — Physical academic periodicals CRUD with volume, issue, publisher, and category filters.
10. **Theses (`ThesesPage.tsx`)** — Printed thesis register CRUD with researcher, supervisor, department, and sub-category filtering.
11. **Issue & Return (`IssueReturnPage.tsx`)** — Circulation desk for issuing books (enforcing active status, max quota, stock, no duplicate active copies), returning books (auto-calculating overdue fines & creating `Pending` invoices), renewing loans (up to 2 times), and fulfilling/canceling Book Holds.
12. **Members (`MembersPage.tsx` + `FollowUpMailModal.tsx`)** — Physical library member directory CRUD + 1-click **Auto-Generated Follow-Up Mail** (English & Bangla templates) pre-filled with active loans, overdue days, and unpaid fines (`mailto:` / Gmail / Copy Draft).
13. **Due & Fines (`DueFinesPage.tsx`)** — Dedicated action board for overdue active loans and unpaid returned fines with live fine accrual, direct Collect Fine, and Follow-Up Mail triggers.
14. **Payments (`PaymentsPage.tsx`)** — Financial ledger for `Pending` and `Paid` fine settlements via `bKash`, `Nagad`, `Rocket`, `Cash at Desk`, or `Bank Transfer` with reference codes and CSV export.
15. **Notifications (`NotificationsPage.tsx`)** — Broadcast library-wide announcements and manage circulation alerts.
16. **Reports (`ReportsPage.tsx` + `documentExporter.ts`)** — 5 institutional reports (Inventory Catalog, Active Circulation, Overdue & Dues, Member Directory, Fine Revenue) exportable as **Formatted Print**, **PDF (`.pdf`)**, **Word (`.docx`)**, and **CSV (`.csv`)**.
17. **Admin Profile (`AdminProfilePage.tsx`)** — Librarian identity management and **Strong Password Rotation** (with live 5-rule password checklist).
18. **Settings (`SettingsPage.tsx`)** — Library identity, loan duration, daily fine rate (`৳`), max books quota, notification preferences, and atomic **JSON Backup / Restore**.

---

### 5C. Teacher Portal (6 Modules — `TeacherPortalPage.tsx` + Shared Academic Modules)
1. **Teacher Dashboard:** Personalized faculty summary showing department, designation, total accessible digital resources, own uploads, total student downloads, and quick action links.
2. **e-Library:** Browse, preview, download, and **Upload** new e-Books, Journals, Lecture Notes, and Course Materials (and delete own uploads).
3. **Digital Library:** Browse, preview, download, and **Upload** supervised Theses, Project Reports, and Research Papers.
4. **Academic Search:** Strict sequential Faculty → Department → Program/Stream → Batch search across all digital library materials.
5. **Student Report (UMS):** Run 6-step sequential Batch Wise Student Reports, view parent contacts, export CSV, and print official rosters.
6. **Teacher Profile:** View UMS-verified faculty identity, University ID, Faculty, Department, Designation, Email, and Phone.

---

### 5D. Student / Member Portal (11 Modules — `MemberPortalPage.tsx` + Shared Academic Modules)
1. **Dashboard:** Personalized welcome banner, 4 live reading stats (Active Borrowed, Overdue Count, Outstanding Dues `৳`, Active Holds), due-soon alerts, and quick shortcuts.
2. **e-Library:** Browse, filter, preview inline, and download e-Books, Journals, Lecture Notes, and Course Materials.
3. **Digital Library:** Browse, preview, and download Theses, Project Reports, and Research Papers.
4. **Academic Search:** Sequential multi-filter search across all digital resources.
5. **Library Catalog (Books, Journals & Theses):** Live physical availability, **Self-Borrow** (with policy confirmation modal), **Place Hold** when out of stock, and **Wishlist (Save to Reading List)**.
6. **Borrowed Books & Holds:** Active loans with countdown/overdue indicators, self-service **Renew Loan**, and **Cancel Hold**.
7. **Borrowing History:** Full chronological history of returned books and fine status.
8. **Dues & Payments:** Accruing overdue fines, unpaid balances, and settled receipts (`bKash`/`Nagad`/Cash).
9. **Notifications:** Personal circulation notifications and library announcements.
10. **Bilingual AI Help Desk (`MemberHelpDesk.tsx` + `MemberHelpDeskFloatingModal.tsx`):**
    - Accessible both as a full page and a **floating chat modal** synced via `MemberHelpDeskContext`.
    - Understands **English, Bangla (বাংলা), and Banglish** and queries live library records directly with zero external API key required.
11. **Student Profile & Digital Library Card:** Verified UMS student profile, borrowing quota progress bar, and styled **Digital Library Member Card** exportable via **Print**, **PDF**, and **Word (`.docx`)**.

---

## Part 6: End-to-End Real-World User Walkthroughs

### Walkthrough 1: Onboarding a CSE 22nd Batch Student via Admin OTP
1. Admin visits `/admin`, signs in, and opens **UMS & Verification → UMS Students**.
2. Admin searches `0322310105101042` (*Md. Ahsanur Rahaman*, CSE HSC 22nd Batch, Section A) and clicks **Issue OTP**.
3. The server generates a single-use OTP (e.g., `K7M4-P9Q2`) valid for 24 hours; Admin copies and shares it with the student.
4. The student opens `/`, clicks **OTP Verify** (or the amber **"Have an Admin OTP?"** card), selects **Student**, enters `0322310105101042`, enters the OTP, and clicks **Verify**.
5. Their verified UMS profile appears and unlocks **Step 4: New Password**. The student enters a strong password (e.g., `Pundra@2026`), watches all 5 checklist rules turn green, confirms it in Step 5, and clicks **Set New Password**.
6. The student clicks **Go to Sign In**, signs in with `Student` + `0322310105101042` + their new password, and enters the Student Portal immediately!

### Walkthrough 2: Teacher Uploads Lecture Notes & Exports CSE 22nd Batch Roster
1. A CSE teacher (e.g., `30860176` — *Md. Habib Ehsanul Hoque*) activates their account via Admin OTP and signs in on `/`.
2. In **e-Library**, they click **Upload Resource**, sequentially choose `FSE → CSE → B.Sc. in CSE (HSC) → 22nd Batch`, attach a PDF lecture note, and publish it. Students can preview and download it right away.
3. Next, the teacher opens **Student Report (UMS)**, selects `FSE → CSE → B.Sc. in CSE (HSC) → 22nd Batch → Section A → Active`, clicks **Search**, views all 20 official Spring-2023 students with guardian phone numbers, and clicks **Export CSV** or **Print Report**.

### Walkthrough 3: Physical Book Circulation, Overdue Follow-Up & Fine Settlement
1. A student borrows a book from **Library Catalog** (or Admin issues it on **Issue & Return**). Stock decrements automatically, due date is calculated (`+14 days`), notifications fire, and Admin's **Audit Log** updates live.
2. If a book passes its due date, late fines accrue automatically (`overdueDays × ৳20/day`). Admin clicks **Follow-Up Mail** on **Due & Fines** or **Members** to launch a pre-filled English or Bangla reminder email.
3. When the book is returned, stock increments and a `Pending` invoice appears in **Payments**. Admin records settlement via `bKash`/`Nagad`/`Cash` with a transaction reference, updating Dashboard Revenue and the student's **Dues & Payments** instantly.

---

## Part 7: System Architecture (How Everything Connects)

The application uses a **Full-Stack Hybrid Architecture**:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     REACT 19 + TAILWIND v4 + MOTION UI                       │
│   Public Auth:  / (Student & Teacher)   |   /admin (Admin Portal)            │
│   Portals:      Admin (18 Views)  |  Teacher (6 Views)  |  Student (11 Views)│
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │
            ┌───────────────────────────┴───────────────────────────┐
            ▼                                                       ▼
┌──────────────────────────────────────────┐ ┌─────────────────────────────────┐
│  EXPRESS API BACKEND (Node.js + TSX)     │ │  FIREBASE REAL-TIME SYNC        │
│  • /api/auth/*      (Auth, OTP, Setup)   │ │  • src/lib/firebase.ts          │
│  • /api/ums/*       (Taxonomy, Directory,│ │  • src/services/firestoreSync.ts│
│                      Student Reports)    │ │  • 11 Live Firestore Collections│
│  • /api/resources/* (e-Library, Digital  │ │  • Atomic writeBatch updates    │
│                      Uploads & Downloads)│ │  • Physical Books, Loans, Fines,│
│                                          │ │    Holds, Wishlists, Audit Log  │
│  [Node SQLite — data/pub_library.sqlite] │ └─────────────────────────────────┘
│  [Local File Uploads — uploads/]         │
└──────────────────────────────────────────┘
```

- **Auth & Academic Repository Layer (`Express + SQLite`):** Manages authoritative UMS records (Faculties, Departments, Streams/Programs, Batches, Teachers, Students), scrypt password & OTP hashing, HMAC-signed Bearer tokens, role-based API middleware, file uploads (`multer`), and safe document downloads.
- **Physical Library Circulation Layer (`Firebase Cloud Firestore`):** Powers instant cross-device synchronization for physical books, loans, holds, wishlists, payments, notifications, settings, and the Admin Audit Log.

---

## Part 8: Complete Database Design (SQLite + Firestore)

### A. Relational SQL Database (`server/schema.sql` — 9 Tables)

| # | Table | Purpose & Key Columns |
| :-: | :--- | :--- |
| 1 | `faculties` | Official PUB faculties (`id`, `code`, `name`, `dean_name`) |
| 2 | `departments` | 12 official departments linked via `faculty_id` (`code`, `name`, `head_name`) |
| 3 | `programs` | Programs & streams (`HSC`, `Diploma`, `Regular`) linked via `department_id` |
| 4 | `batches` | Official batch ranges (`batch_name`, `intake_session`, `admission_year`) linked via `program_id` |
| 5 | `ums_teachers` | Faculty directory (`teacher_id`, `short_code`, `full_name`, `department_id`, `designation`, `email`, `phone`, `office`, `status`) |
| 6 | `ums_students` | Student directory (`student_id`, `full_name`, `phone`, `father_name`, `father_phone`, `mother_name`, `mother_phone`, `email`, `program_id`, `batch_id`, `section`, `status`) |
| 7 | `users` | Activated login accounts (`role`, `university_id`, `full_name`, `email`, `password_hash`, `verification_status`, `ums_matched`, academic FKs) |
| 8 | `one_time_passwords` | Single-use hashed Admin OTPs (`role`, `university_id`, `otp_hash`, `issued_by`, `attempts`, `max_attempts`, `expires_at`, `used_at`) |
| 9 | `digital_resources` | e-Library & Digital Library files (`library_type`, `resource_type`, `title`, `author`, `supervisor`, `keywords`, academic FKs, `stored_file_name`, `download_count`) |

### B. Firebase Cloud Firestore Collections (11 Collections)
`categories`, `books`, `journals`, `theses`, `members`, `loans`, `reservations`, `wishlists`, `payments`, `notifications` (including `aud-` partitioned Admin Audit Logs), and `settings` (`library`).

---

## Part 9: Security Architecture & Safeguards

- **Separate Admin Entry Route:** Administrators sign in exclusively at `/admin`; the standard `/` portal contains zero Admin controls or demo credentials.
- **Single-Use Hashed Admin OTPs:** OTPs are hashed with salted `scrypt` before storage, capped at 5 verification attempts, time-limited, and consumed atomically when a new password is set.
- **Strict Strong Password Enforcement (Client + Server):** Both frontend checklists and backend Zod validators reject any new password that is shorter than 8 characters or missing an uppercase letter, lowercase letter, number, or special character.
- **Memory-Only Bearer Sessions:** HMAC-SHA256 signed session tokens are stored exclusively in React memory (never in `localStorage` or `sessionStorage`) and verified on every protected Express route via `requireAuth` and `requireRoles(...)`.
- **Parameterized SQL & Safe File Handling:** All SQLite queries use prepared statements (zero SQL string concatenation). Uploaded files are validated by extension and MIME type, renamed to random UUIDs, and verified with `path.resolve` boundary confinement before download.
- **Zero Hardcoded Secrets:** Environment secrets (`SESSION_SECRET`, `ADMIN_INITIAL_PASSWORD`, `ADMIN_EMAIL`) are read exclusively from server `process.env` with safe first-run admin claim support.

---

## Part 10: Presentation & Defense Q&A Cheat Sheet

**Q1. Why are Admin login and Student/Teacher login on separate URLs (`/` and `/admin`)?**  
> Separating `/admin` from `/` reduces exposure of administrative controls on public student devices and enforces strict portal-scoped role checks on `/api/auth/login`, so an Admin cannot accidentally sign in through the user form and Students/Teachers cannot sign in through `/admin`.

**Q2. How does the Admin One-Time Password (OTP) onboarding prevent unauthorized accounts?**  
> Users cannot freely self-register with arbitrary IDs. An Admin verifies the person's identity in UMS and issues a single-use, expiring OTP (hashed in SQLite with `scrypt`). The user must match their exact Role, University ID, and OTP (max 5 tries) before unlocking the Strong Password setup form.

**Q3. How is the Strong Password policy enforced?**  
> Both the UI (live 5-rule strength checklist that keeps Confirm Password locked until satisfied) and the Express backend (`strongPasswordSchema` via Zod on `/api/auth/otp/complete-setup` and `/api/auth/setup-admin`) enforce at least 8 characters including uppercase, lowercase, number, and special character.

**Q4. How do HSC and Diploma streams work for CSE, EEE, and CE?**  
> The `programs` table includes a constrained `stream` column (`HSC`, `Diploma`, `Regular`). CSE, EEE, and CE each define two distinct programs (`HSC` with Batches 22–29 and `Diploma` with Batches 16–23), and every filter dropdown cascades strictly from Faculty → Department → Program/Stream → Batch.

**Q5. Why does the system use both SQLite (Express) and Firebase Firestore?**  
> Express + SQLite enforces strict relational integrity (foreign keys, unique constraints, scrypt hashing, OTP lifecycle, secure file uploads/downloads) for UMS, Authentication, e-Library, and Digital Repository, while Firebase Cloud Firestore powers real-time cross-device updates for physical circulation, holds, fines, push alerts, and the live Audit Log.

**Q6. How are PDF, Word (DOCX), CSV, and Print outputs generated without popup blockers?**  
> `src/utils/documentExporter.ts` generates multi-page PDFs with `jsPDF` + `jspdf-autotable`, editable `.docx` files with `docx`, and prints via an isolated in-DOM `@media print` sheet instead of `window.open()`.
