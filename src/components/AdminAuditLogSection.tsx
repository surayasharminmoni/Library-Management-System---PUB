import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  BookOpen,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Printer,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { AuditLogCategory, AuditLogEntry } from '../types/library';
import {
  downloadCSV,
  formatDate,
  todayISO,
} from '../utils/libraryHelpers';
import {
  exportReportToDOCX,
  exportReportToPDF,
  PrintableReportDocument,
  printReportDocument,
} from '../utils/documentExporter';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState } from './EmptyState';
import { Pagination } from './Pagination';

type CategoryFilter = 'all' | AuditLogCategory;
type RoleFilter = 'all' | 'admin' | 'member';

const PAGE_SIZE = 8;

const CATEGORY_META: Record<
  AuditLogCategory,
  {
    label: string;
    textClass: string;
    icon: typeof History;
  }
> = {
  circulation: {
    label: 'Circulation',
    textClass: 'text-[#4F46E5]',
    icon: ArrowLeftRight,
  },
  members: {
    label: 'Members',
    textClass: 'text-violet-700',
    icon: Users,
  },
  catalog: {
    label: 'Catalog',
    textClass: 'text-sky-700',
    icon: BookOpen,
  },
  payments: {
    label: 'Payments',
    textClass: 'text-emerald-700',
    icon: Wallet,
  },
  settings: {
    label: 'Settings',
    textClass: 'text-amber-700',
    icon: SlidersHorizontal,
  },
  system: {
    label: 'System',
    textClass: 'text-slate-700',
    icon: ShieldCheck,
  },
};

const FILTER_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Events' },
  { id: 'circulation', label: 'Circulation' },
  { id: 'members', label: 'Members' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'payments', label: 'Payments' },
  { id: 'settings', label: 'Settings' },
  { id: 'system', label: 'System' },
];

function formatAuditTimestamp(iso: string): { datePart: string; timePart: string; full: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { datePart: formatDate(iso), timePart: '—', full: iso };
  }
  const datePart = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = parsed.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return { datePart, timePart, full: `${datePart} ${timePart}` };
}

function formatRoleLabel(role: AuditLogEntry['actorRole']): string {
  if (role === 'admin') return 'Administrator';
  if (role === 'member') return 'Member';
  return 'System';
}

