import { LibraryDatabase, Loan, Member } from '../types/library';
import {
  computeLoanFine,
  computeLoanOverdueDays,
  formatCurrency,
  formatDate,
  isLoanOverdue,
  todayISO,
} from './libraryHelpers';

export type FollowUpMailTemplate =
  | 'overdue'
  | 'due-reminder'
  | 'borrow-summary'
  | 'fine-notice';

export interface GeneratedFollowUpEmail {
  template: FollowUpMailTemplate;
  fromName: string;
  fromEmail: string;
  toName: string;
  toEmail: string;
  subject: string;
  body: string;
  activeBorrowedCount: number;
  overdueCount: number;
  totalOutstandingDues: number;
  notificationTitle: string;
  notificationSummary: string;
}

export function detectBestFollowUpTemplate(
  db: LibraryDatabase,
  memberId: string,
  focusLoanId?: string
): FollowUpMailTemplate {
  const today = todayISO();
  const memberLoans = db.loans.filter((l) => l.memberId === memberId);

  if (focusLoanId) {
    const focus = memberLoans.find((l) => l.id === focusLoanId);
    if (focus) {
      if (focus.status === 'Issued' && isLoanOverdue(focus, today)) {
        return 'overdue';
      }
      if (focus.status === 'Returned' && !focus.finePaid && focus.fineAmount > 0) {
        return 'fine-notice';
      }
      if (focus.status === 'Issued') {
        return 'due-reminder';
      }
    }
  }

  const hasOverdue = memberLoans.some(
    (l) => l.status === 'Issued' && isLoanOverdue(l, today)
  );
  if (hasOverdue) return 'overdue';

  const hasUnpaidFine = memberLoans.some(
    (l) => l.status === 'Returned' && !l.finePaid && l.fineAmount > 0
  );
  if (hasUnpaidFine) return 'fine-notice';

  const hasActive = memberLoans.some((l) => l.status === 'Issued');
  if (hasActive) return 'due-reminder';

  return 'borrow-summary';
}

