import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  GraduationCap,
  Lock,
  Plus,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type {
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
  lockedHint,
}: {
  step: number;
  label: string;
  unlocked: boolean;
  completed: boolean;
  lockedHint?: string;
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
      {!unlocked && lockedHint ? (
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
          <Lock className="h-3 w-3" />
          <span className="truncate">{lockedHint}</span>
        </span>
      ) : completed ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
      ) : null}
    </div>
  );
}

export function UmsManagementPage() {
  const { taxonomy, apiFetch, refreshTaxonomy } = useAuth();
  const { showToast } = useLibrary();

  const [activeTab, setActiveTab] = useState<UmsTab>('accounts');
  const [users, setUsers] = useState<UmsDirectoryUserRow[]>([]);
  const [students, setStudents] = useState<UmsDirectoryStudentRow[]>([]);
  const [teachers, setTeachers] = useState<UmsDirectoryTeacherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const loadDirectory = useCallback(async () => {
    setLoading(true);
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
      setError(err instanceof Error ? err.message : 'Unable to load UMS directory.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadDirectory();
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

  const pendingCount = users.filter((u) => u.verification_status === 'Pending').length;

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#1D4ED8]">
            Relational SQL Database · Primary &amp; Foreign Key Managed
          </p>
          <h2 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
            UMS Directory &amp; Account Verification
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Approve Pending accounts, inspect Faculty / Department / Program / Batch structure, and maintain official UMS student and teacher records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddStudent}
            className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add UMS Student</span>
          </button>
          <button
            type="button"
            onClick={openAddTeacher}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>Add UMS Teacher</span>
          </button>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-slate-200 bg-white p-1 w-fit">
        {(
          [
            { id: 'accounts', label: `Account Verification (${users.length})` },
            { id: 'students', label: `UMS Students (${students.length})` },
            { id: 'teachers', label: `UMS Teachers (${teachers.length})` },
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
          Loading UMS relational tables...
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
                      <th className="px-4 py-3">Verification Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {users.map((u) => (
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
                              {u.verification_status !== 'Verified' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateVerification(u.id, 'Verified')}
                                  className="rounded-[7px] bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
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
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: UMS Students */}
          {activeTab === 'students' && (
            <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">Student ID</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Father&apos;s Name &amp; Phone</th>
                      <th className="px-4 py-3">Program / Batch / Sec</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {students.map((s) => (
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
                          <p className="font-medium text-slate-900">{s.father_name}</p>
                          <p className="font-mono text-[11px] tabular-nums text-slate-500">
                            {s.father_phone}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {s.program_name} · {s.batch_name} · Sec {s.section}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold">
                          <span
                            className={
                              s.status === 'Active'
                                ? 'text-emerald-700'
                                : s.status === 'Graduated'
                                ? 'text-[#1D4ED8]'
                                : 'text-amber-700'
                            }
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: UMS Teachers */}
          {activeTab === 'teachers' && (
            <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-5 py-3">Teacher ID</th>
                      <th className="px-4 py-3">Name &amp; Designation</th>
                      <th className="px-4 py-3">Department &amp; Faculty</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {teachers.map((t) => (
                      <tr key={t.teacher_id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#1D4ED8] whitespace-nowrap">
                          {t.teacher_id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-slate-900">{t.full_name}</p>
                          <p className="text-[11px] text-slate-500">{t.designation}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-medium text-slate-900">{t.department_name}</p>
                          <p className="text-[11px] text-slate-500">{t.faculty_name}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{t.email}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                          {t.phone}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold">
                          <span
                            className={
                              t.status === 'Active' ? 'text-emerald-700' : 'text-amber-700'
                            }
                          >
                            {t.status}
                          </span>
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
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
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
                          {fac.code}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900">{fac.name}</h3>
                        <p className="text-[11px] text-slate-500">Dean: {fac.dean_name}</p>
                      </div>
                    </div>

                    <div className="space-y-3">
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
                                <div key={prog.id} className="pl-3 text-slate-600">
                                  <p className="font-medium text-slate-800">
                                    {prog.name} · {prog.degree_level}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    Batches:{' '}
                                    {batches
                                      .map((b) => `${b.batch_name} (${b.intake_session})`)
                                      .join(', ') || 'None'}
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

      {/* Add UMS Student Modal (Strict Sequential Academic Fields) */}
      <Modal
        open={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        title="Add UMS Student Record"
        subtitle="Select Faculty → Department → Program → Batch → Section → Status sequentially."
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
                lockedHint="Select Faculty first"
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
                <option value="">
                  {stFacultyId ? 'Select Department' : 'Select Faculty first'}
                </option>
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
                label="Program"
                unlocked={stDeptId !== ''}
                completed={stProgramId !== ''}
                lockedHint="Select Dept. first"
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
                <option value="">
                  {stDeptId ? 'Select Program' : 'Select Department first'}
                </option>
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
                lockedHint="Select Program first"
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
                <option value="">
                  {stProgramId ? 'Select Batch' : 'Select Program first'}
                </option>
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
                lockedHint="Select Batch first"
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
                <option value="">{stBatchId ? 'Select Section' : 'Select Batch first'}</option>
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
                lockedHint="Select Section first"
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
                <option value="">{stSection ? 'Select Status' : 'Select Section first'}</option>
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
              <span>Save UMS Student</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Add UMS Teacher Modal (Strict Sequential Academic Fields) */}
      <Modal
        open={addTeacherOpen}
        onClose={() => setAddTeacherOpen(false)}
        title="Add UMS Teacher Record"
        subtitle="Select Faculty → Department → Designation → Status sequentially."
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
                lockedHint="Select Faculty first"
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
                <option value="">
                  {tcFacultyId ? 'Select Department' : 'Select Faculty first'}
                </option>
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
                lockedHint="Select Dept. first"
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
                <option value="">
                  {tcDeptId ? 'Select Designation' : 'Select Department first'}
                </option>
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
                lockedHint="Select Designation first"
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
                <option value="">
                  {tcDesignation ? 'Select Status' : 'Select Designation first'}
                </option>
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
              <span>Save UMS Teacher</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
