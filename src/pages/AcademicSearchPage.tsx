import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Eye, Lock, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type { DigitalResourceItem } from '../types/library';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';

function SearchFilterLabel({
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
    <div className="mb-1.5 flex items-center justify-between gap-2">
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

export function AcademicSearchPage() {
  const { taxonomy, apiFetch, apiFetchBlob } = useAuth();
  const { showToast } = useLibrary();

  const [scope, setScope] = useState<'all' | 'digital-library' | 'e-library'>('all');
  const [titleQuery, setTitleQuery] = useState('');
  const [keywordQuery, setKeywordQuery] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [batchId, setBatchId] = useState('');

  const [results, setResults] = useState<DigitalResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [previewItem, setPreviewItem] = useState<DigitalResourceItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const runSearch = useCallback(
    async (overrides?: {
      scope?: 'all' | 'digital-library' | 'e-library';
      title?: string;
      keyword?: string;
      facultyId?: string;
      departmentId?: string;
      programId?: string;
      batchId?: string;
    }) => {
      setLoading(true);
      setError('');
      try {
        const s = overrides?.scope ?? scope;
        const t = overrides?.title ?? titleQuery;
        const k = overrides?.keyword ?? keywordQuery;
        const f = overrides?.facultyId ?? facultyId;
        const d = overrides?.departmentId ?? departmentId;
        const p = overrides?.programId ?? programId;
        const b = overrides?.batchId ?? batchId;

        const params = new URLSearchParams();
        if (s !== 'all') params.set('libraryType', s);
        if (t.trim()) params.set('title', t.trim());
        if (k.trim()) params.set('keyword', k.trim());
        if (f) params.set('facultyId', f);
        if (d) params.set('departmentId', d);
        if (p) params.set('programId', p);
        if (b) params.set('batchId', b);

        const data = await apiFetch<{ items: DigitalResourceItem[] }>(
          `/api/resources?${params.toString()}`
        );
        setResults(data.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, batchId, departmentId, facultyId, keywordQuery, programId, scope, titleQuery]
  );

  useEffect(() => {
    void runSearch();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Strict cascading filter lists
  const deptUnlocked = facultyId !== '';
  const programUnlocked = deptUnlocked && departmentId !== '';
  const batchUnlocked = programUnlocked && programId !== '';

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const handleReset = () => {
    setScope('all');
    setTitleQuery('');
    setKeywordQuery('');
    setFacultyId('');
    setDepartmentId('');
    setProgramId('');
    setBatchId('');
    void runSearch({
      scope: 'all',
      title: '',
      keyword: '',
      facultyId: '',
      departmentId: '',
      programId: '',
      batchId: '',
    });
  };

  const handleView = async (item: DigitalResourceItem) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewItem(item);
    setPreviewLoading(true);
    try {
      const { blob } = await apiFetchBlob(`/api/resources/${item.id}/view`);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to preview file.');
      setPreviewItem(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownload = async (item: DigitalResourceItem) => {
    try {
      const { blob, filename } = await apiFetchBlob(`/api/resources/${item.id}/download`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || item.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `Downloaded "${item.file_name}".`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Download failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Search Form Card */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-[12px] border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Academic Search
          </h2>
          <div className="flex items-center gap-1 rounded-[9px] border border-slate-200 bg-slate-100 p-1 w-fit">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'digital-library', label: 'Digital Library' },
                { id: 'e-library', label: 'e-Library' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id);
                  void runSearch({ scope: tab.id });
                }}
                className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  scope === tab.id
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-800">
              Search by Thesis / Document Title
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={titleQuery}
                onChange={(e) => setTitleQuery(e.target.value)}
                placeholder="e.g., Crop Disease Detection, Solar Microgrid, Library..."
                className="w-full rounded-[9px] border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-800">
              Search by Topic / Keyword
            </label>
            <div className="relative mt-1.5">
              <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={keywordQuery}
                onChange={(e) => setKeywordQuery(e.target.value)}
                placeholder="e.g., Deep Learning, SQL, IoT, FinTech, BNBC..."
                className="w-full rounded-[9px] border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>
        </div>

        {/* Strict Cascading Academic Filters */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <SearchFilterLabel
              step={1}
              label="Faculty"
              unlocked={true}
              completed={facultyId !== ''}
            />
            <select
              value={facultyId}
              onChange={(e) => {
                setFacultyId(e.target.value);
                setDepartmentId('');
                setProgramId('');
                setBatchId('');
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
            <SearchFilterLabel
              step={2}
              label="Department"
              unlocked={deptUnlocked}
              completed={departmentId !== ''}
            />
            <select
              disabled={!deptUnlocked}
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setProgramId('');
                setBatchId('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">Select Department</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <SearchFilterLabel
              step={3}
              label="Program / Stream"
              unlocked={programUnlocked}
              completed={programId !== ''}
            />
            <select
              disabled={!programUnlocked}
              value={programId}
              onChange={(e) => {
                setProgramId(e.target.value);
                setBatchId('');
              }}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">Select Program / Stream</option>
              {filteredPrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <SearchFilterLabel
              step={4}
              label="Batch"
              unlocked={batchUnlocked}
              completed={batchId !== ''}
            />
            <select
              disabled={!batchUnlocked}
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full rounded-[9px] border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1D4ED8]"
            >
              <option value="">Select Batch</option>
              {filteredBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_name} ({b.intake_session})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3.5">
          <p className="text-xs text-slate-600 tabular-nums">
            Showing <span className="font-semibold text-slate-900">{results.length}</span> matching document(s)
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
              className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search Repository</span>
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Result Table */}
      {loading ? (
        <div className="rounded-[12px] border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Searching database...
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching documents found"
          description="Try broadening your title, topic/keyword, or Faculty/Department/Program/Batch filters."
          actionLabel="Reset Filters"
          onAction={handleReset}
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3.5">Title &amp; Author</th>
                  <th className="px-4 py-3.5">Collection</th>
                  <th className="px-4 py-3.5">Department / Program / Batch</th>
                  <th className="px-4 py-3.5">Topics / Keywords</th>
                  <th className="px-4 py-3.5 text-right">Year</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {results.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {item.author}
                        {item.supervisor ? ` · Sup: ${item.supervisor}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                      <p className="font-semibold text-[#1D4ED8]">{item.resource_type}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.library_type === 'e-library' ? 'e-Library' : 'Digital Library'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      <p className="font-medium text-slate-900">{item.department_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.program_code}
                        {item.batch_name ? ` · ${item.batch_name}` : ''} · {item.faculty_code}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">
                      {item.keywords}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-800">
                      {item.publication_year}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleView(item)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(item)}
                          className="inline-flex items-center gap-1 rounded-[8px] bg-[#1D4ED8] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1E40AF]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(previewItem)}
        onClose={() => {
          setPreviewItem(null);
          if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }
        }}
        title={previewItem?.title || 'Document Viewer'}
        subtitle={
          previewItem ? `${previewItem.resource_type} · ${previewItem.author}` : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {previewItem && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                {previewItem.faculty_name} · {previewItem.department_name} · {previewItem.program_name}
              </span>
              <button
                type="button"
                onClick={() => void handleDownload(previewItem)}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download File</span>
              </button>
            </div>

            {previewLoading ? (
              <div className="flex h-[55vh] items-center justify-center rounded-[10px] border border-slate-200 bg-slate-50 text-xs text-slate-500">
                Loading document preview...
              </div>
            ) : previewUrl && previewItem.mime_type === 'application/pdf' ? (
              <iframe
                src={previewUrl}
                title={previewItem.title}
                className="h-[62vh] w-full rounded-[10px] border border-slate-200 bg-slate-50"
              />
            ) : previewUrl && previewItem.mime_type.startsWith('image/') ? (
              <div className="flex max-h-[60vh] items-center justify-center overflow-auto rounded-[10px] border border-slate-200 bg-slate-50 p-4">
                <img
                  src={previewUrl}
                  alt={previewItem.title}
                  className="max-h-[54vh] rounded object-contain"
                />
              </div>
            ) : (
              <div className="rounded-[10px] border border-slate-200 bg-slate-50 py-10 text-center text-xs text-slate-600">
                Inline preview is supported for PDF and image files. Click Download File above to open this document locally.
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
