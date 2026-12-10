import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Save,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { AdminNavPage } from '../types/library';
import {
  formatCurrency,
  formatDate,
  isLoanOverdue,
  todayISO,
} from '../utils/libraryHelpers';

interface AdminProfilePageProps {
  onNavigate: (page: AdminNavPage) => void;
}

const ADMIN_PERMISSIONS = [
  {
    title: 'Catalog & Archival Governance',
    detail: 'Create, update, and retire books, categories, academic journals, and research theses.',
  },
  {
    title: 'Member Registration & Credentials',
    detail: 'Register new library members, assign official Member IDs, set login passwords, and manage active status.',
  },
  {
    title: 'Circulation, Holds & Fine Settlement',
    detail: 'Issue and return books, fulfill queued book holds, extend renewals, and record overdue fine payments.',
  },
  {
    title: 'Policy Configuration & Data Backups',
    detail: 'Control borrowing quotas, daily fine rates, reminder windows, and full JSON backup or restoration.',
  },
];

export function AdminProfilePage({ onNavigate }: AdminProfilePageProps) {
  const { db, updateSettings, updateAdminPassword } = useLibrary();
  const today = todayISO();

  const [adminName, setAdminName] = useState(db.settings.adminName);
  const [adminEmail, setAdminEmail] = useState(db.settings.adminEmail);
  const [adminId, setAdminId] = useState(db.settings.adminId || 'PUB-LIB-ADM-01');
  const [adminDesignation, setAdminDesignation] = useState(
    db.settings.adminDesignation || 'Assistant Librarian'
  );
  const [adminPhone, setAdminPhone] = useState(
    db.settings.adminPhone || '+880 1313-377056'
  );
  const [adminOffice, setAdminOffice] = useState(
    db.settings.adminOffice || 'Central Digital Library, Main Building, Gokul, Bogura'
  );
  const [adminJoinedDate, setAdminJoinedDate] = useState(
    db.settings.adminJoinedDate || '2021-08-15'
  );
  const [adminBio, setAdminBio] = useState(
    db.settings.adminBio ||
      'Assistant Librarian at Pundra University Central Library (PUB), overseeing catalog governance, circulation services, digital library operations, and academic research archives alongside Library Office Administrator Most. Rehena Khatun.'
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    setAdminName(db.settings.adminName);
    setAdminEmail(db.settings.adminEmail);
    setAdminId(db.settings.adminId || 'PUB-LIB-ADM-01');
    setAdminDesignation(
      db.settings.adminDesignation || 'Assistant Librarian'
    );
    setAdminPhone(db.settings.adminPhone || '+880 1313-377056');
    setAdminOffice(
      db.settings.adminOffice || 'Central Digital Library, Main Building, Gokul, Bogura'
    );
    setAdminJoinedDate(db.settings.adminJoinedDate || '2021-08-15');
    setAdminBio(
      db.settings.adminBio ||
        'Assistant Librarian at Pundra University Central Library (PUB), overseeing catalog governance, circulation services, digital library operations, and academic research archives alongside Library Office Administrator Most. Rehena Khatun.'
    );
  }, [db.settings]);

  const adminInitials = (db.settings.adminName || 'AD')
    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s+/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const totalCopies = db.books.reduce((sum, b) => sum + b.totalCopies, 0);
  const activeMembers = db.members.filter((m) => m.status === 'Active').length;
  const issuedLoans = db.loans.filter((l) => l.status === 'Issued');
  const overdueLoans = issuedLoans.filter((l) => isLoanOverdue(l, today));
  const activeHolds = (db.reservations ?? []).filter(
    (r) => r.status === 'Active'
  ).length;
  const collectedFines = db.payments
    .filter((p) => p.status === 'Paid')
    .reduce((sum, p) => sum + p.amount, 0);

  const recentEvents = db.notifications.slice(0, 5);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      adminName: adminName.trim() || 'Md. Abdul Karim',
      adminEmail: adminEmail.trim() || 'library@pundrauniversity.edu.bd',
      adminId: adminId.trim() || 'PUB-LIB-ADM-01',
      adminDesignation:
        adminDesignation.trim() || 'Assistant Librarian',
      adminPhone: adminPhone.trim(),
      adminOffice: adminOffice.trim(),
      adminJoinedDate: adminJoinedDate || '2021-08-15',
      adminBio: adminBio.trim(),
    });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.trim() !== confirmPassword.trim()) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    const res = updateAdminPassword(currentPassword, newPassword);
    if (!res.ok) {
      setPasswordError(res.message);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="space-y-6">
      {/* Executive Dark Slate Administrator Hero */}
      <div className="rounded-[12px] border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-indigo-950 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[12px] border border-amber-400/35 bg-amber-400/15 text-xl font-bold tracking-tight text-amber-300">
              {adminInitials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-amber-300/95">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>System Administrator</span>
                </span>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span className="font-mono font-semibold text-slate-200">
                  {db.settings.adminId || 'PUB-LIB-ADM-01'}
                </span>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span className="text-slate-300">{db.settings.libraryCode}</span>
              </div>
              <h2 className="mt-1.5 text-xl font-bold tracking-tight text-white">
                {db.settings.adminName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                {db.settings.adminDesignation || 'Assistant Librarian'} ·{' '}
                {db.settings.libraryName}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300/90">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-amber-300/80" />
                  <span>{db.settings.adminEmail}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-amber-300/80" />
                  <span>{db.settings.adminOffice || 'Central Digital Library, Main Building, Gokul, Bogura'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-amber-300/80" />
                  <span>Service since {formatDate(db.settings.adminJoinedDate)}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/15 whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5 text-amber-300" />
              <span>Manage Members</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300 whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Library Settings</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Institutional Oversight Metrics (Admin-Only Operational KPIs) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('books')}
          className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#1E293B]/60">Managed Collection</span>
            <BookOpen className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#1E293B]">
            {db.books.length + db.journals.length + db.theses.length}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-[#1E293B]/55">
            {totalCopies} book copies · {db.journals.length} journals · {db.theses.length} theses
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('members')}
          className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#1E293B]/60">Registered Members</span>
            <Users className="h-4 w-4 text-[#4F46E5]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#1E293B]">
            {db.members.length}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-[#1E293B]/55">
            {activeMembers} active · {db.members.length - activeMembers} inactive
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('issue-return')}
          className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#1E293B]/60">Active Circulation</span>
            <Briefcase className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#1E293B]">
            {issuedLoans.length}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-[#1E293B]/55">
            <span className={overdueLoans.length > 0 ? 'font-semibold text-rose-600' : ''}>
              {overdueLoans.length} overdue
            </span>{' '}
            · {activeHolds} active hold(s)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="rounded-[12px] border border-[#1E293B]/10 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#1E293B]/60">Fines Settled</span>
            <CreditCard className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {formatCurrency(collectedFines, db.settings.currencySymbol)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#1E293B]/55">
            Across recorded fine payments
          </p>
        </button>
      </div>

      {/* Main 2-Column Executive Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Editable Admin Identity & Security */}
        <div className="space-y-6 lg:col-span-7">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-5"
          >
            <div className="flex flex-col gap-3 border-b border-[#1E293B]/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Administrator Staff Profile
                </h3>
                <p className="mt-0.5 text-xs text-[#1E293B]/60">
                  Update your official librarian identity, office desk details, and sign-in email
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 w-fit whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5 text-amber-300" />
                <span>Save Admin Profile</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Staff / Admin ID
                </label>
                <input
                  type="text"
                  required
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Designation / Title
                </label>
                <input
                  type="text"
                  required
                  value={adminDesignation}
                  onChange={(e) => setAdminDesignation(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Admin Sign-In Email
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Direct Phone
                </label>
                <div className="relative mt-1">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#1E293B]/40" />
                  <input
                    type="text"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="+880 1313-377056"
                    className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Office / Desk Location
                </label>
                <div className="relative mt-1">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#1E293B]/40" />
                  <input
                    type="text"
                    value={adminOffice}
                    onChange={(e) => setAdminOffice(e.target.value)}
                    className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Service Start Date
                </label>
                <input
                  type="date"
                  value={adminJoinedDate}
                  onChange={(e) => setAdminJoinedDate(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>

              <div className="flex flex-col justify-end">
                <p className="text-[11px] leading-relaxed text-[#1E293B]/60">
                  Admin can sign in using either the Admin Sign-In Email or Staff ID{' '}
                  <span className="font-mono font-semibold text-[#1E293B]">
                    {adminId || 'PUB-LIB-ADM-01'}
                  </span>
                  .
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B]">
                  Administrative Mandate & Responsibilities
                </label>
                <textarea
                  rows={3}
                  value={adminBio}
                  onChange={(e) => setAdminBio(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>
            </div>
          </form>

          {/* Admin Password Security Card */}
          <form
            onSubmit={handleChangePassword}
            className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#1E293B]/10 pb-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
                  <KeyRound className="h-4 w-4 text-amber-600" />
                  <span>Administrator Sign-In Security</span>
                </h3>
                <p className="mt-0.5 text-xs text-[#1E293B]/60">
                  Rotate your administrator console password independently from member accounts
                </p>
              </div>
            </div>

            {passwordError && (
              <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {passwordError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Current Password
                </label>
                <div className="relative mt-1">
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass((v) => !v)}
                    aria-label={showCurrentPass ? 'Hide current password' : 'Show current password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                  >
                    {showCurrentPass ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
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
                    type={showNewPass ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 4 chars"
                    className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass((v) => !v)}
                    aria-label={showNewPass ? 'Hide new password' : 'Show new password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                  >
                    {showNewPass ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Confirm Password
                </label>
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#0F172A] focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-[#1E293B]/55">
                Member passwords are managed separately on the Members directory page.
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#0F172A]/20 bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#0F172A] hover:text-white w-fit whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Update Admin Password</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Authority Scope, Policy Snapshot & Recent Audit Activity */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Administrator Authority & Access Scope
            </h3>
            <p className="mt-1 text-justify text-xs leading-relaxed text-[#1E293B]/60">
              Your console account holds full institutional oversight for{' '}
              {db.settings.libraryName}, separate from standard member borrowing profiles.
            </p>
            <ul className="mt-4 divide-y divide-[#1E293B]/10">
              {ADMIN_PERMISSIONS.map((perm) => (
                <li key={perm.title} className="flex items-start gap-2.5 py-3 first:pt-0 last:pb-0">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1E293B]">
                      {perm.title}
                    </p>
                    <p className="mt-0.5 text-justify text-[11px] leading-relaxed text-[#1E293B]/60">
                      {perm.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Active Library Policy Snapshot
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap"
              >
                <span>Edit Rules</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="border-t border-[#1E293B]/10 pt-2.5">
                <dt className="text-[#1E293B]/55">Standard Loan Period</dt>
                <dd className="mt-1 font-semibold tabular-nums text-[#1E293B]">
                  {db.settings.borrowingDurationDays} days
                </dd>
              </div>
              <div className="border-t border-[#1E293B]/10 pt-2.5">
                <dt className="text-[#1E293B]/55">Late Fine Rate</dt>
                <dd className="mt-1 font-semibold tabular-nums text-[#1E293B]">
                  {formatCurrency(
                    db.settings.fineRatePerDay,
                    db.settings.currencySymbol
                  )}
                  /day
                </dd>
              </div>
              <div className="border-t border-[#1E293B]/10 pt-2.5">
                <dt className="text-[#1E293B]/55">Member Quota Limit</dt>
                <dd className="mt-1 font-semibold tabular-nums text-[#1E293B]">
                  {db.settings.maxBooksPerMember} books
                </dd>
              </div>
              <div className="border-t border-[#1E293B]/10 pt-2.5">
                <dt className="text-[#1E293B]/55">Due Reminder Window</dt>
                <dd className="mt-1 font-semibold tabular-nums text-[#1E293B]">
                  {db.settings.notifications.reminderDaysBeforeDue} days prior
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="flex items-center justify-between border-b border-[#1E293B]/10 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Recent System Activity
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium text-[#4F46E5] hover:underline whitespace-nowrap"
              >
                View All
              </button>
            </div>
            {recentEvents.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-[#1E293B]/55">
                No recent system events recorded.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]/10">
                {recentEvents.map((ev) => (
                  <div key={ev.id} className="px-5 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold text-[#1E293B]">
                        {ev.title}
                      </p>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#1E293B]/50">
                        {formatDate(ev.timestamp.slice(0, 10))}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[#1E293B]/65">
                      {ev.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
