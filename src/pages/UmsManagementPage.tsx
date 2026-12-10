import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  GraduationCap,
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

export function UmsManagementPage() {
  const { taxonomy, apiFetch, refreshTaxonomy } = useAuth();
  const { showToast } = useLibrary();

  const [activeTab, setActiveTab] = useState<UmsTab>('accounts');
  const [users, setUsers] = useState<UmsDirectoryUserRow[]>([]);
  const [students, setStudents] = useState<UmsDirectoryStudentRow[]>([]);
  const [teachers, setTeachers] = useState<UmsDirectoryTeacherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Add Student Modal
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [stId, setStId] = useState('');
  const [stName, setStName] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stFatherName, setStFatherName] = useState('');
  const [stFatherPhone, setStFatherPhone] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stProgramId, setStProgramId] = useState('');
  const [stBatchId, setStBatchId] = useState('');
  const [stSection, setStSection] = useState('A');
  const [stStatus, setStStatus] = useState<'Active' | 'Inactive' | 'Graduated' | 'Suspended'>(
    'Active'
  );
  const [modalError, setModalError] = useState('');

  // Add Teacher Modal
  const [addTeacherOpen, setAddTeacherOpen] = useState(false);
  const [tcId, setTcId] = useState('');
  const [tcName, setTcName] = useState('');
  const [tcDeptId, setTcDeptId] = useState('');
  const [tcDesignation, setTcDesignation] = useState('Lecturer');
  const [tcEmail, setTcEmail] = useState('');
  const [tcPhone, setTcPhone] = useState('');
  const [tcStatus, setTcStatus] = useState<'Active' | 'On Leave' | 'Inactive'>('Active');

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

  const studentBatches = useMemo(() => {
    if (!taxonomy || !stProgramId) return [];
    return taxonomy.batches.filter((b) => String(b.program_id) === stProgramId);
  }, [taxonomy, stProgramId]);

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
    const firstProg = taxonomy?.programs[0];
    const firstBatch = firstProg
      ? taxonomy?.batches.find((b) => b.program_id === firstProg.id)
      : undefined;
    setStProgramId(firstProg ? String(firstProg.id) : '');
    setStBatchId(firstBatch ? String(firstBatch.id) : '');
    setStSection('A');
    setStStatus('Active');
    setAddStudentOpen(true);
  };

  const openAddTeacher = () => {
    setModalError('');
    setTcId('');
    setTcName('');
    setTcDeptId(taxonomy?.departments[0] ? String(taxonomy.departments[0].id) : '');
    setTcDesignation('Lecturer');
    setTcEmail('');
    setTcPhone('');
    setTcStatus('Active');
    setAddTeacherOpen(true);
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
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
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#4F46E5]">
            Relational SQL Database · Primary &amp; Foreign Key Managed
          </p>
          <h2 className="mt-0.5 text-lg font-bold tracking-tight text-[#1E293B]">
            UMS Directory &amp; Account Verification
          </h2>
          <p className="mt-0.5 text-xs text-[#1E293B]/60">
            Approve Pending accounts, inspect Faculty / Department / Program / Batch structure, and maintain official UMS student and teacher records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddStudent}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add UMS Student</span>
          </button>
          <button
            type="button"
            onClick={openAddTeacher}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Add UMS Teacher</span>
          </button>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-white p-1 w-fit">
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
                ? 'bg-[#4F46E5] text-white'
                : 'text-[#1E293B]/70 hover:bg-[#F8FAFC] hover:text-[#1E293B]'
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
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-8 text-center text-xs text-[#1E293B]/60">
          Loading UMS relational tables...
        </div>
      ) : (
        <>
          {/* TAB 1: Registered Users & Verification Approval */}
          {activeTab === 'accounts' && (
            <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
              <div className="flex items-center justify-between border-b border-[#1E293B]/10 bg-[#F8FAFC] px-5 py-3.5">
                <span className="text-xs font-semibold text-[#1E293B]">
                  Registered Portal Accounts
                </span>
                <span className="text-xs font-medium text-amber-700 tabular-nums">
                  {pendingCount} pending approval
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#1E293B]/10 bg-white text-xs font-semibold text-[#1E293B]/70">
                      <th className="px-5 py-3">University ID</th>
                      <th className="px-4 py-3">Name &amp; Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Department / Program</th>
                      <th className="px-4 py-3">Verification Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/10">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#F8FAFC]/80">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#1E293B] whitespace-nowrap">
                          {u.university_id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-[#1E293B]">{u.full_name}</p>
                          <p className="text-[11px] text-[#1E293B]/60">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium capitalize text-[#1E293B]">
                          {u.role}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/70">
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
                            <span className="inline-flex items-center gap-1 text-xs text-[#1E293B]/50">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              System Admin
                            </span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {u.verification_status !== 'Verified' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateVerification(u.id, 'Verified')}
                                  className="rounded-[8px] bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                                >
                                  Verify
                                </button>
                              )}
                              {u.verification_status !== 'Pending' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateVerification(u.id, 'Pending')}
                                  className="rounded-[8px] border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                                >
                                  Set Pending
                                </button>
                              )}
                              {u.verification_status !== 'Rejected' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateVerification(u.id, 'Rejected')}
                                  className="rounded-[8px] border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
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
            <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                      <th className="px-5 py-3">Student ID</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Father&apos;s Name &amp; Phone</th>
                      <th className="px-4 py-3">Program / Batch / Sec</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/10">
                    {students.map((s) => (
                      <tr key={s.student_id} className="hover:bg-[#F8FAFC]/80">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#4F46E5] whitespace-nowrap">
                          {s.student_id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-[#1E293B]">{s.full_name}</p>
                          <p className="text-[11px] text-[#1E293B]/60">{s.email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#1E293B] whitespace-nowrap">
                          {s.phone}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-[#1E293B]">{s.father_name}</p>
                          <p className="font-mono text-[11px] tabular-nums text-[#1E293B]/60">
                            {s.father_phone}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/75">
                          {s.program_name} · {s.batch_name} · Sec {s.section}
                        </td>
                        <td className="px-5 py-3 text-xs font-semibold">
                          <span
                            className={
                              s.status === 'Active'
                                ? 'text-emerald-700'
                                : s.status === 'Graduated'
                                ? 'text-sky-700'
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
            <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                      <th className="px-5 py-3">Teacher ID</th>
                      <th className="px-4 py-3">Name &amp; Designation</th>
                      <th className="px-4 py-3">Department &amp; Faculty</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/10">
                    {teachers.map((t) => (
                      <tr key={t.teacher_id} className="hover:bg-[#F8FAFC]/80">
                        <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#4F46E5] whitespace-nowrap">
                          {t.teacher_id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-[#1E293B]">{t.full_name}</p>
                          <p className="text-[11px] text-[#1E293B]/60">{t.designation}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/75">
                          <p className="font-medium text-[#1E293B]">{t.department_name}</p>
                          <p className="text-[11px] text-[#1E293B]/55">{t.faculty_name}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#1E293B]/75">{t.email}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#1E293B] whitespace-nowrap">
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
                    className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4"
                  >
                    <div className="flex items-start gap-2.5 border-b border-[#1E293B]/10 pb-3">
                      <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
                      <div>
                        <p className="font-mono text-[11px] font-semibold text-[#4F46E5]">
                          {fac.code}
                        </p>
                        <h3 className="text-sm font-bold text-[#1E293B]">{fac.name}</h3>
                        <p className="text-[11px] text-[#1E293B]/60">Dean: {fac.dean_name}</p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {depts.map((dept) => {
                        const progs = taxonomy.programs.filter((p) => p.department_id === dept.id);
                        return (
                          <div key={dept.id} className="space-y-1.5 text-xs">
                            <p className="font-semibold text-[#1E293B]">
                              {dept.name} ({dept.code})
                            </p>
                            {progs.map((prog) => {
                              const batches = taxonomy.batches.filter(
                                (b) => b.program_id === prog.id
                              );
                              return (
                                <div key={prog.id} className="pl-3 text-[#1E293B]/75">
                                  <p className="font-medium text-[#1E293B]">
                                    {prog.name} · {prog.degree_level}
                                  </p>
                                  <p className="text-[11px] text-[#1E293B]/55">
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

      {/* Add UMS Student Modal */}
      <Modal
        open={addStudentOpen}
        onClose={() => setAddStudentOpen(false)}
        title="Add UMS Student Record"
        subtitle="Students added here can immediately register and verify their account with their Student ID."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleCreateStudent(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Student ID</label>
              <input
                type="text"
                required
                value={stId}
                onChange={(e) => setStId(e.target.value)}
                placeholder="e.g., 0322410205101099"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Full Name</label>
              <input
                type="text"
                required
                value={stName}
                onChange={(e) => setStName(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Phone Number</label>
              <input
                type="text"
                required
                value={stPhone}
                onChange={(e) => setStPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Email</label>
              <input
                type="email"
                required
                value={stEmail}
                onChange={(e) => setStEmail(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Father&apos;s Name</label>
              <input
                type="text"
                required
                value={stFatherName}
                onChange={(e) => setStFatherName(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Father&apos;s Phone</label>
              <input
                type="text"
                required
                value={stFatherPhone}
                onChange={(e) => setStFatherPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Program</label>
              <select
                required
                value={stProgramId}
                onChange={(e) => {
                  const nextProg = e.target.value;
                  setStProgramId(nextProg);
                  const firstBatch = taxonomy?.batches.find(
                    (b) => String(b.program_id) === nextProg
                  );
                  setStBatchId(firstBatch ? String(firstBatch.id) : '');
                }}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                {taxonomy?.programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Batch</label>
              <select
                required
                value={stBatchId}
                onChange={(e) => setStBatchId(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                {studentBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batch_name} ({b.intake_session})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Section</label>
              <input
                type="text"
                required
                maxLength={5}
                value={stSection}
                onChange={(e) => setStSection(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm uppercase text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Status</label>
              <select
                value={stStatus}
                onChange={(e) =>
                  setStStatus(e.target.value as 'Active' | 'Inactive' | 'Graduated' | 'Suspended')
                }
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Graduated">Graduated</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          {modalError && (
            <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {modalError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setAddStudentOpen(false)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA]"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Save UMS Student</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Add UMS Teacher Modal */}
      <Modal
        open={addTeacherOpen}
        onClose={() => setAddTeacherOpen(false)}
        title="Add UMS Teacher Record"
        subtitle="Teachers added here can verify their Teacher ID and upload to e-Library & Digital Library."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleCreateTeacher(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Teacher ID</label>
              <input
                type="text"
                required
                value={tcId}
                onChange={(e) => setTcId(e.target.value)}
                placeholder="e.g., PUB-T-1010"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Full Name</label>
              <input
                type="text"
                required
                value={tcName}
                onChange={(e) => setTcName(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Department</label>
              <select
                required
                value={tcDeptId}
                onChange={(e) => setTcDeptId(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                {taxonomy?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Designation</label>
              <input
                type="text"
                required
                value={tcDesignation}
                onChange={(e) => setTcDesignation(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Email</label>
              <input
                type="email"
                required
                value={tcEmail}
                onChange={(e) => setTcEmail(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Phone</label>
              <input
                type="text"
                required
                value={tcPhone}
                onChange={(e) => setTcPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Status</label>
              <select
                value={tcStatus}
                onChange={(e) =>
                  setTcStatus(e.target.value as 'Active' | 'On Leave' | 'Inactive')
                }
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          {modalError && (
            <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {modalError}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setAddTeacherOpen(false)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA]"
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