export function AdminAuditLogSection() {
  const { db, clearAuditLogs, backfillAuditLogs, showToast } = useLibrary();

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const allLogs = useMemo(() => {
    const raw = db.auditLogs ?? [];
    return [...raw].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [db.auditLogs]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: allLogs.length,
      circulation: 0,
      members: 0,
      catalog: 0,
      payments: 0,
      settings: 0,
      system: 0,
    };
    for (const entry of allLogs) {
      if (counts[entry.category] !== undefined) {
        counts[entry.category] += 1;
      }
    }
    return counts;
  }, [allLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLogs.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) {
        return false;
      }
      if (roleFilter !== 'all' && entry.actorRole !== roleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        (entry.entityLabel?.toLowerCase().includes(q) ?? false) ||
        CATEGORY_META[entry.category].label.toLowerCase().includes(q)
      );
    });
  }, [allLogs, categoryFilter, roleFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLogs = useMemo(
    () => filteredLogs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredLogs, safePage]
  );

  const hasActiveFilters =
    categoryFilter !== 'all' || roleFilter !== 'all' || searchQuery.trim() !== '';

  const hasExistingDbRecords =
    db.loans.length > 0 || db.members.length > 0 || db.payments.length > 0;

  const resetFilters = () => {
    setCategoryFilter('all');
    setRoleFilter('all');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const buildPrintableAuditDoc = (): PrintableReportDocument => {
    const scopeLabel =
      categoryFilter === 'all'
        ? 'All Categories'
        : CATEGORY_META[categoryFilter].label;
    return {
      filenameBase: `pub-library-audit-log-${todayISO()}`,
      libraryName: db.settings.libraryName,
      libraryCode: db.settings.libraryCode,
      address: db.settings.address,
      contactPhone: db.settings.contactPhone,
      contactEmail: db.settings.contactEmail,
      reportTitle: 'System Audit Log Report',
      subtitle: `Scope: ${scopeLabel}${
        roleFilter !== 'all' ? ` · Actor: ${roleFilter}` : ''
      }${searchQuery.trim() ? ` · Query: "${searchQuery.trim()}"` : ''}`,
      generatedDate: formatDate(todayISO()),
      kpis: [
        { label: 'Total Matching Events', value: String(filteredLogs.length) },
        { label: 'Circulation Actions', value: String(categoryCounts.circulation) },
        { label: 'Member Actions', value: String(categoryCounts.members) },
        { label: 'Settings & System', value: String(categoryCounts.settings + categoryCounts.system) },
      ],
      headers: ['Timestamp', 'Category', 'Action', 'Details', 'Performed By', 'Role'],
      rows: filteredLogs.map((entry) => [
        formatAuditTimestamp(entry.timestamp).full,
        CATEGORY_META[entry.category].label,
        entry.action,
        entry.details,
        entry.actorName,
        formatRoleLabel(entry.actorRole),
      ]),
      emptyMessage: 'No audit log entries match the selected filters.',
    };
  };

  const handleExportCSV = () => {
    if (filteredLogs.length === 0) {
      showToast('info', 'No audit log entries available to export.');
      return;
    }
    downloadCSV(
      `pub-library-audit-log-${todayISO()}.csv`,
      ['Timestamp', 'Category', 'Action', 'Details', 'Entity', 'Actor', 'Role'],
      filteredLogs.map((entry) => [
        formatAuditTimestamp(entry.timestamp).full,
        CATEGORY_META[entry.category].label,
        entry.action,
        entry.details,
        entry.entityLabel ?? '',
        entry.actorName,
        formatRoleLabel(entry.actorRole),
      ])
    );
    showToast('success', 'Audit log exported as CSV.');
  };

  const handleExportPDF = () => {
    if (filteredLogs.length === 0) {
      showToast('info', 'No audit log entries available to export.');
      return;
    }
    exportReportToPDF(buildPrintableAuditDoc());
    showToast('success', 'Audit log exported as PDF.');
  };

  const handleExportDOCX = async () => {
    if (filteredLogs.length === 0) {
      showToast('info', 'No audit log entries available to export.');
      return;
    }
    try {
      await exportReportToDOCX(buildPrintableAuditDoc());
      showToast('success', 'Audit log exported as DOCX.');
    } catch {
      showToast('error', 'Failed to generate DOCX file.');
    }
  };

  const handlePrint = () => {
    if (filteredLogs.length === 0) {
      showToast('info', 'No audit log entries available to print.');
      return;
    }
    printReportDocument(buildPrintableAuditDoc());
  };

  return (
    <section
      aria-labelledby="admin-audit-log-heading"
      className="rounded-[12px] border border-[#1E293B]/10 bg-white"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#1E293B]/10 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-indigo-50 text-[#4F46E5]">
            <History className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="admin-audit-log-heading"
                className="text-sm font-semibold text-[#1E293B]"
              >
                Real-Time Audit Log
              </h3>
              <span className="text-xs font-medium text-[#1E293B]/50 tabular-nums">
                · {allLogs.length} {allLogs.length === 1 ? 'event' : 'events'} recorded
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#1E293B]/60">
              Live chronological record of book issuance, returns, member registrations, fine payments, and setting changes
            </p>
          </div>
        </div>

        {/* Export & Management Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportDOCX()}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>DOCX</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={filteredLogs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5 text-[#1E293B]/70" />
            <span>Print</span>
          </button>
          {allLogs.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs & Search Controls */}
      <div className="flex flex-col gap-3 border-b border-[#1E293B]/10 bg-[#F8FAFC]/70 px-5 py-3 xl:flex-row xl:items-center xl:justify-between">
        {/* Segmented Category Filter */}
        <div
          role="tablist"
          aria-label="Filter audit events by category"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = categoryFilter === tab.id;
            const count = categoryCounts[tab.id];
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setCategoryFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-[#1E293B]/12 bg-white text-[#1E293B]/75 hover:bg-[#1E293B]/5 hover:text-[#1E293B]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    active ? 'text-white/75' : 'text-[#1E293B]/45'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Actor Role Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1E293B]/45" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search action, book, member, actor..."
              className="w-full rounded-[9px] border border-[#1E293B]/15 bg-white py-1.5 pr-8 pl-8 text-xs text-[#1E293B] outline-none transition-colors placeholder:text-[#1E293B]/45 focus:border-[#4F46E5]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by actor role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as RoleFilter);
              setCurrentPage(1);
            }}
            className="rounded-[9px] border border-[#1E293B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Actors</option>
            <option value="admin">Admin Only</option>
            <option value="member">Member Only</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table or Empty State */}
      {paginatedLogs.length === 0 ? (
        <div className="p-5">
          {allLogs.length === 0 ? (
            <EmptyState
              icon={History}
              title="No audit events logged yet"
              description="Live tracking is active. Critical operations such as book issuance, member registration, fine settlements, and settings updates will stream here in real time."
              actionLabel={
                hasExistingDbRecords ? 'Import Recent DB Activity' : undefined
              }
              onAction={hasExistingDbRecords ? backfillAuditLogs : undefined}
            />
          ) : (
            <EmptyState
              icon={Search}
              title="No matching audit events"
              description="No recorded actions match your current category, actor, or search criteria."
              actionLabel={hasActiveFilters ? 'Reset Filters' : undefined}
              onAction={hasActiveFilters ? resetFilters : undefined}
            />
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC]/50 text-[11px] font-semibold tracking-wider text-[#1E293B]/55 uppercase">
                  <th className="w-44 px-5 py-3">Timestamp</th>
                  <th className="w-52 px-4 py-3">Category &amp; Action</th>
                  <th className="px-4 py-3">Event Details</th>
                  <th className="w-52 px-5 py-3">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/8 text-xs">
                {paginatedLogs.map((entry) => {
                  const meta = CATEGORY_META[entry.category] ?? CATEGORY_META.system;
                  const CategoryIcon = meta.icon;
                  const ts = formatAuditTimestamp(entry.timestamp);

                  return (
                    <motion.tr
                      key={entry.id}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="align-top transition-colors hover:bg-[#F8FAFC]/80"
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-mono text-xs font-medium text-[#1E293B] tabular-nums">
                          {ts.datePart}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#1E293B]/55 tabular-nums">
                          {ts.timePart}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#1E293B]">
                          {entry.action}
                        </p>
                        <p
                          className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${meta.textClass}`}
                        >
                          <CategoryIcon className="h-3 w-3 shrink-0" />
                          <span>{meta.label}</span>
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="leading-relaxed text-[#1E293B]/85">
                          {entry.details}
                        </p>
                        {entry.entityLabel && (
                          <p className="mt-1 font-mono text-[11px] text-[#1E293B]/50">
                            Ref: {entry.entityLabel}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-medium text-[#1E293B]">
                          {entry.actorName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#1E293B]/55">
                          {formatRoleLabel(entry.actorRole)}
                        </p>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={safePage}
            totalItems={filteredLogs.length}
            pageSize={PAGE_SIZE}
            onPageChange={setCurrentPage}
          />
        </>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearAuditLogs}
        title="Clear Audit Log History"
        message={`This will permanently remove all ${allLogs.length} recorded audit log entries from Cloud Firestore. Future actions will continue to be tracked in real time.`}
        confirmLabel="Clear Audit Log"
        variant="danger"
      />
    </section>
  );
}
