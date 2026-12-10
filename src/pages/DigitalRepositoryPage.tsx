import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type {
  DigitalLibraryScope,
  DigitalResourceItem,
  DigitalResourceType,
} from '../types/library';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';

interface DigitalRepositoryPageProps {
  scope: DigitalLibraryScope;
}

const E_LIBRARY_TYPES: DigitalResourceType[] = [
  'e-Book',
  'Journal',
  'Lecture Note',
  'Course Material',
];

const DIGITAL_LIBRARY_TYPES: DigitalResourceType[] = [
  'Thesis',
  'Project Report',
  'Research Paper',
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DigitalRepositoryPage({ scope }: DigitalRepositoryPageProps) {
  const { user, taxonomy, apiFetch, apiFetchBlob } = useAuth();
  const { showToast } = useLibrary();

  const isELibrary = scope === 'e-library';
  const allowedTypes = isELibrary ? E_LIBRARY_TYPES : DIGITAL_LIBRARY_TYPES;
  const canUpload = user?.role === 'teacher' || user?.role === 'admin';

  const [items, setItems] = useState<DigitalResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [formType, setFormType] = useState<DigitalResourceType>(allowedTypes[0]);
  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formSupervisor, setFormSupervisor] = useState('');
  const [formKeywords, setFormKeywords] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formFacultyId, setFormFacultyId] = useState('');
  const [formDepartmentId, setFormDepartmentId] = useState('');
  const [formProgramId, setFormProgramId] = useState('');
  const [formBatchId, setFormBatchId] = useState('');
  const [formYear, setFormYear] = useState(String(new Date().getFullYear()));
  const [formFile, setFormFile] = useState<File | null>(null);

  // Preview & Delete modal state
  const [previewItem, setPreviewItem] = useState<DigitalResourceItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [deletingItem, setDeletingItem] = useState<DigitalResourceItem | null>(null);

  useEffect(() => {
    setFormType(allowedTypes[0]);
    setTypeFilter('all');
  }, [scope]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('libraryType', scope);
      if (typeFilter !== 'all') params.set('resourceType', typeFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (facultyFilter) params.set('facultyId', facultyFilter);
      if (departmentFilter) params.set('departmentId', departmentFilter);
      if (programFilter) params.set('programId', programFilter);
      if (batchFilter) params.set('batchId', batchFilter);

      const data = await apiFetch<{ items: DigitalResourceItem[] }>(
        `/api/resources?${params.toString()}`
      );
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load library catalog.');
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    batchFilter,
    departmentFilter,
    facultyFilter,
    programFilter,
    scope,
    searchQuery,
    typeFilter,
  ]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  // Cleanup object URL when preview closes
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Cascading options for filters
  const filterDepartments = useMemo(() => {
    if (!taxonomy) return [];
    if (!facultyFilter) return taxonomy.departments;
    return taxonomy.departments.filter((d) => String(d.faculty_id) === facultyFilter);
  }, [taxonomy, facultyFilter]);

  const filterPrograms = useMemo(() => {
    if (!taxonomy) return [];
    if (!departmentFilter) {
      const deptIds = new Set(filterDepartments.map((d) => d.id));
      return taxonomy.programs.filter((p) => deptIds.has(p.department_id));
    }
    return taxonomy.programs.filter((p) => String(p.department_id) === departmentFilter);
  }, [taxonomy, departmentFilter, filterDepartments]);

  const filterBatches = useMemo(() => {
    if (!taxonomy) return [];
    if (!programFilter) {
      const progIds = new Set(filterPrograms.map((p) => p.id));
      return taxonomy.batches.filter((b) => progIds.has(b.program_id));
    }
    return taxonomy.batches.filter((b) => String(b.program_id) === programFilter);
  }, [taxonomy, programFilter, filterPrograms]);

  // Cascading options for upload form
  const formDepartments = useMemo(() => {
    if (!taxonomy || !formFacultyId) return [];
    return taxonomy.departments.filter((d) => String(d.faculty_id) === formFacultyId);
  }, [taxonomy, formFacultyId]);

  const formPrograms = useMemo(() => {
    if (!taxonomy || !formDepartmentId) return [];
    return taxonomy.programs.filter((p) => String(p.department_id) === formDepartmentId);
  }, [taxonomy, formDepartmentId]);

  const formBatches = useMemo(() => {
    if (!taxonomy || !formProgramId) return [];
    return taxonomy.batches.filter((b) => String(b.program_id) === formProgramId);
  }, [taxonomy, formProgramId]);

  const openUploadModal = () => {
    setUploadError('');
    setFormType(allowedTypes[0]);
    setFormTitle('');
    setFormAuthor(user?.role === 'teacher' ? user.fullName : '');
    setFormSupervisor(user?.role === 'teacher' && !isELibrary ? user.fullName : '');
    setFormKeywords('');
    setFormDescription('');
    const defaultFaculty = taxonomy?.faculties[0];
    const defaultDept = defaultFaculty
      ? taxonomy?.departments.find((d) => d.faculty_id === defaultFaculty.id)
      : undefined;
    const defaultProg = defaultDept
      ? taxonomy?.programs.find((p) => p.department_id === defaultDept.id)
      : undefined;
    const defaultBatch = defaultProg
      ? taxonomy?.batches.find((b) => b.program_id === defaultProg.id)
      : undefined;

    setFormFacultyId(defaultFaculty ? String(defaultFaculty.id) : '');
    setFormDepartmentId(defaultDept ? String(defaultDept.id) : '');
    setFormProgramId(defaultProg ? String(defaultProg.id) : '');
    setFormBatchId(defaultBatch ? String(defaultBatch.id) : '');
    setFormYear(String(new Date().getFullYear()));
    setFormFile(null);
    setUploadOpen(true);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    if (!formFile) {
      setUploadError('Please attach a document file (PDF, DOCX, PPTX, TXT, PNG, or JPG).');
      return;
    }

    const body = new FormData();
    body.append('libraryType', scope);
    body.append('resourceType', formType);
    body.append('title', formTitle.trim());
    body.append('author', formAuthor.trim());
    body.append('supervisor', formSupervisor.trim());
    body.append('keywords', formKeywords.trim());
    body.append('description', formDescription.trim());
    body.append('facultyId', formFacultyId);
    body.append('departmentId', formDepartmentId);
    body.append('programId', formProgramId);
    if (formBatchId) body.append('batchId', formBatchId);
    body.append('publicationYear', formYear);
    body.append('file', formFile);

    setUploading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/resources', {
        method: 'POST',
        body,
      });
      showToast('success', res.message);
      setUploadOpen(false);
      await loadItems();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleViewItem = async (item: DigitalResourceItem) => {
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
      showToast('error', err instanceof Error ? err.message : 'Unable to preview document.');
      setPreviewItem(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadItem = async (item: DigitalResourceItem) => {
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
      void loadItems();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      await apiFetch(`/api/resources/${deletingItem.id}`, { method: 'DELETE' });
      showToast('success', `Deleted "${deletingItem.title}".`);
      setDeletingItem(null);
      await loadItems();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const totalDownloads = items.reduce((sum, i) => sum + i.download_count, 0);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#4F46E5]">
            <span>{isELibrary ? 'e-Library Catalog' : 'Digital Library Archive'}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#1E293B]/60">
              {isELibrary
                ? 'e-Books, Journals, Lecture Notes & Course Materials'
                : 'Theses, Project Reports & Research Papers'}
            </span>
          </div>
          <h2 className="text-lg font-bold tracking-tight text-[#1E293B]">
            {isELibrary
              ? 'Online Academic e-Library'
              : 'University Digital Research Repository'}
          </h2>
          <p className="text-xs text-[#1E293B]/65">
            {items.length} item(s) matching filters ·{' '}
            <span className="font-mono tabular-nums">{totalDownloads}</span> total verified downloads
          </p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={openUploadModal}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4338CA] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isELibrary ? 'Upload e-Library Item' : 'Upload Research Item'}</span>
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="space-y-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1E293B]/45" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isELibrary
                  ? 'Search e-books, notes, journals, authors, or topics...'
                  : 'Search thesis title, researcher, supervisor, or keywords...'
              }
              className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                typeFilter === 'all'
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              All
            </button>
            {allowedTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  typeFilter === type
                    ? 'bg-white text-[#4F46E5] shadow-xs'
                    : 'text-[#1E293B]/65 hover:text-[#1E293B]'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={facultyFilter}
            onChange={(e) => {
              setFacultyFilter(e.target.value);
              setDepartmentFilter('');
              setProgramFilter('');
              setBatchFilter('');
            }}
            aria-label="Filter by Faculty"
            className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="">All Faculties</option>
            {taxonomy?.faculties.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setProgramFilter('');
              setBatchFilter('');
            }}
            aria-label="Filter by Department"
            className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="">All Departments</option>
            {filterDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={programFilter}
            onChange={(e) => {
              setProgramFilter(e.target.value);
              setBatchFilter('');
            }}
            aria-label="Filter by Program"
            className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="">All Programs</option>
            {filterPrograms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            aria-label="Filter by Batch"
            className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="">All Batches</option>
            {filterBatches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batch_name} ({b.intake_session})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Results List */}
      {loading ? (
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-8 text-center text-xs text-[#1E293B]/60">
          Loading {isELibrary ? 'e-Library' : 'Digital Library'} records...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={isELibrary ? BookOpen : GraduationCap}
          title={`No ${isELibrary ? 'e-Library' : 'Digital Library'} items found`}
          description="Try clearing your search or taxonomy filters, or upload a new verified document."
          actionLabel={canUpload ? 'Upload Document' : undefined}
          onAction={canUpload ? openUploadModal : undefined}
        />
      ) : (
        <div className="divide-y divide-[#1E293B]/10 overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          {items.map((item) => {
            const canDelete =
              user?.role === 'admin' ||
              (user?.role === 'teacher' && item.uploaded_by === user.id);

            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#F8FAFC]/80 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#1E293B]/60">
                    <span className="font-semibold text-[#4F46E5]">{item.resource_type}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.faculty_code}</span>
                    <span aria-hidden="true">/</span>
                    <span>{item.department_name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.program_code}</span>
                    {item.batch_name && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.batch_name}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{item.publication_year}</span>
                  </div>

                  <h3 className="text-sm font-semibold text-[#1E293B]">{item.title}</h3>

                  <p className="text-xs text-[#1E293B]/75">
                    Author: <span className="font-medium text-[#1E293B]">{item.author}</span>
                    {item.supervisor && (
                      <>
                        {' '}
                        · Supervisor:{' '}
                        <span className="font-medium text-[#1E293B]">{item.supervisor}</span>
                      </>
                    )}
                  </p>

                  {item.description && (
                    <p className="text-xs leading-relaxed text-[#1E293B]/65 line-clamp-2">
                      {item.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#1E293B]/55">
                    <span>Topics: {item.keywords}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {item.file_name} ({formatFileSize(item.file_size)})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {item.download_count} downloads
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleViewItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#1E293B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:border-[#4F46E5]/40 hover:text-[#4F46E5] whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#4338CA] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeletingItem(item)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-[8px] border border-rose-200 bg-rose-50/60 p-1.5 text-rose-600 transition-colors hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal (Teacher & Admin only) */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={isELibrary ? 'Upload to e-Library' : 'Upload to Digital Library'}
        subtitle="Attach academic document with full relational classification (Faculty, Department, Program, Batch, Year)."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Resource Type</label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as DigitalResourceType)}
                required
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                {allowedTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Publication Year</label>
              <input
                type="number"
                min={1950}
                max={2100}
                required
                value={formYear}
                onChange={(e) => setFormYear(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B]">Document Title</label>
              <input
                type="text"
                required
                minLength={3}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={
                  isELibrary
                    ? 'e.g., Operating Systems Concepts & Lab Notes'
                    : 'e.g., Smart Campus Attendance Using Face Recognition'
                }
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                {isELibrary ? 'Author / Instructor' : 'Author / Student Researcher'}
              </label>
              <input
                type="text"
                required
                value={formAuthor}
                onChange={(e) => setFormAuthor(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Supervisor (optional)
              </label>
              <input
                type="text"
                value={formSupervisor}
                onChange={(e) => setFormSupervisor(e.target.value)}
                placeholder="e.g., Dr. Md. Ashraful Islam"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B]">
                Topics / Keywords (comma-separated)
              </label>
              <input
                type="text"
                required
                value={formKeywords}
                onChange={(e) => setFormKeywords(e.target.value)}
                placeholder="e.g., Machine Learning, NLP, Deep Learning, Smart Library"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Faculty</label>
              <select
                required
                value={formFacultyId}
                onChange={(e) => {
                  const nextFac = e.target.value;
                  setFormFacultyId(nextFac);
                  const nextDept = taxonomy?.departments.find(
                    (d) => String(d.faculty_id) === nextFac
                  );
                  const nextProg = nextDept
                    ? taxonomy?.programs.find((p) => p.department_id === nextDept.id)
                    : undefined;
                  const nextBatch = nextProg
                    ? taxonomy?.batches.find((b) => b.program_id === nextProg.id)
                    : undefined;
                  setFormDepartmentId(nextDept ? String(nextDept.id) : '');
                  setFormProgramId(nextProg ? String(nextProg.id) : '');
                  setFormBatchId(nextBatch ? String(nextBatch.id) : '');
                }}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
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
              <label className="block text-xs font-medium text-[#1E293B]">Department</label>
              <select
                required
                value={formDepartmentId}
                onChange={(e) => {
                  const nextDept = e.target.value;
                  setFormDepartmentId(nextDept);
                  const nextProg = taxonomy?.programs.find(
                    (p) => String(p.department_id) === nextDept
                  );
                  const nextBatch = nextProg
                    ? taxonomy?.batches.find((b) => b.program_id === nextProg.id)
                    : undefined;
                  setFormProgramId(nextProg ? String(nextProg.id) : '');
                  setFormBatchId(nextBatch ? String(nextBatch.id) : '');
                }}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="">Select Department</option>
                {formDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Program</label>
              <select
                required
                value={formProgramId}
                onChange={(e) => {
                  const nextProg = e.target.value;
                  setFormProgramId(nextProg);
                  const nextBatch = taxonomy?.batches.find(
                    (b) => String(b.program_id) === nextProg
                  );
                  setFormBatchId(nextBatch ? String(nextBatch.id) : '');
                }}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="">Select Program</option>
                {formPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">Batch</label>
              <select
                value={formBatchId}
                onChange={(e) => setFormBatchId(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="">All / General</option>
                {formBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batch_name} ({b.intake_session})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B]">
                Abstract / Description
              </label>
              <textarea
                rows={2}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Brief summary of the document or research objectives..."
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B]">
                Attach File (PDF, DOCX, PPTX, TXT, PNG, JPG — max 15 MB)
              </label>
              <input
                type="file"
                required
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg"
                onChange={(e) => setFormFile(e.target.files?.[0] || null)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs text-[#1E293B] file:mr-3 file:rounded-[6px] file:border-0 file:bg-[#4F46E5] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
              />
            </div>
          </div>

          {uploadError && (
            <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {uploadError}
            </p>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? 'Uploading...' : 'Publish Document'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* In-App Document Viewer Modal */}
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
          previewItem
            ? `${previewItem.resource_type} · ${previewItem.author} · ${previewItem.department_name} (${previewItem.publication_year})`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {previewItem && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#1E293B]/65">
              <span>
                {previewItem.faculty_name} · {previewItem.program_name}
                {previewItem.batch_name ? ` · ${previewItem.batch_name}` : ''}
              </span>
              <button
                type="button"
                onClick={() => void handleDownloadItem(previewItem)}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4338CA]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download File</span>
              </button>
            </div>

            {previewLoading ? (
              <div className="flex h-[55vh] items-center justify-center rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] text-xs text-[#1E293B]/60">
                Loading document preview...
              </div>
            ) : previewUrl && previewItem.mime_type === 'application/pdf' ? (
              <iframe
                src={previewUrl}
                title={previewItem.title}
                className="h-[60vh] w-full rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC]"
              />
            ) : previewUrl && previewItem.mime_type.startsWith('image/') ? (
              <div className="flex max-h-[60vh] items-center justify-center overflow-auto rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-4">
                <img
                  src={previewUrl}
                  alt={previewItem.title}
                  className="max-h-[54vh] rounded object-contain"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-6 py-12 text-center">
                <FileText className="h-8 w-8 text-[#4F46E5]" />
                <div>
                  <p className="text-sm font-semibold text-[#1E293B]">{previewItem.file_name}</p>
                  <p className="mt-1 text-xs text-[#1E293B]/65">
                    Inline preview is supported for PDF and image files. Use Download File above to open this document locally.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={() => void handleDeleteConfirm()}
        title="Delete Resource"
        message={`Remove "${deletingItem?.title}" permanently from the repository?`}
      />
    </div>
  );
}
