# Pundra University Central Library — Complete Project Description & System Guide

> **A comprehensive, easy-to-understand guide to every module, feature, workflow, database connection, and real-time automation in the Pundra University Central Library Management System (`PUB-LIB-01`).**

---

## 1. Project Overview (In Simple Words)

The **Pundra University Central Library Management System** is a modern, cloud-connected web application built specifically for the **Central Library of Pundra University of Science & Technology (PUB)** in Gokul, Bogura, Bangladesh (`https://library.pundrauniversity.ac.bd/`).

Instead of maintaining paper registers, disconnected Excel sheets, or manual fine calculations, this platform brings **Librarians (Admins)** and **Students/Faculty (Members)** into one unified, real-time system powered by **Firebase Cloud Firestore**. Whenever a librarian issues a book, collects a fine, or updates library rules—or whenever a student borrows a book, places a hold, or saves a reading list—**every connected screen updates automatically in real time without refreshing the page**.

### Problems Solved by This System

| Traditional Library Challenge | How This Application Solves It |
| :--- | :--- |
| Manual book tracking & copy count errors | Automatic `availableCopies` increment/decrement inside atomic Firestore batches—impossible to over-issue copies. |
| Late fine miscalculations & disputes | Automatic daily fine calculation (`overdueDays × fineRatePerDay` in BDT `৳`) with transparent invoice & payment history (`bKash`, `Nagad`, `Cash`). |
| Students not knowing if a book is available or on which shelf | Live searchable Catalog with real-time copy counts, shelf numbers (`CS-104`, etc.), self-borrowing, and Hold Queue. |
| Slow manual follow-ups for overdue books | 1-click **Auto-Generated Follow-Up Email** (English & Bangla) pre-filled with the member's exact borrowed books, due dates, and fines. |
| Lack of accountability for staff actions | Real-time **Admin Audit Log** on the Dashboard tracking every book issuance, return, member registration, fine settlement, and setting change. |
| Repetitive student questions at the library desk | Built-in **Bilingual AI Help Desk** (English, Bangla, Banglish) available both as a dedicated page and a floating modal—answering directly from the live database. |
| Unformatted browser prints & missing Word/PDF reports | Built-in **Print, PDF (`jsPDF`), Microsoft Word (`.docx`), and CSV** exporters for all institutional reports and Digital Library Cards. |

---

## 2. Institutional & Initial Data Identity

All institutional details in this system are grounded in verified data from **`https://library.pundrauniversity.ac.bd/`**:

- **Library Name:** Pundra University Central Library (`PUB-LIB-01`)
- **Campus Address:** Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800, Bangladesh
- **Official Contact:** `library@pundrauniversity.edu.bd` · `+880 1313-377056`, `+880 1713-377076`
- **Service Hours:** `09:00 AM – 05:00 PM`
- **Library Administration:**
  - **Md. Abdul Karim** — Assistant Librarian (`PUB-LIB-ADM-01`, `+880 1313-377056`)
  - **Most. Rehena Khatun** — Administrator, Library Office (`+880 1571-786959`)
  - **Support Staff:** Mst. Sweety Khatun & Mst. Shahinur Begum
- **Primary Initial Member Account:**
  - **Full Name:** Suraya Sharmin Moni Sinthia
  - **Student / Member ID:** `0322310205101038`
  - **Department:** `Department of CSE, PUB`
  - **Semester:** `8th`
  - **Current Session:** `Summer 26`
  - **Email:** `suraya.sinthia@pundrauniversity.edu.bd`
- **Bangladeshi Localization:** Currency in Taka (`৳`), Bangladeshi phone formats (`+880 1XXX-XXXXXX`), local payment channels (`bKash`, `Nagad`, `Rocket`, `Cash at Desk`, `Bank Transfer`), and authentic PUB academic departments (`CSE`, `BBA`, `Public Health`, `EEE`, `Law`, `English`, `Bangla`).

---

## 3. User Roles & Access Matrix

The system has **two strictly separated user portals** accessed from a single smart login page:

