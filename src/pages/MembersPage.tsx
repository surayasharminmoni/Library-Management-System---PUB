import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Plus,
  Power,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Member, MemberStatus } from '../types/library';
import {
  computeLoanFine,
  downloadCSV,
  formatCurrency,
  formatDate,
  todayISO,
} from '../utils/libraryHelpers';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Pagination } from '../components/Pagination';
import { EmptyState } from '../components/EmptyState';
import { FollowUpMailModal } from '../components/FollowUpMailModal';

export function MembersPage() {
  const {
    db,
    session,
    addMember,
    updateMember,
    toggleMemberStatus,
    deleteMember,
    showToast,
  } = useLibrary();

  const today = todayISO();
  const isAdmin = session?.role === 'admin';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MemberStatus>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [viewingMember, setViewingMember] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState<Member | null>(null);
  const [deactivatingMember, setDeactivatingMember] = useState<Member | null>(null);
  const [activatingMember, setActivatingMember] = useState<Member | null>(null);
  const [followUpMember, setFollowUpMember] = useState<Member | null>(null);
  const [formError, setFormError] = useState('');

  const [fullName, setFullName] = useState('');
  const [memberCode, setMemberCode] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [semester, setSemester] = useState('');
  const [currentSession, setCurrentSession] = useState('');
  const [registrationDate, setRegistrationDate] = useState(today);
  const [status, setStatus] = useState<MemberStatus>('Active');
  const [password, setPassword] = useState('');
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [showProfilePassword, setShowProfilePassword] = useState(false);

  const getMemberMetrics = (memberId: string) => {
    const memberLoans = db.loans.filter((l) => l.memberId === memberId);
    const activeLoans = memberLoans.filter((l) => l.status === 'Issued');
    const unpaidReturnedDues = memberLoans
      .filter((l) => l.status === 'Returned' && !l.finePaid && l.fineAmount > 0)
      .reduce((sum, l) => sum + l.fineAmount, 0);
    const accruingOverdue = activeLoans.reduce(
      (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
      0
    );
    return {
      totalBorrowed: memberLoans.length,
      activeCount: activeLoans.length,
      unpaidReturnedDues,
      accruingOverdue,
      totalDues: unpaidReturnedDues + accruingOverdue,
    };
  };

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.members.filter((m) => {
      const matchesQ =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        (m.semester || '').toLowerCase().includes(q) ||
        (m.currentSession || '').toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' || m.status === statusFilter;
      return matchesQ && matchesStatus;
    });
  }, [db.members, search, statusFilter]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredMembers.length / pageSize)));
  const pagedMembers = filteredMembers.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const openAdd = () => {
    setEditingMember(null);
    const maxNum = db.members.reduce((max, m) => {
      const match = m.memberCode.match(/^MEM-(\d+)$/i);
      const num = match ? parseInt(match[1], 10) : 1000;
      return Math.max(max, Number.isNaN(num) ? 1000 : num);
    }, 1000);
    setFullName('');
    setMemberCode(`MEM-${maxNum + 1}`);
    setPhone('');
    setEmail('');
    setDepartment('');
    setSemester('');
    setCurrentSession('');
    setRegistrationDate(today);
    setStatus('Active');
    setPassword('');
    setShowFormPassword(false);
    setFormError('');
    setFormOpen(true);
  };

  const handleExportMembersCSV = () => {
    if (filteredMembers.length === 0) {
      showToast('info', 'No member records to export.');
      return;
    }
    const headers = [
      'Member ID',
      'Full Name',
      'Department',
      'Semester',
      'Current Session',
      'Email',
      'Phone',
      'Registration Date',
      'Status',
      'Active Books',
      'Outstanding Dues',
    ];
    const rows = filteredMembers.map((m) => {
      const metrics = getMemberMetrics(m.id);
      return [
        m.memberCode,
        m.fullName,
        m.department,
        m.semester || '—',
        m.currentSession || '—',
        m.email,
        m.phone,
        m.registrationDate,
        m.status,
        metrics.activeCount,
        metrics.totalDues.toFixed(2),
      ];
    });
    downloadCSV('pub-central-library-members.csv', headers, rows);
    showToast('success', `Exported ${filteredMembers.length} member record(s) to CSV.`);
  };

  const openEdit = (m: Member) => {
    setEditingMember(m);
    setFullName(m.fullName);
    setMemberCode(m.memberCode);
    setPhone(m.phone);
    setEmail(m.email);
    setDepartment(m.department);
    setSemester(m.semester || '');
    setCurrentSession(m.currentSession || '');
    setRegistrationDate(m.registrationDate);
    setStatus(m.status);
    setPassword(m.password || '');
    setShowFormPassword(false);
    setFormError('');
    setFormOpen(true);
  };

  const generateQuickPassword = () => {
    const codePart = Math.floor(1000 + Math.random() * 9000);
    setPassword(`lib${codePart}`);
    setShowFormPassword(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim() || !memberCode.trim() || !email.trim()) {
      setFormError('Full name, Member ID, and email address are required.');
      return;
    }
    const cleanPass = password.trim();
    if (!editingMember && cleanPass.length < 4) {
      setFormError('Please set a login password of at least 4 characters for this member.');
      return;
    }
    if (editingMember && cleanPass !== '' && cleanPass.length < 4) {
      setFormError('Password must be at least 4 characters.');
      return;
    }
    const cleanSemester = semester.trim();
    const cleanSession = currentSession.trim();
    const payload = {
      fullName: fullName.trim(),
      memberCode: memberCode.trim().toUpperCase(),
      phone: phone.trim() || '—',
      email: email.trim(),
      department: department.trim() || 'General',
      ...(cleanSemester ? { semester: cleanSemester } : {}),
      ...(cleanSession ? { currentSession: cleanSession } : {}),
      registrationDate,
      status,
      ...(cleanPass ? { password: cleanPass } : {}),
    };
    const res = editingMember
      ? updateMember(editingMember.id, payload)
      : addMember(payload);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setFormOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/35 to-violet-50/35 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Library Members Directory
          </h2>
          <p className="text-xs text-[#1E293B]/65">
            Manage member profiles, account status, active loans, and dues
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportMembersCSV}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-indigo-200/70 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-all hover:opacity-95 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Member</span>
          </button>
        </div>
      </div>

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
            placeholder="Search by name, member ID, email, or department..."
            className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1">
          {(['all', 'Active', 'Inactive'] as const).map((st) => (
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
              {st === 'all' ? 'All Members' : st}
            </button>
          ))}
        </div>
      </div>

      {filteredMembers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No members found"
          description="Register a new library member or adjust your search filters."
          actionLabel="Add Member"
          onAction={openAdd}
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-4 py-3.5">Member ID</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Active Books</th>
                  <th className="px-4 py-3.5 text-right">Outstanding Dues</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/10">
                {pagedMembers.map((m) => {
                  const metrics = getMemberMetrics(m.id);
                  return (
                    <tr key={m.id} className="hover:bg-[#F8FAFC]/80">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#1E293B]">
                          {m.fullName}
                        </p>
                        <p className="mt-0.5 text-xs text-[#1E293B]/60">
                          {m.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75 whitespace-nowrap">
                        {m.memberCode}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/80 whitespace-nowrap">
                        <p>{m.department}</p>
                        {(m.semester || m.currentSession) && (
                          <p className="mt-0.5 text-[11px] text-[#1E293B]/55">
                            {[
                              m.semester ? `Semester: ${m.semester}` : null,
                              m.currentSession ? `Session: ${m.currentSession}` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            m.status === 'Active'
                              ? 'text-emerald-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#1E293B]">
                        {metrics.activeCount}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {metrics.totalDues > 0 ? (
                          <span className="font-semibold text-rose-600">
                            {formatCurrency(
                              metrics.totalDues,
                              db.settings.currencySymbol
                            )}
                          </span>
                        ) : (
                          <span className="text-[#1E293B]/45">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setShowProfilePassword(false);
                              setViewingMember(m);
                            }}
                            aria-label={`View profile of ${m.fullName}`}
                            className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-[#4F46E5]/10 hover:text-[#4F46E5]"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => setFollowUpMember(m)}
                                title={`Send auto-generated follow-up email to ${m.email}`}
                                aria-label={`Send follow-up email to ${m.fullName}`}
                                className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-indigo-50 hover:text-[#4F46E5]"
                              >
                                <Mail className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(m)}
                                aria-label={`Edit ${m.fullName}`}
                                className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-[#4F46E5]/10 hover:text-[#4F46E5]"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (m.status === 'Active') {
                                    setDeactivatingMember(m);
                                  } else {
                                    setActivatingMember(m);
                                  }
                                }}
                                title={
                                  m.status === 'Active'
                                    ? 'Deactivate member'
                                    : 'Activate member'
                                }
                                aria-label={`Toggle status for ${m.fullName}`}
                                className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-[#4F46E5]/10 hover:text-[#4F46E5]"
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingMember(m)}
                                aria-label={`Remove ${m.fullName}`}
                                className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={safePage}
            totalItems={filteredMembers.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Add / Edit Member Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingMember ? 'Edit Member Profile' : 'Register New Member'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B]">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Suraya Sharmin Moni Sinthia"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Member / Student ID
              </label>
              <input
                type="text"
                required
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                placeholder="e.g., 0322310205101038"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm uppercase text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Department
              </label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Department of CSE, PUB"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Semester
              </label>
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="e.g., 8th"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Current Session
              </label>
              <input
                type="text"
                value={currentSession}
                onChange={(e) => setCurrentSession(e.target.value)}
                placeholder="e.g., Summer 26"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., suraya.sinthia@pundrauniversity.edu.bd"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Phone Number
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., +880 1313-377056"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Registration Date
              </label>
              <input
                type="date"
                required
                value={registrationDate}
                onChange={(e) => setRegistrationDate(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div className="sm:col-span-2 rounded-[12px] border border-indigo-100 bg-indigo-50/40 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                  <KeyRound className="h-3.5 w-3.5 text-[#4F46E5]" />
                  <span>
                    Member Login Password {editingMember ? '(Update)' : '(Required)'}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={generateQuickPassword}
                  className="text-[11px] font-semibold text-[#4F46E5] hover:underline"
                >
                  Auto-Generate
                </button>
              </div>
              <div className="relative mt-2">
                <input
                  type={showFormPassword ? 'text' : 'password'}
                  required={!editingMember}
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Set login password (min. 4 characters)"
                  className="w-full rounded-[10px] border border-indigo-200 bg-white py-2 pl-3 pr-10 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5]"
                />
                <button
                  type="button"
                  onClick={() => setShowFormPassword((s) => !s)}
                  aria-label={showFormPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#1E293B]/55 hover:text-[#4F46E5]"
                >
                  {showFormPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[#1E293B]/65">
                Member can sign in using Member ID{' '}
                <span className="font-mono font-semibold text-[#4F46E5]">
                  {memberCode.trim().toUpperCase() || 'MEM-XXXX'}
                </span>{' '}
                (or Email) and this password.
              </p>
            </div>
          </div>

          {formError && (
            <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white hover:bg-[#4F46E5]/90"
            >
              {editingMember ? 'Save Profile' : 'Register Member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Member Profile Modal */}
      <Modal
        open={Boolean(viewingMember)}
        onClose={() => setViewingMember(null)}
        title={viewingMember?.fullName || 'Member Profile'}
        subtitle={
          viewingMember
            ? `${viewingMember.memberCode} · ${viewingMember.department}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {viewingMember && (() => {
          const metrics = getMemberMetrics(viewingMember.id);
          const history = db.loans.filter(
            (l) => l.memberId === viewingMember.id
          );
          const memberPayments = db.payments.filter(
            (p) => p.memberId === viewingMember.id
          );
          const totalPaid = memberPayments
            .filter((p) => p.status === 'Paid')
            .reduce((s, p) => s + p.amount, 0);
          const overdueCount = history.filter(
            (l) =>
              l.status === 'Issued' &&
              computeLoanFine(l, db.settings.fineRatePerDay, today) > 0
          ).length;
          const initials = viewingMember.fullName
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('');

          return (
            <div className="space-y-5">
              {/* Header Identity Strip */}
              <div className="flex flex-col gap-3 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-indigo-50/40 to-sky-50/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#4F46E5] to-violet-600 text-sm font-bold text-white shadow-xs">
                    {initials}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#1E293B]">
                      {viewingMember.fullName}
                    </p>
                    <p className="font-mono text-xs text-[#1E293B]/65">
                      {viewingMember.memberCode} · {viewingMember.department}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingMember;
                        setViewingMember(null);
                        setFollowUpMember(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4F46E5]/90 w-fit whitespace-nowrap"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Follow-up Mail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingMember;
                        setViewingMember(null);
                        openEdit(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:border-indigo-200 hover:bg-indigo-50/50 w-fit whitespace-nowrap"
                    >
                      <Edit2 className="h-3.5 w-3.5 text-[#4F46E5]" />
                      <span>Edit Profile</span>
                    </button>
                  </div>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-[#1E293B]/55">Email Address</dt>
                  <dd className="mt-0.5 font-medium text-[#1E293B] break-all">
                    {viewingMember.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#1E293B]/55">Phone Number</dt>
                  <dd className="mt-0.5 font-medium text-[#1E293B]">
                    {viewingMember.phone}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#1E293B]/55">Account Status</dt>
                  <dd
                    className={`mt-0.5 font-semibold ${
                      viewingMember.status === 'Active' ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {viewingMember.status}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#1E293B]/55">Department</dt>
                  <dd className="mt-0.5 font-medium text-[#1E293B]">
                    {viewingMember.department}
                  </dd>
                </div>
                {viewingMember.semester && (
                  <div>
                    <dt className="text-[#1E293B]/55">Semester</dt>
                    <dd className="mt-0.5 font-medium text-[#1E293B]">
                      {viewingMember.semester}
                    </dd>
                  </div>
                )}
                {viewingMember.currentSession && (
                  <div>
                    <dt className="text-[#1E293B]/55">Current Session</dt>
                    <dd className="mt-0.5 font-medium text-[#1E293B]">
                      {viewingMember.currentSession}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-[#1E293B]/55">Registration Date</dt>
                  <dd className="mt-0.5 font-medium tabular-nums text-[#1E293B]">
                    {formatDate(viewingMember.registrationDate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#1E293B]/55">Borrowing Quota</dt>
                  <dd className="mt-0.5 font-mono font-medium tabular-nums text-[#4F46E5]">
                    {metrics.activeCount} / {db.settings.maxBooksPerMember} active
                  </dd>
                </div>
              </dl>

              {isAdmin && (
                <div className="flex flex-col gap-2 rounded-[10px] border border-indigo-100 bg-indigo-50/35 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold text-indigo-950">
                      Portal Login Credentials:
                    </span>
                    <span className="text-[#1E293B]/75">
                      ID:{' '}
                      <span className="font-mono font-semibold text-[#4F46E5]">
                        {viewingMember.memberCode}
                      </span>
                    </span>
                    <span className="text-[#1E293B]/75">
                      Password:{' '}
                      <span className="font-mono font-semibold text-[#1E293B]">
                        {showProfilePassword
                          ? viewingMember.password || 'Managed via UIMS Auth'
                          : '••••••••'}
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProfilePassword((s) => !s)}
                    className="inline-flex items-center gap-1 font-medium text-[#4F46E5] hover:underline w-fit"
                  >
                    {showProfilePassword ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Show Password</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 border-y border-[#1E293B]/10 py-3.5 text-center sm:grid-cols-5">
                <div>
                  <p className="text-[11px] text-[#1E293B]/55">Issued Now</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-[#4F46E5]">
                    {metrics.activeCount}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#1E293B]/55">Total Borrowed</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-sky-700">
                    {metrics.totalBorrowed}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#1E293B]/55">Overdue</p>
                  <p className={`mt-0.5 text-lg font-bold tabular-nums ${overdueCount > 0 ? 'text-rose-600' : 'text-[#1E293B]'}`}>
                    {overdueCount}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#1E293B]/55">Fines Paid</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700">
                    {formatCurrency(totalPaid, db.settings.currencySymbol)}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-[#1E293B]/55">
                    Outstanding Dues
                  </p>
                  <p className={`mt-0.5 text-lg font-bold tabular-nums ${metrics.totalDues > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {formatCurrency(
                      metrics.totalDues,
                      db.settings.currencySymbol
                    )}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#1E293B]">
                  Borrowing History ({history.length})
                </h4>
                {history.length === 0 ? (
                  <p className="mt-2 text-xs text-[#1E293B]/55">
                    No borrowing history recorded for this member.
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-[#1E293B]/10 rounded-[10px] border border-[#1E293B]/10">
                    {history.map((loan) => {
                      const book = db.books.find((b) => b.id === loan.bookId);
                      const fine = computeLoanFine(
                        loan,
                        db.settings.fineRatePerDay,
                        today
                      );
                      return (
                        <div
                          key={loan.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1E293B]">
                              {book?.title ?? 'Removed Book'}
                            </p>
                            <p className="text-[11px] text-[#1E293B]/60 tabular-nums">
                              Issued {formatDate(loan.issueDate)} · Due{' '}
                              {formatDate(loan.expectedReturnDate)}
                              {loan.actualReturnDate
                                ? ` · Returned ${formatDate(loan.actualReturnDate)}`
                                : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`font-semibold ${
                                loan.status === 'Returned'
                                  ? 'text-emerald-600'
                                  : 'text-[#4F46E5]'
                              }`}
                            >
                              {loan.status}
                            </p>
                            {fine > 0 && (
                              <p
                                className={`font-mono text-[11px] tabular-nums ${
                                  loan.finePaid ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {formatCurrency(
                                  fine,
                                  db.settings.currencySymbol
                                )}{' '}
                                {loan.finePaid ? 'Paid' : 'Unpaid'}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#1E293B]">
                  Payment History ({memberPayments.length})
                </h4>
                {memberPayments.length === 0 ? (
                  <p className="mt-2 text-xs text-[#1E293B]/55">
                    No payment records for this member.
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-[#1E293B]/10 rounded-[10px] border border-[#1E293B]/10">
                    {memberPayments.map((p) => {
                      const book = db.books.find((b) => b.id === p.bookId);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1E293B]">
                              {book?.title ?? 'Book'} ({p.referenceCode})
                            </p>
                            <p className="text-[11px] text-[#1E293B]/60">
                              {p.method} ·{' '}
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
                                p.status === 'Paid' ? 'text-emerald-600' : 'text-rose-600'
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
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(activatingMember)}
        onClose={() => setActivatingMember(null)}
        onConfirm={() => {
          if (activatingMember) toggleMemberStatus(activatingMember.id);
        }}
        title="Activate Member Account"
        message={`Are you sure you want to reactivate "${activatingMember?.fullName}" (${activatingMember?.memberCode})? This will restore their Member Portal sign-in and book borrowing privileges.`}
        confirmLabel="Activate Member"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(deactivatingMember)}
        onClose={() => setDeactivatingMember(null)}
        onConfirm={() => {
          if (deactivatingMember) toggleMemberStatus(deactivatingMember.id);
        }}
        title="Deactivate Member Account"
        message={`Are you sure you want to deactivate "${deactivatingMember?.fullName}" (${deactivatingMember?.memberCode})? Inactive members cannot borrow new books or sign in until reactivated.`}
        confirmLabel="Deactivate Member"
        variant="warning"
      />

      <ConfirmDialog
        open={Boolean(deletingMember)}
        onClose={() => setDeletingMember(null)}
        onConfirm={() => {
          if (deletingMember) deleteMember(deletingMember.id);
        }}
        title="Remove Member"
        message={`Remove "${deletingMember?.fullName}" (${deletingMember?.memberCode})? Members with active borrowed books or unpaid dues cannot be deleted.`}
        confirmLabel="Remove Member"
      />

      {isAdmin && (
        <FollowUpMailModal
          open={Boolean(followUpMember)}
          onClose={() => setFollowUpMember(null)}
          initialMemberId={followUpMember?.id}
        />
      )}
    </div>
  );
}
