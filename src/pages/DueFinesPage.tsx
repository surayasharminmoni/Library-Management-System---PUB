import { useMemo, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  CornerDownLeft,
  CreditCard,
  Mail,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Loan } from '../types/library';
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
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FollowUpMailModal } from '../components/FollowUpMailModal';

export function DueFinesPage() {
  const { db, returnBook, renewBook, payFine, showToast } = useLibrary();
  const today = todayISO();

  const [confirmReturnLoan, setConfirmReturnLoan] = useState<Loan | null>(null);
  const [confirmRenewLoan, setConfirmRenewLoan] = useState<Loan | null>(null);
  const [confirmPayLoan, setConfirmPayLoan] = useState<Loan | null>(null);
  const [followUpTarget, setFollowUpTarget] = useState<{
    memberId: string;
    loanId?: string;
  } | null>(null);

  const handleQuickReturn = (loanId: string) => {
    const res = returnBook({ loanId, actualReturnDate: today });
    if (!res.ok) {
      showToast('error', res.message);
    }
  };

  const [activeTab, setActiveTab] = useState<'pending' | 'member-dues'>('pending');
  const [search, setSearch] = useState('');

  const pendingReturns = db.loans
    .filter((l) => l.status === 'Issued')
    .sort((a, b) => a.expectedReturnDate.localeCompare(b.expectedReturnDate));

  const overdueReturns = pendingReturns.filter((l) => isLoanOverdue(l, today));

  const unpaidFinalizedLoans = db.loans.filter(
    (l) => l.status === 'Returned' && !l.finePaid && l.fineAmount > 0
  );

  const totalUnpaidFinal = unpaidFinalizedLoans.reduce(
    (s, l) => s + l.fineAmount,
    0
  );
  const totalAccruingEstimate = overdueReturns.reduce(
    (s, l) => s + computeLoanFine(l, db.settings.fineRatePerDay, today),
    0
  );

  // Group member-wise outstanding dues
  const memberDuesList = db.members
    .map((member) => {
      const unpaidReturned = unpaidFinalizedLoans.filter(
        (l) => l.memberId === member.id
      );
      const activeOverdue = overdueReturns.filter(
        (l) => l.memberId === member.id
      );
      const finalizedDue = unpaidReturned.reduce(
        (s, l) => s + l.fineAmount,
        0
      );
      const accruingDue = activeOverdue.reduce(
        (s, l) => s + computeLoanFine(l, db.settings.fineRatePerDay, today),
        0
      );
      return {
        member,
        unpaidReturned,
        activeOverdue,
        finalizedDue,
        accruingDue,
        totalDue: finalizedDue + accruingDue,
      };
    })
    .filter((item) => item.totalDue > 0);

  const filteredPendingReturns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pendingReturns;
    return pendingReturns.filter((loan) => {
      const book = db.books.find((b) => b.id === loan.bookId);
      const member = db.members.find((m) => m.id === loan.memberId);
      return (
        (book?.title.toLowerCase().includes(q) ?? false) ||
        (member?.fullName.toLowerCase().includes(q) ?? false) ||
        (member?.memberCode.toLowerCase().includes(q) ?? false)
      );
    });
  }, [db.books, db.members, pendingReturns, search]);

  const filteredMemberDues = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return memberDuesList;
    return memberDuesList.filter((entry) => {
      const matchesMember =
        entry.member.fullName.toLowerCase().includes(q) ||
        entry.member.memberCode.toLowerCase().includes(q) ||
        entry.member.department.toLowerCase().includes(q);
      const matchesBook = [...entry.unpaidReturned, ...entry.activeOverdue].some((loan) => {
        const book = db.books.find((b) => b.id === loan.bookId);
        return book?.title.toLowerCase().includes(q) ?? false;
      });
      return matchesMember || matchesBook;
    });
  }, [db.books, memberDuesList, search]);

  return (
    <div className="space-y-5">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">Pending Returns</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#4F46E5]">
            {pendingReturns.length}
          </p>
        </div>
        <div className="rounded-[12px] border border-rose-100 bg-gradient-to-br from-white to-rose-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">Overdue Books</p>
          <p className={`mt-2 text-2xl font-bold tabular-nums ${overdueReturns.length > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {overdueReturns.length}
          </p>
        </div>
        <div className="rounded-[12px] border border-rose-100 bg-gradient-to-br from-white to-rose-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">Unpaid Finalized Fines</p>
          <p className={`mt-2 text-2xl font-bold tabular-nums ${totalUnpaidFinal > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {formatCurrency(totalUnpaidFinal, db.settings.currencySymbol)}
          </p>
        </div>
        <div className="rounded-[12px] border border-amber-100 bg-gradient-to-br from-white to-amber-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">
            Accruing Overdue ({formatCurrency(db.settings.fineRatePerDay, db.settings.currencySymbol)}/day)
          </p>
          <p className={`mt-2 text-2xl font-bold tabular-nums ${totalAccruingEstimate > 0 ? 'text-amber-600' : 'text-[#1E293B]'}`}>
            {formatCurrency(totalAccruingEstimate, db.settings.currencySymbol)}
          </p>
        </div>
      </div>

      {/* Tab Switcher & Search */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1 w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`rounded-[8px] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'pending'
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              Pending & Overdue Returns ({pendingReturns.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('member-dues')}
              className={`rounded-[8px] px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'member-dues'
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              Member-wise Dues ({memberDuesList.length})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#1E293B]/45" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member, ID, or book..."
              className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>
        </div>

        <p className="text-xs text-[#1E293B]/60">
          Borrowing rule: {db.settings.borrowingDurationDays} days · Daily fine:{' '}
          <span className="font-mono font-medium text-[#1E293B]">
            {formatCurrency(db.settings.fineRatePerDay, db.settings.currencySymbol)}
          </span>
        </p>
      </div>

      {activeTab === 'pending' ? (
        filteredPendingReturns.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={search ? 'No matching pending returns' : 'All books returned'}
            description={
              search
                ? 'Try clearing your search filter to view all active loans.'
                : 'There are currently no pending returns or overdue books.'
            }
          />
        ) : (
          <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                    <th className="px-5 py-3.5">Book</th>
                    <th className="px-4 py-3.5">Member</th>
                    <th className="px-4 py-3.5">Due Date</th>
                    <th className="px-4 py-3.5 text-right">Overdue Days</th>
                    <th className="px-4 py-3.5 text-right">Accrued Fine</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {filteredPendingReturns.map((loan) => {
                    const book = db.books.find((b) => b.id === loan.bookId);
                    const member = db.members.find(
                      (m) => m.id === loan.memberId
                    );
                    const overdueDays = computeLoanOverdueDays(loan, today);
                    const fine = computeLoanFine(
                      loan,
                      db.settings.fineRatePerDay,
                      today
                    );

                    return (
                      <tr key={loan.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="px-5 py-3.5 font-medium text-[#1E293B]">
                          {book?.title ?? 'Removed Book'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                          {member?.fullName ?? 'Member'} ({member?.memberCode})
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75 whitespace-nowrap">
                          {formatDate(loan.expectedReturnDate)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {overdueDays > 0 ? (
                            <span className="font-semibold text-rose-600">
                              {overdueDays} day(s)
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-600">On schedule</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {fine > 0 ? (
                            <span className="font-semibold text-rose-600">
                              {formatCurrency(fine, db.settings.currencySymbol)}
                            </span>
                          ) : (
                            <span className="text-[#1E293B]/45">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {member && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFollowUpTarget({
                                    memberId: member.id,
                                    loanId: loan.id,
                                  })
                                }
                                title={`Send auto-generated follow-up email to ${member.email}`}
                                className="inline-flex items-center gap-1 rounded-[8px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-[#4F46E5]"
                              >
                                <Mail className="h-3 w-3" />
                                <span>Follow-up</span>
                              </button>
                            )}
                            {overdueDays === 0 &&
                              (loan.renewedCount ?? 0) < MAX_LOAN_RENEWALS && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRenewLoan(loan)}
                                  className="inline-flex items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-100"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>Renew</span>
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => setConfirmReturnLoan(loan)}
                              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4F46E5]/90"
                            >
                              <CornerDownLeft className="h-3.5 w-3.5" />
                              <span>Check In Today</span>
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
        )
      ) : filteredMemberDues.length === 0 ? (
        <EmptyState
          icon={Clock}
          title={search ? 'No matching member dues' : 'No outstanding member dues'}
          description={
            search
              ? 'Try adjusting your search query.'
              : 'All overdue fines and balances have been settled.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredMemberDues.map((entry) => (
            <div
              key={entry.member.id}
              className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5"
            >
              <div className="flex flex-col gap-2 border-b border-[#1E293B]/10 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#1E293B]">
                    {entry.member.fullName}{' '}
                    <span className="font-mono text-xs font-normal text-[#1E293B]/60">
                      ({entry.member.memberCode})
                    </span>
                  </h3>
                  <p className="text-xs text-[#1E293B]/60">
                    {entry.member.department} · {entry.member.email}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setFollowUpTarget({ memberId: entry.member.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#1E293B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-[#4F46E5] whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Follow-up Mail</span>
                  </button>
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] text-[#1E293B]/55">
                      Total Outstanding
                    </p>
                    <p className="font-mono text-lg font-bold tabular-nums text-rose-600">
                      {formatCurrency(entry.totalDue, db.settings.currencySymbol)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 divide-y divide-[#1E293B]/10">
                {entry.unpaidReturned.map((loan) => {
                  const book = db.books.find((b) => b.id === loan.bookId);
                  return (
                    <div
                      key={loan.id}
                      className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="text-xs">
                        <p className="font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'} (Returned{' '}
                          {formatDate(loan.actualReturnDate)})
                        </p>
                        <p className="text-[#1E293B]/60">
                          Finalized unpaid fine ·{' '}
                          {formatCurrency(
                            loan.fineAmount,
                            db.settings.currencySymbol
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmPayLoan(loan)}
                        className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4F46E5]/90 w-fit whitespace-nowrap"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>Mark Paid</span>
                      </button>
                    </div>
                  );
                })}

                {entry.activeOverdue.map((loan) => {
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
                      className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="text-xs">
                        <p className="font-medium text-[#1E293B]">
                          {book?.title ?? 'Book'} (Still Checked Out)
                        </p>
                        <p className="text-[#1E293B]/60 tabular-nums">
                          {days} day(s) overdue · Accruing estimate{' '}
                          {formatCurrency(est, db.settings.currencySymbol)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmReturnLoan(loan)}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#1E293B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5 w-fit whitespace-nowrap"
                      >
                        <CornerDownLeft className="h-3.5 w-3.5" />
                        <span>Return to Finalize Fine</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmReturnLoan)}
        onClose={() => setConfirmReturnLoan(null)}
        onConfirm={() => {
          if (confirmReturnLoan) handleQuickReturn(confirmReturnLoan.id);
        }}
        title="Confirm Book Check-In"
        message={
          confirmReturnLoan
            ? (() => {
                const bk = db.books.find((b) => b.id === confirmReturnLoan.bookId);
                const mem = db.members.find((m) => m.id === confirmReturnLoan.memberId);
                const days = computeLoanOverdueDays(confirmReturnLoan, today);
                const fine = computeLoanFine(
                  confirmReturnLoan,
                  db.settings.fineRatePerDay,
                  today
                );
                return days > 0
                  ? `Check in "${bk?.title ?? 'Book'}" from ${mem?.fullName ?? 'Member'} today (${formatDate(
                      today
                    )})? This loan is ${days} day(s) overdue and will finalize an unpaid fine of ${formatCurrency(
                      fine,
                      db.settings.currencySymbol
                    )}.`
                  : `Check in "${bk?.title ?? 'Book'}" from ${mem?.fullName ?? 'Member'} today (${formatDate(
                      today
                    )})? The book is on schedule with no overdue fine.`;
              })()
            : ''
        }
        confirmLabel="Confirm Check-In"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(confirmRenewLoan)}
        onClose={() => setConfirmRenewLoan(null)}
        onConfirm={() => {
          if (confirmRenewLoan) renewBook(confirmRenewLoan.id);
        }}
        title="Confirm Loan Renewal"
        message={
          confirmRenewLoan
            ? (() => {
                const bk = db.books.find((b) => b.id === confirmRenewLoan.bookId);
                const mem = db.members.find((m) => m.id === confirmRenewLoan.memberId);
                const nextDue = addDaysISO(
                  confirmRenewLoan.expectedReturnDate,
                  db.settings.borrowingDurationDays
                );
                return `Extend return deadline for "${bk?.title ?? 'Book'}" (${mem?.fullName ?? 'Member'}) by ${db.settings.borrowingDurationDays} days to ${formatDate(
                  nextDue
                )}?`;
              })()
            : ''
        }
        confirmLabel="Confirm Renewal"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(confirmPayLoan)}
        onClose={() => setConfirmPayLoan(null)}
        onConfirm={() => {
          if (confirmPayLoan) payFine(confirmPayLoan.id, 'Library Desk (Cash)');
        }}
        title="Confirm Fine Settlement"
        message={
          confirmPayLoan
            ? (() => {
                const bk = db.books.find((b) => b.id === confirmPayLoan.bookId);
                const mem = db.members.find((m) => m.id === confirmPayLoan.memberId);
                return `Mark the finalized overdue fine of ${formatCurrency(
                  confirmPayLoan.fineAmount,
                  db.settings.currencySymbol
                )} for "${bk?.title ?? 'Book'}" (${mem?.fullName ?? 'Member'}) as Paid via Library Desk (Cash)?`;
              })()
            : ''
        }
        confirmLabel="Mark as Paid"
        variant="warning"
      />

      <FollowUpMailModal
        open={Boolean(followUpTarget)}
        onClose={() => setFollowUpTarget(null)}
        initialMemberId={followUpTarget?.memberId}
        focusLoanId={followUpTarget?.loanId}
      />
    </div>
  );
}
