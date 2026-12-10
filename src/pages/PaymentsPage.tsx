import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileDown,
  FileText,
  Info,
  Printer,
  Search,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Payment } from '../types/library';
import {
  downloadCSV,
  formatCurrency,
  formatDate,
  todayISO,
} from '../utils/libraryHelpers';
import {
  exportReportToDOCX,
  exportReportToPDF,
  PrintableReportDocument,
  printReportDocument,
} from '../utils/documentExporter';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { EmptyState } from '../components/EmptyState';

export function PaymentsPage() {
  const { db, payFine, showToast } = useLibrary();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'Paid'>(
    'all'
  );
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [payingRecord, setPayingRecord] = useState<Payment | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('bKash (Personal / Merchant)');
  const [exportingDocx, setExportingDocx] = useState(false);

  const pendingPayments = db.payments.filter((p) => p.status === 'Pending');
  const paidPayments = db.payments.filter((p) => p.status === 'Paid');

  const totalCollected = paidPayments.reduce((s, p) => s + p.amount, 0);
  const totalPending = pendingPayments.reduce((s, p) => s + p.amount, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.payments.filter((p) => {
      const member = db.members.find((m) => m.id === p.memberId);
      const book = db.books.find((b) => b.id === p.bookId);
      const matchesQ =
        !q ||
        p.referenceCode.toLowerCase().includes(q) ||
        (member?.fullName.toLowerCase().includes(q) ?? false) ||
        (member?.memberCode.toLowerCase().includes(q) ?? false) ||
        (book?.title.toLowerCase().includes(q) ?? false);
      const matchesStatus =
        statusFilter === 'all' || p.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [db.books, db.members, db.payments, search, statusFilter]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleConfirmDemoPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRecord) return;
    payFine(payingRecord.loanId, paymentMethod);
    setPayingRecord(null);
  };

  const handleExportPayments = () => {
    if (filtered.length === 0) {
      showToast('info', 'No payment records to export.');
      return;
    }
    const headers = [
      'Reference',
      'Member',
      'Member ID',
      'Book',
      'Amount',
      'Status',
      'Method',
      'Paid Date',
    ];
    const rows = filtered.map((p) => {
      const member = db.members.find((m) => m.id === p.memberId);
      const book = db.books.find((b) => b.id === p.bookId);
      return [
        p.referenceCode,
        member?.fullName ?? 'Member',
        member?.memberCode ?? '',
        book?.title ?? 'Book',
        p.amount.toFixed(2),
        p.status,
        p.method,
        p.paidAt ?? '—',
      ];
    });
    downloadCSV('pub-central-library-fine-payments.csv', headers, rows);
    showToast('success', 'Payment records exported to CSV.');
  };

  const buildPaymentsDocument = (): PrintableReportDocument => {
    const sym = db.settings.currencySymbol || '৳';
    const today = todayISO();
    return {
      filenameBase: `pub-fine-payments-ledger-${today}`,
      libraryName: db.settings.libraryName,
      libraryCode: db.settings.libraryCode,
      address: db.settings.address,
      contactPhone: db.settings.contactPhone,
      contactEmail: db.settings.contactEmail,
      reportTitle: 'Library Fine & Payment Settlement Ledger',
      subtitle:
        statusFilter === 'all'
          ? `All Fine Records as of ${formatDate(today)}`
          : `Filtered Status: ${statusFilter} as of ${formatDate(today)}`,
      generatedDate: formatDate(today),
      kpis: [
        { label: 'Total Records', value: String(filtered.length) },
        { label: 'Total Collected', value: formatCurrency(totalCollected, sym) },
        { label: 'Pending Dues', value: formatCurrency(totalPending, sym) },
        { label: 'Fine Rate', value: `${formatCurrency(db.settings.fineRatePerDay, sym)}/day` },
      ],
      headers: ['Reference', 'Member', 'Book', 'Amount', 'Method', 'Date Settled', 'Status'],
      rows: filtered.map((p) => {
        const member = db.members.find((m) => m.id === p.memberId);
        const book = db.books.find((b) => b.id === p.bookId);
        return [
          p.referenceCode,
          `${member?.fullName ?? 'Member'}${member?.memberCode ? ` (${member.memberCode})` : ''}`,
          book?.title ?? 'Book',
          formatCurrency(p.amount, sym),
          p.method,
          formatDate(p.paidAt),
          p.status,
        ];
      }),
      emptyMessage: 'No payment records match the current filter.',
    };
  };

  const handlePrintLedger = () => {
    printReportDocument(buildPaymentsDocument());
    showToast('success', 'Formatted A4 payment ledger opened for printing.');
  };

  const handleExportPaymentsPDF = () => {
    const docData = buildPaymentsDocument();
    exportReportToPDF(docData);
    showToast('success', `Downloaded ${docData.filenameBase}.pdf`);
  };

  const handleExportPaymentsDOCX = async () => {
    if (exportingDocx) return;
    setExportingDocx(true);
    try {
      const docData = buildPaymentsDocument();
      await exportReportToDOCX(docData);
      showToast('success', `Downloaded ${docData.filenameBase}.docx`);
    } catch {
      showToast('error', 'Failed to generate DOCX ledger.');
    } finally {
      setExportingDocx(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Demo Notice */}
      <div className="flex items-start gap-3.5 rounded-[12px] border border-sky-200 bg-sky-50/50 p-4 shadow-xs">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-sky-100 text-sky-600">
          <Info className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-sky-900">
            Simulated Payment Flow
          </p>
          <p className="mt-0.5 text-justify text-xs leading-relaxed text-[#1E293B]/75">
            Fine settlement records are saved in real time to the Firebase
            Firestore database. No real payment gateway is connected and no real
            money is transferred.
          </p>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[12px] border border-rose-100 bg-gradient-to-br from-white to-rose-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">Pending Fine Invoices</p>
          <p className={`mt-2 text-2xl font-bold tabular-nums ${totalPending > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {formatCurrency(totalPending, db.settings.currencySymbol)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#1E293B]/55 tabular-nums">
            {pendingPayments.length} unpaid record(s)
          </p>
        </div>
        <div className="rounded-[12px] border border-emerald-100 bg-gradient-to-br from-white to-emerald-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">Total Collected (Demo)</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600">
            {formatCurrency(totalCollected, db.settings.currencySymbol)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#1E293B]/55 tabular-nums">
            {paidPayments.length} settled transaction(s)
          </p>
        </div>
        <div className="flex flex-col justify-between rounded-[12px] border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/40 p-4">
          <p className="text-xs text-[#1E293B]/65">Print & Export Ledger</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportPayments}
              className="inline-flex items-center gap-1 rounded-[8px] border border-indigo-200/80 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] hover:border-indigo-300 hover:bg-indigo-50/60 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#4F46E5]" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPaymentsPDF}
              className="inline-flex items-center gap-1 rounded-[8px] border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100/80 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              disabled={exportingDocx}
              onClick={() => void handleExportPaymentsDOCX()}
              className="inline-flex items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100/80 disabled:opacity-60 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{exportingDocx ? '...' : 'DOCX'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintLedger}
              className="inline-flex items-center gap-1 rounded-[8px] bg-[#4F46E5] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1E293B]/45" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by invoice reference, member, or book..."
            className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1">
          {(['all', 'Pending', 'Paid'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              {st === 'all' ? 'All Records' : st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No payment records found"
          description="Fine invoices appear automatically when overdue books are returned."
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                  <th className="px-5 py-3.5">Reference</th>
                  <th className="px-4 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Book</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">Method</th>
                  <th className="px-4 py-3.5">Date Settled</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/10">
                {paged.map((p) => {
                  const member = db.members.find((m) => m.id === p.memberId);
                  const book = db.books.find((b) => b.id === p.bookId);
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC]/80">
                      <td className="px-5 py-3.5 font-mono text-xs text-[#1E293B] whitespace-nowrap">
                        {p.referenceCode}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-[#1E293B]">
                          {member?.fullName ?? 'Member'}
                        </p>
                        <p className="font-mono text-[11px] text-[#1E293B]/55">
                          {member?.memberCode}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/80">
                        {book?.title ?? 'Book'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-[#1E293B]">
                        {formatCurrency(p.amount, db.settings.currencySymbol)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/70 whitespace-nowrap">
                        {p.method}
                      </td>
                      <td className="px-4 py-3.5 text-xs tabular-nums text-[#1E293B]/70 whitespace-nowrap">
                        {formatDate(p.paidAt)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {p.status === 'Paid' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Paid
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-rose-600">
                            Unpaid
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {p.status === 'Pending' ? (
                          <button
                            type="button"
                            onClick={() => setPayingRecord(p)}
                            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4F46E5]/90"
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>Pay (Demo)</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#1E293B]/45">
                            Settled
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
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Demo Payment Checkout Modal */}
      <Modal
        open={Boolean(payingRecord)}
        onClose={() => setPayingRecord(null)}
        title="Fine Payment Checkout"
        subtitle="Simulated fine payment recorded in real time to Firebase Firestore."
      >
        {payingRecord && (() => {
          const member = db.members.find((m) => m.id === payingRecord.memberId);
          const book = db.books.find((b) => b.id === payingRecord.bookId);
          return (
            <form onSubmit={handleConfirmDemoPayment} className="space-y-4">
              <div className="rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#1E293B]/60">Invoice Reference</span>
                  <span className="font-mono font-medium text-[#1E293B]">
                    {payingRecord.referenceCode}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#1E293B]/60">Member</span>
                  <span className="font-medium text-[#1E293B]">
                    {member?.fullName} ({member?.memberCode})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#1E293B]/60">Book</span>
                  <span className="font-medium text-[#1E293B]">
                    {book?.title}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#1E293B]/10 pt-2 mt-2">
                  <span className="font-semibold text-[#1E293B]">
                    Amount Due
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums text-[#4F46E5]">
                    {formatCurrency(
                      payingRecord.amount,
                      db.settings.currencySymbol
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Simulated Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                >
                  <option value="bKash (Personal / Merchant)">
                    bKash (Personal / Merchant)
                  </option>
                  <option value="Nagad">Nagad</option>
                  <option value="Rocket">Rocket</option>
                  <option value="Dutch-Bangla / Bank Card">
                    Dutch-Bangla / Bank Card
                  </option>
                  <option value="Library Desk (Cash)">
                    Library Desk (Cash)
                  </option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setPayingRecord(null)}
                  className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white hover:bg-[#4F46E5]/90"
                >
                  Confirm Demo Payment
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>
    </div>
  );
}
