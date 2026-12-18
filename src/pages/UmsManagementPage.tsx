import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  GraduationCap,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type {
  IssuedOtpResponse,
  UmsCheckResult,
  UmsDirectoryStudentRow,
  UmsDirectoryTeacherRow,
  UmsDirectoryUserRow,
  VerificationStatus,
} from '../types/library';
import { Modal } from '../components/Modal';

type UmsTab = 'accounts' | 'students' | 'teachers' | 'structure';

function ModalStepLabel({
  step,
  label,
  unlocked,
  completed,
}: {
  step: number;
  label: string;
  unlocked: boolean;
  completed: boolean;
}) {
  return (
    <div className="mb-1 flex items-center justify-between gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
          unlocked ? 'text-slate-800' : 'text-slate-400'
        }`}
      >
        <span
          className={`inline-flex h-4.5 w-4.5 items-center justify-center rounded font-mono text-[10px] font-bold tabular-nums ${
            completed
              ? 'bg-emerald-600 text-white'
              : unlocked
              ? 'bg-[#1D4ED8] text-white'
              : 'bg-slate-200 text-slate-500'
          }`}
        >
          {step}
        </span>
        <span>{label}</span>
      </span>
      {!unlocked ? (
        <Lock className="h-3 w-3 text-slate-400" />
      ) : completed ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
      ) : null}
    </div>
  );
}

export function UmsManagementPage() {
  const { taxonomy, apiFetch, refreshTaxonomy, checkUmsId } = useAuth();
  const { showToast } = useLibrary();

  const [activeTab, setActiveTab] = useState<UmsTab>('accounts');
  const [users, setUsers] = useState<UmsDirectoryUserRow[]>([]);
  const [students, setStudents] = useState<UmsDirectoryStudentRow[]>([]);
  const [teachers, setTeachers] = useState<UmsDirectoryTeacherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [directorySearch, setDirectorySearch] = useState('');

  // Live UIMS ID Verification Lookup
  const [verifyRole, setVerifyRole] = useState<'student' | 'teacher'>('student');
  const [verifyIdInput, setVerifyIdInput] = useState('');
  const [verifyingId, setVerifyingId] = useState(false);
  const [verifyLookupResult, setVerifyLookupResult] = useState<UmsCheckResult | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Add Student Modal (strict cascading: Faculty -> Department -> Program -> Batch -> Section -> Status)
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [stId, setStId] = useState('');
  const [stName, setStName] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stFatherName, setStFatherName] = useState('');
  const [stFatherPhone, setStFatherPhone] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stFacultyId, setStFacultyId] = useState('');
  const [stDeptId, setStDeptId] = useState('');
  const [stProgramId, setStProgramId] = useState('');
  const [stBatchId, setStBatchId] = useState('');
  const [stSection, setStSection] = useState('');
  const [stStatus, setStStatus] = useState<'' | 'Active' | 'Inactive' | 'Graduated' | 'Suspended'>('');
  const [modalError, setModalError] = useState('');

  // Add Teacher Modal (strict cascading: Faculty -> Department -> Designation -> Status)
  const [addTeacherOpen, setAddTeacherOpen] = useState(false);
  const [tcId, setTcId] = useState('');
  const [tcName, setTcName] = useState('');
  const [tcFacultyId, setTcFacultyId] = useState('');
  const [tcDeptId, setTcDeptId] = useState('');
  const [tcDesignation, setTcDesignation] = useState('');
  const [tcEmail, setTcEmail] = useState('');
  const [tcPhone, setTcPhone] = useState('');
  const [tcStatus, setTcStatus] = useState<'' | 'Active' | 'On Leave' | 'Inactive'>('');

  // Admin One-Time Password (OTP) Modal state
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpRole, setOtpRole] = useState<'' | 'student' | 'teacher'>('');
  const [otpUniversityId, setOtpUniversityId] = useState('');
  const [otpExpiryHours, setOtpExpiryHours] = useState('24');
  const [issuingOtp, setIssuingOtp] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [issuedOtp, setIssuedOtp] = useState<IssuedOtpResponse | null>(null);
  const [otpCopied, setOtpCopied] = useState(false);

  const loadDirectory = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setError('');
    try {
      const data = await apiFetch<{
        users: UmsDirectoryUserRow[];
        teachers: UmsDirectoryTeacherRow[];
        students: UmsDirectoryStudentRow[];
      }>('/api/ums/directory');
      setUsers(data.users);
      setTeachers(data.teachers);
      setStudents(data.students);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to load UIMS directory.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadDirectory();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadDirectory(true);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [loadDirectory]);

  // Strict cascading lists for Add Student
  const stDepartments = useMemo(() => {
    if (!taxonomy || !stFacultyId) return [];
    return taxonomy.departments.filter((d) => String(d.faculty_id) === stFacultyId);
  }, [taxonomy, stFacultyId]);

  const stPrograms = useMemo(() => {
    if (!taxonomy || !stDeptId) return [];
    return taxonomy.programs.filter((p) => String(p.department_id) === stDeptId);
  }, [taxonomy, stDeptId]);

  const stBatches = useMemo(() => {
    if (!taxonomy || !stProgramId) return [];
    return taxonomy.batches.filter((b) => String(b.program_id) === stProgramId);
  }, [taxonomy, stProgramId]);

  // Strict cascading list for Add Teacher
  const tcDepartments = useMemo(() => {
    if (!taxonomy || !tcFacultyId) return [];
    return taxonomy.departments.filter((d) => String(d.faculty_id) === tcFacultyId);
  }, [taxonomy, tcFacultyId]);

  const filteredStudents = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.student_id.toLowerCase().includes(q) ||
        s.full_name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.father_name.toLowerCase().includes(q) ||
        (s.mother_name || '').toLowerCase().includes(q) ||
        s.program_name.toLowerCase().includes(q) ||
        s.batch_name.toLowerCase().includes(q) ||
        s.department_name.toLowerCase().includes(q)
    );
  }, [students, directorySearch]);

  const filteredTeachers = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.teacher_id.toLowerCase().includes(q) ||
        (t.short_code || '').toLowerCase().includes(q) ||
        t.full_name.toLowerCase().includes(q) ||
        t.designation.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.phone.toLowerCase().includes(q) ||
        t.department_name.toLowerCase().includes(q) ||
        (t.office || '').toLowerCase().includes(q)
    );
  }, [teachers, directorySearch]);

  const handleUpdateVerification = async (userId: number, verificationStatus: VerificationStatus) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/ums/users/${userId}/verification`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus }),
      });
      showToast('success', res.message);
      await loadDirectory();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleLiveUimsCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = verifyIdInput.trim();
    if (cleaned.length < 3) return;
    setVerifyingId(true);
    try {
      const res = await checkUmsId(verifyRole, cleaned);
      setVerifyLookupResult(res);
    } finally {
      setVerifyingId(false);
    }
  };

  const handleUpdateStudentStatus = async (studentId: string, status: string) => {
    setUpdatingStatusId(`student:${studentId}`);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/ums/students/${encodeURIComponent(studentId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      showToast('success', res.message);
      await loadDirectory(true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleUpdateTeacherStatus = async (teacherId: string, status: string) => {
    setUpdatingStatusId(`teacher:${teacherId}`);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/ums/teachers/${encodeURIComponent(teacherId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      showToast('success', res.message);
      await loadDirectory(true);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const openAddStudent = () => {
    setModalError('');
    setStId('');
    setStName('');
    setStPhone('');
    setStFatherName('');
    setStFatherPhone('');
    setStEmail('');
    setStFacultyId('');
    setStDeptId('');
    setStProgramId('');
    setStBatchId('');
    setStSection('');
    setStStatus('');
    setAddStudentOpen(true);
  };

  const openAddTeacher = () => {
    setModalError('');
    setTcId('');
    setTcName('');
    setTcFacultyId('');
    setTcDeptId('');
    setTcDesignation('');
    setTcEmail('');
    setTcPhone('');
    setTcStatus('');
    setAddTeacherOpen(true);
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stProgramId || !stBatchId || !stSection || !stStatus) return;
    setModalError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/ums/students', {
        method: 'POST',
        body: JSON.stringify({
          studentId: stId,
          fullName: stName,
          phone: stPhone,
          fatherName: stFatherName,
          fatherPhone: stFatherPhone,
          email: stEmail,
          programId: Number(stProgramId),
          batchId: Number(stBatchId),
          section: stSection,
          status: stStatus,
        }),
      });
      showToast('success', res.message);
      setAddStudentOpen(false);
      await Promise.all([loadDirectory(), refreshTaxonomy()]);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to add student.');
    }
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tcDeptId || !tcDesignation || !tcStatus) return;
    setModalError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/ums/teachers', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: tcId,
          fullName: tcName,
          departmentId: Number(tcDeptId),
          designation: tcDesignation,
          email: tcEmail,
          phone: tcPhone,
          status: tcStatus,
        }),
      });
      showToast('success', res.message);
      setAddTeacherOpen(false);
      await loadDirectory();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to add teacher.');
    }
  };

  const openOtpModal = (preset?: { role: 'student' | 'teacher'; universityId: string }) => {
    setOtpError('');
    setIssuedOtp(null);
    setOtpCopied(false);
    setOtpExpiryHours('24');
    if (preset) {
      setOtpRole(preset.role);
      setOtpUniversityId(preset.universityId);
    } else {
      setOtpRole('');
      setOtpUniversityId('');
    }
    setOtpModalOpen(true);
  };

  const issueOtpFor = async (
    role: 'student' | 'teacher',
    universityId: string,
    expiresInHours = 24
  ) => {
    setOtpError('');
    setOtpCopied(false);
    setIssuingOtp(true);
    try {
      const res = await apiFetch<IssuedOtpResponse>('/api/ums/otp/issue', {
        method: 'POST',
        body: JSON.stringify({
          role,
          universityId: universityId.trim(),
          expiresInHours,
        }),
      });
      setIssuedOtp(res);
      setOtpRole(res.role);
      setOtpUniversityId(res.universityId);
      setOtpModalOpen(true);
      showToast('success', res.message);
      await loadDirectory();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to issue One-Time Password.';
      setOtpError(msg);
      if (!otpModalOpen) {
        showToast('error', msg);
      }
    } finally {
      setIssuingOtp(false);
    }
  };

  const handleOtpFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpRole || otpUniversityId.trim().length < 3) return;
    await issueOtpFor(otpRole, otpUniversityId.trim(), Number(otpExpiryHours) || 24);
  };

  const handleCopyOtp = async () => {
    if (!issuedOtp) return;
    try {
      await navigator.clipboard.writeText(issuedOtp.otp);
      setOtpCopied(true);
      showToast('success', 'One-Time Password copied to clipboard.');
      setTimeout(() => setOtpCopied(false), 2000);
    } catch {
      showToast('info', 'Select and copy the One-Time Password above.');
    }
  };

  const pendingCount = users.filter((u) => u.verification_status === 'Pending').length;

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-bold tracking-tight text-slate-900">
          UIMS Directory &amp; Verification
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openOtpModal()}
            className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132F55] whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Issue OTP</span>
          </button>
          <button
            type="button"
            onClick={openAddStudent}
            className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add UIMS Student</span>
          </button>
          <button
            type="button"
            onClick={openAddTeacher}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>Add UIMS Teacher</span>
          </button>
        </div>
      </div>

      {/* Live UIMS ID Verification Lookup */}
      <form
        onSubmit={(e) => void handleLiveUimsCheck(e)}
        className="rounded-[12px] border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 shrink-0">
            <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" />
            <span className="text-xs font-semibold text-slate-900">
              Live UIMS ID Verification
            </span>
          </div>
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <select
              value={verifyRole}
              onChange={(e) => {
                setVerifyRole(e.target.value as 'student' | 'teacher');
                setVerifyLookupResult(null);
              }}
              aria-label="Role for UIMS check"
              className="rounded-[8px] border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#1D4ED8] focus:bg-white"
            >
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
            </select>
            <input
              type="text"
              value={verifyIdInput}
              onChange={(e) => {
                setVerifyIdInput(e.target.value);
                setVerifyLookupResult(null);
              }}
              placeholder={
                verifyRole === 'student'
                  ? 'Enter UIMS Student ID to verify...'
                  : 'Enter UIMS Teacher ID to verify...'
              }
              className="flex-1 min-w-[200px] rounded-[8px] border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
            <button
              type="submit"
              disabled={verifyingId || verifyIdInput.trim().length < 3}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{verifyingId ? 'Checking UIMS...' : 'Verify in UIMS'}</span>
            </button>
          </div>
        </div>

        {verifyLookupResult && (
          <div
            className={`flex flex-col gap-2 rounded-[10px] border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
              verifyLookupResult.status === 'Verified'
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                : verifyLookupResult.status === 'Pending'
                ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                : 'border-rose-200 bg-rose-50/70 text-rose-900'
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold">
                {verifyLookupResult.status} — {verifyLookupResult.message}
              </p>
              {verifyLookupResult.profile && (
                <p className="text-[11px] opacity-90">
                  <span className="font-semibold">{verifyLookupResult.profile.fullName}</span> (
                  <span className="font-mono">{verifyLookupResult.profile.universityId}</span>) ·{' '}
                  {verifyLookupResult.profile.departmentName}
                  {verifyLookupResult.profile.programName
                    ? ` · ${verifyLookupResult.profile.programName}`
                    : ''}
                  {verifyLookupResult.profile.batchName
                    ? ` · ${verifyLookupResult.profile.batchName}`
                    : ''}{' '}
                  · UIMS Status: <span className="font-semibold">{verifyLookupResult.profile.umsStatus}</span>
                  {verifyLookupResult.alreadyRegistered
                    ? ` · Portal Account: ${verifyLookupResult.existingVerificationStatus || 'Registered'}`
                    : ' · Not yet activated on portal'}
                </p>
              )}
            </div>
            {verifyLookupResult.profile &&
              verifyLookupResult.profile.umsStatus !== 'Suspended' && (
                <button
                  type="button"
                  disabled={issuingOtp}
                  onClick={() =>
                    void issueOtpFor(verifyRole, verifyLookupResult.profile!.universityId)
                  }
                  className="inline-flex items-center gap-1 rounded-[7px] bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#132F55] whitespace-nowrap shrink-0 w-fit"
                >
                  <KeyRound className="h-3 w-3" />
                  <span>Issue OTP</span>
                </button>
              )}
          </div>
        )}
      </form>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-slate-200 bg-white p-1 w-fit">
        {(
          [
            { id: 'accounts', label: `Account Verification (${users.length})` },
            { id: 'students', label: `UIMS Students (${students.length})` },
            { id: 'teachers', label: `UIMS Teachers (${teachers.length})` },
            { id: 'structure', label: 'Academic Structure' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-[8px] px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#1D4ED8] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading...
        </div>
      ) : (
        <>
          {/* TAB 1: Registered Users & Verification Approval */}
          {activeTab === 'accounts' && (
            <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                <span className="text-xs font-semibold text-slate-900">
                  Registered Portal Accounts
                </span>
                <span className="text-xs font-semibold text-amber-700 tabular-nums">
                  {pendingCount} pending approval
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">University ID</th>
                      <th className="px-4 py-3">Name &amp; Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Department / Program</th>
                      <th className="px-4 py-3">UIMS Record</th>
                      <th className="px-4 py-3">Verification Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {users.map((u) => {
                      const canVerifyInUims =
                        u.role === 'admin' ||
                        (Boolean(u.ums_record_found) && u.ums_status !== 'Suspended');
                      return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {u.university_id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-slate-900">{u.full_name}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium capitalize text-slate-800">
                          {u.role}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {u.department_name || 'Central Library'}
                          {u.batch_name ? ` · ${u.batch_name}` : ''}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                          {u.role === 'admin' ? (
                            <span className="text-slate-500">System Account</span>
                          ) : u.ums_record_found ? (
                            <span
                              className={
                                u.ums_status === 'Active'
                                  ? 'text-emerald-700'
                                  : u.ums_status === 'Suspended'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                              }
                            >
                              Matched · {u.ums_status || 'Active'}
                            </span>
                          ) : (
                            <span className="text-rose-700">Not in UIMS</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                          {u.verification_status === 'Verified' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Verified
                            </span>
                          ) : u.verification_status === 'Pending' ? (
                            <span className="inline-flex items-center gap-1 text-amber-700">
                              <Clock className="h-3.5 w-3.5" />
                              Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-700">
                              <XCircle className="h-3.5 w-3.5" />
                              Rejected
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {u.role === 'admin' ? (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              System Admin
                            </span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={issuingOtp || !canVerifyInUims}
                                title={
                                  !canVerifyInUims
                                    ? 'Account must match a non-suspended UIMS record'
                                    : undefined
                                }
                                onClick={() =>
                                  void issueOtpFor(
                                    u.role === 'teacher' ? 'teacher' : 'student',
                                    u.university_id
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-[7px] border border-[#1D4ED8]/30 bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#1D4ED8] hover:bg-blue-100 disabled:opacity-45 whitespace-nowrap"
                              >
                                <KeyRound className="h-3 w-3" />
                                <span>{u.active_otp_expires_at ? 'Reissue OTP' : 'Issue OTP'}</span>
                              </button>
                              {u.verification_status !== 'Verified' && (
                                <button
                                  type="button"
                                  disabled={!canVerifyInUims}
                                  title={
                                    !canVerifyInUims
                                      ? 'Cannot verify: no active UIMS record found'
                                      : 'Approve & verify against UIMS'
                                  }
                                  onClick={() => void handleUpdateVerification(u.id, 'Verified')}
                                  className="rounded-[7px] bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-45"
                                >
                                  Verify
                                </button>
                              )}
                              {u.verification_status !== 'Pending' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateVerification(u.id, 'Pending')}
                                  className="rounded-[7px] border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                                >
                                  Set Pending
                                </button>
                              )}
                              {u.verification_status !== 'Rejected' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateVerification(u.id, 'Rejected')}
                                  className="rounded-[7px] border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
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

          {/* TAB 2: UIMS Students */}
          {activeTab === 'students' && (
            <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
              <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-slate-600 tabular-nums">
                  Showing <span className="font-semibold text-slate-900">{filteredStudents.length}</span> of {students.length} UIMS students
                </p>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    placeholder="Filter by ID, name, batch, phone..."
                    className="w-full rounded-[8px] border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">Student ID</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Parents&apos; Details</th>
                      <th className="px-4 py-3">Program / Batch / Sec</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">One-Time Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredStudents.map((s) => (
                      <tr key={s.student_id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#1D4ED8] whitespace-nowrap">
                          {s.student_id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-slate-900">{s.full_name}</p>
                          <p className="text-[11px] text-slate-500">{s.email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                          {s.phone}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-slate-900">
                            F: {s.father_name}{' '}
                            <span className="font-mono text-[11px] font-normal tabular-nums text-slate-500">
                              ({s.father_phone})
                            </span>
                          </p>
                          {s.mother_name && (
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              M: {s.mother_name}
                              {s.mother_phone ? (
                                <span className="font-mono tabular-nums text-slate-500">
                                  {' '}({s.mother_phone})
                                </span>
                              ) : null}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {s.program_name} · {s.batch_name} · Sec {s.section}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                          <select
                            aria-label={`UIMS status for ${s.full_name}`}
                            disabled={updatingStatusId === `student:${s.student_id}`}
                            value={s.status}
                            onChange={(e) =>
                              void handleUpdateStudentStatus(s.student_id, e.target.value)
                            }
                            className={`rounded-[7px] border border-slate-200 bg-white px-2 py-1 text-xs font-semibold outline-none focus:border-[#1D4ED8] ${
                              s.status === 'Active'
                                ? 'text-emerald-700'
                                : s.status === 'Graduated'
                                ? 'text-[#1D4ED8]'
                                : s.status === 'Suspended'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Graduated">Graduated</option>
                            <option value="Suspended">Suspended</option>
                          </select>
                          {s.active_otp_expires_at ? (
                            <p className="mt-0.5 text-[11px] font-medium text-[#1D4ED8]">OTP Active</p>
                          ) : s.is_registered ? (
                            <p className="mt-0.5 text-[11px] font-normal text-slate-500">Account Active</p>
                          ) : null}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={issuingOtp}
                            onClick={() => void issueOtpFor('student', s.student_id)}
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[#1D4ED8]/30 bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100 whitespace-nowrap"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>{s.active_otp_expires_at ? 'Reissue OTP' : 'Issue OTP'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: UIMS Teachers */}
          {activeTab === 'teachers' && (
            <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
              <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-slate-600 tabular-nums">
                  Showing <span className="font-semibold text-slate-900">{filteredTeachers.length}</span> of {teachers.length} UIMS teachers
                </p>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    placeholder="Filter by ID, code, name, dept..."
                    className="w-full rounded-[8px] border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">Teacher ID</th>
                      <th className="px-4 py-3">Name &amp; Designation</th>
                      <th className="px-4 py-3">Department &amp; Office</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">One-Time Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredTeachers.map((t) => (
                      <tr key={t.teacher_id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#1D4ED8] whitespace-nowrap">
                          <span>{t.teacher_id}</span>
                          {t.short_code && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {t.short_code}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-slate-900">{t.full_name}</p>
                          <p className="text-[11px] text-slate-500">{t.designation}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-medium text-slate-900">{t.department_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {t.office || t.faculty_name}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{t.email}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                          {t.phone}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                          <select
                            aria-label={`UIMS status for ${t.full_name}`}
                            disabled={updatingStatusId === `teacher:${t.teacher_id}`}
                            value={t.status}
                            onChange={(e) =>
                              void handleUpdateTeacherStatus(t.teacher_id, e.target.value)
                            }
                            className={`rounded-[7px] border border-slate-200 bg-white px-2 py-1 text-xs font-semibold outline-none focus:border-[#1D4ED8] ${
                              t.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            <option value="Active">Active</option>
                            <option value="On Leave">On Leave</option>
                            <option value="Inactive">Inactive</option>
                          </select>
                          {t.active_otp_expires_at ? (
                            <p className="mt-0.5 text-[11px] font-medium text-[#1D4ED8]">OTP Active</p>
                          ) : t.is_registered ? (
                            <p className="mt-0.5 text-[11px] font-normal text-slate-500">Account Active</p>
                          ) : null}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={issuingOtp}
                            onClick={() => void issueOtpFor('teacher', t.teacher_id)}
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[#1D4ED8]/30 bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100 whitespace-nowrap"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>{t.active_otp_expires_at ? 'Reissue OTP' : 'Issue OTP'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Academic Relational Hierarchy */}
          {activeTab === 'structure' && taxonomy && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {taxonomy.faculties.map((fac) => {
                const depts = taxonomy.departments.filter((d) => d.faculty_id === fac.id);
                return (
                  <div
                    key={fac.id}
                    className="rounded-[12px] border border-slate-200 bg-white p-5 space-y-4"
                  >
                    <div className="flex items-start gap-2.5 border-b border-slate-200 pb-3">
                      <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                      <div>
                        <p className="font-mono text-[11px] font-semibold text-[#1D4ED8]">
                          {fac.code} · {depts.length} {depts.length === 1 ? 'Department' : 'Departments'}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900">{fac.name}</h3>
                        <p className="text-[11px] text-slate-500">Dean: {fac.dean_name}</p>
                      </div>
                    </div>

                    <div className="space-y-3.5">
                      {depts.map((dept) => {
                        const progs = taxonomy.programs.filter((p) => p.department_id === dept.id);
                        return (
                          <div key={dept.id} className="space-y-1.5 text-xs">
                            <p className="font-semibold text-slate-900">
                              {dept.name} ({dept.code})
                            </p>
                            {progs.map((prog) => {
                              const batches = taxonomy.batches.filter(
                                (b) => b.program_id === prog.id
                              );
                              return (
                                <div key={prog.id} className="border-l-2 border-slate-200 pl-3 text-slate-600">
                                  <p className="font-medium text-slate-800">
                                    {prog.name}
                                    {prog.stream && prog.stream !== 'Regular' ? (
                                      <span className="ml-1.5 font-mono text-[10px] font-semibold text-[#1D4ED8]">
                                        [{prog.stream} Stream]
                                      </span>
                                    ) : null}
                                    <span className="text-slate-400"> · {prog.degree_level}</span>
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    Batches:{' '}
                                    {batches.length > 0
                                      ? batches.map((b) => b.batch_name).join(', ')
                                      : 'None'}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Add UIMS Student Modal (Strict Sequential Academic Fields) */}
      <Modal
        open={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        title="Add UIMS Student"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleCreateStudent(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Student ID</label>
              <input
                type="text"
                required
                value={stId}
                onChange={(e) => setStId(e.target.value)}
                placeholder="e.g., 0322410205101099"
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Full Name</label>
              <input
                type="text"
                required
                value={stName}
                onChange={(e) => setStName(e.target.value)}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Phone Number</label>
              <input
                type="text"
                required
                value={stPhone}
                onChange={(e) => setStPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Email</label>
              <input
                type="email"
                required
                value={stEmail}
                onChange={(e) => setStEmail(e.target.value)}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Father&apos;s Name</label>
              <input
                type="text"
                required
                value={stFatherName}
                onChange={(e) => setStFatherName(e.target.value)}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Father&apos;s Phone</label>
              <input
                type="text"
                required
                value={stFatherPhone}
                onChange={(e) => setStFatherPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <ModalStepLabel
                step={1}
                label="Faculty"
                unlocked={true}
                completed={stFacultyId !== ''}
              />
              <select
                required
                value={stFacultyId}
                onChange={(e) => {
                  setStFacultyId(e.target.value);
                  setStDeptId('');
                  setStProgramId('');
                  setStBatchId('');
                  setStSection('');
                  setStStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Faculty</option>
                {taxonomy?.faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={2}
                label="Department"
                unlocked={stFacultyId !== ''}
                completed={stDeptId !== ''}
              />
              <select
                required
                disabled={!stFacultyId}
                value={stDeptId}
                onChange={(e) => {
                  setStDeptId(e.target.value);
                  setStProgramId('');
                  setStBatchId('');
                  setStSection('');
                  setStStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Department</option>
                {stDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={3}
                label="Program / Stream"
                unlocked={stDeptId !== ''}
                completed={stProgramId !== ''}
              />
              <select
                required
                disabled={!stDeptId}
                value={stProgramId}
                onChange={(e) => {
                  setStProgramId(e.target.value);
                  setStBatchId('');
                  setStSection('');
                  setStStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Program / Stream</option>
                {stPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={4}
                label="Batch"
                unlocked={stProgramId !== ''}
                completed={stBatchId !== ''}
              />
              <select
                required
                disabled={!stProgramId}
                value={stBatchId}
                onChange={(e) => {
                  setStBatchId(e.target.value);
                  setStSection('');
                  setStStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Batch</option>
                {stBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batch_name} ({b.intake_session})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={5}
                label="Section"
                unlocked={stBatchId !== ''}
                completed={stSection !== ''}
              />
              <select
                required
                disabled={!stBatchId}
                value={stSection}
                onChange={(e) => {
                  setStSection(e.target.value);
                  setStStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Section</option>
                <option value="A">Section A</option>
                <option value="B">Section B</option>
                <option value="C">Section C</option>
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={6}
                label="Status"
                unlocked={stSection !== ''}
                completed={stStatus !== ''}
              />
              <select
                required
                disabled={!stSection}
                value={stStatus}
                onChange={(e) =>
                  setStStatus(
                    e.target.value as '' | 'Active' | 'Inactive' | 'Graduated' | 'Suspended'
                  )
                }
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Graduated">Graduated</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          {modalError && (
            <p className="rounded-[9px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {modalError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setAddStudentOpen(false)}
              className="rounded-[9px] border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!stStatus}
              className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Save UIMS Student</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Add UIMS Teacher Modal (Strict Sequential Academic Fields) */}
      <Modal
        open={addTeacherOpen}
        onClose={() => setAddTeacherOpen(false)}
        title="Add UIMS Teacher"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleCreateTeacher(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Teacher ID</label>
              <input
                type="text"
                required
                value={tcId}
                onChange={(e) => setTcId(e.target.value)}
                placeholder="e.g., PUB-T-1010"
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Full Name</label>
              <input
                type="text"
                required
                value={tcName}
                onChange={(e) => setTcName(e.target.value)}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <ModalStepLabel
                step={1}
                label="Faculty"
                unlocked={true}
                completed={tcFacultyId !== ''}
              />
              <select
                required
                value={tcFacultyId}
                onChange={(e) => {
                  setTcFacultyId(e.target.value);
                  setTcDeptId('');
                  setTcDesignation('');
                  setTcStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Faculty</option>
                {taxonomy?.faculties.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={2}
                label="Department"
                unlocked={tcFacultyId !== ''}
                completed={tcDeptId !== ''}
              />
              <select
                required
                disabled={!tcFacultyId}
                value={tcDeptId}
                onChange={(e) => {
                  setTcDeptId(e.target.value);
                  setTcDesignation('');
                  setTcStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Department</option>
                {tcDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={3}
                label="Designation"
                unlocked={tcDeptId !== ''}
                completed={tcDesignation !== ''}
              />
              <select
                required
                disabled={!tcDeptId}
                value={tcDesignation}
                onChange={(e) => {
                  setTcDesignation(e.target.value);
                  setTcStatus('');
                }}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Designation</option>
                <option value="Professor & Head">Professor &amp; Head</option>
                <option value="Professor">Professor</option>
                <option value="Associate Professor">Associate Professor</option>
                <option value="Assistant Professor">Assistant Professor</option>
                <option value="Senior Lecturer">Senior Lecturer</option>
                <option value="Lecturer">Lecturer</option>
              </select>
            </div>

            <div>
              <ModalStepLabel
                step={4}
                label="Status"
                unlocked={tcDesignation !== ''}
                completed={tcStatus !== ''}
              />
              <select
                required
                disabled={!tcDesignation}
                value={tcStatus}
                onChange={(e) =>
                  setTcStatus(e.target.value as '' | 'Active' | 'On Leave' | 'Inactive')
                }
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="">Select Status</option>
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Email</label>
              <input
                type="email"
                required
                value={tcEmail}
                onChange={(e) => setTcEmail(e.target.value)}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Phone</label>
              <input
                type="text"
                required
                value={tcPhone}
                onChange={(e) => setTcPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {modalError && (
            <p className="rounded-[9px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {modalError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setAddTeacherOpen(false)}
              className="rounded-[9px] border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!tcStatus}
              className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Save UIMS Teacher</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin One-Time Password (OTP) Modal */}
      <Modal
        open={otpModalOpen}
        onClose={() => {
          setOtpModalOpen(false);
          setIssuedOtp(null);
          setOtpError('');
        }}
        title="One-Time Password (OTP)"
        maxWidthClass="max-w-md"
      >
        {issuedOtp ? (
          <div className="space-y-4">
            <div className="rounded-[10px] border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">{issuedOtp.fullName}</p>
              <p>
                <span className="font-mono font-semibold text-[#1D4ED8]">
                  {issuedOtp.universityId}
                </span>{' '}
                · <span className="capitalize">{issuedOtp.role}</span> · {issuedOtp.departmentName}
              </p>
              <p className="text-[11px] text-slate-500">{issuedOtp.email}</p>
            </div>

            <div className="rounded-[12px] border border-[#1D4ED8]/30 bg-[#EFF6FF] p-5 text-center space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">One-Time Password</p>
              <p className="font-mono text-2xl font-bold tracking-[0.18em] text-[#0B1F3A] select-all tabular-nums">
                {issuedOtp.otp}
              </p>
              <p className="text-[11px] text-slate-600">
                Valid for {issuedOtp.expiresInHours}{' '}
                {issuedOtp.expiresInHours === 1 ? 'hour' : 'hours'} · Single use only
              </p>
              <div className="pt-1 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyOtp()}
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  {otpCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{otpCopied ? 'Copied' : 'Copy OTP'}</span>
                </button>
                <button
                  type="button"
                  disabled={issuingOtp}
                  onClick={() =>
                    void issueOtpFor(issuedOtp.role, issuedOtp.universityId, issuedOtp.expiresInHours)
                  }
                  className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-600">
              Share this code with the user. They can open{' '}
              <span className="font-semibold text-slate-900">OTP Verify</span> on the login page to
              verify their ID and set a new password.
            </p>

            <div className="flex justify-end border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => {
                  setOtpModalOpen(false);
                  setIssuedOtp(null);
                }}
                className="rounded-[9px] bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132F55]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleOtpFormSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <ModalStepLabel
                step={1}
                label="Role"
                unlocked={true}
                completed={otpRole !== ''}
              />
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'student', label: 'Student' },
                    { id: 'teacher', label: 'Teacher' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setOtpRole(opt.id);
                      setOtpUniversityId('');
                      setOtpError('');
                    }}
                    className={`rounded-[9px] border px-3 py-2 text-xs font-semibold transition-colors ${
                      otpRole === opt.id
                        ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <ModalStepLabel
                step={2}
                label={otpRole === 'teacher' ? 'Teacher ID' : 'Student ID'}
                unlocked={otpRole !== ''}
                completed={otpUniversityId.trim().length >= 3}
              />
              <input
                type="text"
                required
                disabled={!otpRole}
                value={otpUniversityId}
                onChange={(e) => {
                  setOtpUniversityId(e.target.value);
                  setOtpError('');
                }}
                placeholder={
                  !otpRole
                    ? 'Select role first'
                    : otpRole === 'student'
                    ? 'Enter UIMS Student ID'
                    : 'Enter UIMS Teacher ID'
                }
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1.5">
              <ModalStepLabel
                step={3}
                label="Validity"
                unlocked={otpUniversityId.trim().length >= 3}
                completed={otpUniversityId.trim().length >= 3 && otpExpiryHours !== ''}
              />
              <select
                disabled={otpUniversityId.trim().length < 3}
                value={otpExpiryHours}
                onChange={(e) => setOtpExpiryHours(e.target.value)}
                className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#1D4ED8]"
              >
                <option value="1">1 Hour</option>
                <option value="24">24 Hours</option>
                <option value="72">72 Hours</option>
              </select>
            </div>

            {otpError && (
              <p className="rounded-[9px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                {otpError}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setOtpModalOpen(false)}
                className="rounded-[9px] border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={issuingOtp || !otpRole || otpUniversityId.trim().length < 3}
                className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{issuingOtp ? 'Generating...' : 'Generate OTP'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
