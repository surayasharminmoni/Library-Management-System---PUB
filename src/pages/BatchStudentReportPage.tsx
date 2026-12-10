import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer, RotateCcw, Search, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type { BatchStudentReportRow } from '../types/library';
import { downloadCSV } from '../utils/libraryHelpers';
import { EmptyState } from '../components/EmptyState';

export function BatchStudentReportPage() {
  const { taxonomy, apiFetch } = useAuth();
  const { showToast } = useLibrary();

  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [section, setSection] = useState('all');
  const [status, setStatus] = useState('all');

  const [rows, setRows] = useState<BatchStudentReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const filteredDepartments = useMemo(() => {
    if (!taxonomy) return [];
    if (!facultyId) return taxonomy.departments;
    return taxonomy.departments.filter((d) => String(d.faculty_id) === facultyId);
  }, [taxonomy, facultyId]);

  const filteredPrograms = useMemo(() => {
    if (!taxonomy) return [];
    if (!departmentId) {
      const deptIds = new Set(filteredDepartments.map((d) => d.id));
      return taxonomy.programs.filter((p) => deptIds.has(p.department_id));
    }
    return taxonomy.programs.filter((p) => String(p.department_id) === departmentId);
  }, [taxonomy, departmentId, filteredDepartments]);

  const filteredBatches = useMemo(() => {
    if (!taxonomy) return [];
    if (!programId) {
      const progIds = new Set(filteredPrograms.map((p) => p.id));
      return taxonomy.batches.filter((b) => progIds.has(b.program_id));
    }
    return taxonomy.batches.filter((b) => String(b.program_id) === programId);
  }, [taxonomy, programId, filteredPrograms]);

  const runReportQuery = useCallback(
    async (overrides?: {
      facultyId?: string;
      departmentId?: string;
      programId?: string;
      batchId?: string;
      section?: string;
      status?: string;
    }) => {
      setLoading(true);
      setError('');
      try {
        const f = overrides?.facultyId ?? facultyId;
        const d = overrides?.departmentId ?? departmentId;
        const p = overrides?.programId ?? programId;
        const b = overrides?.batchId ?? batchId;
        const sec = overrides?.section ?? section;
        const st = overrides?.status ?? status;

        const params = new URLSearchParams();
        if (f) params.set('facultyId', f);
        if (d) params.set('departmentId', d);
        if (p) params.set('programId', p);
        if (b) params.set('batchId', b);
        if (sec && sec !== 'all') params.set('section', sec);
        if (st && st !== 'all') params.set('status', st);

        const data = await apiFetch<{ students: BatchStudentReportRow[]; total: number }>(
          `/api/ums/students/report?${params.toString()}`
        );
        setRows(data.students);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch student report.');
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, batchId, departmentId, facultyId, programId, section, status]
  );

  useEffect(() => {
    void runReportQuery();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runReportQuery();
  };

  const handleReset = () => {
    setFacultyId('');
    setDepartmentId('');
    setProgramId('');
    setBatchId('');
    setSection('all');
    setStatus('all');
    void runReportQuery({
      facultyId: '',
      departmentId: '',
      programId: '',
      batchId: '',
      section: 'all',
      status: 'all',
    });
  };

  const handleExportCsv = () => {
    if (rows.length === 0) {
      showToast('info', 'No student rows available to export.');
      return;
    }
    const headers = [
      'Student ID',
      'Student Name',
      'Phone Number',
      "Father's Name",
      "Father's Phone",
      'Program',
      'Batch',
      'Section',
      'Status',
    ];
    const csvRows = rows.map((r) => [
      r.student_id,
      r.full_name,
      r.phone,
      r.father_name,
      r.father_phone,
      r.program_name,
      r.batch_name,
      r.section,
      r.status,
    ]);
    downloadCSV('pub-ums-batch-wise-student-report.csv', headers, csvRows);
    showToast('success', `Exported ${rows.length} student record(s) to CSV.`);
  };

  const selectedFacultyName =
    taxonomy?.faculties.find((f) => String(f.id) === facultyId)?.name || 'All Faculties';
  const selectedDeptName =
    taxonomy?.departments.find((d) => String(d.id) === departmentId)?.name || 'All Departments';
  const selectedProgramName =
    taxonomy?.programs.find((p) => String(p.id) === programId)?.name || 'All Programs';
  const selectedBatchName =
    taxonomy?.batches.find((b) => String(b.id) === batchId)?.batch_name || 'All Batches';

  return (
    <div className="space-y-5">
      {/* UMS Report Filter Header */}
      <form
        onSubmit={handleSearchSubmit}
        className="no-print space-y-4 rounded-[12px] border border-[#1E293B]/10 bg-white p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#4F46E5]">
              UMS Reference Report · Pundra University of Science &amp; Technology
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-[#1E293B]">
              Batch Wise Student Report
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#4F46E5]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5 text-[#4F46E5]" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* 6 UMS Filters + Search Button */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="ums-filter-faculty"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Faculty
            </label>
            <select
              id="ums-filter-faculty"
              value={facultyId}
              onChange={(e) => {
                setFacultyId(e.target.value);
                setDepartmentId('');
                setProgramId('');
                setBatchId('');
              }}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            >
              <option value="">All Faculties</option>
              {taxonomy?.faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ums-filter-department"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Department
            </label>
            <select
              id="ums-filter-department"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setProgramId('');
                setBatchId('');
              }}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            >
              <option value="">All Departments</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ums-filter-program"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Program
            </label>
            <select
              id="ums-filter-program"
              value={programId}
              onChange={(e) => {
                setProgramId(e.target.value);
                setBatchId('');
              }}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            >
              <option value="">All Programs</option>
              {filteredPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ums-filter-batch"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Batch
            </label>
            <select
              id="ums-filter-batch"
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            >
              <option value="">All Batches</option>
              {filteredBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_name} ({b.intake_session})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ums-filter-section"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Section
            </label>
            <select
              id="ums-filter-section"
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            >
              <option value="all">All Sections</option>
              {(taxonomy?.sections || ['A', 'B']).map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ums-filter-status"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Status
            </label>
            <select
              id="ums-filter-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            >
              <option value="all">All Statuses</option>
              {(taxonomy?.statuses || ['Active', 'Inactive', 'Graduated', 'Suspended']).map(
                (st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E293B]/10 pt-3">
          <p className="text-xs text-[#1E293B]/65">
            Active Filter: {selectedFacultyName} · {selectedDeptName} · {selectedProgramName} ·{' '}
            {selectedBatchName} · Section {section === 'all' ? 'All' : section} · Status{' '}
            {status === 'all' ? 'All' : status}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Report Summary & Exact 5-Column Result Table */}
      <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
        <div className="flex flex-col gap-1 border-b border-[#1E293B]/10 bg-[#F8FAFC] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#1E293B]">
              Pundra University of Science &amp; Technology — Batch Wise Student Report
            </h3>
            <p className="text-xs text-[#1E293B]/60">
              {selectedFacultyName} / {selectedDeptName} / {selectedProgramName} ({selectedBatchName})
            </p>
          </div>
          <p className="font-mono text-xs font-semibold tabular-nums text-[#4F46E5]">
            Total Students: {rows.length}
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#1E293B]/60">
            Generating Batch Wise Student Report...
          </div>
        ) : rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Users}
              title="No students match the selected UMS criteria"
              description="Adjust Faculty, Department, Program, Batch, Section, or Status and click Search."
              actionLabel="Show All Students"
              onAction={handleReset}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-white text-xs font-semibold text-[#1E293B]/75">
                  <th className="px-5 py-3.5">Student ID</th>
                  <th className="px-4 py-3.5">Student Name</th>
                  <th className="px-4 py-3.5">Phone Number</th>
                  <th className="px-4 py-3.5">Father&apos;s Name</th>
                  <th className="px-5 py-3.5">Father&apos;s Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/10">
                {rows.map((student) => (
                  <tr key={student.student_id} className="hover:bg-[#F8FAFC]/80">
                    <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#4F46E5] whitespace-nowrap">
                      {student.student_id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-[#1E293B]">{student.full_name}</p>
                      <p className="text-[11px] text-[#1E293B]/55">
                        {student.program_code} · {student.batch_name} · Sec {student.section} ·{' '}
                        <span
                          className={
                            student.status === 'Active'
                              ? 'font-medium text-emerald-700'
                              : student.status === 'Graduated'
                              ? 'font-medium text-sky-700'
                              : 'font-medium text-amber-700'
                          }
                        >
                          {student.status}
                        </span>
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#1E293B] whitespace-nowrap">
                      {student.phone}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#1E293B]">
                      {student.father_name}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-[#1E293B] whitespace-nowrap">
                      {student.father_phone}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
