# Pundra University Central Library — Real-Time Library Management System

A full-featured, real-time web application built for **Pundra University of Science & Technology (PUB) Central Library (`PUB-LIB-01`)**, Gokul, Bogura, Bangladesh (`https://library.pundrauniversity.ac.bd/`).

The system unifies **Admin Library Operations** and a **Self-Service Member Portal** over a live **Firebase Cloud Firestore** backend with instant real-time synchronization, Bangladeshi localization (`৳` BDT currency, `+880` phone format, bKash/Nagad/Cash payments), print/PDF/DOCX reporting, browser push notifications, auto-generated member follow-up emails, an offline-capable bilingual (English/Bangla/Banglish) AI Help Desk, and a real-time Admin Audit Log.

> **Looking for a beginner-friendly, step-by-step walkthrough of every screen, button, real-world scenario, and Final-Year Defense Q&A?** Read the full [Project Description & System Guide (`PROJECT_DESCRIPTION.md`)](./PROJECT_DESCRIPTION.md).

---

## Table of Contents

1. [Institutional Context & Project Details](#1-institutional-context--project-details)
2. [Technology Stack](#2-technology-stack)
3. [System Architecture & Data Flow](#3-system-architecture--data-flow)
4. [Real-Time Database & Firestore Schema](#4-real-time-database--firestore-schema)
5. [Complete Module-by-Module Features & Workflows](#5-complete-module-by-module-features--workflows)
   - [A. Authentication, Navigation & Global Utilities](#a-authentication-navigation--global-utilities)
   - [B. Admin Console (13 Modules)](#b-admin-console-13-modules)
   - [C. Member Self-Service Portal (8 Modules)](#c-member-self-service-portal-8-modules)
   - [D. Cross-Cutting Intelligent Engines](#d-cross-cutting-intelligent-engines)
6. [How Every Module Connects (End-to-End Flow Map)](#6-how-every-module-connects-end-to-end-flow-map)
7. [Default Login Credentials](#7-default-login-credentials)
8. [Local Setup & Deployment](#8-local-setup--deployment)
9. [Firebase Security Rules Reference](#9-firebase-security-rules-reference)
10. [Project Directory Structure](#10-project-directory-structure)

---

## 1. Institutional Context & Project Details

| Field | Details |
| :--- | :--- |
| **Institution** | Pundra University of Science & Technology (PUB) |
| **Library Name** | Pundra University Central Library (`PUB-LIB-01`) |
| **Location** | Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800, Bangladesh |
| **Official Portal** | `https://library.pundrauniversity.ac.bd/` |
| **Library Hours** | `09:00 AM – 05:00 PM` |
| **Library Desk Contact** | `library@pundrauniversity.edu.bd` · `+880 1313-377056, +880 1713-377076` |
| **Lead Personnel** | Md. Abdul Karim (Assistant Librarian, `PUB-LIB-ADM-01`) · Most. Rehena Khatun (Administrator, Library Office) |
| **Primary Initial Member** | **Suraya Sharmin Moni Sinthia** · ID: `0322310205101038` · Department of CSE, PUB · Semester: `8th` · Current Session: `Summer 26` |

---

## 2. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript 7 (Strict Mode) |
| **Build Tool & Bundler** | Vite 8 (`@vitejs/plugin-react`) |
| **Styling & Design System** | Tailwind CSS v4 (`@tailwindcss/vite`), Plus Jakarta Sans + JetBrains Mono |
| **Animations & Icons** | Motion (`motion/react` v12) & Lucide React |
| **Data Visualization** | Recharts v3 (Monthly Circulation Trends, Category Distribution Charts) |
| **Real-Time Backend** | Firebase Cloud Firestore v13 (`onSnapshot` live listeners + batched writes) & Firebase Auth (Anonymous session) |
| **Document Generation** | `jspdf` + `jspdf-autotable` (PDF), `docx` (Microsoft Word `.docx`), Formatted Browser Print (`@media print` isolated sheet), CSV Exporter |
| **Notifications** | Browser Web Notifications API (`PushNotificationContext`) + In-App Firestore Notification Feed |

---

## 3. System Architecture & Data Flow

The application uses a **three-tier client-reactive architecture** with a single source of truth (`LibraryContext`) synchronized continuously with Firebase Cloud Firestore:

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                         PRESENTATION LAYER (React UI)                      │
│  ┌──────────────────────────┐  ┌────────────────────────────────────────┐  │
│  │ Admin Console (13 Pages) │  │ Member Portal (8 Views + Floating AI)  │  │
│  └────────────┬─────────────┘  └───────────────────┬────────────────────┘  │
│               └─────────────────┬──────────────────┘                       │
│     Global Shell: Sidebar, TopBar, QuickSearch (Ctrl+K), Toasts, Modals    │
└─────────────────────────────────┼──────────────────────────────────────────┘
                                  ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                     STATE & BUSINESS LOGIC CONTEXTS                        │
│  1. LibraryContext          → Auth, CRUD, Circulation Rules, Fines, Audits │
│  2. MemberHelpDeskContext   → Shared Chat State (Full Page + Modal Sync)   │
│  3. PushNotificationContext → Permission Modal & Real-Time Browser Alerts  │
└──────────────┬──────────────────────────────────────────┬──────────────────┘
               ▼                                          ▼
┌─────────────────────────────────────────┐ ┌────────────────────────────────┐
│       UTILITY & ENGINE LAYER            │ │   FIREBASE PERSISTENCE LAYER   │
│ • memberHelpDeskEngine.ts (Bilingual AI)│ │ • src/lib/firebase.ts          │
│ • documentExporter.ts (Print/PDF/DOCX)  │ │   (Auth + Firestore Init)      │
│ • followUpEmailBuilder.ts (Mailto Draft)│ │ • src/services/firestoreSync.ts│
│ • pushNotifications.ts (Web Push API)   │ │   (11 Live onSnapshot Streams  │
│ • libraryHelpers.ts (Dates, BDT, CSV)   │ │    + Atomic Write Batches)     │
└─────────────────────────────────────────┘ └───────────────┬────────────────┘
                                                            ▼
                                            ┌────────────────────────────────┐
                                            │   Firebase Cloud Firestore     │
                                            │   Project: final-year-defense  │
                                            └────────────────────────────────┘
```

### Optimistic Real-Time Execution Pattern
1. Every action (issuing a book, returning a book, registering a member, settling a fine, changing settings) validates business rules immediately inside `LibraryContext`.
2. State updates optimistically in React for instant UI feedback while `persistOps()` commits an **atomic Firestore `writeBatch`** (combining entity write + stock adjustment + notification + audit log entry).
3. All active tabs/devices subscribed via `onSnapshot()` receive the change within milliseconds, keeping Admin and Member portals synchronized in real time.
4. `normalizeDatabase()` automatically migrates legacy or incomplete documents on load without losing user edits.

---

## 4. Real-Time Database & Firestore Schema

Data is organized into **11 Cloud Firestore collections** managed in `src/services/firestoreSync.ts`:

| Collection | Purpose | Key Relations |
| :--- | :--- | :--- |
| `categories` | Subject/shelf classifications (`CSE`, `LIT`, `HIS`, `BBA`, `SCI`, `LAW`) | Referenced by `books.categoryId` & `journals.categoryId` |
| `books` | Book inventory with `totalCopies`, `availableCopies`, `isbn`, `shelfNumber` | Referenced by `loans`, `reservations`, `wishlists`, `payments` |
| `journals` | Academic journals (volume, issue, publisher, year) | Linked to `categories` |
| `theses` | University research & defense theses (researcher, supervisor, department) | Searchable in Catalog & AI Help Desk |
| `members` | Registered student/faculty members (`memberCode`, `fullName`, `department`, `semester`, `currentSession`, `email`, `phone`, `status`, `password`) | Referenced by `loans`, `reservations`, `payments`, `notifications`, `wishlists` |
| `loans` | Active & historical book issuances (`issueDate`, `expectedReturnDate`, `actualReturnDate`, `status`, `fineAmount`, `finePaid`, `renewedCount`) | Links `books` ↔ `members`; generates `payments` |
| `reservations` | Hold queue for out-of-stock books (`Active`, `Fulfilled`, `Cancelled`) | Links `books` ↔ `members`; auto-fulfills on return |
| `wishlists` | Per-member saved reading lists (`docId = memberId`, `{ bookIds: string[] }`) | Links `members` → `books[]` |
| `payments` | Fine invoices & settled payment records (`bKash`, `Nagad`, `Cash`, reference code) | Links `loans`, `members`, `books` |
| `notifications` | Real-time alerts for Admin/Members **AND** partitioned Audit Log records (`id` prefix `aud-`, `isAuditLog: true`, `read: true`, `targetRole: 'admin'`) | Drives Notification Bell, Push Alerts, and Admin Audit Log |
| `settings` (`library`) | Institutional identity, Admin profile/credentials, circulation rules (`borrowingDurationDays`, `fineRatePerDay`, `maxBooksPerMember`, `currencySymbol: '৳'`), notification settings | Consumed globally across all modules |

---

## 5. Complete Module-by-Module Features & Workflows

### A. Authentication, Navigation & Global Utilities
- **Role-Based Sign-In (`LoginPage.tsx`)**:
  - Single unified login screen for both **Administrators** (Email or Admin Staff ID `PUB-LIB-ADM-01` + password) and **Members** (Student/Member ID e.g. `0322310205101038` or Email + password).
  - One-click demo credential autofill buttons for Admin and active Member accounts.
  - Inactive/suspended member accounts are automatically blocked from signing in with a clear error message.
- **Responsive Shell (`Sidebar.tsx`, `TopBar.tsx`, `App.tsx`)**:
  - Collapsible desktop sidebar + mobile slide-over drawer with role-specific navigation menus.
  - Top bar with live unread notification badge, browser push notification bell shortcut, profile quick-link, sign-out confirmation, and **Global Quick Search (`Ctrl+K` / `Cmd+K`)**.
- **Global Quick Search (`QuickSearchModal.tsx`)**:
  - Instant live search across Books, Journals, Theses, Categories, and (for Admins) Members with keyboard navigation and jump-to-module actions.
- **Resilience (`ErrorBoundary.tsx`, `ToastContainer.tsx`, `ConfirmDialog.tsx`)**:
  - Crash recovery boundary with session reset, non-blocking toast notifications, and confirmation dialogs for every destructive or circulation-critical action.

---

### B. Admin Console (13 Modules)

1. **Dashboard (`DashboardPage.tsx`) + Real-Time Audit Log (`AdminAuditLogSection.tsx`)**
   - **KPI Summary Cards**: Total Books & Copies, Active Members, Currently Issued Books, Overdue Books & Accruing Fines, Collected Fine Revenue (`৳`).
   - **Interactive Recharts Analytics**: Monthly Borrowing vs. Return trend chart and Collection Distribution by Category chart.
   - **Actionable Feeds**: Active Overdue Loans quick-list, Pending Book Holds queue, and quick navigation buttons.
   - **Real-Time Admin Audit Log**: Tracks critical actions live across **Circulation**, **Members**, **Catalog**, **Payments**, **Settings**, and **System** events with search, category filter pills, actor role badges, timestamps, and live Firestore sync.

2. **Books Management (`BooksPage.tsx`)**
   - Full CRUD (Add, Edit, Delete) for library books with Title, Author, ISBN, Category, Publisher, Publication Year, Shelf Number, Total Copies, and Available Copies.
   - Duplicate ISBN validation, search, category filter, availability filter (`All`, `Available`, `Checked Out`), pagination, and CSV export.
   - Prevents deleting books that currently have active issued loans.

3. **Categories Management (`CategoriesPage.tsx`)**
   - Create, edit, and delete subject categories with shelf prefix codes (`CSE`, `LIT`, `HIS`, `BBA`, `SCI`, `LAW`) and live item counts per category.

4. **Academic Journals (`JournalsPage.tsx`)**
   - Manage university and academic journals (*Journal of Pundra University of Science and Technology*, etc.) with Author/Editorial Board, Publisher, Volume, Issue, Year, and Category filters.

5. **Research Theses Archive (`ThesesPage.tsx`)**
   - Manage student/faculty defense theses with Title, Researcher, Supervisor, Department, Sub-Category, and Publication Year, plus search and department filtering.

6. **Issue & Return Circulation Desk (`IssueReturnPage.tsx`)**
   - **Issue Book**: Select active member + available book; automatically validates member status, borrowing quota (`maxBooksPerMember`), duplicate active copy prevention, and computes due date (`today + borrowingDurationDays`).
   - **Return / Check-In**: Calculates overdue days and late fine (`overdueDays × fineRatePerDay`), increments `availableCopies`, creates a `Pending` fine payment invoice if overdue, and checks for queued reservations.
   - **Loan Renewal**: Extends due date (up to 2 renewals per non-overdue loan).
   - **Hold Queue Management**: Fulfill an active reservation directly into an issued loan (when a copy is available) or cancel holds.

7. **Members Directory (`MembersPage.tsx`) + Follow-Up Mail (`FollowUpMailModal.tsx`)**
   - Register, edit, activate/deactivate, view full profile, and delete members with **Member / Student ID**, **Full Name**, **Department**, **Semester**, **Current Session**, **Email**, **Phone**, **Registration Date**, and **Login Password** (with auto-generator and visibility toggle).
   - Real-time member metrics (active borrowed books, outstanding dues, borrowing history, fine payment history) and CSV export.
   - **Direct Auto-Generated Follow-Up Mail**: Clicking the mail icon next to any member opens `FollowUpMailModal`, which dynamically compiles all of that member's active borrowed books, overdue days, due dates, and pending fines (`৳`) into a ready-to-send email (English or Bangla template) sent directly from the Admin's email client (`mailto:`) to the member's registered email, plus 1-click Copy Draft and Gmail Web Compose options — while logging an audit entry.

8. **Due & Overdue Fines (`DueFinesPage.tsx`)**
   - Dedicated view of all overdue active loans and unpaid returned fines with live fine accrual calculation, direct **Collect Fine** action, and **Send Follow-up Mail** button per overdue member.

9. **Payments & Fine Settlement (`PaymentsPage.tsx`)**
   - Tracks all `Pending` and `Paid` fine records with Bangladeshi payment methods (`bKash`, `Nagad`, `Rocket`, `Cash at Desk`, `Bank Transfer`), reference codes, revenue totals, search/status filters, and printable receipts/CSV export.

10. **Notifications Center (`NotificationsPage.tsx`)**
    - Broadcast library-wide announcements to all members, filter by unread/type, mark individual or all notifications read, and manage browser push alerts.

11. **Reports & Document Export (`ReportsPage.tsx`)**
    - Generates 5 structured institutional reports: **Inventory Catalog**, **Active Circulation**, **Overdue & Dues**, **Member Directory**, and **Fine Revenue Summary**.
    - Every report supports **Formatted Print**, **PDF Download (`jsPDF`)**, **Word DOCX Download (`docx`)**, and **CSV Export** with full Pundra University Central Library headers and verification footers.

12. **Admin Profile (`AdminProfilePage.tsx`)**
    - Dedicated executive staff profile for the Assistant Librarian (`Md. Abdul Karim`, `PUB-LIB-ADM-01`), independent password rotation, authority scope overview, active policy snapshot, and recent system activity.

13. **Library Settings & Backup (`SettingsPage.tsx`)**
    - Configure Library Name, Code, Phone, Desk Email, Campus Address, Borrowing Duration, Daily Fine Rate, Max Books Quota, Currency Symbol (`৳`), and Notification Preferences.
    - **Full JSON Backup & Restore**, **Restore Seed Dataset**, and **Clear All Data** (all synced atomically to Firestore and logged to the Audit Log).

---

### C. Member Self-Service Portal (8 Modules — `MemberPortalPage.tsx`)

1. **My Dashboard**: Personalized greeting, 4 live reading stats (Active Borrowed, Overdue Count, Outstanding Dues `৳`, Active Holds), due-soon alerts, and quick links.
2. **Library Catalog (Books, Journals & Theses)**:
   - Browse & filter the live catalog with real-time copy availability.
   - **Self-Borrow**: Instant check-out with confirmation modal (enforcing member quota & active status).
   - **Place Hold**: Join reservation queue when all copies are checked out.
   - **Save to Reading List (Wishlist)**: Bookmark favorite books synced to Firestore `wishlists`.
3. **Borrowed Books & Holds**: View currently borrowed books with countdown/overdue indicators, self-service **Renew Loan** button (up to 2 times if not overdue), and active holds management (cancel hold).
4. **Borrowing History**: Complete archive of returned books with issue/return dates and fine settlement status.
5. **Dues & Payments**: View accruing overdue fines, unpaid returned fines, and settled payment receipts (`bKash`/`Nagad`/Cash).
6. **Notifications**: Personal circulation alerts (issues, returns, renewals, overdue warnings, library announcements) with unread filtering and mark-as-read controls.
7. **AI Help Desk (`MemberHelpDesk.tsx` + `MemberHelpDeskFloatingModal.tsx`)**:
   - Available both as a dedicated full page and as a **floating action button modal** accessible from anywhere in the Member Portal.
   - Both views share the exact same live conversation state via `MemberHelpDeskContext` (persisted in `sessionStorage` per member).
8. **Member Profile & Digital Library Card**:
   - Displays full academic profile (**Name, Student ID, Department, Semester, Current Session, Email, Phone, Registration Date**) and borrowing quota progress bar.
   - Interactive **Digital Library Member Card** with 1-click **Print**, **PDF Download**, and **DOCX Download** buttons.

---

### D. Cross-Cutting Intelligent Engines

- **Bilingual Live-Database AI Help Desk (`src/utils/memberHelpDeskEngine.ts`)**:
  - Works with zero external API keys or latency by querying the member's live `LibraryDatabase` snapshot directly.
  - Understands **English, Bangla (বাংলা), and Banglish** queries.
  - Detects intent across 12 domains: current borrowed books & due dates, overdue/unpaid fines, active holds, saved reading list, borrowing history, library rules & renewal policy, specific book/author/ISBN search, available catalog overview, journals, theses, unread notifications, and member profile / PUB library office hours & staff contacts.
  - Returns formatted answers with clickable quick-navigation action buttons.
- **Browser Push Notification Engine (`PushNotificationContext.tsx`, `PushNotificationModal.tsx`, `pushNotifications.ts`)**:
  - Elegant permission onboarding modal explaining benefits before requesting browser `Notification.requestPermission()`.
  - Watches live Firestore `notifications` updates and fires native desktop/browser push alerts when new relevant events arrive (with unread badge awareness and test notification support).
- **Unified Print / PDF / DOCX Exporter (`src/utils/documentExporter.ts`)**:
  - Isolated print sheet injection (never uses blocked `window.open()` popups, iframe-safe).
  - Generates branded A4 PDFs (`jsPDF` + `autoTable`) and editable Microsoft Word `.docx` files (`docx`) for both Admin Reports and Member Digital Library Cards.

---

## 6. How Every Module Connects (End-to-End Flow Map)

| Trigger Action | Real-Time Cascade Across Modules |
| :--- | :--- |
| **Admin or Member borrows a book** | `books.availableCopies` decrements → new `loans` doc created → `notifications` alerts sent to Member & Admin → Push Notification triggers on listening clients → `AdminAuditLogSection` logs `"Book Issued"` in real time → Dashboard KPIs & Member Quota bar update instantly → AI Help Desk immediately reflects the new loan. |
| **Admin returns (checks in) a book** | `loans.status` becomes `'Returned'` → `books.availableCopies` increments → if overdue, `fineAmount` is locked & a `Pending` `payments` invoice is generated (visible in **Due & Fines**, **Payments**, and Member's **Dues & Payments**) → `notifications` & `Audit Log` update live. |
| **Member places a Hold on an unavailable book** | `reservations` doc created (`Active`) → appears on Admin **Dashboard** & **Issue & Return** Hold Queue → Admin can click **Fulfill Hold** once a copy returns, atomically converting the reservation into an active `loan`. |
| **Admin settles a fine payment** | `payments.status` updates to `'Paid'` with payment method (`bKash`/`Nagad`/`Cash`) & reference code → linked `loans.finePaid` flips to `true` → disappears from **Due & Fines** → Dashboard Revenue KPI increments → Member **Dues & Payments** updates live → Audit Log records `"Fine Payment Settled"`. |
| **Admin registers/updates a member** | `members` doc updates in Firestore → Member can immediately sign in on `LoginPage` using their ID (`0322310205101038`) or Email + password → Member Profile, Digital Library Card (Print/PDF/DOCX), and AI Help Desk reflect the updated Department, Semester, and Current Session → Audit Log records the change. |
| **Admin sends Follow-Up Mail** | `followUpEmailBuilder.ts` reads live `loans`, `books`, `payments`, and `settings` for the selected member → auto-generates an accurate borrowing & overdue fine summary → opens Admin's email client (`mailto:` / Gmail compose) addressed to the member's registered email → logs `"Follow-up Email Prepared"` in the Admin Audit Log. |
| **Admin updates Library Settings** | `settings/library` doc updates → immediately recalculates default due dates for new loans, live overdue fine accruals across the app, institutional headers on Print/PDF/DOCX exports, Login page branding, and AI Help Desk policy answers → logs `"Library Settings Updated"` in Audit Log. |

---

## 7. Default Login Credentials

| Role | Login Identifier | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Administrator** | `library@pundrauniversity.edu.bd` *(or `PUB-LIB-ADM-01`)* | `admin123` | Full access to all 13 Admin modules & Audit Log |
| **Initial Member** | `0322310205101038` *(or `suraya.sinthia@pundrauniversity.edu.bd`)* | `member123` | Suraya Sharmin Moni Sinthia — Dept. of CSE, PUB (8th Semester, Summer 26) |

---

## 8. Local Setup & Deployment

### Prerequisites
- Node.js 18+ and npm
- A Firebase project with **Cloud Firestore** enabled and **Authentication → Anonymous Sign-in** enabled

### Installation & Run
```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure custom Firebase keys via .env
# Copy .env.example to .env if overriding default Firebase project credentials

# 3. Start development server on http://localhost:3000
npm run dev

# 4. Type-check (lint)
npm run lint

# 5. Build production bundle
npm run build
```

---

## 9. Firebase Security Rules Reference

Enable **Anonymous Sign-In** in Firebase Console (`Authentication → Sign-in method → Anonymous`), then publish these Firestore Rules (`Firestore Database → Rules`):

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    match /{collectionName}/{docId} {
      allow read, write: if isSignedIn() && collectionName in [
        'categories',
        'books',
        'journals',
        'theses',
        'members',
        'loans',
        'reservations',
        'wishlists',
        'payments',
        'notifications',
        'settings',
        'test'
      ];
    }
  }
}
```

---

## 10. Project Directory Structure

```text
├── index.html                           # HTML entry, title/meta tags, Google Fonts
├── package.json                         # Dependencies & npm scripts
├── README.md                            # Full project documentation
└── src/
    ├── main.tsx                         # React root bootstrap & ErrorBoundary mount
    ├── App.tsx                          # Role-based AppShell, route switcher, global modals
    ├── index.css                        # Tailwind CSS v4 import & print stylesheet rules
    ├── types/
    │   └── library.ts                   # Core TypeScript domain interfaces
    ├── lib/
    │   └── firebase.ts                  # Firebase app, Firestore, Anonymous Auth & error helpers
    ├── services/
    │   └── firestoreSync.ts             # Real-time onSnapshot listeners, batch writes & audit partitioning
    ├── data/
    │   └── seedData.ts                  # Authentic PUB Central Library seed dataset
    ├── context/
    │   ├── LibraryContext.tsx           # Central state, CRUD, circulation rules, auto-migration & audit logs
    │   ├── MemberHelpDeskContext.tsx    # Shared chat state between Help Desk page & floating modal
    │   └── PushNotificationContext.tsx  # Browser push permission modal & live alert dispatcher
    ├── utils/
    │   ├── libraryHelpers.ts            # Date math, fine calculator, BDT formatter, CSV exporter
    │   ├── documentExporter.ts          # Branded Print, PDF (jsPDF), and Word (.docx) generators
    │   ├── followUpEmailBuilder.ts      # Auto-generated English/Bangla member follow-up email builder
    │   ├── memberHelpDeskEngine.ts      # Bilingual live-database AI Help Desk engine
    │   └── pushNotifications.ts         # Browser Web Notifications API wrapper
    ├── components/
    │   ├── Sidebar.tsx                  # Collapsible role-based navigation sidebar
    │   ├── TopBar.tsx                   # Header, Ctrl+K search trigger, notification & push bells
    │   ├── QuickSearchModal.tsx         # Global instant catalog & member search modal
    │   ├── AdminAuditLogSection.tsx     # Real-time Admin Dashboard Audit Log widget
    │   ├── FollowUpMailModal.tsx        # Admin-to-Member auto-generated follow-up email composer
    │   ├── MemberHelpDesk.tsx           # Full-page Member AI Help Desk view
    │   ├── MemberHelpDeskFloatingModal.tsx # Floating button + synced AI Help Desk modal
    │   ├── HelpDeskMessageFeed.tsx      # Shared markdown-formatted chat feed component
    │   ├── PushNotificationModal.tsx    # Push notification permission & preferences modal
    │   ├── Modal.tsx                    # Reusable accessible modal wrapper
    │   ├── ConfirmDialog.tsx            # Reusable confirmation dialog
    │   ├── Pagination.tsx               # Reusable table pagination control
    │   ├── EmptyState.tsx               # Reusable empty-state placeholder
    │   ├── ToastContainer.tsx           # Real-time toast alert stack
    │   └── ErrorBoundary.tsx            # Top-level runtime error boundary
    └── pages/
        ├── LoginPage.tsx                # Unified Admin & Member login screen
        ├── DashboardPage.tsx            # Admin analytics, KPIs, charts & real-time Audit Log
        ├── BooksPage.tsx                # Book catalog CRUD & inventory control
        ├── CategoriesPage.tsx           # Shelf categories & prefixes CRUD
        ├── JournalsPage.tsx             # Academic journals directory CRUD
        ├── ThesesPage.tsx               # University research theses archive CRUD
        ├── IssueReturnPage.tsx          # Circulation desk (Issue, Return, Renew, Holds)
        ├── MembersPage.tsx              # Member registration, credentials & follow-up mail
        ├── DueFinesPage.tsx             # Overdue loans & unpaid fines tracker
        ├── PaymentsPage.tsx             # Fine settlement ledger (bKash/Nagad/Cash)
        ├── NotificationsPage.tsx        # Broadcast & notification inbox
        ├── ReportsPage.tsx              # Printable / PDF / DOCX / CSV institutional reports
        ├── AdminProfilePage.tsx         # Librarian executive profile & password security
        ├── SettingsPage.tsx             # Library rules, institutional info & JSON backup/restore
        └── MemberPortalPage.tsx         # Complete 8-tab Member Self-Service Portal & Digital Card
```
