export type Role = 'admin' | 'member';

export interface AuthSession {
  role: Role;
  name: string;
  email: string;
  memberId?: string;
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

export type MemberNavPage =
  | 'dashboard'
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
