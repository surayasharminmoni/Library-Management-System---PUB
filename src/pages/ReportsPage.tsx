import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  addDaysISO,
  computeLoanFine,
  computeLoanOverdueDays,
  downloadCSV,
  downloadJSON,
  formatCurrency,
  formatDate,
  isLoanOverdue,
  todayISO,
} from '../utils/libraryHelpers';
import {
  exportReportToDOCX,
  exportReportToPDF,
  PrintableReportDocument,
  printReportDocument,
} from '../utils/documentExporter';
import { EmptyState } from '../components/EmptyState';

type ReportType = 'monthly' | 'overdue' | 'due' | 'return';

export function ReportsPage() {
  const { db, showToast } = useLibrary();
  const today = todayISO();
  const [exportingDocx, setExportingDocx] = useState(false);

  const [reportType, setReportType] = useState<ReportType>('monthly');
  const [startDate, setStartDate] = useState(addDaysISO(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(today.slice(0, 4));
  const [exportCategoryId, setExportCategoryId] = useState(
    db.categories[0]?.id || ''
  );

  useEffect(() => {
    if (!db.categories.some((c) => c.id === exportCategoryId)) {
      setExportCategoryId(db.categories[0]?.id || '');
    }
  }, [db.categories, exportCategoryId]);

  const applyMonthPreset = (monthStr: string) => {
    setSelectedMonth(monthStr);
    const [y, m] = monthStr.split('-').map(Number);
    if (!y || !m) return;
    const first = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const last = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    setStartDate(first);
    setEndDate(last);
  };

  const applyYearPreset = (yearStr: string) => {
    setSelectedYear(yearStr);
    if (!/^\d{4}$/.test(yearStr)) return;
    setStartDate(`${yearStr}-01-01`);
    setEndDate(`${yearStr}-12-31`);
  };

  // Filtered datasets
  const monthlyIssued = useMemo(
    () =>
      db.loans.filter(
        (l) => l.issueDate >= startDate && l.issueDate <= endDate
      ),
    [db.loans, startDate, endDate]
  );

  const monthlyReturned = useMemo(
    () =>
      db.loans.filter(
        (l) =>
          l.status === 'Returned' &&
          l.actualReturnDate &&
          l.actualReturnDate >= startDate &&
          l.actualReturnDate <= endDate
      ),
    [db.loans, startDate, endDate]
  );

  const overdueLoans = useMemo(
    () =>
      db.loans.filter(
        (l) =>
          isLoanOverdue(l, today) &&
          l.expectedReturnDate >= startDate &&
          l.expectedReturnDate <= endDate
      ),
    [db.loans, startDate, endDate, today]
  );

  const dueLoans = useMemo(
    () =>
      db.loans.filter(
        (l) =>
          l.status === 'Issued' &&
          l.expectedReturnDate >= startDate &&
          l.expectedReturnDate <= endDate
      ),
    [db.loans, startDate, endDate]
  );

  const allOverdueActive = useMemo(
    () => db.loans.filter((l) => isLoanOverdue(l, today)),
    [db.loans, today]
  );

  const handleExportReportCSV = () => {
    let exportedCount = 0;

    if (reportType === 'monthly') {
      if (monthlyIssued.length === 0) {
        showToast('info', 'No records in the selected report to export.');
        return;
      }
      const headers = [
        'Loan ID',
        'Book',
        'Member',
        'Issue Date',
        'Expected Return',
        'Actual Return',
        'Status',
        'Fine',
      ];
      const rows = monthlyIssued.map((l) => {
        const b = db.books.find((bk) => bk.id === l.bookId);
        const m = db.members.find((mb) => mb.id === l.memberId);
        const fine = computeLoanFine(l, db.settings.fineRatePerDay, today);
        return [
          l.id,
          b?.title ?? 'Book',
          m?.fullName ?? 'Member',
          l.issueDate,
          l.expectedReturnDate,
          l.actualReturnDate ?? '—',
          l.status,
          fine.toFixed(2),
        ];
      });
      exportedCount = rows.length;
      downloadCSV(`monthly-report-${startDate}-to-${endDate}.csv`, headers, rows);
    } else if (reportType === 'overdue') {
      if (allOverdueActive.length === 0) {
        showToast('info', 'No records in the selected report to export.');
        return;
      }
      const headers = [
        'Member',
        'Member ID',
        'Book',
        'Due Date',
        'Overdue Days',
        'Fine Amount',
      ];
      const rows = allOverdueActive.map((l) => {
        const b = db.books.find((bk) => bk.id === l.bookId);
        const m = db.members.find((mb) => mb.id === l.memberId);
        return [
          m?.fullName ?? 'Member',
          m?.memberCode ?? '',
          b?.title ?? 'Book',
          l.expectedReturnDate,
          computeLoanOverdueDays(l, today),
          computeLoanFine(l, db.settings.fineRatePerDay, today).toFixed(2),
        ];
      });
      exportedCount = rows.length;
      downloadCSV(`overdue-report-${today}.csv`, headers, rows);
    } else if (reportType === 'due') {
      if (dueLoans.length === 0) {
        showToast('info', 'No records in the selected report to export.');
        return;
      }
      const headers = [
        'Book',
        'Member',
        'Member ID',
        'Issue Date',
        'Expected Return Date',
      ];
      const rows = dueLoans.map((l) => {
        const b = db.books.find((bk) => bk.id === l.bookId);
        const m = db.members.find((mb) => mb.id === l.memberId);
        return [
          b?.title ?? 'Book',
          m?.fullName ?? 'Member',
          m?.memberCode ?? '',
          l.issueDate,
          l.expectedReturnDate,
        ];
      });
      exportedCount = rows.length;
      downloadCSV(`due-report-${startDate}-to-${endDate}.csv`, headers, rows);
    } else {
      if (monthlyReturned.length === 0) {
        showToast('info', 'No records in the selected report to export.');
        return;
      }
      const headers = [
        'Book',
        'Member',
        'Member ID',
        'Return Date',
        'Fine Assessed',
        'Fine Status',
      ];
      const rows = monthlyReturned.map((l) => {
        const b = db.books.find((bk) => bk.id === l.bookId);
        const m = db.members.find((mb) => mb.id === l.memberId);
        return [
          b?.title ?? 'Book',
          m?.fullName ?? 'Member',
          m?.memberCode ?? '',
          l.actualReturnDate ?? '',
          l.fineAmount.toFixed(2),
          l.finePaid ? 'Paid' : 'Unpaid',
        ];
      });
      exportedCount = rows.length;
      downloadCSV(`return-report-${startDate}-to-${endDate}.csv`, headers, rows);
    }
    showToast('success', `Exported ${exportedCount} record(s) to CSV.`);
  };

  const buildCurrentReportDocument = (): PrintableReportDocument => {
    const sym = db.settings.currencySymbol || '৳';
    const base = {
      libraryName: db.settings.libraryName,
      libraryCode: db.settings.libraryCode,
      address: db.settings.address,
      contactPhone: db.settings.contactPhone,
      contactEmail: db.settings.contactEmail,
      generatedDate: formatDate(today),
    };

    if (reportType === 'monthly') {
      const totalFines = monthlyIssued.reduce(
        (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
        0
      );
      return {
        ...base,
        filenameBase: `pub-monthly-report-${startDate}-to-${endDate}`,
        reportTitle: 'Monthly Circulation Activity Report',
        subtitle: `Reporting Period: ${formatDate(startDate)} to ${formatDate(endDate)}`,
        kpis: [
          { label: 'Books Issued', value: String(monthlyIssued.length) },
          { label: 'Books Returned', value: String(monthlyReturned.length) },
          { label: 'Overdue in Range', value: String(overdueLoans.length) },
          { label: 'Assessed Fines', value: formatCurrency(totalFines, sym) },
        ],
        headers: ['Book Title', 'Member', 'Issue Date', 'Due Date', 'Status', 'Fine'],
        rows: monthlyIssued.map((l) => {
          const b = db.books.find((bk) => bk.id === l.bookId);
          const m = db.members.find((mb) => mb.id === l.memberId);
          const fine = computeLoanFine(l, db.settings.fineRatePerDay, today);
          return [
            b?.title ?? 'Book',
            `${m?.fullName ?? 'Member'}${m?.memberCode ? ` (${m.memberCode})` : ''}`,
            formatDate(l.issueDate),
            formatDate(l.expectedReturnDate),
            l.status,
            fine > 0 ? formatCurrency(fine, sym) : '—',
          ];
        }),
        emptyMessage: 'No circulation activity recorded in the selected date range.',
      };
    }

    if (reportType === 'overdue') {
      const totalOverdueFines = allOverdueActive.reduce(
        (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
        0
      );
      const uniqueMembers = new Set(allOverdueActive.map((l) => l.memberId)).size;
      return {
        ...base,
        filenameBase: `pub-overdue-report-${today}`,
        reportTitle: 'Overdue Books & Fine Liability Report',
        subtitle: `Snapshot as of ${formatDate(today)}`,
        kpis: [
          { label: 'Overdue Books', value: String(allOverdueActive.length) },
          { label: 'Members Affected', value: String(uniqueMembers) },
          { label: 'Daily Fine Rate', value: `${formatCurrency(db.settings.fineRatePerDay, sym)}/day` },
          { label: 'Accrued Fines', value: formatCurrency(totalOverdueFines, sym) },
        ],
        headers: ['Member', 'Member ID', 'Phone', 'Book Title', 'Due Date', 'Overdue', 'Fine'],
        rows: allOverdueActive.map((l) => {
          const b = db.books.find((bk) => bk.id === l.bookId);
          const m = db.members.find((mb) => mb.id === l.memberId);
          return [
            m?.fullName ?? 'Member',
            m?.memberCode ?? '—',
            m?.phone ?? '—',
            b?.title ?? 'Book',
            formatDate(l.expectedReturnDate),
            `${computeLoanOverdueDays(l, today)} day(s)`,
            formatCurrency(computeLoanFine(l, db.settings.fineRatePerDay, today), sym),
          ];
        }),
        emptyMessage: 'Zero overdue books — all active loans are within deadline.',
      };
    }

    if (reportType === 'due') {
      const overdueInWindow = dueLoans.filter((l) => isLoanOverdue(l, today)).length;
      return {
        ...base,
        filenameBase: `pub-due-report-${startDate}-to-${endDate}`,
        reportTitle: 'Pending Returns Due Report',
        subtitle: `Expected Return Window: ${formatDate(startDate)} to ${formatDate(endDate)}`,
        kpis: [
          { label: 'Pending Returns', value: String(dueLoans.length) },
          { label: 'Past Due', value: String(overdueInWindow) },
          { label: 'On Schedule', value: String(dueLoans.length - overdueInWindow) },
          { label: 'Loan Period', value: `${db.settings.borrowingDurationDays} days` },
        ],
        headers: ['Book Title', 'Member', 'Phone', 'Issue Date', 'Expected Return'],
        rows: dueLoans.map((l) => {
          const b = db.books.find((bk) => bk.id === l.bookId);
          const m = db.members.find((mb) => mb.id === l.memberId);
          return [
            b?.title ?? 'Book',
            `${m?.fullName ?? 'Member'}${m?.memberCode ? ` (${m.memberCode})` : ''}`,
            m?.phone ?? '—',
            formatDate(l.issueDate),
            formatDate(l.expectedReturnDate),
          ];
        }),
        emptyMessage: 'No pending returns scheduled in the selected date window.',
      };
    }

    const returnedWithFine = monthlyReturned.filter((l) => l.fineAmount > 0);
    const totalReturnFine = returnedWithFine.reduce((s, l) => s + l.fineAmount, 0);
    return {
      ...base,
      filenameBase: `pub-return-report-${startDate}-to-${endDate}`,
      reportTitle: 'Book Return & Settlement Report',
      subtitle: `Return Period: ${formatDate(startDate)} to ${formatDate(endDate)}`,
      kpis: [
        { label: 'Total Returned', value: String(monthlyReturned.length) },
        { label: 'On-Time Returns', value: String(monthlyReturned.length - returnedWithFine.length) },
        { label: 'Late Returns', value: String(returnedWithFine.length) },
        { label: 'Fines Assessed', value: formatCurrency(totalReturnFine, sym) },
      ],
      headers: ['Book Title', 'Member', 'Return Date', 'Fine', 'Settlement'],
      rows: monthlyReturned.map((l) => {
        const b = db.books.find((bk) => bk.id === l.bookId);
        const m = db.members.find((mb) => mb.id === l.memberId);
        return [
          b?.title ?? 'Book',
          `${m?.fullName ?? 'Member'}${m?.memberCode ? ` (${m.memberCode})` : ''}`,
          formatDate(l.actualReturnDate),
          l.fineAmount > 0 ? formatCurrency(l.fineAmount, sym) : '—',
          l.fineAmount === 0 ? 'On Time' : l.finePaid ? 'Paid' : 'Unpaid',
        ];
      }),
      emptyMessage: 'No returns recorded in the selected date range.',
    };
  };

  const handlePrintReport = () => {
    try {
      const docData = buildCurrentReportDocument();
      printReportDocument(docData);
      showToast('success', 'Formatted A4 print sheet opened.');
    } catch {
      showToast('error', 'Unable to open print dialog. Please try PDF or DOCX export.');
    }
  };

  const handleExportReportPDF = () => {
    try {
      const docData = buildCurrentReportDocument();
      exportReportToPDF(docData);
      showToast('success', `Downloaded ${docData.filenameBase}.pdf`);
    } catch {
      showToast('error', 'Failed to generate PDF report.');
    }
  };

  const handleExportReportDOCX = async () => {
    if (exportingDocx) return;
    setExportingDocx(true);
    try {
      const docData = buildCurrentReportDocument();
      await exportReportToDOCX(docData);
      showToast('success', `Downloaded ${docData.filenameBase}.docx`);
    } catch {
      showToast('error', 'Failed to generate DOCX report.');
    } finally {
      setExportingDocx(false);
    }
  };

  // Collection Exports
  const exportAllBooks = () => {
    const headers = [
      'Title',
      'Author',
      'ISBN',
      'Category',
      'Publisher',
      'Year',
      'Total Copies',
      'Available Copies',
      'Shelf',
    ];
    const rows = db.books.map((b) => [
      b.title,
      b.author,
      b.isbn,
      db.categories.find((c) => c.id === b.categoryId)?.name ?? 'Uncategorized',
      b.publisher,
      b.publicationYear,
      b.totalCopies,
      b.availableCopies,
      b.shelfNumber,
    ]);
    downloadCSV(`all-books-${today}.csv`, headers, rows);
    showToast('success', 'All books exported to CSV.');
  };

  const exportCategoryBooks = () => {
    const cat = db.categories.find((c) => c.id === exportCategoryId);
    const list = db.books.filter((b) => b.categoryId === exportCategoryId);
    if (list.length === 0) {
      showToast('info', 'Selected category has no books to export.');
      return;
    }
    const headers = [
      'Category',
      'Title',
      'Author',
      'ISBN',
      'Total Copies',
      'Available Copies',
      'Shelf',
    ];
    const rows = list.map((b) => [
      cat?.name ?? 'Category',
      b.title,
      b.author,
      b.isbn,
      b.totalCopies,
      b.availableCopies,
      b.shelfNumber,
    ]);
    downloadCSV(
      `category-${(cat?.name || 'books').toLowerCase().replace(/\s+/g, '-')}.csv`,
      headers,
      rows
    );
    showToast('success', `Exported ${list.length} book(s) in ${cat?.name}.`);
  };

  const exportCollectionStats = () => {
    const headers = [
      'Category',
      'Book Titles',
      'Total Copies',
      'Available Copies',
      'Journals Count',
    ];
    const rows = db.categories.map((cat) => {
      const catBooks = db.books.filter((b) => b.categoryId === cat.id);
      const totalCopies = catBooks.reduce((s, b) => s + b.totalCopies, 0);
      const availCopies = catBooks.reduce((s, b) => s + b.availableCopies, 0);
      const jCount = db.journals.filter((j) => j.categoryId === cat.id).length;
      return [cat.name, catBooks.length, totalCopies, availCopies, jCount];
    });
    downloadCSV(`collection-statistics-${today}.csv`, headers, rows);
    showToast('success', 'Collection statistics exported to CSV.');
  };

  const buildAllBooksDocument = (): PrintableReportDocument => ({
    filenameBase: `pub-book-catalog-${today}`,
    libraryName: db.settings.libraryName,
    libraryCode: db.settings.libraryCode,
    address: db.settings.address,
    contactPhone: db.settings.contactPhone,
    contactEmail: db.settings.contactEmail,
    reportTitle: 'Complete Book Collection Catalog',
    subtitle: `Catalog Inventory as of ${formatDate(today)}`,
    generatedDate: formatDate(today),
    kpis: [
      { label: 'Total Titles', value: String(db.books.length) },
      {
        label: 'Total Copies',
        value: String(db.books.reduce((s, b) => s + b.totalCopies, 0)),
      },
      {
        label: 'Available Copies',
        value: String(db.books.reduce((s, b) => s + b.availableCopies, 0)),
      },
      { label: 'Categories', value: String(db.categories.length) },
    ],
    headers: ['Title', 'Author', 'ISBN', 'Category', 'Copies', 'Shelf'],
    rows: db.books.map((b) => [
      b.title,
      b.author,
      b.isbn,
      db.categories.find((c) => c.id === b.categoryId)?.name ?? 'Uncategorized',
      `${b.availableCopies}/${b.totalCopies}`,
      b.shelfNumber,
    ]),
    emptyMessage: 'No books currently registered in the catalog.',
  });

  return (
    <div className="space-y-6">
      {/* Report Controls */}
      <div className="no-print space-y-4 rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1">
            {(
              [
                { id: 'monthly', label: 'Monthly Report' },
                { id: 'overdue', label: 'Overdue Report' },
                { id: 'due', label: 'Due Report' },
                { id: 'return', label: 'Return Report' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportType(tab.id)}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  reportType === tab.id
                    ? 'bg-white text-[#4F46E5] shadow-xs'
                    : 'text-[#1E293B]/65 hover:text-[#1E293B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportReportCSV}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#1E293B]/70" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportReportPDF}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100/80 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              disabled={exportingDocx}
              onClick={() => void handleExportReportDOCX()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100/80 disabled:opacity-60 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{exportingDocx ? 'Creating DOCX...' : 'Export DOCX'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[#1E293B]/10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-medium text-[#1E293B]/65">
              From Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#1E293B]/65">
              To Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#1E293B]/65">
              Quick Month Filter
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => applyMonthPreset(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#1E293B]/65">
              Quick Year Filter
            </label>
            <select
              value={selectedYear}
              onChange={(e) => applyYearPreset(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5]"
            >
              {Array.from({ length: 4 }, (_, idx) => String(new Date().getFullYear() - idx)).map((yr) => (
                <option key={yr} value={yr}>
                  Year {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Printable Report Header */}
      <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
        <div className="flex flex-col gap-1 border-b border-[#1E293B]/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#1E293B]">
              {db.settings.libraryName} —{' '}
              {reportType === 'monthly'
                ? 'Monthly Activity Report'
                : reportType === 'overdue'
                ? 'Overdue Books Report'
                : reportType === 'due'
                ? 'Pending Returns Due Report'
                : 'Book Return Report'}
            </h2>
            <p className="text-xs text-[#1E293B]/60 tabular-nums">
              {reportType === 'overdue'
                ? `As of ${formatDate(today)}`
                : `Period: ${formatDate(startDate)} to ${formatDate(endDate)}`}
            </p>
          </div>
          <p className="font-mono text-xs text-[#1E293B]/55 tabular-nums">
            Generated {formatDate(today)}
          </p>
        </div>

        {/* Summary KPI Strip */}
        {reportType === 'monthly' && (
          <div className="my-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-[10px] border border-indigo-100 bg-indigo-50/45 p-3.5">
              <p className="text-[11px] text-[#1E293B]/65">Books Issued</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[#4F46E5]">
                {monthlyIssued.length}
              </p>
            </div>
            <div className="rounded-[10px] border border-emerald-100 bg-emerald-50/45 p-3.5">
              <p className="text-[11px] text-[#1E293B]/65">Books Returned</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                {monthlyReturned.length}
              </p>
            </div>
            <div className="rounded-[10px] border border-rose-100 bg-rose-50/45 p-3.5">
              <p className="text-[11px] text-[#1E293B]/65">
                Overdue in Range
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-rose-600">
                {overdueLoans.length}
              </p>
            </div>
            <div className="rounded-[10px] border border-sky-100 bg-sky-50/45 p-3.5">
              <p className="text-[11px] text-[#1E293B]/65">Active Members</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-sky-700">
                {db.members.filter((m) => m.status === 'Active').length}
              </p>
            </div>
          </div>
        )}

        {/* Dynamic Report Table */}
        {reportType === 'monthly' &&
          (monthlyIssued.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No activity in selected date range"
              description="Adjust your calendar range to view monthly circulation activity."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 text-xs font-semibold text-[#1E293B]/70">
                    <th className="py-3 pr-4">Book</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Issue Date</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="py-3 pl-4 text-right">Fine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {monthlyIssued.map((l) => {
                    const b = db.books.find((bk) => bk.id === l.bookId);
                    const m = db.members.find((mb) => mb.id === l.memberId);
                    const fine = computeLoanFine(
                      l,
                      db.settings.fineRatePerDay,
                      today
                    );
                    return (
                      <tr key={l.id}>
                        <td className="py-3 pr-4 font-medium text-[#1E293B]">
                          {b?.title ?? 'Book'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/80">
                          {m?.fullName ?? 'Member'}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-[#1E293B]/70">
                          {formatDate(l.issueDate)}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-[#1E293B]/70">
                          {formatDate(l.expectedReturnDate)}
                        </td>
                        <td
                          className={`px-4 py-3 text-xs font-semibold ${
                            l.status === 'Returned'
                              ? 'text-emerald-600'
                              : 'text-[#4F46E5]'
                          }`}
                        >
                          {l.status}
                        </td>
                        <td className="py-3 pl-4 text-right font-mono text-xs tabular-nums">
                          {fine > 0
                            ? formatCurrency(fine, db.settings.currencySymbol)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {reportType === 'overdue' &&
          (allOverdueActive.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="Zero overdue books"
              description="No active loans are currently past their return deadline."
            />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 text-xs font-semibold text-[#1E293B]/70">
                    <th className="py-3 pr-4">Member</th>
                    <th className="px-4 py-3">Book</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3 text-right">Overdue Days</th>
                    <th className="py-3 pl-4 text-right">Fine Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {allOverdueActive.map((l) => {
                    const b = db.books.find((bk) => bk.id === l.bookId);
                    const m = db.members.find((mb) => mb.id === l.memberId);
                    return (
                      <tr key={l.id}>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-medium text-[#1E293B]">
                            {m?.fullName ?? 'Member'}
                          </p>
                          <p className="font-mono text-[11px] text-[#1E293B]/55">
                            {m?.memberCode} · {m?.email}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#1E293B]">
                          {b?.title ?? 'Book'}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-[#1E293B]/70">
                          {formatDate(l.expectedReturnDate)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-rose-600">
                          {computeLoanOverdueDays(l, today)} day(s)
                        </td>
                        <td className="py-3 pl-4 text-right font-mono text-xs font-semibold tabular-nums text-rose-600">
                          {formatCurrency(
                            computeLoanFine(
                              l,
                              db.settings.fineRatePerDay,
                              today
                            ),
                            db.settings.currencySymbol
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {reportType === 'due' &&
          (dueLoans.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No pending returns in this date window"
              description="Adjust the date range to see upcoming expected return dates."
            />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 text-xs font-semibold text-[#1E293B]/70">
                    <th className="py-3 pr-4">Book</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Issue Date</th>
                    <th className="py-3 pl-4 text-right">Expected Return</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {dueLoans.map((l) => {
                    const b = db.books.find((bk) => bk.id === l.bookId);
                    const m = db.members.find((mb) => mb.id === l.memberId);
                    return (
                      <tr key={l.id}>
                        <td className="py-3 pr-4 font-medium text-[#1E293B]">
                          {b?.title ?? 'Book'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/80">
                          {m?.fullName ?? 'Member'} ({m?.memberCode})
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-[#1E293B]/70">
                          {formatDate(l.issueDate)}
                        </td>
                        <td className="py-3 pl-4 text-right text-xs font-medium tabular-nums text-[#4F46E5]">
                          {formatDate(l.expectedReturnDate)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

        {reportType === 'return' &&
          (monthlyReturned.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No returns recorded in this date range"
              description="Try expanding your date filter to review historical returns."
            />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 text-xs font-semibold text-[#1E293B]/70">
                    <th className="py-3 pr-4">Book</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Return Date</th>
                    <th className="px-4 py-3 text-right">Fine</th>
                    <th className="py-3 pl-4 text-right">Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {monthlyReturned.map((l) => {
                    const b = db.books.find((bk) => bk.id === l.bookId);
                    const m = db.members.find((mb) => mb.id === l.memberId);
                    return (
                      <tr key={l.id}>
                        <td className="py-3 pr-4 font-medium text-[#1E293B]">
                          {b?.title ?? 'Book'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/80">
                          {m?.fullName ?? 'Member'} ({m?.memberCode})
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-[#1E293B]/75">
                          {formatDate(l.actualReturnDate)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {l.fineAmount > 0
                            ? formatCurrency(
                                l.fineAmount,
                                db.settings.currencySymbol
                              )
                            : '—'}
                        </td>
                        <td
                          className={`py-3 pl-4 text-right text-xs font-semibold ${
                            l.fineAmount === 0 || l.finePaid
                              ? 'text-emerald-600'
                              : 'text-rose-600'
                          }`}
                        >
                          {l.fineAmount === 0
                            ? 'On Time'
                            : l.finePaid
                            ? 'Paid'
                            : 'Unpaid'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
      </div>

      {/* Book Collection Export Center */}
      <div className="no-print rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-[#1E293B]">
            Book Collection & Full Database Export
          </h3>
          <p className="text-xs text-[#1E293B]/60">
            Download catalog CSVs or a complete JSON backup of all library records
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col justify-between rounded-[10px] border border-indigo-100 bg-indigo-50/40 p-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-indigo-100 text-[#4F46E5]">
                <FileSpreadsheet className="h-4 w-4" />
              </span>
              <span className="font-mono text-[11px] font-semibold text-indigo-700 tabular-nums">
                {db.books.length} title(s)
              </span>
            </div>
            <div className="mt-3">
              <p className="text-xs font-semibold text-[#1E293B]">
                All Books Catalog
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={exportAllBooks}
                  className="rounded-[6px] border border-indigo-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const docData = buildAllBooksDocument();
                    exportReportToPDF(docData);
                    showToast('success', `Downloaded ${docData.filenameBase}.pdf`);
                  }}
                  className="rounded-[6px] border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const docData = buildAllBooksDocument();
                    void exportReportToDOCX(docData).then(() => {
                      showToast('success', `Downloaded ${docData.filenameBase}.docx`);
                    });
                  }}
                  className="rounded-[6px] border border-sky-200 bg-white px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50"
                >
                  DOCX
                </button>
                <button
                  type="button"
                  onClick={() => {
                    printReportDocument(buildAllBooksDocument());
                    showToast('success', 'Catalog print sheet opened.');
                  }}
                  className="rounded-[6px] bg-[#4F46E5] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#4F46E5]/90"
                >
                  Print
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[10px] border border-sky-100 bg-sky-50/40 p-4">
            <div>
              <p className="text-xs font-semibold text-[#1E293B]">
                Category-wise Export
              </p>
              <select
                value={exportCategoryId}
                onChange={(e) => setExportCategoryId(e.target.value)}
                aria-label="Choose category to export"
                className="mt-2 w-full rounded-[8px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#4F46E5]"
              >
                {db.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={exportCategoryBooks}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Category CSV</span>
            </button>
          </div>

          <button
            type="button"
            onClick={exportCollectionStats}
            className="flex flex-col items-start justify-between rounded-[10px] border border-emerald-100 bg-emerald-50/40 p-4 text-left transition-colors hover:border-emerald-300"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-emerald-100 text-emerald-700">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div className="mt-3">
              <p className="text-xs font-semibold text-[#1E293B]">
                Collection Statistics (CSV)
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/60">
                Stock counts by category
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadJSON(`pub-central-library-backup-${today}.json`, db);
              showToast('success', 'Full JSON backup downloaded.');
            }}
            className="flex flex-col items-start justify-between rounded-[10px] border border-violet-100 bg-violet-50/40 p-4 text-left transition-colors hover:border-violet-300"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-violet-100 text-violet-700">
              <Download className="h-4 w-4" />
            </span>
            <div className="mt-3">
              <p className="text-xs font-semibold text-[#1E293B]">
                Full Data Backup (JSON)
              </p>
              <p className="mt-0.5 text-[11px] text-[#1E293B]/60">
                All tables & settings
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