| Capability | Library Administrator (`admin`) | Library Member (`member`) |
| :--- | :---: | :---: |
| Sign in via Email or Staff/Student ID | Yes (`library@pundrauniversity.edu.bd` / `PUB-LIB-ADM-01`) | Yes (`0322310205101038` / Email) |
| View Analytics Dashboard & Charts | Yes (Institution-wide KPIs & Recharts) | Yes (Personal reading dashboard) |
| View Real-Time Audit Log | Yes (Filterable & searchable) | No (Admin-only) |
| Add / Edit / Delete Books, Categories, Journals, Theses | Yes | Read/Search only |
| Issue, Return, Renew Books & Fulfill Holds | Yes (For any member) | Self-Borrow, Self-Renew, Place/Cancel Hold |
| Register, Edit, Activate/Deactivate, Delete Members | Yes | View own profile only |
| Send Auto-Generated Follow-Up Emails | Yes (From Admin mail to member's mail) | No |
| Track Overdue Dues & Collect Fine Payments | Yes (`bKash`, `Nagad`, `Cash`, etc.) | View own dues & payment receipts |
| Broadcast Library Announcements | Yes | Receive & mark as read |
| Generate Institutional Reports (Print / PDF / DOCX / CSV) | Yes (5 report types) | Export own Digital Library Card (Print / PDF / DOCX) |
| Use Bilingual AI Help Desk (Full Page + Synced Floating Modal) | — | Yes (Synced across portal) |
| Browser Push Notifications | Yes | Yes |
| Edit Library Rules, Policies & JSON Backup/Restore | Yes | No |

---

## 4. How the System Works (Plain-Language Architecture)

Think of the application as **4 connected layers working together**:

```text
[1. USER SCREENS (React + Tailwind CSS)]
    Admin Console (13 Pages)   |   Member Portal (8 Tabs + Floating AI)
                \              |              /
                 ▼             ▼             ▼
[2. APPLICATION BRAIN (3 React Contexts)]
    • LibraryContext          → Validates all rules, computes fines, manages auth & CRUD
    • MemberHelpDeskContext   → Keeps AI chat synced between full page & floating modal
    • PushNotificationContext → Shows permission modal & triggers live desktop alerts
                |                              |
                ▼                              ▼
[3. SMART ENGINES (Utilities)]        [4. CLOUD DATABASE (Firebase)]
    • Bilingual AI Help Desk Engine       • Anonymous Firebase Authentication
    • Print / PDF / DOCX / CSV Exporter   • 11 Live Firestore Collections (onSnapshot)
    • Follow-Up Mail Draft Builder        • Atomic Write Batches (Zero Partial Updates)
    • Web Push Notification Wrapper       • Auto-Migration (normalizeDatabase)
```

### Why Real-Time Sync Feels Instant ("Optimistic + Atomic" Pattern)
1. Suppose the Admin issues a book to Suraya (`0322310205101038`).
2. `LibraryContext` immediately checks every rule (Is the member `Active`? Does the book have `availableCopies > 0`? Is she under the 5-book quota? Does she already have a copy of this exact book?).
3. If valid, the UI updates instantly **and** fires a single **Firestore `writeBatch`** that saves 4 changes together:
   - Updates `books/{bookId}` (`availableCopies - 1`)
   - Creates `loans/{loanId}` (`status: 'Issued'`, due date = today + 14 days)
   - Creates `notifications/{notifId}` (notifying the member & admin)
   - Creates `notifications/aud-{id}` (recording the Admin Audit Log entry)
4. Because every open browser listens to Firestore with `onSnapshot()`, if the Member Portal is open on another laptop or phone, the book appears in **Borrowed Books**, the notification bell updates, a **Push Notification** pops up, and the **AI Help Desk** immediately knows about the new book!

---

## 5. Detailed Guide to Every Module & Feature

### Part A: Global & Shared System Features

#### 1. Unified Login Page (`LoginPage.tsx`)
- **What it does:** Entry gateway for both Admins and Members.
- **Features:**
  - Single input accepts **Member/Student ID** (`0322310205101038`), **Admin Staff ID** (`PUB-LIB-ADM-01`), or **Email Address**.
  - Password visibility toggle (show/hide eye icon).
  - One-click **Demo Account Autofill** buttons for Admin and active Member testing.
  - Displays official PUB campus info (`Pundra University of Science & Technology · Gokul, Bogura`), office hours (`09:00 AM – 05:00 PM`), and portal URL (`library.pundrauniversity.ac.bd`).
- **Safety rules:** Blocks `Inactive` member accounts from logging in; preserves backward compatibility with legacy admin emails during migration.

#### 2. Navigation Shell (`Sidebar.tsx`, `TopBar.tsx`) & Global Quick Search (`QuickSearchModal.tsx`)
- **What it does:** Keeps navigation fast across desktop and mobile devices.
- **Features:**
  - Collapsible desktop sidebar + mobile slide-over drawer.
  - TopBar shows current page title, **Quick Search trigger (`Ctrl+K` / `Cmd+K`)**, **Push Notification toggle**, **Unread Notifications badge**, **Profile quick-link**, and **Sign Out** (with confirmation dialog).
  - Pressing `Ctrl+K` opens an instant spotlight search modal across Books, Journals, Theses, Categories, and (for Admins) Members. Clicking any result jumps directly to that module.

#### 3. Browser Push Notification System (`PushNotificationContext.tsx`, `PushNotificationModal.tsx`, `pushNotifications.ts`)
- **What it does:** Delivers real-time OS/browser alerts for circulation events, overdue warnings, and announcements.
- **How it works:**
  - Opens a clean, informative **Allow Push Notifications Modal** explaining what alerts the user will receive (book issuances, due reminders, overdue alerts, announcements) before invoking the browser's `Notification.requestPermission()` API.
  - Once allowed, watches the live Firestore `notifications` feed and triggers native browser notifications for newly arriving events relevant to the signed-in role/member.
  - Includes a **Send Test Alert** button and clear status indicators (`Enabled`, `Blocked in Browser`, `Not Supported`).

---

### Part B: Admin Console — All 13 Modules Explained

#### Module 1: Admin Dashboard & Real-Time Audit Log (`DashboardPage.tsx`, `AdminAuditLogSection.tsx`)
- **Purpose:** Executive control center showing real-time library health, visual analytics, urgent actions, and live staff/system accountability.
- **Key Features:**
  - **5 Live KPI Cards:** Total Books & Copies, Active Members, Currently Issued Loans, Overdue Books & Accruing Fines, and Total Settled Fine Revenue (`৳`). Clicking cards navigates directly to their management pages.
  - **Interactive Charts (Recharts):**
    - *Monthly Circulation Trend:* Compares Books Issued vs. Books Returned across months.
    - *Catalog by Category:* Visual breakdown of titles/copies across CSE, LIT, HIS, BBA, SCI, and LAW.
  - **Overdue Alerts & Pending Hold Queue Panels:** Surfaces urgent overdue borrowers and active book reservations right on the dashboard.
  - **Real-Time Admin Audit Log (`AdminAuditLogSection.tsx`):**
    - Live-streaming timeline of critical library events grouped into 6 categories: **Circulation**, **Members**, **Catalog**, **Payments**, **Settings**, and **System**.
    - Instant text search (by book, member, admin name, or reference code) + category filter tabs + live event counter.
    - Displays actor name, role badge (`Admin` / `Member` / `System`), exact timestamp, entity tag (e.g., `0322310205101038`, `PAY-90412`), and full action description.
- **Connected to:** Pulls live data from `books`, `members`, `loans`, `reservations`, `payments`, `categories`, and `notifications` (audit logs).

#### Module 2: Books Catalog Management (`BooksPage.tsx`)
- **Purpose:** Complete inventory management for printed & reference books.
- **Key Features:**
  - Add, Edit, and Delete books with Title, Author, ISBN, Category, Publisher, Publication Year, Shelf Number, Total Copies, and Available Copies.
  - Real-time search (title, author, ISBN, shelf), Category dropdown filter, Availability filter (`All`, `Available`, `Checked Out`), pagination, and CSV export.
- **Safety Rules:**
  - Blocks duplicate ISBNs.
  - Ensures `availableCopies` never exceeds `totalCopies` and never drops below the number of copies currently issued.
  - Blocks deleting a book that has active issued loans.
- **Connected to:** `Categories` (dropdown), `Issue & Return` (stock changes), `Member Catalog` (live availability), `Reports`, `AI Help Desk`, and `Audit Log`.

#### Module 3: Categories Management (`CategoriesPage.tsx`)
- **Purpose:** Organizes the library into academic subject classifications with shelf prefixes (`CSE`, `LIT`, `HIS`, `BBA`, `SCI`, `LAW`).
- **Key Features:** Create, edit, and delete categories; shows live count of books and journals belonging to each category.
- **Safety Rules:** Prevents duplicate category names; warns/protects linked catalog items.
- **Connected to:** `Books`, `Journals`, `Dashboard` charts, and `Reports`.

#### Module 4: Academic Journals (`JournalsPage.tsx`)
- **Purpose:** Maintains university research publications and periodicals (e.g., *Journal of Pundra University of Science and Technology*).
- **Key Features:** Full CRUD with Title, Author/Editorial Board, Publisher, Volume, Issue, Publication Year, and Category, plus search, category filter, and pagination.
- **Connected to:** `Categories`, `Member Catalog` (Journals tab), `Quick Search`, and `AI Help Desk`.

#### Module 5: Research Theses Archive (`ThesesPage.tsx`)
- **Purpose:** Digital index of undergraduate/postgraduate research and final-year defense theses from PUB departments.
- **Key Features:** Full CRUD with Thesis Title, Researcher Name, Supervisor, Department, Sub-Category, and Publication Year, plus search and department filtering.
- **Connected to:** `Member Catalog` (Theses tab), `Quick Search`, and `AI Help Desk`.

#### Module 6: Issue & Return — Circulation Desk (`IssueReturnPage.tsx`)
- **Purpose:** The operational heart of the library where physical book check-outs, check-ins, renewals, and reservations are processed.
- **Key Features:**
  - **Issue New Book Modal:** Select an active member and an available book; preview calculated due date (`today + borrowingDurationDays`) and confirm.
  - **Active Loans & Returned History Tabs:** Filter by status (`Issued`, `Overdue`, `Returned`), search by member name/ID or book title.
  - **Return (Check-In) Flow:** Shows confirmation dialog with exact overdue days and calculated fine (`৳`). Returning a book restores stock (`availableCopies + 1`) and automatically generates a `Pending` payment record if overdue.
  - **Renew Loan:** Extends due date by another full loan cycle (up to 2 renewals per loan; blocked if already overdue).
  - **Book Holds (Reservation Queue) Tab:** Lists all members waiting for unavailable books. Once a copy returns, Admin clicks **Fulfill Hold** to convert the reservation directly into an active loan in one atomic step, or **Cancel Hold**.
- **Safety Rules:** Blocks inactive members, blocks members who reached `maxBooksPerMember`, blocks issuing 0-copy books, and blocks issuing two copies of the same book simultaneously to the same member.
- **Connected to:** `Books`, `Members`, `Due & Fines`, `Payments`, `Notifications`, `Push Alerts`, `Member Portal`, and `Audit Log`.

#### Module 7: Members Directory & Follow-Up Mail (`MembersPage.tsx`, `FollowUpMailModal.tsx`)
- **Purpose:** Registers and manages all library members, their academic metadata, login credentials, and direct email follow-ups.
- **Key Features:**
  - **Full Member CRUD:** Manage Full Name, Member/Student ID (e.g., `0322310205101038`), Department (`Department of CSE, PUB`), **Semester** (`8th`), **Current Session** (`Summer 26`), Email, Phone, Registration Date, Status (`Active`/`Inactive`), and Login Password (with 1-click Auto-Generate and show/hide toggle).
  - **Member Profile Inspector Modal:** Shows complete academic/contact info, live borrowing quota usage, portal login credentials (admin-only reveal), active/past loans, and fine payment history.
  - **Activate / Deactivate & Delete Controls:** Safely toggle membership status (with confirmation) or remove members who have no active loans.
  - **CSV Export:** Exports filtered directory including Semester and Current Session columns.
  - **Auto-Generated Follow-Up Mail (`FollowUpMailModal.tsx`):**
    - Click the mail icon on any member row (or inside their profile modal).
    - Automatically pulls all of that member's active borrowed books, overdue days, due dates, unpaid fines (`৳`), and PUB Library contact/librarian signature.
    - Supports switching between **English** and **Bangla (বাংলা)** professional email templates and editing Subject/Body live before sending.
    - Offers 3 zero-friction delivery actions: **Open in Default Mail App (`mailto:`)**, **Open in Gmail Web Compose**, and **Copy Email Draft**—automatically logging the follow-up in the Admin Audit Log.
- **Connected to:** `LoginPage` (credentials), `Issue & Return`, `Due & Fines`, `Payments`, `Member Portal`, `Reports`, and `Audit Log`.

#### Module 8: Due & Overdue Fines (`DueFinesPage.tsx`)
- **Purpose:** Focused action board for recovering overdue books and collecting unpaid fines.
- **Key Features:**
  - Displays two clear sections: **Currently Overdue Active Loans** (showing live accruing fine per day) and **Unpaid Fines on Returned Books**.
  - Quick KPI summary of total overdue books, live accruing dues (`৳`), and unpaid finalized fines (`৳`).
  - Direct **Collect Fine** button and **Send Follow-Up Mail** button on each row.
- **Connected to:** `Loans`, `Payments`, `FollowUpMailModal`, `Settings` (daily fine rate), and `Notifications`.

#### Module 9: Payments & Fine Settlement (`PaymentsPage.tsx`)
- **Purpose:** Financial ledger for all library fine invoices and collections in Bangladeshi Taka (`৳`).
- **Key Features:**
  - Lists all `Pending` and `Paid` fine entries with Member, Book, Amount (`৳`), Reference Code (`INV-...` / `PAY-...`), Payment Method, and Date.
  - **Settle Payment Modal:** Choose Bangladeshi payment method (`bKash`, `Nagad`, `Rocket`, `Cash at Desk`, `Bank Transfer`), enter/auto-fill transaction reference code, and mark as `Paid`.
  - Summary KPIs (Total Collected, Pending Receivables, Settled Count), search/status filter, and CSV export.
- **Connected to:** `Loans` (marks `finePaid = true`), `Due & Fines`, `Dashboard` Revenue KPI, `Member Portal` (Dues & Payments), `Reports`, and `Audit Log`.

#### Module 10: Notifications Center (`NotificationsPage.tsx`)
- **Purpose:** Central inbox for circulation alerts and broadcast announcements.
- **Key Features:**
  - **Broadcast Announcement Form:** Admin writes a title and message that immediately goes out to all library members (appearing in their Notifications tab and firing Browser Push Notifications).
  - Filter by `All` / `Unread` and by type (`Overdue`, `Deadline`, `Fine`, `Issue`, `Return`, `Renewal`, `Reservation`, `Announcement`).
  - Mark individual items or all items as read, or delete old notifications.
- **Connected to:** `TopBar` badge, `PushNotificationContext`, and `Member Portal` Notifications.

#### Module 11: Reports & Document Export (`ReportsPage.tsx`, `documentExporter.ts`)
- **Purpose:** Produces official, presentation-ready Pundra University Central Library documents.
- **5 Built-In Institutional Reports:**
  1. **Inventory Catalog Report** (All books, ISBNs, categories, shelves, total vs. available copies)
  2. **Active Circulation Report** (All currently issued books, borrowers, issue/due dates, overdue status)
  3. **Overdue & Dues Report** (Overdue loans & unpaid fines with total receivables in `৳`)
  4. **Member Directory Report** (Registered members, IDs, departments, status, active loans, dues)
  5. **Fine Revenue Report** (Settled & pending fine transactions, methods, references, totals)
- **4 Export Formats on Every Report:**
  - **Print:** Injects a clean, isolated A4 print sheet with PUB Central Library header, summary metrics, formatted table, and Chief Librarian signature footer (no blocked popup windows).
  - **PDF (`.pdf`):** Branded multi-page A4 document generated via `jsPDF` + `jspdf-autotable`.
  - **Word (`.docx`):** Fully editable Microsoft Word document generated via `docx` with styled headers, KPI table, and data grid.
  - **CSV (`.csv`):** Spreadsheet-ready raw export.

#### Module 12: Admin Profile (`AdminProfilePage.tsx`)
- **Purpose:** Executive librarian identity & security console separate from institutional library settings.
- **Key Features:**
  - Displays executive dark-slate identity banner for **Md. Abdul Karim (`PUB-LIB-ADM-01`, Assistant Librarian)** with 4 quick oversight metrics.
  - Edit Administrator Name, Staff ID, Designation, Sign-in Email, Direct Phone, Office Location, Service Start Date, and Mandate/Bio.
  - **Independent Admin Password Rotation** (verifies current password before updating).
  - Displays Administrator Authority Scope, Active Library Policy Snapshot, and Recent System Activity.

#### Module 13: Settings & Data Backup (`SettingsPage.tsx`)
- **Purpose:** Global configuration of library identity, circulation policy, notifications, and database disaster recovery.
- **Key Features:**
  - **Library Information:** Library Name, Code, Contact Phone, Desk Email, Campus Address, plus an official reference card showing `https://library.pundrauniversity.ac.bd/`, hours (`09:00 AM – 05:00 PM`), and Library Office staff.
  - **Borrowing & Fine Rules:** Loan Period (days), Fine per Day (`৳`), Max Active Books per Member, Currency Symbol (`৳`).
  - **Notification Preferences:** Toggle Issue/Return Alerts, Email/SMS channel flags, and Reminder Days Before Due.
  - **Data Backup & Recovery:**
    - **Export JSON Backup:** Downloads a complete snapshot of the entire Firestore database.
    - **Restore from JSON:** Uploads a previously exported `.json` backup and replaces Firestore atomically (with confirmation).
    - **Restore Demo Data:** Resets database to the clean authentic PUB Central Library seed dataset.
    - **Clear All Data:** Wipes all records cleanly (protected by confirmation dialog).

---

### Part C: Member Self-Service Portal — All 8 Modules Explained (`MemberPortalPage.tsx`)

#### Tab 1: My Dashboard
- Personalized welcome banner for the logged-in student (e.g., *Suraya Sharmin Moni Sinthia*).
- 4 personal KPI cards: **Active Borrowed** (with remaining quota), **Overdue Books**, **Outstanding Dues (`৳`)**, and **Active Holds**.
- Quick due-soon reminders, saved reading list preview, and 1-click navigation to Catalog, Borrowed Books, Dues, and AI Help Desk.

#### Tab 2: Library Catalog (Books, Journals & Theses)
- Sub-tabs to explore **Books**, **Journals**, and **Theses** with live search and category filters.
- On any book card:
  - **Borrow Book** (when `availableCopies > 0`): Opens a confirmation warning dialog showing the exact due date (`+14 days`) and daily late fine (`৳20/day`). Confirming immediately issues the book in Firestore!
  - **Place Hold** (when `availableCopies === 0`): Adds the member to the reservation queue.
  - **Save / Heart (Wishlist)**: Saves or removes the book from the member's personal Reading List (`wishlists/{memberId}`).

#### Tab 3: Borrowed Books & Holds
- Lists all currently borrowed books with issue date, due date, days remaining or overdue badge, and renewal count.
- **Self-Renew Button:** Extends the due date by another loan cycle (up to 2 renewals per loan; automatically disabled if the book is already overdue).
- **Active Holds Section:** Shows queued reservations with option to **Cancel Hold**.

#### Tab 4: Borrowing History
- Complete chronological archive of all books the member has returned, including issue date, return date, and whether any late fine was assessed/paid.

#### Tab 5: Dues & Payments
- Clear financial breakdown: **Live Accruing Overdue Fines**, **Unpaid Finalized Fines**, and **Settled Payment History** (showing `bKash`/`Nagad`/Cash method and reference code).

#### Tab 6: Notifications
- Personal feed of circulation alerts (book borrowed, returned, renewed, due soon, overdue fine, hold fulfilled) and library-wide announcements, with unread badge, filter, and **Mark All Read**.

#### Tab 7: Bilingual AI Help Desk — Full Page + Synced Floating Modal (`MemberHelpDesk.tsx`, `MemberHelpDeskFloatingModal.tsx`, `MemberHelpDeskContext.tsx`, `memberHelpDeskEngine.ts`)
- **How it works:**
  - Accessible both from the sidebar (**AI Help Desk** tab) AND via a **floating glowing button** at the bottom-right corner on every other Member Portal tab.
  - Both the full page and the floating modal read/write from the **exact same `MemberHelpDeskContext` state** (persisted in `sessionStorage` per member)—so a conversation started in the modal continues seamlessly on the full page and vice versa!
  - Requires **zero external AI API keys**—it runs a fast, deterministic natural-language intent & catalog search engine directly over the live Firestore database in real time.
- **What members can ask (in English, Bangla, or Banglish):**
  - *"আমার বর্তমানে কোন বই borrow করা আছে আর কবে ফেরত দিতে হবে?"*
  - *"Do I have any overdue books or unpaid fines?"*
  - *"How do I borrow, renew, or place a hold on a book?"*
  - *"Designing Data-Intensive Applications বইটা কি available আছে?"*
  - *"লাইব্রেরি কখন খোলা থাকে আর কন্টাক্ট নম্বর কী?"*
  - *"Show my profile, holds, reading list, journals, or theses."*
- Every answer includes **clickable navigation action chips** (e.g., *Open Borrowed Books*, *Browse Catalog*, *View Dues & Payments*).

#### Tab 8: Member Profile & Digital Library Card
- **Reader Identity Card:** Shows Full Name, Department (`Department of CSE, PUB`), Semester (`8th`), Current Session (`Summer 26`), Email, Phone, and a visual **Borrowing Allowance Progress Bar**.
- **Interactive Digital Library Member Card:** Styled emerald-teal card displaying Library Name (`Pundra University Central Library`), Library Code (`PUB-LIB-01`), Official Member/Student ID (`0322310205101038`), Name, Department, Semester, Session, Registration Date, and Verified Status.
- **One-Click Card Exports:** **Print Card**, **Download PDF**, and **Download Word (`.docx`)**—each formatted with the card graphic, complete academic/membership table, borrowing policy, and librarian verification signature.

---

## 6. End-to-End Real-World Walkthrough Scenarios

### Scenario 1: A Student Borrows a Book from Home
1. **Suraya** signs in with ID `0322310205101038` and password `member123`.
2. She opens **Library Catalog**, searches for *"Clean Architecture"*, and sees `3 / 4 copies available` on Shelf `CS-112`.
3. She clicks **Borrow**, confirms the 14-day return policy in the modal.
4. **What happens automatically in Firestore:**
   - Book copies update from `3` → `2`.
   - New loan created with due date = `+14 days`.
   - Notification sent to both Suraya and the Admin.
   - Admin's **Dashboard Audit Log** immediately displays: *"Book Issued — Suraya Sharmin Moni Sinthia (0322310205101038)"*.
   - Browser Push Notification fires if enabled.

### Scenario 2: An Overdue Book Follow-Up & Fine Settlement
1. A book borrowed by a member passes its due date by 6 days.
2. Live fine automatically calculates as `6 × ৳20 = ৳120.00` across **Dashboard**, **Due & Fines**, **Members**, **Member Portal**, and **AI Help Desk**.
3. Admin opens **Due & Fines** (or **Members**) and clicks **Follow-Up Mail**.
4. `FollowUpMailModal` auto-generates a polite notice listing the exact overdue book, 6 overdue days, due date, and `৳120.00` accrued fine, addressed to the member's registered email. Admin clicks **Send via Mail App** (or **Gmail**), and an audit log entry is recorded.
5. When the member brings the book to the desk, Admin clicks **Return** on **Issue & Return** → stock increases by 1 and a `Pending` payment invoice of `৳120.00` is created in **Payments**.
6. Member pays via **bKash**; Admin clicks **Collect Fine**, selects `bKash`, enters the transaction reference, and confirms → invoice becomes `Paid`, Dashboard Revenue increases by `৳120.00`, Member's **Dues & Payments** shows `Paid`, and **Audit Log** records *"Fine Payment Settled"*.

### Scenario 3: Out-of-Stock Hold Queue
1. All copies of *"The Silk Roads"* are checked out (`0 / 2 available`).
2. **Mehedi Hasan** clicks **Place Hold** in the Member Catalog.
3. His hold appears live in Admin's **Dashboard** and **Issue & Return → Book Holds**.
4. When the previous borrower returns *"The Silk Roads"*, copies become `1 / 2`.
5. Admin clicks **Fulfill Hold** next to Mehedi's request → the reservation marks `Fulfilled`, a new `Issued` loan is created for Mehedi, copies drop back to `0 / 2`, and Mehedi receives a live notification.

---

## 7. Complete Database Schema (11 Firestore Collections)

| # | Collection | Document Structure (Key Fields) | Links To |
| :-: | :--- | :--- | :--- |
| 1 | `categories` | `id`, `name`, `description`, `shelfPrefix`, `createdAt` | `books`, `journals` |
| 2 | `books` | `id`, `title`, `author`, `isbn`, `categoryId`, `publisher`, `publicationYear`, `totalCopies`, `availableCopies`, `shelfNumber`, `createdAt` | `categories`, `loans`, `reservations`, `wishlists` |
| 3 | `journals` | `id`, `title`, `author`, `publisher`, `volume`, `issue`, `publicationYear`, `categoryId`, `createdAt` | `categories` |
| 4 | `theses` | `id`, `title`, `researcher`, `supervisor`, `department`, `publicationYear`, `subCategory`, `createdAt` | Catalog & AI Help Desk |
| 5 | `members` | `id`, `memberCode`, `fullName`, `phone`, `email`, `department`, `semester`, `currentSession`, `registrationDate`, `status`, `password` | `loans`, `reservations`, `payments`, `wishlists`, `notifications` |
| 6 | `loans` | `id`, `bookId`, `memberId`, `issueDate`, `expectedReturnDate`, `actualReturnDate`, `status`, `fineAmount`, `finePaid`, `renewedCount` | `books`, `members`, `payments` |
| 7 | `reservations` | `id`, `bookId`, `memberId`, `requestedAt`, `status` (`Active` / `Fulfilled` / `Cancelled`) | `books`, `members` |
| 8 | `wishlists` | Document ID = `memberId`; payload `{ bookIds: string[] }` | `members`, `books` |
| 9 | `payments` | `id`, `loanId`, `memberId`, `bookId`, `amount`, `status` (`Pending` / `Paid`), `paidAt`, `method`, `referenceCode` | `loans`, `members`, `books` |
| 10 | `notifications` | Standard alerts: `id`, `type`, `title`, `message`, `timestamp`, `read`, `targetRole`, `memberId`.<br>Audit Logs (partitioned cleanly in same collection): `id` prefixed `aud-`, `isAuditLog: true`, `auditCategory`, `auditAction`, `actorName`, `actorRole`, `entityLabel`, `read: true`, `targetRole: 'admin'`. | TopBar, Notifications Page, Push Engine, Admin Audit Log |
| 11 | `settings` | Single document `library`: `libraryName`, `libraryCode`, `contactEmail`, `contactPhone`, `address`, `adminName`, `adminEmail`, `adminId`, `adminDesignation`, `adminPhone`, `adminOffice`, `adminJoinedDate`, `adminBio`, `adminPassword`, `borrowingDurationDays`, `fineRatePerDay`, `maxBooksPerMember`, `currencySymbol`, `notifications` | Global App Configuration |

---

## 8. Final-Year Defense & Viva Q&A Cheat Sheet

**Q1. How does real-time synchronization work between Admin and Member portals?**  
> Both portals subscribe to all 11 Firebase Cloud Firestore collections using `onSnapshot()` in `src/services/firestoreSync.ts`. Every write uses atomic `writeBatch` commits, so when an Admin issues a book or collects a fine, the Member's browser receives the updated document within milliseconds—no manual page refresh needed.

**Q2. How do you guarantee data consistency when issuing or returning a book?**  
> We combine strict client-side business validation inside `LibraryContext` (checking member status, borrowing quota, duplicate active loans, and copy availability) with Firestore atomic `writeBatch` operations so book copy count, loan record, notification, and audit log succeed together.

**Q3. How does the Admin Audit Log work without needing extra database rules?**  
> Audit entries are persisted inside the existing `notifications` Firestore collection with a dedicated `aud-` document ID prefix, `isAuditLog: true`, `read: true`, and `targetRole: 'admin'`. When Firestore streams snapshots back, `firestoreSync.ts` cleanly separates standard notifications from `auditLogs[]`, ensuring zero interference with unread counters while keeping real-time multi-device audit history.

**Q4. Does the Member AI Help Desk require a paid external LLM API key?**  
> No. `src/utils/memberHelpDeskEngine.ts` implements an intelligent bilingual (English, Bangla, and Banglish) intent-recognition and catalog-indexing engine that queries the live `LibraryDatabase` directly in the browser—providing instant, hallucination-free answers about the member's real loans, fines, holds, shelf locations, and PUB library contacts with zero API cost or downtime.

**Q5. How do the AI Help Desk page and floating modal stay synchronized?**  
> Both `MemberHelpDesk.tsx` and `MemberHelpDeskFloatingModal.tsx` consume a single shared React context (`MemberHelpDeskContext.tsx`) backed by per-member `sessionStorage`. Any message sent in the floating modal immediately appears on the full AI Help Desk page and vice versa.

**Q6. How are PDF, Word (DOCX), and Print documents generated safely inside modern browsers/iframes?**  
> `src/utils/documentExporter.ts` generates PDFs client-side using `jsPDF` + `jspdf-autotable`, editable Microsoft Word files using `docx`, and formatted prints via an isolated in-DOM `@media print` sheet instead of `window.open()`—so printing never gets blocked by browser popup blockers or embedded frames.

**Q7. How does the Admin Follow-Up Mail feature work without requiring complex OAuth/SMTP servers?**  
> `src/utils/followUpEmailBuilder.ts` dynamically inspects the member's active loans, overdue days, due dates, and unpaid fines (`৳`) and builds a polished English or Bangla email draft. `FollowUpMailModal.tsx` lets the Admin review/edit the draft and launch it directly from their own mail client (`mailto:`) or Gmail Web Compose to the member's registered email, while logging the action in the Admin Audit Log.

**Q8. How does database backup & migration work?**  
> `SettingsPage` provides full JSON snapshot Export and Restore (committed atomically to Firestore). Additionally, `normalizeDatabase()` inside `LibraryContext.tsx` safely auto-upgrades legacy records to authentic Pundra University Central Library (`library.pundrauniversity.ac.bd`) data on load without overwriting custom admin edits.