export function generateMemberFollowUpEmail(
  db: LibraryDatabase,
  member: Member,
  template: FollowUpMailTemplate,
  focusLoanId?: string
): GeneratedFollowUpEmail {
  const today = todayISO();
  const sym = db.settings.currencySymbol || '৳';
  const libName = db.settings.libraryName || 'Pundra University Central Library';
  const adminName = db.settings.adminName || 'Md. Abdul Karim';
  const adminDesignation =
    db.settings.adminDesignation || 'Assistant Librarian';
  const adminEmail = db.settings.adminEmail || 'library@pundrauniversity.edu.bd';

  const memberLoans = db.loans.filter((l) => l.memberId === member.id);
  const activeLoans = memberLoans
    .filter((l) => l.status === 'Issued')
    .sort((a, b) => a.expectedReturnDate.localeCompare(b.expectedReturnDate));

  const overdueLoans = activeLoans.filter((l) => isLoanOverdue(l, today));
  const unpaidReturnedLoans = memberLoans.filter(
    (l) => l.status === 'Returned' && !l.finePaid && l.fineAmount > 0
  );

  const accruingFine = overdueLoans.reduce(
    (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
    0
  );
  const finalizedUnpaidFine = unpaidReturnedLoans.reduce(
    (sum, l) => sum + l.fineAmount,
    0
  );
  const totalOutstandingDues = accruingFine + finalizedUnpaidFine;

  const focusLoan: Loan | undefined = focusLoanId
    ? memberLoans.find((l) => l.id === focusLoanId)
    : undefined;
  const focusBook = focusLoan
    ? db.books.find((b) => b.id === focusLoan.bookId)
    : undefined;

  const formatLoanLine = (loan: Loan, idx: number): string => {
    const book = db.books.find((b) => b.id === loan.bookId);
    const daysOver = computeLoanOverdueDays(loan, today);
    const fine = computeLoanFine(loan, db.settings.fineRatePerDay, today);
    const statusText =
      daysOver > 0
        ? `OVERDUE by ${daysOver} day(s) — Accrued Fine: ${formatCurrency(fine, sym)}`
        : `On Schedule (Due: ${formatDate(loan.expectedReturnDate)})`;

    return [
      `${idx + 1}. ${book?.title ?? 'Borrowed Book'}${book?.author ? ` by ${book.author}` : ''}`,
      `   - ISBN: ${book?.isbn ?? 'N/A'} | Shelf: ${book?.shelfNumber ?? 'N/A'}`,
      `   - Issue Date: ${formatDate(loan.issueDate)} | Expected Return: ${formatDate(loan.expectedReturnDate)}`,
      `   - Status: ${statusText}`,
    ].join('\n');
  };

  let subject = '';
  let openingLine = '';
  let notificationTitle = '';
  let notificationSummary = '';

  if (template === 'overdue') {
    subject = focusBook
      ? `[${libName}] Urgent Overdue Follow-up: "${focusBook.title}" (${member.memberCode})`
      : `[${libName}] Overdue Book Return Follow-up — ${member.fullName} (${member.memberCode})`;
    openingLine =
      overdueLoans.length > 0
        ? `This is an official follow-up from ${libName}. Our circulation records show that you currently have ${overdueLoans.length} overdue book(s) past the scheduled return date. Kindly return the book(s) to the library desk as soon as possible to stop additional daily late fees (${formatCurrency(db.settings.fineRatePerDay, sym)}/day).`
        : `This is an official circulation follow-up from ${libName} regarding your borrowed books and return schedule.`;
    notificationTitle = 'Admin Overdue Follow-up Email';
    notificationSummary = `Follow-up email sent to ${member.email} regarding ${overdueLoans.length > 0 ? `${overdueLoans.length} overdue book(s)` : 'borrowed books'} (${formatCurrency(totalOutstandingDues, sym)} total dues).`;
  } else if (template === 'due-reminder') {
    subject = focusBook
      ? `[${libName}] Return Due Reminder: "${focusBook.title}" (${member.memberCode})`
      : `[${libName}] Upcoming Book Return Reminder — ${member.memberCode}`;
    openingLine = `This is a friendly return reminder from ${libName}. Please review your currently borrowed book details and upcoming return deadline(s) below. You may return the book(s) on or before the due date or request an extension from your Member Portal if eligible.`;
    notificationTitle = 'Admin Return Reminder Email';
    notificationSummary = `Return reminder email sent to ${member.email} with details of ${activeLoans.length} borrowed book(s).`;
  } else if (template === 'fine-notice') {
    subject = `[${libName}] Outstanding Library Fine Follow-up (${formatCurrency(totalOutstandingDues, sym)}) — ${member.memberCode}`;
    openingLine = `This is a follow-up regarding your library fine balance at ${libName}. Our live records currently show an outstanding balance of ${formatCurrency(totalOutstandingDues, sym)}. Please settle your dues via bKash, Nagad, Rocket, Bank Card, or at the Library Desk to maintain uninterrupted borrowing privileges.`;
    notificationTitle = 'Admin Fine Follow-up Email';
    notificationSummary = `Fine follow-up email sent to ${member.email} for outstanding balance of ${formatCurrency(totalOutstandingDues, sym)}.`;
  } else {
    subject = `[${libName}] Member Borrowing Statement & Follow-up — ${member.memberCode}`;
    openingLine = `Here is your up-to-date book borrowing summary and account status from ${libName} as of ${formatDate(today)}.`;
    notificationTitle = 'Admin Borrowing Follow-up Email';
    notificationSummary = `Borrowing summary follow-up email sent to ${member.email} (${activeLoans.length} active loan(s)).`;
  }

  const borrowedSection =
    activeLoans.length > 0
      ? activeLoans.map((loan, i) => formatLoanLine(loan, i)).join('\n\n')
      : 'No books are currently checked out under your account.';

  const unpaidSection =
    unpaidReturnedLoans.length > 0
      ? [
          '',
          'FINALIZED UNPAID FINES (RETURNED BOOKS):',
          ...unpaidReturnedLoans.map((loan, idx) => {
            const book = db.books.find((b) => b.id === loan.bookId);
            return `${idx + 1}. ${book?.title ?? 'Book'} — Returned ${formatDate(loan.actualReturnDate)} | Unpaid Fine: ${formatCurrency(loan.fineAmount, sym)}`;
          }),
        ].join('\n')
      : '';

  const body = [
    `Dear ${member.fullName},`,
    '',
    openingLine,
    '',
    'MEMBER ACCOUNT DETAILS:',
    `- Name: ${member.fullName}`,
    `- Member ID: ${member.memberCode}`,
    `- Department: ${member.department}`,
    `- Registered Email: ${member.email}`,
    `- Phone: ${member.phone}`,
    `- Active Borrowed: ${activeLoans.length} / ${db.settings.maxBooksPerMember} book(s)`,
    `- Total Outstanding Dues: ${formatCurrency(totalOutstandingDues, sym)}`,
    '',
    'CURRENTLY BORROWED BOOK DETAILS:',
    borrowedSection,
    unpaidSection,
    '',
    'LIBRARY POLICIES & ASSISTANCE:',
    `- Standard Loan Period: ${db.settings.borrowingDurationDays} days | Late Fine Rate: ${formatCurrency(db.settings.fineRatePerDay, sym)}/day`,
    `- Payment Options: bKash, Nagad, Rocket, Bank Card, or Library Desk (Cash)`,
    `- For questions or renewal requests, reply directly to ${adminEmail} or visit the circulation desk.`,
    '',
    'Best regards,',
    adminName,
    adminDesignation,
    libName,
    `Email: ${adminEmail} | Desk: ${db.settings.contactEmail}`,
    `Phone: ${db.settings.contactPhone}`,
    `Address: ${db.settings.address}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  return {
    template,
    fromName: adminName,
    fromEmail: adminEmail,
    toName: member.fullName,
    toEmail: member.email,
    subject,
    body,
    activeBorrowedCount: activeLoans.length,
    overdueCount: overdueLoans.length,
    totalOutstandingDues,
    notificationTitle,
    notificationSummary,
  };
}

export function buildMailtoHref(
  toEmail: string,
  subject: string,
  body: string
): string {
  const safeTo = encodeURIComponent(toEmail.trim());
  const safeSubject = encodeURIComponent(subject);
  const safeBody = encodeURIComponent(body);
  return `mailto:${safeTo}?subject=${safeSubject}&body=${safeBody}`;
}
