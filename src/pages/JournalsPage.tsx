import React, { useMemo, useState } from 'react';
import { Download, Edit2, Newspaper, Plus, Search, Trash2 } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Journal } from '../types/library';
import { downloadCSV } from '../utils/libraryHelpers';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Pagination } from '../components/Pagination';
import { EmptyState } from '../components/EmptyState';

export function JournalsPage() {
  const { db, addJournal, updateJournal, deleteJournal, showToast } = useLibrary();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Journal | null>(null);
  const [deleting, setDeleting] = useState<Journal | null>(null);
  const [formError, setFormError] = useState('');

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [publisher, setPublisher] = useState('');
  const [volume, setVolume] = useState('');
  const [issue, setIssue] = useState('');
  const [publicationYear, setPublicationYear] = useState('2026');
  const [categoryId, setCategoryId] = useState(db.categories[0]?.id || '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.journals.filter((j) => {
      const matchesQ =
        !q ||
        j.title.toLowerCase().includes(q) ||
        j.author.toLowerCase().includes(q) ||
        j.publisher.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'all' || j.categoryId === categoryFilter;
      return matchesQ && matchesCat;
    });
  }, [db.journals, search, categoryFilter]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setAuthor('');
    setPublisher('');
    setVolume('Vol. 1');
    setIssue('Issue 1');
    setPublicationYear(String(new Date().getFullYear()));
    setCategoryId(db.categories[0]?.id || '');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (j: Journal) => {
    setEditing(j);
    setTitle(j.title);
    setAuthor(j.author);
    setPublisher(j.publisher);
    setVolume(j.volume);
    setIssue(j.issue);
    setPublicationYear(String(j.publicationYear));
    setCategoryId(j.categoryId);
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const year = Number(publicationYear);
    if (!title.trim() || !author.trim() || !publisher.trim()) {
      setFormError('Title, editor/author, and publisher are required.');
      return;
    }
    if (!categoryId) {
      setFormError('Please select a category.');
      return;
    }
    if (!Number.isInteger(year) || year < 1800 || year > 2100) {
      setFormError('Enter a valid publication year.');
      return;
    }

    const payload = {
      title: title.trim(),
      author: author.trim(),
      publisher: publisher.trim(),
      volume: volume.trim() || 'Vol. 1',
      issue: issue.trim() || 'Issue 1',
      publicationYear: year,
      categoryId,
    };

    const res = editing
      ? updateJournal(editing.id, payload)
      : addJournal(payload);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setFormOpen(false);
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      showToast('info', 'No journals match the current filter to export.');
      return;
    }
    const headers = [
      'Title',
      'Author / Editor',
      'Publisher',
      'Volume',
      'Issue',
      'Category',
      'Publication Year',
    ];
    const rows = filtered.map((j) => [
      j.title,
      j.author,
      j.publisher,
      j.volume,
      j.issue,
      db.categories.find((c) => c.id === j.categoryId)?.name ?? 'Uncategorized',
      j.publicationYear,
    ]);
    downloadCSV('pub-central-library-journals.csv', headers, rows);
    showToast('success', `Exported ${filtered.length} journal(s) to CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Academic Journals
          </h2>
          <p className="text-xs text-[#1E293B]/60">
            Manage periodical volumes, issues, and serial publications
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
            <span>Add Journal</span>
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
            placeholder="Search by journal title, author, or publisher..."
            className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter journals by category"
          className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
        >
          <option value="all">All Categories</option>
          {db.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          title="No journals found"
          description="Add a periodical journal or clear your active filters."
          actionLabel="Add Journal"
          onAction={openAdd}
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                  <th className="px-5 py-3.5">Journal Title</th>
                  <th className="px-4 py-3.5">Author / Editor</th>
                  <th className="px-4 py-3.5">Publisher</th>
                  <th className="px-4 py-3.5">Volume & Issue</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5 text-right">Year</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/10">
                {paged.map((j) => {
                  const cat = db.categories.find((c) => c.id === j.categoryId);
                  return (
                    <tr key={j.id} className="hover:bg-[#F8FAFC]/80">
                      <td className="px-5 py-3.5 font-medium text-[#1E293B]">
                        {j.title}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/75">
                        {j.author}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/75">
                        {j.publisher}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75 whitespace-nowrap">
                        {j.volume} · {j.issue}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/80 whitespace-nowrap">
                        {cat?.name ?? 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#1E293B]">
                        {j.publicationYear}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(j)}
                            aria-label={`Edit ${j.title}`}
                            className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-indigo-50 hover:text-[#4F46E5]"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(j)}
                            aria-label={`Delete ${j.title}`}
                            className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Journal' : 'Add Journal'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Journal Title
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
                Author / Editor
              </label>
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Publisher
              </label>
              <input
                type="text"
                required
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Volume
              </label>
              <input
                type="text"
                required
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Issue
              </label>
              <input
                type="text"
                required
                value={issue}
                onChange={(e) => setIssue(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Publication Year
              </label>
              <input
                type="number"
                min={1800}
                max={2100}
                required
                value={publicationYear}
                onChange={(e) => setPublicationYear(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                {db.categories.length === 0 ? (
                  <option value="">No categories available</option>
                ) : (
                  db.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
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
              {editing ? 'Save Journal' : 'Create Journal'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteJournal(deleting.id);
        }}
        title="Delete Journal"
        message={`Remove "${deleting?.title}" (${deleting?.volume}, ${deleting?.issue}) from journals?`}
      />
    </div>
  );
}
