import React, { useMemo, useState } from 'react';
import { Download, Edit2, GraduationCap, Plus, Search, Trash2 } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Thesis } from '../types/library';
import { downloadCSV } from '../utils/libraryHelpers';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Pagination } from '../components/Pagination';
import { EmptyState } from '../components/EmptyState';

export function ThesesPage() {
  const { db, addThesis, updateThesis, deleteThesis, showToast } = useLibrary();

  const [search, setSearch] = useState('');
  const [subCategoryFilter, setSubCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Thesis | null>(null);
  const [deleting, setDeleting] = useState<Thesis | null>(null);
  const [formError, setFormError] = useState('');

  const [title, setTitle] = useState('');
  const [researcher, setResearcher] = useState('');
  const [supervisor, setSupervisor] = useState('');
  const [department, setDepartment] = useState('');
  const [publicationYear, setPublicationYear] = useState('2026');
  const [subCategory, setSubCategory] = useState('');

  const subCategories = useMemo(() => {
    const set = new Set<string>();
    db.theses.forEach((t) => {
      if (t.subCategory) set.add(t.subCategory);
    });
    return Array.from(set).sort();
  }, [db.theses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.theses.filter((t) => {
      const matchesQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.researcher.toLowerCase().includes(q) ||
        t.supervisor.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q);
      const matchesSub =
        subCategoryFilter === 'all' || t.subCategory === subCategoryFilter;
      return matchesQ && matchesSub;
    });
  }, [db.theses, search, subCategoryFilter]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setResearcher('');
    setSupervisor('');
    setDepartment('');
    setPublicationYear(String(new Date().getFullYear()));
    setSubCategory(subCategories[0] || 'Machine Learning');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (t: Thesis) => {
    setEditing(t);
    setTitle(t.title);
    setResearcher(t.researcher);
    setSupervisor(t.supervisor);
    setDepartment(t.department);
    setPublicationYear(String(t.publicationYear));
    setSubCategory(t.subCategory);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const year = Number(publicationYear);
    if (!title.trim() || !researcher.trim() || !supervisor.trim() || !department.trim()) {
      setFormError('Title, researcher, supervisor, and department are required.');
      return;
    }
    if (!subCategory.trim()) {
      setFormError('Sub-category is required.');
      return;
    }
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      setFormError('Enter a valid publication year.');
      return;
    }

    const payload = {
      title: title.trim(),
      researcher: researcher.trim(),
      supervisor: supervisor.trim(),
      department: department.trim(),
      publicationYear: year,
      subCategory: subCategory.trim(),
    };

    const res = editing
      ? updateThesis(editing.id, payload)
      : addThesis(payload);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setFormOpen(false);
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      showToast('info', 'No thesis records match the current filter to export.');
      return;
    }
    const headers = [
      'Title',
      'Researcher',
      'Supervisor',
      'Department',
      'Sub-Category',
      'Publication Year',
    ];
    const rows = filtered.map((t) => [
      t.title,
      t.researcher,
      t.supervisor,
      t.department,
      t.subCategory,
      t.publicationYear,
    ]);
    downloadCSV('pub-central-library-theses.csv', headers, rows);
    showToast('success', `Exported ${filtered.length} thesis record(s) to CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Research Thesis Repository
          </h2>
          <p className="text-xs text-[#1E293B]/60">
            Track dissertations and research papers organized by sub-categories
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:bg-[#1E293B]/5 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4F46E5]/90 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Thesis</span>
          </button>
        </div>
      </div>

      {/* Sub-category interactive filter bar + Search */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1E293B]/45" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by title, researcher, supervisor, or department..."
              className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>

          <select
            value={subCategoryFilter}
            onChange={(e) => {
              setSubCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter thesis by sub-category"
            className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Sub-Categories ({db.theses.length})</option>
            {subCategories.map((sub) => (
              <option key={sub} value={sub}>
                {sub} ({db.theses.filter((t) => t.subCategory === sub).length})
              </option>
            ))}
          </select>
        </div>

        {subCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setSubCategoryFilter('all');
                setPage(1);
              }}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subCategoryFilter === 'all'
                  ? 'bg-[#4F46E5] text-white'
                  : 'bg-[#F8FAFC] text-[#1E293B]/70 hover:text-[#1E293B]'
              }`}
            >
              All Topics
            </button>
            {subCategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => {
                  setSubCategoryFilter(sub);
                  setPage(1);
                }}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  subCategoryFilter === sub
                    ? 'bg-[#4F46E5] text-white'
                    : 'bg-[#F8FAFC] text-[#1E293B]/70 hover:text-[#1E293B]'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="No thesis found"
          description="Add a research thesis or adjust your active sub-category filter."
          actionLabel="Add Thesis"
          onAction={openAdd}
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                  <th className="px-5 py-3.5">Thesis Title</th>
                  <th className="px-4 py-3.5">Researcher</th>
                  <th className="px-4 py-3.5">Supervisor</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Sub-Category</th>
                  <th className="px-4 py-3.5 text-right">Year</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/10">
                {paged.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8FAFC]/80">
                    <td className="px-5 py-3.5 font-medium text-[#1E293B]">
                      {t.title}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#1E293B]/80 whitespace-nowrap">
                      {t.researcher}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#1E293B]/70 whitespace-nowrap">
                      {t.supervisor}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#1E293B]/75 whitespace-nowrap">
                      {t.department}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-violet-600 whitespace-nowrap">
                      {t.subCategory}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#1E293B]">
                      {t.publicationYear}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          aria-label={`Edit ${t.title}`}
                          className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-indigo-50 hover:text-[#4F46E5]"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(t)}
                          aria-label={`Delete ${t.title}`}
                          className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Thesis Record' : 'Add Thesis Record'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Thesis Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Researcher
              </label>
              <input
                type="text"
                required
                value={researcher}
                onChange={(e) => setResearcher(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Supervisor
              </label>
              <input
                type="text"
                required
                value={supervisor}
                onChange={(e) => setSupervisor(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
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
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Sub-Category
              </label>
              <input
                type="text"
                required
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                placeholder="e.g., Machine Learning"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Publication Year
              </label>
              <input
                type="number"
                min={1900}
                max={2100}
                required
                value={publicationYear}
                onChange={(e) => setPublicationYear(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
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
              {editing ? 'Save Thesis' : 'Create Thesis'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteThesis(deleting.id);
        }}
        title="Delete Thesis"
        message={`Remove "${deleting?.title}" by ${deleting?.researcher} from thesis archive?`}
      />
    </div>
  );
}
