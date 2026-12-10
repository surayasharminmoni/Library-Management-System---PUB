import { motion } from 'motion/react';
import {
  BookOpen,
  Users,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  Plus,
  ArrowLeftRight,
  UserPlus,
  Newspaper,
  GraduationCap,
  BookmarkCheck,
  Wallet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { useLibrary } from '../context/LibraryContext';
import { AdminNavPage } from '../types/library';
import {
  diffDays,
  formatCurrency,
  formatDate,
  isLoanOverdue,
  todayISO,
} from '../utils/libraryHelpers';
import { AdminAuditLogSection } from '../components/AdminAuditLogSection';

interface DashboardPageProps {
  onNavigate: (page: AdminNavPage) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { db } = useLibrary();
  const today = todayISO();

  const totalBookTitles = db.books.length;
  const totalCopies = db.books.reduce((acc, b) => acc + b.totalCopies, 0);
  const availableCopies = db.books.reduce((acc, b) => acc + b.availableCopies, 0);
  const activeLoans = db.loans.filter((l) => l.status === 'Issued');
  const issuedCount = activeLoans.length;
  const overdueLoans = activeLoans.filter((l) => isLoanOverdue(l, today));
  const pendingReturnsCount = activeLoans.length;
  const activeHoldsCount = (db.reservations ?? []).filter(
    (r) => r.status === 'Active'
  ).length;
  const totalCollectedFines = db.payments
    .filter((p) => p.status === 'Paid')
    .reduce((sum, p) => sum + p.amount, 0);

  const stats = [
    {
      label: 'Total Books',
      value: totalCopies,
      subtext: `${totalBookTitles} unique titles`,
      icon: BookOpen,
      target: 'books' as AdminNavPage,
      cardClass: 'border-indigo-100 hover:border-indigo-300',
      iconBoxClass: 'bg-gradient-to-br from-indigo-50 to-indigo-100/80 text-[#4F46E5]',
      valueClass: 'text-[#1E293B]',
    },
    {
      label: 'Total Members',
      value: db.members.length,
      subtext: `${db.members.filter((m) => m.status === 'Active').length} active accounts`,
      icon: Users,
      target: 'members' as AdminNavPage,
      cardClass: 'border-violet-100 hover:border-violet-300',
      iconBoxClass: 'bg-gradient-to-br from-violet-50 to-violet-100/80 text-violet-600',
      valueClass: 'text-[#1E293B]',
    },
    {
      label: 'Issued Books',
      value: issuedCount,
      subtext: 'Currently in circulation',
      icon: ArrowUpRight,
      target: 'issue-return' as AdminNavPage,
      cardClass: 'border-sky-100 hover:border-sky-300',
      iconBoxClass: 'bg-gradient-to-br from-sky-50 to-sky-100/80 text-sky-600',
      valueClass: 'text-sky-700',
    },
    {
      label: 'Available Books',
      value: availableCopies,
      subtext: 'Copies ready to borrow',
      icon: CheckCircle2,
      target: 'books' as AdminNavPage,
      cardClass: 'border-emerald-100 hover:border-emerald-300',
      iconBoxClass: 'bg-gradient-to-br from-emerald-50 to-emerald-100/80 text-emerald-600',
      valueClass: 'text-emerald-700',
    },
    {
      label: 'Overdue Books',
      value: overdueLoans.length,
      subtext: 'Past expected return date',
      icon: AlertCircle,
      target: 'due-fines' as AdminNavPage,
      cardClass: overdueLoans.length > 0 ? 'border-rose-200 hover:border-rose-300' : 'border-rose-100 hover:border-rose-300',
      iconBoxClass: 'bg-gradient-to-br from-rose-50 to-rose-100/80 text-rose-600',
      valueClass: overdueLoans.length > 0 ? 'text-rose-600' : 'text-[#1E293B]',
    },
    {
      label: 'Pending Returns',
      value: pendingReturnsCount,
      subtext: 'Awaiting check-in',
      icon: Clock,
      target: 'due-fines' as AdminNavPage,
      cardClass: 'border-amber-100 hover:border-amber-300',
      iconBoxClass: 'bg-gradient-to-br from-amber-50 to-amber-100/80 text-amber-600',
      valueClass: 'text-[#1E293B]',
    },
  ];

  const CATEGORY_BAR_COLORS = [
    '#4F46E5',
    '#0EA5E9',
    '#10B981',
    '#8B5CF6',
    '#F59E0B',
    '#EC4899',
    '#14B8A6',
  ];

  // Monthly Borrowing Activity over last 6 months
  const monthlyActivity = (() => {
    const months: { key: string; label: string; issued: number; returned: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const key = `${y}-${m}`;
      const label = dt.toLocaleDateString('en-US', { month: 'short' });
      const issued = db.loans.filter((l) => l.issueDate.startsWith(key)).length;
      const returned = db.loans.filter(
        (l) => l.status === 'Returned' && l.actualReturnDate?.startsWith(key)
      ).length;
      months.push({ key, label, issued, returned });
    }
    return months;
  })();

  // Book Category Distribution
  const categoryDistribution = db.categories.map((cat) => {
    const books = db.books.filter((b) => b.categoryId === cat.id);
    const copies = books.reduce((s, b) => s + b.totalCopies, 0);
    return {
      name: cat.name.length > 14 ? `${cat.name.slice(0, 14)}…` : cat.name,
      fullName: cat.name,
      titles: books.length,
      copies,
    };
  });

  // Recent issue/return activity
  const recentActivity = [...db.loans]
    .sort((a, b) => {
      const dateA = a.actualReturnDate || a.issueDate;
      const dateB = b.actualReturnDate || b.issueDate;
      return dateB.localeCompare(dateA);
    })
    .slice(0, 5);

  // Upcoming return deadlines (within 7 days or overdue)
  const upcomingDeadlines = [...activeLoans]
    .sort((a, b) => a.expectedReturnDate.localeCompare(b.expectedReturnDate))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Quick Actions Bar */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/40 to-sky-50/50 p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Library Operations Overview
          </h2>
          <p className="text-xs text-[#1E293B]/65">
            Real-time circulation, reservations, inventory, and deadline metrics
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('issue-return')}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-all hover:opacity-95 whitespace-nowrap"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Issue / Return Book</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('books')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-indigo-200/70 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Manage Books</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('members')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-indigo-200/70 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Manage Members</span>
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <motion.button
              key={stat.label}
              type="button"
              onClick={() => onNavigate(stat.target)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
              className={`flex flex-col justify-between rounded-[12px] border bg-white p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm ${stat.cardClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#1E293B]/65">
                  {stat.label}
                </span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-[8px] ${stat.iconBoxClass}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-3">
                <p className={`text-2xl font-bold tracking-tight tabular-nums ${stat.valueClass}`}>
                  {stat.value}
                </p>
                <p className="mt-0.5 text-[11px] text-[#1E293B]/55">
                  {stat.subtext}
                </p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Collection & Holds Snapshot */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('journals')}
          className="flex items-center justify-between rounded-[12px] border border-sky-200/70 bg-gradient-to-r from-white to-sky-50/60 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-sky-300"
        >
          <div>
            <p className="text-xs font-medium text-sky-900/70">Academic Journals</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-sky-800">
              {db.journals.length} issues
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-sky-100 text-sky-600">
            <Newspaper className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('theses')}
          className="flex items-center justify-between rounded-[12px] border border-violet-200/70 bg-gradient-to-r from-white to-violet-50/60 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-violet-300"
        >
          <div>
            <p className="text-xs font-medium text-violet-900/70">Research Theses</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-violet-800">
              {db.theses.length} archived
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-violet-100 text-violet-600">
            <GraduationCap className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('issue-return')}
          className="flex items-center justify-between rounded-[12px] border border-amber-200/70 bg-gradient-to-r from-white to-amber-50/60 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-amber-300"
        >
          <div>
            <p className="text-xs font-medium text-amber-900/70">Active Book Holds</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-800">
              {activeHoldsCount} queued
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-amber-100 text-amber-600">
            <BookmarkCheck className="h-4 w-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="flex items-center justify-between rounded-[12px] border border-emerald-200/70 bg-gradient-to-r from-white to-emerald-50/60 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-300"
        >
          <div>
            <p className="text-xs font-medium text-emerald-900/70">Fines Collected</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-800">
              {formatCurrency(totalCollectedFines, db.settings.currencySymbol)}
            </p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-emerald-100 text-emerald-600">
            <Wallet className="h-4 w-4" />
          </span>
        </button>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Monthly Borrowing Activity */}
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Monthly Borrowing Activity
              </h3>
              <p className="text-xs text-[#1E293B]/60">
                Books issued vs. returned over the past 6 months
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#1E293B]/70">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#4F46E5]" />
                Issued
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" />
                Returned
              </span>
            </div>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height={256} minWidth={0}>
              <BarChart data={monthlyActivity} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.08)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#1E293B', fontSize: 12, opacity: 0.7 }}
                  axisLine={{ stroke: 'rgba(30,41,59,0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#1E293B', fontSize: 12, opacity: 0.7 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(79,70,229,0.05)' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: 'rgba(30,41,59,0.12)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#1E293B',
                  }}
                />
                <Bar dataKey="issued" name="Issued" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="returned" name="Returned" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Distribution */}
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Book Category Distribution
              </h3>
              <p className="text-xs text-[#1E293B]/60">
                Total copies stocked across catalog categories
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap"
            >
              View Categories
            </button>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height={256} minWidth={0}>
              <BarChart
                data={categoryDistribution}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,41,59,0.08)" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#1E293B', fontSize: 12, opacity: 0.7 }}
                  axisLine={{ stroke: 'rgba(30,41,59,0.12)' }}
                  tickLine={false}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={112}
                  tick={{ fill: '#1E293B', fontSize: 12, opacity: 0.85 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(79,70,229,0.05)' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: 'rgba(30,41,59,0.12)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#1E293B',
                  }}
                />
                <Bar dataKey="copies" name="Copies" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {categoryDistribution.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={CATEGORY_BAR_COLORS[index % CATEGORY_BAR_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Activities & Upcoming Deadlines */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Recent Book Issue & Return Activities */}
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-4">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Recent Issue & Return Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('issue-return')}
              className="text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-[#1E293B]/10">
            {recentActivity.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#1E293B]/55">
                No circulation activity recorded yet.
              </p>
            ) : (
              recentActivity.map((loan) => {
                const book = db.books.find((b) => b.id === loan.bookId);
                const member = db.members.find((m) => m.id === loan.memberId);
                const isReturned = loan.status === 'Returned';
                return (
                  <div
                    key={loan.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#1E293B]">
                        {book?.title ?? 'Removed Book'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#1E293B]/60">
                        {member?.fullName ?? 'Member'} ·{' '}
                        {isReturned
                          ? `Returned ${formatDate(loan.actualReturnDate)}`
                          : `Issued ${formatDate(loan.issueDate)}`}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        isReturned ? 'text-emerald-600' : 'text-[#4F46E5]'
                      }`}
                    >
                      {loan.status}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Upcoming Return Deadlines */}
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-4">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Upcoming Return Deadlines
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('due-fines')}
              className="text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap"
            >
              Manage Dues
            </button>
          </div>
          <div className="divide-y divide-[#1E293B]/10">
            {upcomingDeadlines.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-[#1E293B]/55">
                No pending book returns.
              </p>
            ) : (
              upcomingDeadlines.map((loan) => {
                const book = db.books.find((b) => b.id === loan.bookId);
                const member = db.members.find((m) => m.id === loan.memberId);
                const daysLeft = diffDays(today, loan.expectedReturnDate);
                const overdue = daysLeft < 0;

                return (
                  <div
                    key={loan.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#1E293B]">
                        {book?.title ?? 'Removed Book'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#1E293B]/60">
                        {member?.fullName ?? 'Member'} · Due{' '}
                        <span className="tabular-nums">
                          {formatDate(loan.expectedReturnDate)}
                        </span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold tabular-nums ${
                        overdue
                          ? 'text-rose-600'
                          : daysLeft <= 2
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {overdue
                        ? `${Math.abs(daysLeft)}d overdue`
                        : daysLeft === 0
                        ? 'Due today'
                        : `${daysLeft}d left`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Real-Time Admin Audit Log */}
      <AdminAuditLogSection />
    </div>
  );
}
