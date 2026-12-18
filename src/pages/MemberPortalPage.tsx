import { FormEvent, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  FolderArchive,
  Globe,
  GraduationCap,
  History,
  Info,
  KeyRound,
  Mail,
  Newspaper,
  Phone,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { evaluatePasswordStrength } from '../utils/passwordStrength';
import { Book, BookReservation, Loan, MemberNavPage } from '../types/library';
import {
  addDaysISO,
  computeLoanFine,
  computeLoanOverdueDays,
  formatCurrency,
  formatDate,
  isLoanOverdue,
  MAX_LOAN_RENEWALS,
  todayISO,
} from '../utils/libraryHelpers';
import {
  exportMemberCardToDOCX,
  exportMemberCardToPDF,
  PrintableMemberCardDocument,
  printMemberCardDocument,
} from '../utils/documentExporter';
import { EmptyState } from '../components/EmptyState';
import { NotificationsPage } from './NotificationsPage';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MemberHelpDesk } from '../components/MemberHelpDesk';

interface MemberPortalPageProps {
  activePage: MemberNavPage;
  onNavigate: (page: MemberNavPage) => void;
}

export function MemberPortalPage({
  activePage,
  onNavigate,
}: MemberPortalPageProps) {
  const { user, apiFetch } = useAuth();
  const {
    db,
    session,
    issueBook,
    payFine,
    renewBook,
    reserveBook,
    cancelReservation,
    toggleWishlist,
    showToast,
  } = useLibrary();
  const today = todayISO();

  const [catalogSection, setCatalogSection] = useState<'books' | 'journals' | 'theses'>('books');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('all');
  const [catalogFilterMode, setCatalogFilterMode] = useState<'all' | 'available' | 'saved'>('all');
  const [viewingBook, setViewingBook] = useState<Book | null>(null);
  const [payingLoanId, setPayingLoanId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState('bKash (Personal / Merchant)');
  const [exportingCardDocx, setExportingCardDocx] = useState(false);
  const [cancellingHold, setCancellingHold] = useState<BookReservation | null>(null);
  const [borrowingBook, setBorrowingBook] = useState<Book | null>(null);
  const [reservingBook, setReservingBook] = useState<Book | null>(null);
  const [renewingLoan, setRenewingLoan] = useState<Loan | null>(null);
  const [removingSavedBook, setRemovingSavedBook] = useState<Book | null>(null);

  // Self-service password change state (Student Profile)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const member = db.members.find((m) => m.id === session?.memberId);
  const memberId = session?.memberId || '';

  const studentFullName =
    user?.fullName || member?.fullName || session?.name || 'Student Member';
  const studentCode =
    user?.universityId || member?.memberCode || session?.universityId || '—';
  const studentFaculty = user?.facultyName || '';
  const studentDepartment =
    user?.departmentName || member?.department || 'General Department';
  const studentProgram = user?.programName || '';
  const studentBatch = user?.batchName || member?.currentSession || '';
  const studentSection = user?.section
    ? `Section ${user.section}`
    : member?.semester || '';
  const studentEmail = user?.email || member?.email || session?.email || '—';
  const studentPhone = user?.phone || member?.phone || '';
  const studentRegDate = member?.registrationDate || today;

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  const savedBookIds = db.wishlist?.[memberId] ?? [];
  const myReservations = useMemo(
    () => (db.reservations ?? []).filter((r) => r.memberId === memberId),
    [db.reservations, memberId]
  );
  const activeReservations = myReservations.filter((r) => r.status === 'Active');
  const myLoans = useMemo(
    () => db.loans.filter((l) => l.memberId === session?.memberId),
    [db.loans, session?.memberId]
  );

  const activeBorrowed = myLoans.filter((l) => l.status === 'Issued');
  const overdueLoans = activeBorrowed.filter((l) => isLoanOverdue(l, today));
  const unpaidFinalized = myLoans.filter(
    (l) => l.status === 'Returned' && !l.finePaid && l.fineAmount > 0
  );
  const myPayments = db.payments.filter(
    (p) => p.memberId === session?.memberId
  );

  const returnedLoans = myLoans.filter((l) => l.status === 'Returned');
  const totalPaid = myPayments
    .filter((p) => p.status === 'Paid')
    .reduce((s, p) => s + p.amount, 0);
  const totalOutstanding =
    unpaidFinalized.reduce((s, l) => s + l.fineAmount, 0) +
    overdueLoans.reduce(
      (s, l) => s + computeLoanFine(l, db.settings.fineRatePerDay, today),
      0
    );
  const remainingQuota = Math.max(
    0,
    db.settings.maxBooksPerMember - activeBorrowed.length
  );
  const memberInitials = studentFullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handlePasswordChangeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({ type: 'error', text: 'Enter your current password.' });
      return;
    }
    if (!passwordStrength.isStrong) {
      setPasswordFeedback({ type: 'error', text: passwordStrength.errorMessage });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setChangingPassword(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordFeedback({ type: 'success', text: res.message });
      showToast('success', 'Account password updated across all devices.');
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return db.books.filter((b) => {
      const matchesQ =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q);
      const matchesCat =
        catalogCategory === 'all' || b.categoryId === catalogCategory;
      const matchesMode =
        catalogFilterMode === 'all' ||
        (catalogFilterMode === 'available' && b.availableCopies > 0) ||
        (catalogFilterMode === 'saved' && savedBookIds.includes(b.id));
      return matchesQ && matchesCat && matchesMode;
    });
  }, [db.books, catalogSearch, catalogCategory, catalogFilterMode, savedBookIds]);

  const filteredJournals = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return db.journals.filter((j) => {
      const matchesQ =
        !q ||
        j.title.toLowerCase().includes(q) ||
        j.author.toLowerCase().includes(q) ||
        j.publisher.toLowerCase().includes(q);
      const matchesCat =
        catalogCategory === 'all' || j.categoryId === catalogCategory;
      return matchesQ && matchesCat;
    });
  }, [db.journals, catalogSearch, catalogCategory]);

  const filteredTheses = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return db.theses.filter((t) => {
      return (
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.researcher.toLowerCase().includes(q) ||
        t.supervisor.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.subCategory.toLowerCase().includes(q)
      );
    });
  }, [db.theses, catalogSearch]);

  const handleSelfBorrow = (bookId: string) => {
    if (!memberId) return;
    const res = issueBook({
      bookId,
      memberId,
      issueDate: today,
      expectedReturnDate: addDaysISO(today, db.settings.borrowingDurationDays),
    });
    if (!res.ok) {
      showToast('error', res.message);
    }
  };

  const buildMemberCardDocument = (): PrintableMemberCardDocument => {
    const sym = db.settings.currencySymbol || '৳';
    const liveOverdueDues = overdueLoans.reduce(
      (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
      0
    );
    const finalizedUnpaidDues = unpaidFinalized.reduce(
      (sum, l) => sum + l.fineAmount,
      0
    );
    const totalDues = liveOverdueDues + finalizedUnpaidDues;
    const code = studentCode !== '—' ? studentCode : 'MEMBER';
    return {
      filenameBase: `pub-library-card-${code.toLowerCase()}`,
      libraryName: db.settings.libraryName,
      libraryCode: db.settings.libraryCode,
      address: db.settings.address,
      contactPhone: db.settings.contactPhone,
      contactEmail: db.settings.contactEmail,
      memberCode: code,
      fullName: studentFullName,
      department: studentDepartment,
      semester: studentSection || undefined,
      currentSession: studentBatch || undefined,
      email: studentEmail,
      phone: studentPhone || '—',
      registrationDate: formatDate(studentRegDate),
      status: member?.status ?? 'Active',
      activeBorrowed: activeBorrowed.length,
      maxBooks: db.settings.maxBooksPerMember,
      totalBorrowed: myLoans.length,
      outstandingDues: formatCurrency(totalDues, sym),
      borrowingDurationDays: db.settings.borrowingDurationDays,
      fineRateDisplay: `${formatCurrency(db.settings.fineRatePerDay, sym)}/day`,
      generatedDate: formatDate(today),
    };
  };

  const handlePrintCard = () => {
    try {
      printMemberCardDocument(buildMemberCardDocument());
      showToast('success', 'Formatted Digital Library Card opened for printing.');
    } catch {
      showToast('error', 'Unable to open print dialog. Please try PDF or DOCX.');
    }
  };

  const handleExportCardPDF = () => {
    try {
      const cardDoc = buildMemberCardDocument();
      exportMemberCardToPDF(cardDoc);
      showToast('success', `Downloaded ${cardDoc.filenameBase}.pdf`);
    } catch {
      showToast('error', 'Failed to generate Member Card PDF.');
    }
  };

  const handleExportCardDOCX = async () => {
    if (exportingCardDocx) return;
    setExportingCardDocx(true);
    try {
      const cardDoc = buildMemberCardDocument();
      await exportMemberCardToDOCX(cardDoc);
      showToast('success', `Downloaded ${cardDoc.filenameBase}.docx`);
    } catch {
      showToast('error', 'Failed to generate Member Card DOCX.');
    } finally {
      setExportingCardDocx(false);
    }
  };

  if (activePage === 'notifications') {
    return <NotificationsPage />;
  }

  if (activePage === 'help-desk') {
    return <MemberHelpDesk onNavigate={onNavigate} />;
  }

  return (
    <div className="space-y-6">
      {activePage === 'dashboard' && (
        <>
          <div className="flex flex-col gap-4 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/45 to-sky-50/50 p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#4F46E5] to-violet-600 text-sm font-bold text-white shadow-xs">
                {memberInitials}
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold text-[#1E293B]">
                  Welcome, {studentFullName}
                </h2>
                <p className="mt-0.5 text-xs text-[#1E293B]/65">
                  {[
                    studentCode !== '—' ? studentCode : null,
                    studentDepartment,
                    studentBatch || null,
                    `${activeReservations.length} active hold(s)`,
                    `${savedBookIds.length} saved`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('help-desk')}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-medium text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100/70 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span>AI Help Desk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalogSection('books');
                  setCatalogFilterMode('saved');
                  onNavigate('catalog');
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-indigo-200/80 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:border-indigo-300 hover:bg-indigo-50/60 whitespace-nowrap"
              >
                <Bookmark className="h-3.5 w-3.5 text-[#4F46E5]" />
                <span>Saved ({savedBookIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalogSection('books');
                  setCatalogFilterMode('all');
                  onNavigate('catalog');
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:opacity-95 whitespace-nowrap"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Browse Catalog</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => onNavigate('borrowed')}
              className="rounded-[12px] border border-indigo-100 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#1E293B]/65">
                  Borrowed Books
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-indigo-50 to-indigo-100 text-[#4F46E5]">
                  <BookOpen className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold tabular-nums text-[#1E293B]">
                {activeBorrowed.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="rounded-[12px] border border-sky-100 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#1E293B]/65">
                  Borrowing History
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-sky-50 to-sky-100 text-sky-600">
                  <History className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold tabular-nums text-[#1E293B]">
                {myLoans.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dues-payments')}
              className="rounded-[12px] border border-rose-100 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-rose-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#1E293B]/65">Overdue Books</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-rose-50 to-rose-100 text-rose-600">
                  <AlertCircle className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className={`mt-2.5 text-2xl font-bold tabular-nums ${overdueLoans.length > 0 ? 'text-rose-600' : 'text-[#1E293B]'}`}>
                {overdueLoans.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dues-payments')}
              className="rounded-[12px] border border-amber-100 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#1E293B]/65">
                  Outstanding Dues
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-amber-50 to-amber-100 text-amber-600">
                  <CreditCard className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className={`mt-2.5 text-2xl font-bold tabular-nums ${totalOutstanding > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {formatCurrency(totalOutstanding, db.settings.currencySymbol)}
              </p>
            </button>
          </div>

          {/* Academic Digital Resources Quick Access */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate('e-library')}
              className="flex items-center gap-3.5 rounded-[12px] border border-slate-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#1D4ED8]/40 hover:shadow-xs"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-blue-50 text-[#1D4ED8]">
                <Globe className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">e-Library</p>
                <p className="truncate text-xs text-slate-500">
                  e-Books, lecture notes &amp; course materials
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('digital-library')}
              className="flex items-center gap-3.5 rounded-[12px] border border-slate-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-xs"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-indigo-50 text-[#4F46E5]">
                <FolderArchive className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Digital Library</p>
                <p className="truncate text-xs text-slate-500">
                  University thesis, projects &amp; research papers
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('academic-search')}
              className="flex items-center gap-3.5 rounded-[12px] border border-slate-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-xs"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-emerald-50 text-emerald-700">
                <Search className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Academic Search</p>
                <p className="truncate text-xs text-slate-500">
                  Filter by faculty, department, program &amp; batch
                </p>
              </div>
            </button>
          </div>

          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Currently Borrowed & Return Dates
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('borrowed')}
                className="text-xs font-medium text-[#4F46E5] hover:underline"
              >
                Manage Borrowed & Holds
              </button>
            </div>
            {activeBorrowed.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#1E293B]/55">
                You have no books currently checked out.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]/10">
                {activeBorrowed.map((loan) => {
                  const book = db.books.find((b) => b.id === loan.bookId);
                  const overdue = isLoanOverdue(loan, today);
                  const days = computeLoanOverdueDays(loan, today);
                  const canRenew =
                    !overdue && (loan.renewedCount ?? 0) < MAX_LOAN_RENEWALS;
                  return (
                    <div
                      key={loan.id}
                      className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'}
                        </p>
                        <p className="text-xs text-[#1E293B]/60 tabular-nums">
                          Issued {formatDate(loan.issueDate)} · Return by{' '}
                          {formatDate(loan.expectedReturnDate)}
                          {(loan.renewedCount ?? 0) > 0
                            ? ` · Renewed ${loan.renewedCount}/${MAX_LOAN_RENEWALS}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {canRenew && (
                          <button
                            type="button"
                            onClick={() => setRenewingLoan(loan)}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100 whitespace-nowrap"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Renew</span>
                          </button>
                        )}
                        <span
                          className={`text-xs font-semibold tabular-nums ${
                            overdue ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {overdue ? `${days}d overdue` : 'Active'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {activePage === 'catalog' && (
        <div className="space-y-4">
          {/* Collection Section Tabs */}
          <div className="flex flex-col gap-3 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/35 to-sky-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-white p-1 w-fit">
              {(
                [
                  { id: 'books', label: `Books (${db.books.length})`, icon: BookOpen },
                  { id: 'journals', label: `Journals (${db.journals.length})`, icon: Newspaper },
                  { id: 'theses', label: `Thesis (${db.theses.length})`, icon: GraduationCap },
                ] as const
              ).map((tab) => {
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCatalogSection(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      catalogSection === tab.id
                        ? 'bg-[#4F46E5] text-white shadow-xs'
                        : 'text-[#1E293B]/70 hover:bg-indigo-50/60 hover:text-[#1E293B]'
                    }`}
                  >
                    <TabIcon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#1E293B]/65 tabular-nums">
              Borrowing quota: <span className="font-semibold text-emerald-700">{remainingQuota} remaining</span> ({activeBorrowed.length}/{db.settings.maxBooksPerMember} active)
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-[12px] border border-indigo-100 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1E293B]/45" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder={
                  catalogSection === 'books'
                    ? 'Search books by title, author, or ISBN...'
                    : catalogSection === 'journals'
                    ? 'Search journals by title, editor, or publisher...'
                    : 'Search thesis by title, researcher, supervisor, or department...'
                }
                className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            {catalogSection === 'books' && (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1">
                  {(
                    [
                      { id: 'all', label: 'All Books' },
                      { id: 'available', label: 'Available' },
                      { id: 'saved', label: `Saved (${savedBookIds.length})` },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setCatalogFilterMode(mode.id)}
                      className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        catalogFilterMode === mode.id
                          ? 'bg-white text-[#4F46E5] shadow-xs'
                          : 'text-[#1E293B]/65 hover:text-[#1E293B]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <select
                  value={catalogCategory}
                  onChange={(e) => setCatalogCategory(e.target.value)}
                  className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
                >
                  <option value="all">All Categories</option>
                  {db.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {catalogSection === 'journals' && (
              <select
                value={catalogCategory}
                onChange={(e) => setCatalogCategory(e.target.value)}
                className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
              >
                <option value="all">All Categories</option>
                {db.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {catalogSection === 'books' &&
            (filteredCatalog.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No matching catalog titles"
                description="Adjust your search, category, or saved reading list filter."
                actionLabel={catalogFilterMode !== 'all' ? 'Show All Books' : undefined}
                onAction={
                  catalogFilterMode !== 'all'
                    ? () => setCatalogFilterMode('all')
                    : undefined
                }
              />
            ) : (
              <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                        <th className="px-5 py-3.5">Title & Author</th>
                        <th className="px-4 py-3.5">ISBN</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-4 py-3.5">Shelf</th>
                        <th className="px-4 py-3.5 text-right">Availability</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/10">
                      {filteredCatalog.map((b) => {
                        const cat = db.categories.find(
                          (c) => c.id === b.categoryId
                        );
                        const isSaved = savedBookIds.includes(b.id);
                        const isBorrowing = activeBorrowed.some(
                          (l) => l.bookId === b.id
                        );
                        const existingHold = activeReservations.find(
                          (r) => r.bookId === b.id
                        );
                        return (
                          <tr key={b.id} className="hover:bg-indigo-50/25">
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-[#1E293B]">
                                {b.title}
                              </p>
                              <p className="text-xs text-[#1E293B]/60">
                                {b.author} · {b.publicationYear}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75">
                              {b.isbn}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                              {cat?.name ?? 'Uncategorized'}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75">
                              {b.shelfNumber}
                            </td>
                            <td className="px-4 py-3.5 text-right text-xs font-semibold tabular-nums">
                              {b.availableCopies > 0 ? (
                                <span className="text-emerald-600">
                                  {b.availableCopies} available
                                </span>
                              ) : (
                                <span className="text-amber-600">
                                  Checked out
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setViewingBook(b)}
                                  title="View book details"
                                  aria-label={`View details for ${b.title}`}
                                  className="rounded-[8px] p-1.5 text-[#1E293B]/60 transition-colors hover:bg-sky-50 hover:text-sky-600"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                {isBorrowing ? (
                                  <span className="px-1.5 text-xs font-semibold text-[#4F46E5]">
                                    Borrowed
                                  </span>
                                ) : b.availableCopies > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setBorrowingBook(b)}
                                    className="inline-flex items-center gap-1 rounded-[8px] bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                                  >
                                    <BookOpen className="h-3.5 w-3.5" />
                                    <span>Borrow</span>
                                  </button>
                                ) : existingHold ? (
                                  <button
                                    type="button"
                                    onClick={() => setCancellingHold(existingHold)}
                                    className="inline-flex items-center gap-1 rounded-[8px] border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                                  >
                                    <BookmarkCheck className="h-3.5 w-3.5" />
                                    <span>Hold Active</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setReservingBook(b)}
                                    className="inline-flex items-center gap-1 rounded-[8px] bg-amber-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-600"
                                  >
                                    <BookmarkCheck className="h-3.5 w-3.5" />
                                    <span>Place Hold</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleWishlist(memberId, b.id)}
                                  title={isSaved ? 'Remove from saved list' : 'Save to reading list'}
                                  aria-label={
                                    isSaved
                                      ? `Remove ${b.title} from saved list`
                                      : `Save ${b.title} to reading list`
                                  }
                                  className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                    isSaved
                                      ? 'border-indigo-200 bg-indigo-50 text-[#4F46E5] hover:bg-indigo-100'
                                      : 'border-[#1E293B]/15 bg-white text-[#1E293B]/70 hover:border-indigo-200 hover:text-[#4F46E5]'
                                  }`}
                                >
                                  <Bookmark
                                    className={`h-3.5 w-3.5 ${
                                      isSaved ? 'fill-[#4F46E5]' : ''
                                    }`}
                                  />
                                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

          {catalogSection === 'journals' &&
            (filteredJournals.length === 0 ? (
              <EmptyState
                icon={Newspaper}
                title="No matching journals"
                description="Try clearing your search query or switching to All Categories."
              />
            ) : (
              <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                        <th className="px-5 py-3.5">Journal Title & Editor</th>
                        <th className="px-4 py-3.5">Publisher</th>
                        <th className="px-4 py-3.5">Volume / Issue</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-5 py-3.5 text-right">Year</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/10">
                      {filteredJournals.map((j) => {
                        const cat = db.categories.find((c) => c.id === j.categoryId);
                        return (
                          <tr key={j.id} className="hover:bg-sky-50/30">
                            <td className="px-5 py-3.5">
                              <p className="font-medium text-[#1E293B]">{j.title}</p>
                              <p className="text-xs text-[#1E293B]/60">{j.author}</p>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                              {j.publisher}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75">
                              {j.volume} · {j.issue}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                              {cat?.name ?? 'General'}
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[#1E293B]/75">
                              {j.publicationYear}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

          {catalogSection === 'theses' &&
            (filteredTheses.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No matching thesis"
                description="Try adjusting your search query to browse university research archives."
              />
            ) : (
              <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                        <th className="px-5 py-3.5">Thesis Title & Researcher</th>
                        <th className="px-4 py-3.5">Supervisor</th>
                        <th className="px-4 py-3.5">Department</th>
                        <th className="px-4 py-3.5">Sub-Category</th>
                        <th className="px-5 py-3.5 text-right">Year</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/10">
                      {filteredTheses.map((t) => (
                        <tr key={t.id} className="hover:bg-violet-50/25">
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-[#1E293B]">{t.title}</p>
                            <p className="text-xs text-[#1E293B]/60">By {t.researcher}</p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                            {t.supervisor}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                            {t.department}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-[#4F46E5] font-medium">
                            {t.subCategory}
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[#1E293B]/75">
                            {t.publicationYear}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
        </div>
      )}

      {activePage === 'borrowed' && (
        <div className="space-y-6">
          {activeBorrowed.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No active borrowed books"
              description="Browse the Library Catalog to borrow available books or place reservation holds."
              actionLabel="Browse Catalog"
              onAction={() => onNavigate('catalog')}
            />
          ) : (
            <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                      <th className="px-5 py-3.5">Book</th>
                      <th className="px-4 py-3.5">Issue Date</th>
                      <th className="px-4 py-3.5">Return Deadline</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Accrued Fine</th>
                      <th className="px-5 py-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/10">
                    {activeBorrowed.map((loan) => {
                      const book = db.books.find((b) => b.id === loan.bookId);
                      const overdue = isLoanOverdue(loan, today);
                      const days = computeLoanOverdueDays(loan, today);
                      const fine = computeLoanFine(
                        loan,
                        db.settings.fineRatePerDay,
                        today
                      );
                      const renewedCount = loan.renewedCount ?? 0;
                      const canRenew = !overdue && renewedCount < MAX_LOAN_RENEWALS;
                      return (
                        <tr key={loan.id} className="hover:bg-indigo-50/20">
                          <td className="px-5 py-3.5 font-medium text-[#1E293B]">
                            {book?.title ?? 'Book'}
                          </td>
                          <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75">
                            {formatDate(loan.issueDate)}
                          </td>
                          <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75">
                            <span>{formatDate(loan.expectedReturnDate)}</span>
                            {renewedCount > 0 && (
                              <span className="block text-[11px] text-sky-700">
                                Renewed {renewedCount}/{MAX_LOAN_RENEWALS}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-semibold">
                            {overdue ? (
                              <span className="text-rose-600">
                                Overdue ({days}d)
                              </span>
                            ) : (
                              <span className="text-emerald-600">On Time</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                            {fine > 0
                              ? formatCurrency(fine, db.settings.currencySymbol)
                              : '—'}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            {canRenew ? (
                              <button
                                type="button"
                                onClick={() => setRenewingLoan(loan)}
                                className="inline-flex items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50/75 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-100"
                              >
                                <RefreshCw className="h-3 w-3" />
                                <span>Renew (+{db.settings.borrowingDurationDays}d)</span>
                              </button>
                            ) : (
                              <span className="text-xs text-[#1E293B]/45">
                                {overdue
                                  ? 'Return to desk'
                                  : 'Max renewals reached'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Member Book Holds */}
          <div className="overflow-hidden rounded-[12px] border border-amber-200/75 bg-white">
            <div className="flex items-center justify-between border-b border-amber-100 bg-gradient-to-r from-amber-50/60 via-white to-orange-50/35 px-5 py-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                My Book Holds ({activeReservations.length} active)
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="text-xs font-medium text-[#1D4ED8] hover:underline"
              >
                Browse Catalog
              </button>
            </div>
            {myReservations.length === 0 ? (
              <p className="px-5 py-7 text-center text-xs text-[#1E293B]/55">
                You have no active or past book holds.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]/10">
                {myReservations.map((hold) => {
                  const book = db.books.find((b) => b.id === hold.bookId);
                  return (
                    <div
                      key={hold.id}
                      className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'}
                        </p>
                        <p className="text-xs text-[#1E293B]/60 tabular-nums">
                          Requested {formatDate(hold.requestedAt)} ·{' '}
                          <span
                            className={`font-semibold ${
                              hold.status === 'Active'
                                ? (book?.availableCopies ?? 0) > 0
                                  ? 'text-emerald-600'
                                  : 'text-amber-600'
                                : hold.status === 'Fulfilled'
                                ? 'text-[#4F46E5]'
                                : 'text-[#1E293B]/50'
                            }`}
                          >
                            {hold.status === 'Active'
                              ? (book?.availableCopies ?? 0) > 0
                                ? 'Copy ready for pickup'
                                : 'Queued'
                              : hold.status}
                          </span>
                        </p>
                      </div>
                      {hold.status === 'Active' && (
                        <button
                          type="button"
                          onClick={() => setCancellingHold(hold)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 w-fit whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Cancel Hold</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activePage === 'history' &&
        (myLoans.length === 0 ? (
          <EmptyState
            icon={History}
            title="No borrowing history"
            description="Your past and current book loans will appear here."
          />
        ) : (
          <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                    <th className="px-5 py-3.5">Book</th>
                    <th className="px-4 py-3.5">Issued</th>
                    <th className="px-4 py-3.5">Due Date</th>
                    <th className="px-4 py-3.5">Returned</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Fine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {myLoans.map((loan) => {
                    const book = db.books.find((b) => b.id === loan.bookId);
                    const fine = computeLoanFine(
                      loan,
                      db.settings.fineRatePerDay,
                      today
                    );
                    return (
                      <tr key={loan.id}>
                        <td className="px-5 py-3.5 font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75">
                          {formatDate(loan.issueDate)}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75">
                          {formatDate(loan.expectedReturnDate)}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75">
                          {formatDate(loan.actualReturnDate)}
                        </td>
                        <td
                          className={`px-4 py-3.5 text-xs font-semibold ${
                            loan.status === 'Returned'
                              ? 'text-emerald-600'
                              : 'text-[#4F46E5]'
                          }`}
                        >
                          {loan.status}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                          {fine > 0 ? (
                            <span className={loan.finePaid ? 'text-emerald-600' : 'font-semibold text-rose-600'}>
                              {formatCurrency(fine, db.settings.currencySymbol)} ({loan.finePaid ? 'Paid' : 'Due'})
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}

      {activePage === 'dues-payments' && (
        <div className="space-y-5">
          <div className="flex items-start gap-3.5 rounded-[12px] border border-sky-200 bg-sky-50/50 p-4 shadow-xs">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-sky-100 text-sky-600">
              <Info className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-sky-900">
                Demo Payment Notice
              </p>
              <p className="mt-0.5 text-justify text-xs leading-relaxed text-[#1E293B]/75">
                Fine settlements below are recorded directly in the live library
                database using a simulated payment flow. No real money is charged
                or transferred.
              </p>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Outstanding Dues & Overdue Items
            </h3>
            {unpaidFinalized.length === 0 && overdueLoans.length === 0 ? (
              <p className="mt-3 text-xs text-[#1E293B]/60">
                You have no overdue books or unpaid fines.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#1E293B]/10">
                {unpaidFinalized.map((loan) => {
                  const book = db.books.find((b) => b.id === loan.bookId);
                  return (
                    <div
                      key={loan.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'}
                        </p>
                        <p className="text-xs text-[#1E293B]/60 tabular-nums">
                          Returned {formatDate(loan.actualReturnDate)} ·
                          Finalized Fine:{' '}
                          <span className="font-semibold text-[#4F46E5]">
                            {formatCurrency(
                              loan.fineAmount,
                              db.settings.currencySymbol
                            )}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPayingLoanId(loan.id)}
                        className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] w-fit whitespace-nowrap"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>Pay Fine</span>
                      </button>
                    </div>
                  );
                })}
                {overdueLoans.map((loan) => {
                  const book = db.books.find((b) => b.id === loan.bookId);
                  const days = computeLoanOverdueDays(loan, today);
                  const est = computeLoanFine(
                    loan,
                    db.settings.fineRatePerDay,
                    today
                  );
                  return (
                    <div
                      key={loan.id}
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'} (Not Returned Yet)
                        </p>
                        <p className="text-xs text-[#1E293B]/60 tabular-nums">
                          {days} day(s) overdue · Return book at library desk to
                          finalize fine
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#1E293B]">
                        Est. {formatCurrency(est, db.settings.currencySymbol)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="border-b border-[#1E293B]/10 px-5 py-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Payment History
              </h3>
            </div>
            {myPayments.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#1E293B]/55">
                No payment transactions recorded.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-4 py-3">Book</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-5 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/10">
                    {myPayments.map((p) => {
                      const book = db.books.find((b) => b.id === p.bookId);
                      return (
                        <tr key={p.id}>
                          <td className="px-5 py-3 font-mono text-xs text-[#1E293B]">
                            {p.referenceCode}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#1E293B]/80">
                            {book?.title ?? 'Book'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                            {formatCurrency(
                              p.amount,
                              db.settings.currencySymbol
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#1E293B]/70">
                            {p.method}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-[#1E293B]/70">
                            {formatDate(p.paidAt)}
                          </td>
                          <td className="px-5 py-3 text-right text-xs font-semibold">
                            {p.status === 'Paid' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Paid
                              </span>
                            ) : (
                              <span className="text-rose-600">Unpaid</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activePage === 'profile' && (
        <div className="space-y-6">
          {/* Member Reader Hub + Digital Library Card Split */}
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
            {/* Reader Identity & Quota Progress */}
            <div className="flex flex-col justify-between rounded-[12px] border border-emerald-200/80 bg-gradient-to-br from-white via-emerald-50/35 to-sky-50/45 p-6 lg:col-span-7">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-emerald-600 to-teal-600 text-lg font-bold tracking-tight text-white shadow-xs">
                  {memberInitials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-700">
                    Verified UIMS Student · {studentDepartment}
                  </p>
                  <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1E293B]">
                    {studentFullName}
                  </h2>
                  <p className="mt-1 text-xs text-[#1E293B]/65">
                    {studentEmail}
                    {studentPhone ? ` · ${studentPhone}` : ''}
                  </p>
                  {(studentProgram || studentBatch || studentSection) && (
                    <p className="mt-1 text-xs font-medium text-teal-800">
                      {[studentProgram, studentBatch, studentSection]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1E293B]/75">
                    Borrowing Allowance Used
                  </span>
                  <span className="font-semibold tabular-nums text-[#1E293B]">
                    {activeBorrowed.length} / {db.settings.maxBooksPerMember} books ·{' '}
                    <span className="text-emerald-700">{remainingQuota} remaining</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (activeBorrowed.length /
                            Math.max(1, db.settings.maxBooksPerMember)) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('catalog')}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Browse Catalog</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('borrowed')}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-emerald-200 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:bg-emerald-50 whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Borrowed & Holds ({activeBorrowed.length + activeReservations.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('dues-payments')}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-sky-600" />
                    <span>Dues & Payments</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Digital Library Card (Unique to Member Profile) */}
            <div className="flex flex-col justify-between rounded-[12px] border border-teal-700/30 bg-gradient-to-br from-emerald-700 via-teal-700 to-sky-800 p-6 text-white shadow-sm lg:col-span-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-emerald-100/90">
                    {db.settings.libraryName}
                  </p>
                  <p className="text-xs text-teal-100/80">
                    Digital Library Member Card
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-emerald-100">
                  {db.settings.libraryCode}
                </span>
              </div>

              <div className="my-5">
                <p className="text-[11px] text-teal-100/75">Official Student / Member ID</p>
                <p className="mt-0.5 font-mono text-xl font-bold tracking-wider text-white break-all sm:text-2xl">
                  {studentCode}
                </p>
                <p className="mt-1 text-xs font-medium text-emerald-50">
                  {studentFullName} · {studentDepartment}
                </p>
                {(studentProgram || studentBatch || studentSection) && (
                  <p className="mt-0.5 text-[11px] text-teal-100/85">
                    {[studentProgram, studentBatch, studentSection]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3 border-t border-white/15 pt-3.5 text-xs sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-5">
                  <div>
                    <p className="text-[11px] text-teal-100/75">Member Since</p>
                    <p className="font-semibold tabular-nums text-white">
                      {formatDate(studentRegDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-teal-100/75">Card Status</p>
                    <p
                      className={`font-semibold ${
                        member?.status === 'Inactive' ? 'text-rose-200' : 'text-emerald-200'
                      }`}
                    >
                      {member?.status ?? 'Active'} · Verified
                    </p>
                  </div>
                </div>
                <div className="no-print flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportCardPDF}
                    title="Download Member Card as PDF"
                    className="inline-flex items-center gap-1 rounded-[8px] border border-white/25 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/20 whitespace-nowrap"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportingCardDocx}
                    onClick={() => void handleExportCardDOCX()}
                    title="Download Member Card as DOCX"
                    className="inline-flex items-center gap-1 rounded-[8px] border border-white/25 bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/20 disabled:opacity-60 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{exportingCardDocx ? '...' : 'DOCX'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintCard}
                    title="Print Digital Member Card"
                    className="inline-flex items-center gap-1 rounded-[8px] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-teal-900 hover:bg-teal-50 whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 5 Personal Reading Metrics */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4">
              <p className="text-xs text-[#1E293B]/60">Active Borrowed</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
                {activeBorrowed.length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/55 tabular-nums">
                of {db.settings.maxBooksPerMember} max limit
              </p>
            </div>
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4">
              <p className="text-xs text-[#1E293B]/60">Total Borrowed</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-sky-700">
                {myLoans.length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/55 tabular-nums">
                {returnedLoans.length} returned
              </p>
            </div>
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4">
              <p className="text-xs text-[#1E293B]/60">Active Holds</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-amber-600">
                {activeReservations.length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/55 tabular-nums">
                {savedBookIds.length} book(s) saved
              </p>
            </div>
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4">
              <p className="text-xs text-[#1E293B]/60">Total Fines Paid</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
                {formatCurrency(totalPaid, db.settings.currencySymbol)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/55">
                Settled history
              </p>
            </div>
            <div className="col-span-2 rounded-[12px] border border-[#1E293B]/10 bg-white p-4 sm:col-span-1">
              <p className="text-xs text-[#1E293B]/60">Outstanding Dues</p>
              <p className={`mt-2 text-2xl font-bold tabular-nums ${totalOutstanding > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {formatCurrency(totalOutstanding, db.settings.currencySymbol)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/55">
                {overdueLoans.length > 0 ? `${overdueLoans.length} overdue` : 'No overdue items'}
              </p>
            </div>
          </div>

          {/* Personal Registration Record & Borrowing Privileges */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Official Membership Record
              </h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <dt className="text-[#1E293B]/55">Full Name</dt>
                    <dd className="mt-0.5 font-medium text-[#1E293B]">
                      {studentFullName}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <dt className="text-[#1E293B]/55">Student / Member ID</dt>
                    <dd className="mt-0.5 font-mono font-medium text-[#1E293B]">
                      {studentCode}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <dt className="text-[#1E293B]/55">Email Address</dt>
                    <dd className="mt-0.5 break-all font-medium text-[#1E293B]">
                      {studentEmail}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <dt className="text-[#1E293B]/55">Phone Number</dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[#1E293B]">
                      {studentPhone || '—'}
                    </dd>
                  </div>
                </div>
                {studentFaculty && (
                  <div className="flex items-start gap-2.5">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <dt className="text-[#1E293B]/55">Faculty</dt>
                      <dd className="mt-0.5 font-medium text-[#1E293B]">
                        {studentFaculty}
                      </dd>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <dt className="text-[#1E293B]/55">Department</dt>
                    <dd className="mt-0.5 font-medium text-[#1E293B]">
                      {studentDepartment}
                    </dd>
                  </div>
                </div>
                {studentProgram && (
                  <div className="flex items-start gap-2.5">
                    <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <dt className="text-[#1E293B]/55">Program</dt>
                      <dd className="mt-0.5 font-medium text-[#1E293B]">
                        {studentProgram}
                      </dd>
                    </div>
                  </div>
                )}
                {studentBatch && (
                  <div className="flex items-start gap-2.5">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <dt className="text-[#1E293B]/55">Batch / Session</dt>
                      <dd className="mt-0.5 font-medium text-[#1E293B]">
                        {studentBatch}
                        {studentSection ? ` · ${studentSection}` : ''}
                      </dd>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <dt className="text-[#1E293B]/55">Registration Date</dt>
                    <dd className="mt-0.5 font-medium tabular-nums text-[#1E293B]">
                      {formatDate(studentRegDate)}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="flex flex-col justify-between rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
              <div>
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Borrowing Privileges & Desk Support
                </h3>
                <dl className="mt-4 grid grid-cols-2 gap-4 text-xs">
                  <div className="border-t border-[#1E293B]/10 pt-2.5">
                    <dt className="text-[#1E293B]/60">Remaining Quota</dt>
                    <dd className="mt-1 text-base font-bold tabular-nums text-emerald-700">
                      {remainingQuota} book(s)
                    </dd>
                  </div>
                  <div className="border-t border-[#1E293B]/10 pt-2.5">
                    <dt className="text-[#1E293B]/60">Standard Loan Period</dt>
                    <dd className="mt-1 text-base font-bold tabular-nums text-sky-700">
                      {db.settings.borrowingDurationDays} days
                    </dd>
                  </div>
                  <div className="border-t border-[#1E293B]/10 pt-2.5">
                    <dt className="text-[#1E293B]/60">Overdue Fine Rate</dt>
                    <dd className="mt-1 text-base font-bold tabular-nums text-amber-700">
                      {formatCurrency(
                        db.settings.fineRatePerDay,
                        db.settings.currencySymbol
                      )}
                      /day
                    </dd>
                  </div>
                  <div className="border-t border-[#1E293B]/10 pt-2.5">
                    <dt className="text-[#1E293B]/60">Library Desk Contact</dt>
                    <dd className="mt-1 truncate font-medium text-[#1E293B]">
                      {db.settings.contactEmail}
                    </dd>
                  </div>
                </dl>
              </div>
              <p className="mt-4 text-justify text-xs leading-relaxed text-[#1E293B]/65">
                Your Student ID and academic details are verified directly against UIMS. You can update your password below anytime, or request a single-use Admin OTP from the {db.settings.libraryName} desk ({db.settings.contactPhone}) if you ever lose access.
              </p>
            </div>
          </div>

          {/* Account Security — Self-Service Password Update */}
          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-indigo-50 text-[#4F46E5]">
                <KeyRound className="h-4.5 w-4.5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Account Password
                </h3>
                <p className="mt-0.5 text-xs text-[#1E293B]/60">
                  Update your login password. Changes sync immediately across all devices.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => void handlePasswordChangeSubmit(e)}
              className="mt-4 space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Current Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showCurrentPassword ? 'text' : 'password'}
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter current password"
                      className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((v) => !v)}
                      aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    New Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Strong password (8+ chars)"
                      className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Confirm New Password
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
              </div>

              {newPassword.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
                  <span className={passwordStrength.minLength ? 'font-medium text-emerald-700' : 'text-slate-500'}>
                    {passwordStrength.minLength ? '✓' : '•'} 8+ chars
                  </span>
                  <span className={passwordStrength.hasUppercase ? 'font-medium text-emerald-700' : 'text-slate-500'}>
                    {passwordStrength.hasUppercase ? '✓' : '•'} Uppercase
                  </span>
                  <span className={passwordStrength.hasLowercase ? 'font-medium text-emerald-700' : 'text-slate-500'}>
                    {passwordStrength.hasLowercase ? '✓' : '•'} Lowercase
                  </span>
                  <span className={passwordStrength.hasNumber ? 'font-medium text-emerald-700' : 'text-slate-500'}>
                    {passwordStrength.hasNumber ? '✓' : '•'} Number
                  </span>
                  <span className={passwordStrength.hasSpecial ? 'font-medium text-emerald-700' : 'text-slate-500'}>
                    {passwordStrength.hasSpecial ? '✓' : '•'} Special char
                  </span>
                </div>
              )}

              {passwordFeedback && (
                <p
                  className={`rounded-[10px] border px-3 py-2 text-xs font-medium ${
                    passwordFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                  }`}
                >
                  {passwordFeedback.text}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={
                    changingPassword ||
                    !currentPassword ||
                    !passwordStrength.isStrong ||
                    newPassword !== confirmNewPassword
                  }
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4F46E5]/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{changingPassword ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Active Borrowed Books & Recent Payments */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white">
              <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-4">
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Active Borrowed Books ({activeBorrowed.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('borrowed')}
                  className="text-xs font-medium text-[#4F46E5] hover:underline"
                >
                  View Details
                </button>
              </div>
              {activeBorrowed.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-[#1E293B]/55">
                  You have no books currently checked out.
                </p>
              ) : (
                <div className="divide-y divide-[#1E293B]/10">
                  {activeBorrowed.map((loan) => {
                    const book = db.books.find((b) => b.id === loan.bookId);
                    const overdue = isLoanOverdue(loan, today);
                    const days = computeLoanOverdueDays(loan, today);
                    return (
                      <div
                        key={loan.id}
                        className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1E293B]">
                            {book?.title ?? 'Book'}
                          </p>
                          <p className="text-[11px] tabular-nums text-[#1E293B]/60">
                            Issued {formatDate(loan.issueDate)} · Due{' '}
                            {formatDate(loan.expectedReturnDate)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-semibold tabular-nums ${
                            overdue ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {overdue ? `${days}d overdue` : 'On Time'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white">
              <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-4">
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Recent Dues & Payments ({myPayments.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('dues-payments')}
                  className="text-xs font-medium text-[#4F46E5] hover:underline"
                >
                  Manage Dues
                </button>
              </div>
              {myPayments.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-[#1E293B]/55">
                  No fine or payment records found on your account.
                </p>
              ) : (
                <div className="divide-y divide-[#1E293B]/10">
                  {myPayments.slice(0, 5).map((p) => {
                    const book = db.books.find((b) => b.id === p.bookId);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1E293B]">
                            {book?.title ?? 'Book'}
                          </p>
                          <p className="font-mono text-[11px] text-[#1E293B]/60">
                            {p.referenceCode} ·{' '}
                            {p.paidAt ? formatDate(p.paidAt) : 'Pending'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-semibold tabular-nums text-[#1E293B]">
                            {formatCurrency(
                              p.amount,
                              db.settings.currencySymbol
                            )}
                          </p>
                          <p
                            className={`text-[11px] font-semibold ${
                              p.status === 'Paid'
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {p.status}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Saved Reading List Preview */}
          <div className="rounded-[12px] border border-indigo-100 bg-white">
            <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Saved Reading List ({savedBookIds.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCatalogSection('books');
                  setCatalogFilterMode('saved');
                  onNavigate('catalog');
                }}
                className="text-xs font-medium text-[#4F46E5] hover:underline"
              >
                Open in Catalog
              </button>
            </div>
            {savedBookIds.length === 0 ? (
              <p className="px-5 py-7 text-center text-xs text-[#1E293B]/55">
                Bookmark books in the Library Catalog to keep a personal reading list.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]/10">
                {savedBookIds.map((bookId) => {
                  const book = db.books.find((b) => b.id === bookId);
                  if (!book) return null;
                  return (
                    <div
                      key={book.id}
                      className="flex flex-col gap-2 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#1E293B]">
                          {book.title}
                        </p>
                        <p className="text-[11px] text-[#1E293B]/60">
                          {book.author} · Shelf {book.shelfNumber}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`font-semibold tabular-nums ${
                            book.availableCopies > 0
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {book.availableCopies > 0
                            ? `${book.availableCopies} avail.`
                            : 'Checked out'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewingBook(book)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-[#1E293B]/15 bg-white px-2.5 py-1 text-[11px] font-medium text-[#1E293B] hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-[#4F46E5]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemovingSavedBook(book)}
                          aria-label={`Remove ${book.title} from saved list`}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-rose-200 bg-rose-50/60 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Member Fine Pay Modal */}
      <Modal
        open={Boolean(payingLoanId)}
        onClose={() => setPayingLoanId(null)}
        title="Fine Payment"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Payment Method
            </label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#1D4ED8]"
            >
              <option value="bKash (Personal / Merchant)">
                bKash (Personal / Merchant)
              </option>
              <option value="Nagad">Nagad</option>
              <option value="Rocket">Rocket</option>
              <option value="Dutch-Bangla / Bank Card">
                Dutch-Bangla / Bank Card
              </option>
              <option value="Library Desk (Cash)">Library Desk (Cash)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setPayingLoanId(null)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (payingLoanId) payFine(payingLoanId, payMethod);
                setPayingLoanId(null);
              }}
              className="rounded-[10px] bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF]"
            >
              Confirm Payment
            </button>
          </div>
        </div>
      </Modal>

      {/* Member Book Details Modal */}
      <Modal
        open={Boolean(viewingBook)}
        onClose={() => setViewingBook(null)}
        title={viewingBook?.title || 'Book Details'}
        subtitle={viewingBook ? `ISBN ${viewingBook.isbn}` : undefined}
      >
        {viewingBook && (() => {
          const cat = db.categories.find((c) => c.id === viewingBook.categoryId);
          const isBorrowing = activeBorrowed.some((l) => l.bookId === viewingBook.id);
          const existingHold = activeReservations.find((r) => r.bookId === viewingBook.id);
          const isSaved = savedBookIds.includes(viewingBook.id);
          return (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[#1E293B]/55">Author</dt>
                  <dd className="mt-0.5 font-medium text-[#1E293B]">{viewingBook.author}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#1E293B]/55">Category</dt>
                  <dd className="mt-0.5 font-medium text-[#1E293B]">{cat?.name ?? 'Uncategorized'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#1E293B]/55">Publisher</dt>
                  <dd className="mt-0.5 font-medium text-[#1E293B]">{viewingBook.publisher}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#1E293B]/55">Publication Year</dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-[#1E293B]">{viewingBook.publicationYear}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#1E293B]/55">Shelf Location</dt>
                  <dd className="mt-0.5 font-mono font-medium text-[#1E293B]">{viewingBook.shelfNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#1E293B]/55">Availability</dt>
                  <dd className={`mt-0.5 font-mono font-semibold tabular-nums ${viewingBook.availableCopies > 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {viewingBook.availableCopies} of {viewingBook.totalCopies} available
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#1E293B]/10 pt-4">
                <button
                  type="button"
                  onClick={() => toggleWishlist(memberId, viewingBook.id)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-indigo-50/50"
                >
                  <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-[#4F46E5] text-[#4F46E5]' : ''}`} />
                  <span>{isSaved ? 'Saved in List' : 'Save to List'}</span>
                </button>
                {!isBorrowing && viewingBook.availableCopies > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingBook;
                      setViewingBook(null);
                      setBorrowingBook(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Borrow Book ({db.settings.borrowingDurationDays} days)</span>
                  </button>
                )}
                {!isBorrowing && viewingBook.availableCopies === 0 && !existingHold && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingBook;
                      setViewingBook(null);
                      setReservingBook(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-amber-500 px-4 py-2 text-xs font-medium text-white hover:bg-amber-600"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <span>Place Hold</span>
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(borrowingBook)}
        onClose={() => setBorrowingBook(null)}
        onConfirm={() => {
          if (borrowingBook) handleSelfBorrow(borrowingBook.id);
        }}
        title="Confirm Book Borrow"
        message={
          borrowingBook
            ? `You are about to borrow "${borrowingBook.title}" by ${borrowingBook.author} for ${db.settings.borrowingDurationDays} days (return deadline: ${formatDate(
                addDaysISO(today, db.settings.borrowingDurationDays)
              )}). Late returns accrue ${formatCurrency(
                db.settings.fineRatePerDay,
                db.settings.currencySymbol
              )}/day in overdue fines. Active quota: ${activeBorrowed.length}/${db.settings.maxBooksPerMember}.`
            : ''
        }
        confirmLabel="Confirm Borrow"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(reservingBook)}
        onClose={() => setReservingBook(null)}
        onConfirm={() => {
          if (reservingBook) reserveBook(reservingBook.id, memberId);
        }}
        title="Confirm Book Hold"
        message={
          reservingBook
            ? `All copies of "${reservingBook.title}" are currently checked out. Do you want to place a reservation hold in the pickup queue? You will be notified as soon as a copy is returned.`
            : ''
        }
        confirmLabel="Place Hold"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(renewingLoan)}
        onClose={() => setRenewingLoan(null)}
        onConfirm={() => {
          if (renewingLoan) renewBook(renewingLoan.id);
        }}
        title="Confirm Loan Renewal"
        message={
          renewingLoan
            ? (() => {
                const bk = db.books.find((b) => b.id === renewingLoan.bookId);
                const newDue = addDaysISO(
                  renewingLoan.expectedReturnDate,
                  db.settings.borrowingDurationDays
                );
                return `Extend the return deadline for "${bk?.title ?? 'this book'}" by ${db.settings.borrowingDurationDays} days (from ${formatDate(
                  renewingLoan.expectedReturnDate
                )} to ${formatDate(newDue)})? This uses renewal ${(renewingLoan.renewedCount ?? 0) + 1} of ${MAX_LOAN_RENEWALS}.`;
              })()
            : ''
        }
        confirmLabel="Confirm Renewal"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(removingSavedBook)}
        onClose={() => setRemovingSavedBook(null)}
        onConfirm={() => {
          if (removingSavedBook) toggleWishlist(memberId, removingSavedBook.id);
        }}
        title="Remove Saved Book"
        message={`Remove "${removingSavedBook?.title}" from your personal Saved Reading List?`}
        confirmLabel="Remove Book"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(cancellingHold)}
        onClose={() => setCancellingHold(null)}
        onConfirm={() => {
          if (cancellingHold) cancelReservation(cancellingHold.id);
        }}
        title="Cancel Book Hold"
        message="Are you sure you want to cancel your active hold for this book? You will be removed from the pickup queue."
        confirmLabel="Yes, Cancel Hold"
        variant="warning"
      />
    </div>
  );
}
