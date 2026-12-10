import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Book } from '../types/library';
import { downloadCSV } from '../utils/libraryHelpers';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Pagination } from '../components/Pagination';
import { EmptyState } from '../components/EmptyState';

interface BookFormState {
  title: string;
  author: string;
  isbn: string;
  categoryId: string;
  publisher: string;
  publicationYear: string;
  totalCopies: string;
  availableCopies: string;
  shelfNumber: string;
}

export function BooksPage() {
  const { db, addBook, updateBook, deleteBook, showToast } = useLibrary();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'out'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [viewingBook, setViewingBook] = useState<Book | null>(null);
  const [deletingBook, setDeletingBook] = useState<Book | null>(null);
  const [formError, setFormError] = useState('');

  const defaultCatId = db.categories[0]?.id || '';
  const [form, setForm] = useState<BookFormState>({
    title: '',
    author: '',
    isbn: '',
    categoryId: defaultCatId,
    publisher: '',
    publicationYear: '2026',
    totalCopies: '1',
    availableCopies: '1',
    shelfNumber: '',
  });

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.books.filter((book) => {
      const matchesQuery =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.isbn.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'all' || book.categoryId === categoryFilter;
      const matchesAvail =
        availabilityFilter === 'all' ||
        (availabilityFilter === 'available' && book.availableCopies > 0) ||
        (availabilityFilter === 'out' && book.availableCopies === 0);
      return matchesQuery && matchesCat && matchesAvail;
    });
  }, [db.books, search, categoryFilter, availabilityFilter]);

  const totalCopiesSum = db.books.reduce((s, b) => s + b.totalCopies, 0);
  const totalAvailableSum = db.books.reduce((s, b) => s + b.availableCopies, 0);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredBooks.length / pageSize)));
  const pagedBooks = filteredBooks.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openAddModal = () => {
    setEditingBook(null);
    setFormError('');
    setForm({
      title: '',
      author: '',
      isbn: '',
      categoryId: db.categories[0]?.id || '',
      publisher: '',
      publicationYear: String(new Date().getFullYear()),
      totalCopies: '1',
      availableCopies: '1',
      shelfNumber: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (book: Book) => {
    setEditingBook(book);
    setFormError('');
    setForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      categoryId: book.categoryId,
      publisher: book.publisher,
      publicationYear: String(book.publicationYear),
      totalCopies: String(book.totalCopies),
      availableCopies: String(book.availableCopies),
      shelfNumber: book.shelfNumber,
    });
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const total = Number(form.totalCopies);
    const avail = Number(form.availableCopies);
    const year = Number(form.publicationYear);

    if (!form.title.trim() || !form.author.trim() || !form.isbn.trim()) {
      setFormError('Title, author, and ISBN are required.');
      return;
    }
    if (!form.categoryId) {
      setFormError('Please create or select a category first.');
      return;
    }
    if (!Number.isInteger(total) || total < 1) {
      setFormError('Total copies must be at least 1.');
      return;
    }
    if (!Number.isInteger(avail) || avail < 0 || avail > total) {
      setFormError('Available copies must be between 0 and total copies.');
      return;
    }
    if (!Number.isInteger(year) || year < 1400 || year > 2100) {
      setFormError('Enter a valid publication year.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      author: form.author.trim(),
      isbn: form.isbn.trim(),
      categoryId: form.categoryId,
      publisher: form.publisher.trim() || 'Independent Press',
      publicationYear: year,
      totalCopies: total,
      availableCopies: avail,
      shelfNumber: form.shelfNumber.trim() || 'GEN-001',
    };

    const res = editingBook
      ? updateBook(editingBook.id, payload)
      : addBook(payload);

    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setFormOpen(false);
  };

  const handleExportCSV = () => {
    if (filteredBooks.length === 0) {
      showToast('info', 'No book records to export.');
      return;
    }
    const headers = [
      'Title',
      'Author',
      'ISBN',
      'Category',
      'Publisher',
      'Year',
      'Total Copies',
      'Available Copies',
      'Shelf Number',
    ];
    const rows = filteredBooks.map((b) => {
      const catName =
        db.categories.find((c) => c.id === b.categoryId)?.name || 'Uncategorized';
      return [
        b.title,
        b.author,
        b.isbn,
        catName,
        b.publisher,
        b.publicationYear,
        b.totalCopies,
        b.availableCopies,
        b.shelfNumber,
      ];
    });
    downloadCSV('pub-central-library-books-catalog.csv', headers, rows);
    showToast('success', `Exported ${filteredBooks.length} book record(s) to CSV.`);
  };

  return (
    <div className="space-y-5">
      {/* Summary & Action Header */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/35 to-emerald-50/35 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-xs text-[#1E293B]/60">Total Collection</p>
            <p className="text-xl font-bold text-[#4F46E5] tabular-nums">
              {db.books.length} titles
            </p>
          </div>
          <div className="h-8 w-px bg-[#1E293B]/10" />
          <div>
            <p className="text-xs text-[#1E293B]/60">Total Copies</p>
            <p className="text-xl font-bold text-sky-700 tabular-nums">
              {totalCopiesSum}
            </p>
          </div>
          <div className="h-8 w-px bg-[#1E293B]/10" />
          <div>
            <p className="text-xs text-[#1E293B]/60">Available Now</p>
            <p className="text-xl font-bold text-emerald-600 tabular-nums">
              {totalAvailableSum}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-indigo-200/70 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-all hover:opacity-95 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Book</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1E293B]/45" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title, author, or ISBN..."
            className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#1E293B] outline-none transition-colors focus:border-[#4F46E5] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
          >
            <option value="all">All Categories</option>
            {db.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-[10px] bg-[#F8FAFC] p-1 border border-[#1E293B]/10">
            {(['all', 'available', 'out'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setAvailabilityFilter(status);
                  setPage(1);
                }}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  availabilityFilter === status
                    ? 'bg-white text-[#4F46E5] shadow-xs'
                    : 'text-[#1E293B]/65 hover:text-[#1E293B]'
                }`}
              >
                {status === 'all'
                  ? 'All'
                  : status === 'available'
                  ? 'Available'
                  : 'Checked Out'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      {filteredBooks.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No books match your filters"
          description="Adjust your search query or add a new book to the library catalog."
          actionLabel="Add New Book"
          onAction={openAddModal}
        />
      ) : (
        <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                  <th className="px-5 py-3.5">Book & Author</th>
                  <th className="px-4 py-3.5">ISBN</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Shelf</th>
                  <th className="px-4 py-3.5 text-right">Copies</th>
                  <th className="px-4 py-3.5">Availability</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/10">
                {pagedBooks.map((book) => {
                  const category = db.categories.find(
                    (c) => c.id === book.categoryId
                  );
                  return (
                    <tr
                      key={book.id}
                      className="transition-colors hover:bg-[#F8FAFC]/80"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#1E293B]">{book.title}</p>
                        <p className="mt-0.5 text-xs text-[#1E293B]/60">
                          {book.author} · {book.publicationYear}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75 tabular-nums whitespace-nowrap">
                        {book.isbn}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/80 whitespace-nowrap">
                        {category?.name ?? 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75 whitespace-nowrap">
                        {book.shelfNumber}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-[#1E293B] tabular-nums whitespace-nowrap">
                        {book.availableCopies} / {book.totalCopies}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            book.availableCopies > 0
                              ? 'text-emerald-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {book.availableCopies > 0 ? 'Available' : 'Out of Stock'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingBook(book)}
                            aria-label={`View ${book.title}`}
                            className="rounded-[8px] p-1.5 text-[#1E293B]/60 transition-colors hover:bg-sky-50 hover:text-sky-600"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(book)}
                            aria-label={`Edit ${book.title}`}
                            className="rounded-[8px] p-1.5 text-[#1E293B]/60 transition-colors hover:bg-indigo-50 hover:text-[#4F46E5]"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingBook(book)}
                            aria-label={`Delete ${book.title}`}
                            className="rounded-[8px] p-1.5 text-[#1E293B]/60 transition-colors hover:bg-rose-50 hover:text-rose-600"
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
            totalItems={filteredBooks.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Add / Edit Book Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingBook ? 'Edit Book Record' : 'Add New Book'}
        subtitle="Enter complete catalog and shelf inventory details."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1E293B]">
                Book Title
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Designing Data-Intensive Applications"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Author
              </label>
              <input
                type="text"
                required
                value={form.author}
                onChange={(e) => setForm({ ...form, author: e.target.value })}
                placeholder="Author full name"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                ISBN
              </label>
              <input
                type="text"
                required
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                placeholder="978-0000000000"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Category
              </label>
              <select
                value={form.categoryId}
                onChange={(e) =>
                  setForm({ ...form, categoryId: e.target.value })
                }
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

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Publisher
              </label>
              <input
                type="text"
                required
                value={form.publisher}
                onChange={(e) =>
                  setForm({ ...form, publisher: e.target.value })
                }
                placeholder="Publisher name"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Publication Year
              </label>
              <input
                type="number"
                min={1400}
                max={2100}
                required
                value={form.publicationYear}
                onChange={(e) =>
                  setForm({ ...form, publicationYear: e.target.value })
                }
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Shelf Number
              </label>
              <input
                type="text"
                required
                value={form.shelfNumber}
                onChange={(e) =>
                  setForm({ ...form, shelfNumber: e.target.value })
                }
                placeholder="e.g., CS-104"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Total Copies
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.totalCopies}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    totalCopies: val,
                    availableCopies: editingBook ? prev.availableCopies : val,
                  }));
                }}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Available Copies
              </label>
              <input
                type="number"
                min={0}
                max={Number(form.totalCopies) || 999}
                required
                value={form.availableCopies}
                onChange={(e) =>
                  setForm({ ...form, availableCopies: e.target.value })
                }
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>
          </div>

          {formError && (
            <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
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
              {editingBook ? 'Save Changes' : 'Create Book'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Book Details Modal */}
      <Modal
        open={Boolean(viewingBook)}
        onClose={() => setViewingBook(null)}
        title={viewingBook?.title || 'Book Details'}
        subtitle={viewingBook ? `ISBN ${viewingBook.isbn}` : undefined}
      >
        {viewingBook && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#1E293B]/55">Author</dt>
                <dd className="mt-0.5 font-medium text-[#1E293B]">
                  {viewingBook.author}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#1E293B]/55">Category</dt>
                <dd className="mt-0.5 font-medium text-[#1E293B]">
                  {db.categories.find((c) => c.id === viewingBook.categoryId)
                    ?.name ?? 'Uncategorized'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#1E293B]/55">Publisher</dt>
                <dd className="mt-0.5 font-medium text-[#1E293B]">
                  {viewingBook.publisher}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#1E293B]/55">Publication Year</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-[#1E293B]">
                  {viewingBook.publicationYear}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#1E293B]/55">Shelf Number</dt>
                <dd className="mt-0.5 font-mono font-medium text-[#1E293B]">
                  {viewingBook.shelfNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#1E293B]/55">Copy Stock</dt>
                <dd className="mt-0.5 font-mono font-medium tabular-nums text-[#4F46E5]">
                  {viewingBook.availableCopies} available of{' '}
                  {viewingBook.totalCopies}
                </dd>
              </div>
            </dl>

            <div className="border-t border-[#1E293B]/10 pt-4">
              <p className="text-xs font-semibold text-[#1E293B]">
                Current Borrowers
              </p>
              {(() => {
                const active = db.loans.filter(
                  (l) => l.bookId === viewingBook.id && l.status === 'Issued'
                );
                if (active.length === 0) {
                  return (
                    <p className="mt-2 text-xs text-[#1E293B]/55">
                      No copies are currently checked out.
                    </p>
                  );
                }
                return (
                  <ul className="mt-2 divide-y divide-[#1E293B]/10">
                    {active.map((loan) => {
                      const member = db.members.find(
                        (m) => m.id === loan.memberId
                      );
                      return (
                        <li
                          key={loan.id}
                          className="flex items-center justify-between py-2 text-xs"
                        >
                          <span className="font-medium text-[#1E293B]">
                            {member?.fullName ?? 'Member'} ({member?.memberCode})
                          </span>
                          <span className="text-[#1E293B]/60 tabular-nums">
                            Due {loan.expectedReturnDate}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                );
              })()}
            </div>
            <div className="flex justify-end border-t border-[#1E293B]/10 pt-4">
              <button
                type="button"
                onClick={() => {
                  const target = viewingBook;
                  setViewingBook(null);
                  openEditModal(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white hover:bg-[#4F46E5]/90"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Edit Book Record</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deletingBook)}
        onClose={() => setDeletingBook(null)}
        onConfirm={() => {
          if (deletingBook) deleteBook(deletingBook.id);
        }}
        title="Delete Book"
        message={`Are you sure you want to remove "${deletingBook?.title}" from the catalog?`}
      />
    </div>
  );
}
