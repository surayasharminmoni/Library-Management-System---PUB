import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  Edit2,
  FolderTree,
  Plus,
  Trash2,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Category } from '../types/library';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';

export function CategoriesPage() {
  const { db, addCategory, updateCategory, deleteCategory } = useLibrary();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [formError, setFormError] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [shelfPrefix, setShelfPrefix] = useState('');

  const openAdd = () => {
    setEditingCat(null);
    setName('');
    setDescription('');
    setShelfPrefix('');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name);
    setDescription(cat.description);
    setShelfPrefix(cat.shelfPrefix);
    setFormError('');
    setFormOpen(true);
  };

  const openDelete = (cat: Category) => {
    setDeletingCat(cat);
    setDeleteError('');
    const firstAlternative = db.categories.find((c) => c.id !== cat.id)?.id || '';
    setReassignTargetId(firstAlternative);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Category name is required.');
      return;
    }
    const payload = {
      name: name.trim(),
      description: description.trim() || 'General library collection',
      shelfPrefix: shelfPrefix.trim().toUpperCase() || 'GEN',
    };

    const res = editingCat
      ? updateCategory(editingCat.id, payload)
      : addCategory(payload);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setFormOpen(false);
  };

  const handleDeleteConfirm = () => {
    if (!deletingCat) return;
    const booksUsing = db.books.filter((b) => b.categoryId === deletingCat.id).length;
    const journalsUsing = db.journals.filter((j) => j.categoryId === deletingCat.id).length;
    const inUse = booksUsing + journalsUsing > 0;

    const res = deleteCategory(
      deletingCat.id,
      inUse && reassignTargetId ? reassignTargetId : undefined
    );
    if (!res.ok) {
      setDeleteError(res.message);
      return;
    }
    if (selectedCategoryId === deletingCat.id) {
      setSelectedCategoryId(null);
    }
    setDeletingCat(null);
  };

  const selectedCategory = db.categories.find((c) => c.id === selectedCategoryId);

  if (selectedCategory) {
    const booksInCategory = db.books.filter(
      (b) => b.categoryId === selectedCategory.id
    );
    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setSelectedCategoryId(null)}
              className="mt-0.5 rounded-[10px] border border-[#1E293B]/15 bg-white p-2 text-[#1E293B] hover:bg-[#1E293B]/5"
              aria-label="Back to categories"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-base font-semibold text-[#1E293B]">
                {selectedCategory.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#1E293B]/65">
                {selectedCategory.description} · Shelf prefix{' '}
                <span className="font-mono">{selectedCategory.shelfPrefix}</span>
              </p>
            </div>
          </div>
          <p className="text-xs font-semibold text-[#4F46E5] tabular-nums">
            {booksInCategory.length} book title(s)
          </p>
        </div>

        {booksInCategory.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No books in this category"
            description="Books assigned to this category will appear here."
          />
        ) : (
          <div className="overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1E293B]/10 bg-[#F8FAFC] text-xs font-semibold text-[#1E293B]/70">
                    <th className="px-5 py-3.5">Title</th>
                    <th className="px-4 py-3.5">Author</th>
                    <th className="px-4 py-3.5">ISBN</th>
                    <th className="px-4 py-3.5">Shelf</th>
                    <th className="px-5 py-3.5 text-right">Available / Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/10">
                  {booksInCategory.map((b) => (
                    <tr key={b.id} className="hover:bg-[#F8FAFC]/80">
                      <td className="px-5 py-3.5 font-medium text-[#1E293B]">
                        {b.title}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#1E293B]/75">
                        {b.author}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75 tabular-nums">
                        {b.isbn}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E293B]/75">
                        {b.shelfNumber}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[#4F46E5]">
                        {b.availableCopies} / {b.totalCopies}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Catalog Categories
          </h2>
          <p className="text-xs text-[#1E293B]/60">
            Organize books and journals by subject classification
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4F46E5]/90 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Category</span>
        </button>
      </div>

      {db.categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No categories created"
          description="Create your first category to classify books and journals."
          actionLabel="Add Category"
          onAction={openAdd}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {db.categories.map((cat, idx) => {
            const bookCount = db.books.filter((b) => b.categoryId === cat.id).length;
            const totalCopies = db.books
              .filter((b) => b.categoryId === cat.id)
              .reduce((s, b) => s + b.totalCopies, 0);
            const journalCount = db.journals.filter(
              (j) => j.categoryId === cat.id
            ).length;
            const accentStyles = [
              'text-[#4F46E5] bg-indigo-50',
              'text-sky-600 bg-sky-50',
              'text-emerald-600 bg-emerald-50',
              'text-violet-600 bg-violet-50',
              'text-amber-600 bg-amber-50',
            ];
            const prefixTone = accentStyles[idx % accentStyles.length];

            return (
              <motion.div
                key={cat.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col justify-between rounded-[12px] border border-[#1E293B]/10 bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className="text-left text-base font-semibold text-[#1E293B] hover:text-[#4F46E5]"
                    >
                      {cat.name}
                    </button>
                    <span className={`rounded-[6px] px-2 py-0.5 font-mono text-xs font-semibold ${prefixTone}`}>
                      {cat.shelfPrefix}
                    </span>
                  </div>
                  <p className="mt-1.5 text-justify text-xs leading-relaxed text-[#1E293B]/65">
                    {cat.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#1E293B]/10 pt-3.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className="text-xs font-medium text-[#4F46E5] hover:underline tabular-nums"
                  >
                    {bookCount} books ({totalCopies} copies) · {journalCount} journals
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      aria-label={`Edit ${cat.name}`}
                      className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-indigo-50 hover:text-[#4F46E5]"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDelete(cat)}
                      aria-label={`Delete ${cat.name}`}
                      className="rounded-[8px] p-1.5 text-[#1E293B]/60 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCat ? 'Edit Category' : 'New Category'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Category Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Computer Science"
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Shelf Prefix
            </label>
            <input
              type="text"
              required
              maxLength={6}
              value={shelfPrefix}
              onChange={(e) => setShelfPrefix(e.target.value)}
              placeholder="e.g., CS"
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm uppercase text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief subject scope..."
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>
          {formError && (
            <p className="rounded-[10px] bg-[#1E293B]/5 px-3 py-2 text-xs font-medium text-[#1E293B]">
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
              {editingCat ? 'Save Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete / Reassign Category Modal */}
      <Modal
        open={Boolean(deletingCat)}
        onClose={() => setDeletingCat(null)}
        title="Delete Category"
      >
        {deletingCat && (() => {
          const booksCount = db.books.filter(
            (b) => b.categoryId === deletingCat.id
          ).length;
          const journalsCount = db.journals.filter(
            (j) => j.categoryId === deletingCat.id
          ).length;
          const inUse = booksCount + journalsCount > 0;
          const alternatives = db.categories.filter(
            (c) => c.id !== deletingCat.id
          );

          return (
            <div className="animate-dialog-in space-y-4">
              {inUse ? (
                <>
                  <div className="rounded-[12px] border border-amber-200 bg-amber-50/70 p-4">
                    <p className="text-xs font-semibold text-amber-900">
                      Category In Use
                    </p>
                    <p className="mt-1 text-justify text-xs leading-relaxed text-[#1E293B]/80">
                      <span className="font-semibold text-[#1E293B]">
                        {deletingCat.name}
                      </span>{' '}
                      currently contains {booksCount} book(s) and {journalsCount}{' '}
                      journal(s). Reassign them to another category before
                      deleting.
                    </p>
                  </div>
                  {alternatives.length > 0 ? (
                    <div>
                      <label className="block text-xs font-medium text-[#1E293B]">
                        Reassign items to
                      </label>
                      <select
                        value={reassignTargetId}
                        onChange={(e) => setReassignTargetId(e.target.value)}
                        className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5]"
                      >
                        {alternatives.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-justify text-xs text-rose-800">
                      Create another category first so items can be reassigned.
                    </p>
                  )}
                </>
              ) : (
                <div className="rounded-[12px] border border-rose-200 bg-rose-50/70 p-4">
                  <p className="text-xs font-semibold text-rose-900">
                    Destructive Action Warning
                  </p>
                  <p className="mt-1 text-justify text-xs leading-relaxed text-[#1E293B]/80">
                    Are you sure you want to delete the category{' '}
                    <span className="font-semibold text-[#1E293B]">
                      {deletingCat.name}
                    </span>
                    ? This action cannot be undone.
                  </p>
                </div>
              )}

              {deleteError && (
                <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-justify text-xs font-medium text-rose-800">
                  {deleteError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setDeletingCat(null)}
                  className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={inUse && alternatives.length === 0}
                  onClick={handleDeleteConfirm}
                  className="rounded-[10px] bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {inUse ? 'Reassign & Delete' : 'Delete Category'}
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
