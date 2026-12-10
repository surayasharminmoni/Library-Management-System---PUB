import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkCheck,
  CheckCircle2,
  CornerDownLeft,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { BookReservation, Loan } from '../types/library';
import {
  addDaysISO,
  computeLoanFine,
  computeLoanOverdueDays,
  diffDays,
  formatCurrency,
  formatDate,
  isLoanOverdue,
  MAX_LOAN_RENEWALS,
  todayISO,
} from '../utils/libraryHelpers';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Pagination } from '../components/Pagination';
import { EmptyState } from '../components/EmptyState';

export function IssueReturnPage() {
  const {
    db,
    issueBook,
    returnBook,
    renewBook,
    fulfillReservation,
    cancelReservation,
  } = useLibrary();
  const today = todayISO();

  // Issue form state
  const activeMembers = db.members.filter((m) => m.status === 'Active');
  const availableBooks = db.books.filter((b) => b.availableCopies > 0);

  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedBookId, setSelectedBookId] = useState('');

  useEffect(() => {
    if (selectedMemberId && !activeMembers.some((m) => m.id === selectedMemberId)) {
      setSelectedMemberId('');
      setSelectedBookId('');
    }
  }, [activeMembers, selectedMemberId]);

  useEffect(() => {
    if (selectedBookId && !availableBooks.some((b) => b.id === selectedBookId)) {
      setSelectedBookId('');
    }
  }, [availableBooks, selectedBookId]);
  const [issueDate, setIssueDate] = useState(today);
  const [expectedReturnDate, setExpectedReturnDate] = useState(
    addDaysISO(today, db.settings.borrowingDurationDays)
  );
  const [issueError, setIssueError] = useState('');

  // History / Return state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'issued' | 'overdue' | 'returned'
  >('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [returningLoan, setReturningLoan] = useState<Loan | null>(null);
  const [actualReturnDate, setActualReturnDate] = useState(today);
  const [returnError, setReturnError] = useState('');
  const [cancellingHold, setCancellingHold] = useState<BookReservation | null>(null);
  const [fulfillingHold, setFulfillingHold] = useState<BookReservation | null>(null);
  const [renewingLoan, setRenewingLoan] = useState<Loan | null>(null);
  const [pendingIssue, setPendingIssue] = useState<{
    bookId: string;
    memberId: string;
    issueDate: string;
    expectedReturnDate: string;
  } | null>(null);

  const activeHolds = useMemo(
    () => (db.reservations ?? []).filter((r) => r.status === 'Active'),
    [db.reservations]
  );

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIssueError('');
    if (!selectedMemberId || !selectedBookId) {
      setIssueError('Please select both an active member and an available book.');
      return;
    }
    setPendingIssue({
      bookId: selectedBookId,
      memberId: selectedMemberId,
      issueDate,
      expectedReturnDate,
    });
  };

  const executeConfirmedIssue = () => {
    if (!pendingIssue) return;
    const res = issueBook(pendingIssue);
    if (!res.ok) {
      setIssueError(res.message);
      return;
    }
    const updatedBook = db.books.find((b) => b.id === pendingIssue.bookId);
    if (updatedBook && updatedBook.availableCopies <= 1) {
      setSelectedBookId('');
    }
  };

  const openReturnModal = (loan: Loan) => {
    setReturningLoan(loan);
    setActualReturnDate(today);
    setReturnError('');
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returningLoan) return;
    setReturnError('');
    const res = returnBook({
      loanId: returningLoan.id,
      actualReturnDate,
    });
    if (!res.ok) {
      setReturnError(res.message);
      return;
    }
    setReturningLoan(null);
  };

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.loans.filter((loan) => {
      const book = db.books.find((b) => b.id === loan.bookId);
      const member = db.members.find((m) => m.id === loan.memberId);
      const overdue = isLoanOverdue(loan, today);

      const matchesQ =
        !q ||
        (book?.title.toLowerCase().includes(q) ?? false) ||
        (book?.isbn.toLowerCase().includes(q) ?? false) ||
        (member?.fullName.toLowerCase().includes(q) ?? false) ||
        (member?.memberCode.toLowerCase().includes(q) ?? false);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'issued' && loan.status === 'Issued') ||
        (statusFilter === 'overdue' && overdue) ||
        (statusFilter === 'returned' && loan.status === 'Returned');

      return matchesQ && matchesStatus;
    });
  }, [db.books, db.loans, db.members, search, statusFilter, today]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredLoans.length / pageSize)));
  const pagedLoans = filteredLoans.slice((safePage - 1) * pageSize, safePage * pageSize);

  const previewOverdueDays = returningLoan
    ? Math.max(0, diffDays(returningLoan.expectedReturnDate, actualReturnDate))
    : 0;
  const previewFine = Number(
    (previewOverdueDays * db.settings.fineRatePerDay).toFixed(2)
  );

  return (
    <div className="space-y-6">
      {/* Issue Book Panel */}
      <div className="rounded-[12px] border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Issue Book to Member
            </h2>
            <p className="text-xs text-slate-500">
              Select Member first to unlock Book &amp; Dates · Default loan duration is {db.settings.borrowingDurationDays} days ·
              Max {db.settings.maxBooksPerMember} active books per member
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-700 tabular-nums">
            {availableBooks.length} title(s) available
          </span>
        </div>

        <form
          onSubmit={handleIssueSubmit}
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5 lg:items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-800">
              1. Select Member
            </label>
            <select
              value={selectedMemberId}
              onChange={(e) => {
                setSelectedMemberId(e.target.value);
                if (!e.target.value) setSelectedBookId('');
              }}
              required
              className="mt-1 w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {activeMembers.length === 0 ? 'No active members' : 'Select Member'}
              </option>
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.memberCode})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              className={`block text-xs font-semibold ${
                selectedMemberId ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              2. Select Available Book
            </label>
            <select
              value={selectedBookId}
              disabled={!selectedMemberId}
              onChange={(e) => setSelectedBookId(e.target.value)}
              required
              className="mt-1 w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {!selectedMemberId
                  ? 'Select Member first'
                  : availableBooks.length === 0
                  ? 'No available books'
                  : 'Select Available Book'}
              </option>
              {availableBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} — {b.availableCopies} avail. ({b.shelfNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              className={`block text-xs font-semibold ${
                selectedBookId ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              3. Issue Date
            </label>
            <input
              type="date"
              required
              disabled={!selectedBookId}
              value={issueDate}
              onChange={(e) => {
                const nextIssue = e.target.value;
                setIssueDate(nextIssue);
                if (nextIssue) {
                  setExpectedReturnDate(
                    addDaysISO(nextIssue, db.settings.borrowingDurationDays)
                  );
                }
              }}
              className="mt-1 w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <label
              className={`block text-xs font-semibold ${
                selectedBookId && issueDate ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              4. Expected Return
            </label>
            <input
              type="date"
              required
              disabled={!selectedBookId || !issueDate}
              value={expectedReturnDate}
              onChange={(e) => setExpectedReturnDate(e.target.value)}
              className="mt-1 w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {issueError && (
                <p className="text-xs font-medium text-rose-600">
                  {issueError}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={
                !selectedMemberId ||
                !selectedBookId ||
                !issueDate ||
                !expectedReturnDate ||
                activeMembers.length === 0 ||
                availableBooks.length === 0
              }
              className="inline-flex items-center justify-center gap-2 rounded-[9px] bg-[#1D4ED8] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Confirm Issue</span>
            </button>
          </div>
        </form>
      </div>

      {/* Active Reservation / Hold Queue */}
      {activeHolds.length > 0 && (
        <div className="overflow-hidden rounded-[12px] border border-amber-200/80 bg-white">
          <div className="flex flex-col gap-1 border-b border-amber-100 bg-gradient-to-r from-amber-50/70 via-white to-orange-50/40 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-amber-100 text-amber-700">
                <BookmarkCheck className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Active Book Holds Queue ({activeHolds.length})
                </h3>
                <p className="text-xs text-[#1E293B]/60">
                  Fulfill queued holds as soon as a copy becomes available on the shelf
                </p>
              </div>
            </div>
          </div>
          <div className="divide-y divide-[#1E293B]/10">
            {activeHolds.map((hold) => {
              const book = db.books.find((b) => b.id === hold.bookId);
              const member = db.members.find((m) => m.id === hold.memberId);
              const canFulfill = (book?.availableCopies ?? 0) > 0;
              return (
                <div
                  key={hold.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#1E293B]">
                      {book?.title ?? 'Removed Book'}
                    </p>
                    <p className="mt-0.5 text-xs text-[#1E293B]/60 tabular-nums">
                      Requested by {member?.fullName ?? 'Member'} ({member?.memberCode}) ·{' '}
                      {formatDate(hold.requestedAt)} ·{' '}
                      <span
                        className={`font-semibold ${
                          canFulfill ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {canFulfill
                          ? `${book?.availableCopies} copy ready`
                          : 'Waiting for return'}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={!canFulfill}
                      onClick={() => setFulfillingHold(hold)}
                      title={
                        canFulfill
                          ? 'Fulfill hold and issue book'
                          : 'Waiting for a copy to be returned before issuing'
                      }
                      className="inline-flex items-center gap-1.5 rounded-[8px] bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>Issue Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancellingHold(hold)}
                      className="inline-flex items-center gap-1 rounded-[8px] border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Circulation & Return Table */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-[12px] border border-slate-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search loans by book, ISBN, or member..."
              className="w-full rounded-[9px] border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-[9px] border border-slate-200 bg-[#F4F7FA] p-1">
            {(['all', 'issued', 'overdue', 'returned'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setStatusFilter(tab);
                  setPage(1);
                }}
                className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                  statusFilter === tab
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredLoans.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No circulation records found"
            description="Issue a book above or clear your active search filters."
          />
        ) : (
          <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                    <th className="px-5 py-3.5">Book</th>
                    <th className="px-4 py-3.5">Member</th>
                    <th className="px-4 py-3.5">Issued</th>
                    <th className="px-4 py-3.5">Due Date</th>
                    <th className="px-4 py-3.5">Returned</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Fine</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {pagedLoans.map((loan) => {
                    const book = db.books.find((b) => b.id === loan.bookId);
                    const member = db.members.find(
                      (m) => m.id === loan.memberId
                    );
                    const overdue = isLoanOverdue(loan, today);
                    const overdueDays = computeLoanOverdueDays(loan, today);
                    const fine = computeLoanFine(
                      loan,
                      db.settings.fineRatePerDay,
                      today
                    );

                    return (
                      <tr key={loan.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-[#1E293B]">
                            {book?.title ?? 'Removed Book'}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#1E293B]/55">
                            {book?.isbn ?? '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-[#1E293B]">
                            {member?.fullName ?? 'Removed Member'}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#1E293B]/55">
                            {member?.memberCode ?? '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75 whitespace-nowrap">
                          {formatDate(loan.issueDate)}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75 whitespace-nowrap">
                          <span>{formatDate(loan.expectedReturnDate)}</span>
                          {(loan.renewedCount ?? 0) > 0 && (
                            <span className="block text-[11px] text-sky-700">
                              Renewed {loan.renewedCount}/{MAX_LOAN_RENEWALS}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/75 whitespace-nowrap">
                          {formatDate(loan.actualReturnDate)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {loan.status === 'Returned' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Returned
                            </span>
                          ) : overdue ? (
                            <span className="text-xs font-semibold text-rose-600">
                              Overdue ({overdueDays}d)
                            </span>
                          ) : (
                            <span className="text-xs font-semibold text-[#1D4ED8]">
                              Issued
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {fine > 0 ? (
                            <span
                              className={
                                loan.finePaid
                                  ? 'font-medium text-emerald-600'
                                  : 'font-semibold text-rose-600'
                              }
                            >
                              {formatCurrency(fine, db.settings.currencySymbol)}
                              {loan.status === 'Returned'
                                ? loan.finePaid
                                  ? ' (Paid)'
                                  : ' (Due)'
                                : ' (Est.)'}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {loan.status === 'Issued' ? (
                            <div className="inline-flex items-center gap-1.5">
                              {!overdue &&
                                (loan.renewedCount ?? 0) < MAX_LOAN_RENEWALS && (
                                  <button
                                    type="button"
                                    onClick={() => setRenewingLoan(loan)}
                                    className="inline-flex items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50/75 px-2.5 py-1.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    <span>Renew</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => openReturnModal(loan)}
                                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                              >
                                <CornerDownLeft className="h-3.5 w-3.5" />
                                <span>Return</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#1E293B]/45">
                              Completed
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={safePage}
              totalItems={filteredLoans.length}
              pageSize={pageSize}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Return Book Modal */}
      <Modal
        open={Boolean(returningLoan)}
        onClose={() => setReturningLoan(null)}
        title="Process Book Return"
      >
        {returningLoan && (() => {
          const book = db.books.find((b) => b.id === returningLoan.bookId);
          const member = db.members.find(
            (m) => m.id === returningLoan.memberId
          );
          return (
            <form onSubmit={handleReturnSubmit} className="space-y-4">
              <div className="rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-4 text-xs space-y-1.5">
                <p className="text-sm font-semibold text-[#1E293B]">
                  {book?.title}
                </p>
                <p className="text-[#1E293B]/70">
                  Borrower: {member?.fullName} ({member?.memberCode})
                </p>
                <p className="text-[#1E293B]/70 tabular-nums">
                  Issued: {formatDate(returningLoan.issueDate)} · Expected
                  Return: {formatDate(returningLoan.expectedReturnDate)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Actual Return Date
                </label>
                <input
                  type="date"
                  required
                  value={actualReturnDate}
                  onChange={(e) => setActualReturnDate(e.target.value)}
                  className="mt-1 w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex items-center justify-between rounded-[10px] border border-slate-200 px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">Overdue Summary</p>
                  <p className="text-slate-600 tabular-nums">
                    {previewOverdueDays} day(s) late @{' '}
                    {formatCurrency(
                      db.settings.fineRatePerDay,
                      db.settings.currencySymbol
                    )}
                    /day
                  </p>
                </div>
                <p className={`font-mono text-base font-bold tabular-nums ${previewFine > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {formatCurrency(previewFine, db.settings.currencySymbol)}
                </p>
              </div>

              {returnError && (
                <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {returnError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setReturningLoan(null)}
                  className="rounded-[9px] border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  Confirm Return
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingIssue)}
        onClose={() => setPendingIssue(null)}
        onConfirm={executeConfirmedIssue}
        title="Confirm Book Issue"
        message={
          pendingIssue
            ? (() => {
                const bk = db.books.find((b) => b.id === pendingIssue.bookId);
                const mem = db.members.find((m) => m.id === pendingIssue.memberId);
                return `Issue "${bk?.title ?? 'Book'}" to ${mem?.fullName ?? 'Member'} (${mem?.memberCode ?? ''}) from ${formatDate(
                  pendingIssue.issueDate
                )} until ${formatDate(pendingIssue.expectedReturnDate)}? Overdue fine rate is ${formatCurrency(
                  db.settings.fineRatePerDay,
                  db.settings.currencySymbol
                )}/day.`;
              })()
            : ''
        }
        confirmLabel="Confirm Issue"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(fulfillingHold)}
        onClose={() => setFulfillingHold(null)}
        onConfirm={() => {
          if (fulfillingHold) fulfillReservation(fulfillingHold.id);
        }}
        title="Confirm Hold Fulfillment"
        message={
          fulfillingHold
            ? (() => {
                const bk = db.books.find((b) => b.id === fulfillingHold.bookId);
                const mem = db.members.find((m) => m.id === fulfillingHold.memberId);
                return `Fulfill the reservation hold and issue "${bk?.title ?? 'Book'}" to ${mem?.fullName ?? 'Member'} (${mem?.memberCode ?? ''})? Return deadline will be ${formatDate(
                  addDaysISO(today, db.settings.borrowingDurationDays)
                )}.`;
              })()
            : ''
        }
        confirmLabel="Issue Copy"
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
                const mem = db.members.find((m) => m.id === renewingLoan.memberId);
                const nextDue = addDaysISO(
                  renewingLoan.expectedReturnDate,
                  db.settings.borrowingDurationDays
                );
                return `Extend loan of "${bk?.title ?? 'Book'}" for ${mem?.fullName ?? 'Member'} by ${db.settings.borrowingDurationDays} days (new due date: ${formatDate(
                  nextDue
                )})?`;
              })()
            : ''
        }
        confirmLabel="Confirm Renewal"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(cancellingHold)}
        onClose={() => setCancellingHold(null)}
        onConfirm={() => {
          if (cancellingHold) cancelReservation(cancellingHold.id);
        }}
        title="Cancel Book Hold"
        message="Are you sure you want to cancel this member's active book hold? They will lose their spot in the reservation queue."
        confirmLabel="Cancel Hold"
        variant="warning"
      />
    </div>
  );
}
