export type Role = 'admin' | 'teacher' | 'member';
export type ApiRole = 'admin' | 'teacher' | 'student';
export type VerificationStatus = 'Verified' | 'Pending' | 'Rejected';

export interface AuthSession {
  role: Role;
  name: string;
  email: string;
  memberId?: string;
  universityId?: string;
}

export interface ApiAuthUser {
  id: number;
  role: ApiRole;
  universityId: string;
  fullName: string;
  email: string;
  phone: string;
  verificationStatus: VerificationStatus;
  facultyId: number | null;
  facultyName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  programId: number | null;
  programName: string | null;
  batchId: number | null;
  batchName: string | null;
  designation: string | null;
  section: string | null;
}

export interface UmsCheckResult {
  status: 'Verified' | 'Pending' | 'Invalid ID';
  message: string;
  alreadyRegistered?: boolean;
  existingVerificationStatus?: string | null;
  profile?: {
    universityId: string;
    fullName: string;
    email: string;
    facultyName: string;
    departmentName: string;
    programName?: string;
    batchName?: string;
    section?: string;
    designation?: string;
    umsStatus: string;
  };
}

export interface OtpVerifyResult {
  ok: boolean;
  status: 'Verified' | 'Pending' | 'Invalid ID';
  message: string;
  setupToken?: string;
  profile?: UmsCheckResult['profile'];
}

export interface IssuedOtpResponse {
  otp: string;
  role: 'student' | 'teacher';
  universityId: string;
  fullName: string;
  email: string;
  departmentName: string;
  expiresAt: string;
  expiresInHours: number;
  message: string;
}

export interface FacultyRecord {
  id: number;
  code: string;
  name: string;
  dean_name: string;
}

export interface DepartmentRecord {
  id: number;
  faculty_id: number;
  code: string;
  name: string;
  head_name: string;
}

export interface ProgramRecord {
  id: number;
  department_id: number;
  code: string;
  name: string;
  stream?: 'HSC' | 'Diploma' | 'Regular';
  degree_level: string;
  duration_years: number;
}

export interface BatchRecord {
  id: number;
  program_id: number;
  batch_name: string;
  intake_session: string;
  admission_year: number;
}

export interface UmsTaxonomy {
  faculties: FacultyRecord[];
  departments: DepartmentRecord[];
  programs: ProgramRecord[];
  batches: BatchRecord[];
  sections: string[];
  statuses: string[];
}

export type DigitalLibraryScope = 'e-library' | 'digital-library';
export type DigitalResourceType =
  | 'e-Book'
  | 'Journal'
  | 'Lecture Note'
  | 'Course Material'
  | 'Thesis'
  | 'Project Report'
  | 'Research Paper';

export interface DigitalResourceItem {
  id: number;
  library_type: DigitalLibraryScope;
  resource_type: DigitalResourceType;
  title: string;
  author: string;
  supervisor: string;
  keywords: string;
  description: string;
  faculty_id: number;
  faculty_name: string;
  faculty_code: string;
  department_id: number;
  department_name: string;
  department_code: string;
  program_id: number;
  program_name: string;
  program_code: string;
  batch_id: number | null;
  batch_name: string | null;
  publication_year: number;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: number | null;
  uploaded_by_name: string;
  download_count: number;
  created_at: string;
}

export interface BatchStudentReportRow {
  student_id: string;
  full_name: string;
  phone: string;
  father_name: string;
  father_phone: string;
  mother_name?: string;
  mother_phone?: string;
  email: string;
  section: string;
  status: string;
  batch_id: number;
  batch_name: string;
  intake_session: string;
  program_id: number;
  program_name: string;
  program_code: string;
  department_id: number;
  department_name: string;
  department_code: string;
  faculty_id: number;
  faculty_name: string;
  faculty_code: string;
}

export interface UmsDirectoryUserRow {
  id: number;
  role: ApiRole;
  university_id: string;
  full_name: string;
  email: string;
  phone: string;
  verification_status: VerificationStatus;
  ums_matched: number;
  designation: string | null;
  section: string | null;
  created_at: string;
  verified_at: string | null;
  faculty_name: string | null;
  department_name: string | null;
  program_name: string | null;
  batch_name: string | null;
  active_otp_expires_at?: string | null;
  ums_status?: string | null;
  ums_record_found?: number;
}

export interface UmsDirectoryTeacherRow {
  teacher_id: string;
  short_code?: string;
  full_name: string;
  designation: string;
  email: string;
  phone: string;
  office?: string;
  status: string;
  department_id: number;
  department_name: string;
  faculty_name: string;
  is_registered?: number;
  active_otp_expires_at?: string | null;
}

