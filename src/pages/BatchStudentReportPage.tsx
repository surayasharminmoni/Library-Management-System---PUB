import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Lock, Printer, RotateCcw, Search, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type { BatchStudentReportRow } from '../types/library';
import { downloadCSV } from '../utils/libraryHelpers';
import { EmptyState } from '../components/EmptyState';

function FilterStepHeader({
  step,
  label,
  unlocked,
  completed,
  lockedHint,
  htmlFor,
}: {
  step: number;
  label: string;
  unlocked: boolean;
  completed: boolean;
  lockedHint?: string;
  htmlFor: string;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <label
        htmlFor={htmlFor}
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
      </label>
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

export function BatchStudentReportPage() {
  const { taxonomy, apiFetch } = useAuth();
  const { showToast } = useLibrary();

  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [section, setSection] = useState('');
  const [status, setStatus] = useState('');

  const [rows, setRows] = useState<BatchStudentReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Strict cascading options (each level depends on parent selection)
  const filteredDepartments = useMemo(() => {
    if (!taxonomy || !facultyId) return [];
    return taxonomy.departments.filter((d) => String(d.faculty_id) === facultyId);
  }, [taxonomy, facultyId]);

  const filteredPrograms = useMemo(() => {
    if (!taxonomy || !departmentId) return [];
    return taxonomy.programs.filter((p) => String(p.department_id) === departmentId);
  }, [taxonomy, departmentId]);

  const filteredBatches = useMemo(() => {
    if (!taxonomy || !programId) return [];
    return taxonomy.batches.filter((b) => String(b.program_id) === programId);
  }, [taxonomy, programId]);

  // Sequential unlock states
  const deptUnlocked = facultyId !== '';
  const programUnlocked = deptUnlocked && departmentId !== '';
  const batchUnlocked = programUnlocked && programId !== '';
  const sectionUnlocked = batchUnlocked && batchId !== '';
  const statusUnlocked = sectionUnlocked && section !== '';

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
    void runReportQuery({
      facultyId: '',
      departmentId: '',
      programId: '',
      batchId: '',
      section: '',
      status: '',
    });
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
    setSection('');
    setStatus('');
    void runReportQuery({
      facultyId: '',
      departmentId: '',
      programId: '',
      batchId: '',
      section: '',
      status: '',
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

  const completedSteps = [
    facultyId !== '',
    departmentId !== '',
    programId !== '',
    batchId !== '',
    section !== '',
    status !== '',
  ].filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* UMS Report Sequential Filter Header */}
      <form
        onSubmit={handleSearchSubmit}
        className="no-print space-y-4 rounded-[12px] border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#1D4ED8]">
              UMS Reference Report · Pundra University of Science &amp; Technology
            </p>
            <h2 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
              Batch Wise Student Report
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select filters in order (Faculty → Department → Program → Batch → Section → Status). Each option unlocks after the previous one is selected.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5 text-[#1D4ED8]" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* 6 UMS Sequential Filters */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <FilterStepHeader
              step={1}
              label="Faculty"
              htmlFor="ums-filter-faculty"
              unlocked={true}
              completed={facultyId !== ''}
            />
            <select
              id="ums-filter-faculty"
              value={facultyId}
              onChange={(e) => {
                setFacultyId(e.target.value);
                setDepartmentId('');
                setProgramId('');
                setBatchId('');
                setSection('');
                setStatus('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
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
            <FilterStepHeader
              step={2}
              label="Department"
              htmlFor="ums-filter-department"
              unlocked={deptUnlocked}
              completed={departmentId !== ''}
              lockedHint="Select Faculty first"
            />
            <select
              id="ums-filter-department"
              disabled={!deptUnlocked}
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setProgramId('');
                setBatchId('');
                setSection('');
                setStatus('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {deptUnlocked ? 'Select Department' : 'Select Faculty first'}
              </option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FilterStepHeader
              step={3}
              label="Program"
              htmlFor="ums-filter-program"
              unlocked={programUnlocked}
              completed={programId !== ''}
              lockedHint="Select Department first"
            />
            <select
              id="ums-filter-program"
              disabled={!programUnlocked}
              value={programId}
              onChange={(e) => {
                setProgramId(e.target.value);
                setBatchId('');
                setSection('');
                setStatus('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {programUnlocked ? 'Select Program' : 'Select Department first'}
              </option>
              {filteredPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FilterStepHeader
              step={4}
              label="Batch"
              htmlFor="ums-filter-batch"
              unlocked={batchUnlocked}
              completed={batchId !== ''}
              lockedHint="Select Program first"
            />
            <select
              id="ums-filter-batch"
              disabled={!batchUnlocked}
              value={batchId}
              onChange={(e) => {
                setBatchId(e.target.value);
                setSection('');
                setStatus('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {batchUnlocked ? 'Select Batch' : 'Select Program first'}
              </option>
              {filteredBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_name} ({b.intake_session})
                </option>
              ))}
            </select>
          </div>

          <div>
            <FilterStepHeader
              step={5}
              label="Section"
              htmlFor="ums-filter-section"
              unlocked={sectionUnlocked}
              completed={section !== ''}
              lockedHint="Select Batch first"
            />
            <select
              id="ums-filter-section"
              disabled={!sectionUnlocked}
              value={section}
              onChange={(e) => {
                setSection(e.target.value);
                setStatus('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {sectionUnlocked ? 'Select Section' : 'Select Batch first'}
              </option>
              <option value="all">All Sections</option>
              {(taxonomy?.sections || ['A', 'B']).map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FilterStepHeader
              step={6}
              label="Status"
              htmlFor="ums-filter-status"
              unlocked={statusUnlocked}
              completed={status !== ''}
              lockedHint="Select Section first"
            />
            <select
              id="ums-filter-status"
              disabled={!statusUnlocked}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">
                {statusUnlocked ? 'Select Status' : 'Select Section first'}
              </option>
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3.5">
          <p className="text-xs text-slate-600 tabular-nums">
            <span className="font-semibold text-slate-900">{completedSteps} / 6</span> steps selected
            {' · '}
            {selectedFacultyName} / {selectedDeptName} / {selectedProgramName} / {selectedBatchName}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="submit"
              disabled={!facultyId}
              className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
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
      <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
        <div className="flex flex-col gap-1 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Pundra University of Science &amp; Technology — Batch Wise Student Report
            </h3>
            <p className="text-xs text-slate-600">
              {selectedFacultyName} / {selectedDeptName} / {selectedProgramName} ({selectedBatchName})
            </p>
          </div>
          <p className="font-mono text-xs font-semibold tabular-nums text-[#1D4ED8]">
            Total Students: {rows.length}
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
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
                <tr className="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3.5">Student ID</th>
                  <th className="px-4 py-3.5">Student Name</th>
                  <th className="px-4 py-3.5">Phone Number</th>
                  <th className="px-4 py-3.5">Father&apos;s Name</th>
                  <th className="px-5 py-3.5">Father&apos;s Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((student) => (
                  <tr key={student.student_id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#1D4ED8] whitespace-nowrap">
                      {student.student_id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-slate-900">{student.full_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {student.program_code} · {student.batch_name} · Sec {student.section} ·{' '}
                        <span
                          className={
                            student.status === 'Active'
                              ? 'font-semibold text-emerald-700'
                              : student.status === 'Graduated'
                              ? 'font-semibold text-[#1D4ED8]'
                              : 'font-semibold text-amber-700'
                          }
                        >
                          {student.status}
                        </span>
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                      {student.phone}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {student.father_name}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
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