export interface UmsDirectoryStudentRow {
  student_id: string;
  full_name: string;
  phone: string;
  father_name: string;
  father_phone: string;
  mother_name?: string;
  mother_phone?: string;
  email: string;
  section: string;
  status: string;
  batch_name: string;
  program_name: string;
  department_name: string;
  faculty_name: string;
  is_registered?: number;
  active_otp_expires_at?: string | null;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  shelfPrefix: string;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  isbn: string;
  categoryId: string;
  publisher: string;
  publicationYear: number;
  totalCopies: number;
  availableCopies: number;
  shelfNumber: string;
  createdAt: string;
}

export interface Journal {
  id: string;
  title: string;
  author: string;
  publisher: string;
  volume: string;
  issue: string;
  publicationYear: number;
  categoryId: string;
  createdAt: string;
}

export interface Thesis {
  id: string;
  title: string;
  researcher: string;
  supervisor: string;
  department: string;
  publicationYear: number;
  subCategory: string;
  createdAt: string;
}

export type MemberStatus = 'Active' | 'Inactive';

export interface Member {
  id: string;
  memberCode: string;
  fullName: string;
  phone: string;
  email: string;
  department: string;
  semester?: string;
  currentSession?: string;
  registrationDate: string;
  status: MemberStatus;
  password?: string;
}

export type LoanStatus = 'Issued' | 'Returned';

export interface Loan {
  id: string;
  bookId: string;
  memberId: string;
  issueDate: string;
  expectedReturnDate: string;
  actualReturnDate: string | null;
  status: LoanStatus;
  fineAmount: number;
  finePaid: boolean;
  renewedCount?: number;
}

export type ReservationStatus = 'Active' | 'Fulfilled' | 'Cancelled';

export interface BookReservation {
  id: string;
  bookId: string;
  memberId: string;
  requestedAt: string;
  status: ReservationStatus;
}

export type PaymentStatus = 'Paid' | 'Pending';

export interface Payment {
  id: string;
  loanId: string;
  memberId: string;
  bookId: string;
  amount: number;
  status: PaymentStatus;
  paidAt: string | null;
  method: string;
  referenceCode: string;
}

export type NotificationType =
  | 'announcement'
  | 'deadline'
  | 'overdue'
  | 'fine'
  | 'issue'
  | 'return'
  | 'renewal'
  | 'reservation';

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  targetRole: 'admin' | 'member' | 'all';
  memberId?: string;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  emailProvider: string;
  smsEnabled: boolean;
  smsProvider: string;
  reminderDaysBeforeDue: number;
  notifyOnIssueReturn: boolean;
}

export interface LibrarySettings {
  libraryName: string;
  libraryCode: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  adminName: string;
  adminEmail: string;
  adminId?: string;
  adminDesignation?: string;
  adminPhone?: string;
  adminOffice?: string;
  adminJoinedDate?: string;
  adminBio?: string;
  adminPassword?: string;
  borrowingDurationDays: number;
  fineRatePerDay: number;
  maxBooksPerMember: number;
  currencySymbol: string;
  notifications: NotificationPreferences;
}

export type AuditLogCategory =
  | 'circulation'
  | 'members'
  | 'catalog'
  | 'payments'
  | 'settings'
  | 'system';

export interface AuditLogEntry {
  id: string;
  category: AuditLogCategory;
  action: string;
  details: string;
  actorName: string;
  actorRole: 'admin' | 'member' | 'system';
  entityLabel?: string;
  timestamp: string;
}

export interface LibraryDatabase {
  categories: Category[];
  books: Book[];
  journals: Journal[];
  theses: Thesis[];
  members: Member[];
  loans: Loan[];
  reservations?: BookReservation[];
  wishlist?: Record<string, string[]>;
  payments: Payment[];
  notifications: NotificationRecord[];
  auditLogs?: AuditLogEntry[];
  settings: LibrarySettings;
}

export type AdminNavPage =
  | 'dashboard'
  | 'e-library'
  | 'digital-library'
  | 'academic-search'
  | 'student-report'
  | 'ums-directory'
  | 'books'
  | 'categories'
  | 'journals'
  | 'theses'
  | 'issue-return'
  | 'members'
  | 'due-fines'
  | 'payments'
  | 'notifications'
  | 'reports'
  | 'profile'
  | 'settings';

export type TeacherNavPage =
  | 'dashboard'
  | 'e-library'
  | 'digital-library'
  | 'academic-search'
  | 'student-report'
  | 'profile';

export type MemberNavPage =
  | 'dashboard'
  | 'e-library'
  | 'digital-library'
  | 'academic-search'
  | 'catalog'
  | 'borrowed'
  | 'history'
  | 'dues-payments'
  | 'notifications'
  | 'help-desk'
  | 'profile';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
