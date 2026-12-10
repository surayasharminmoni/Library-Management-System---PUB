import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  Newspaper,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigatePage: (page: string) => void;
}

interface SearchHit {
  id: string;
  group: 'Book' | 'Journal' | 'Thesis' | 'Member';
  title: string;
  subtitle: string;
  meta: string;
  targetPage: string;
}

export function QuickSearchModal({
  open,
  onClose,
  onNavigatePage,
}: QuickSearchModalProps) {
  const { db, session } = useLibrary();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const isAdmin = session?.role === 'admin';

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    db.books.forEach((b) => {
      if (
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.shelfNumber.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `book-${b.id}`,
          group: 'Book',
          title: b.title,
          subtitle: `${b.author} · ISBN ${b.isbn} · Shelf ${b.shelfNumber}`,
          meta:
            b.availableCopies > 0
              ? `${b.availableCopies}/${b.totalCopies} avail`
              : 'Out of stock',
          targetPage: isAdmin ? 'books' : 'catalog',
        });
      }
    });

    if (isAdmin) {
      db.members.forEach((m) => {
        if (
          !q ||
          m.fullName.toLowerCase().includes(q) ||
          m.memberCode.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q)
        ) {
          hits.push({
            id: `member-${m.id}`,
            group: 'Member',
            title: m.fullName,
            subtitle: `${m.memberCode} · ${m.department} · ${m.email}`,
            meta: m.status,
            targetPage: 'members',
          });
        }
      });
    }

    db.journals.forEach((j) => {
      if (
        !q ||
        j.title.toLowerCase().includes(q) ||
        j.author.toLowerCase().includes(q) ||
        j.publisher.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `journal-${j.id}`,
          group: 'Journal',
          title: j.title,
          subtitle: `${j.author} · ${j.volume} ${j.issue}`,
          meta: String(j.publicationYear),
          targetPage: isAdmin ? 'journals' : 'catalog',
        });
      }
    });

    db.theses.forEach((t) => {
      if (
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.researcher.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `thesis-${t.id}`,
          group: 'Thesis',
          title: t.title,
          subtitle: `${t.researcher} · ${t.department}`,
          meta: String(t.publicationYear),
          targetPage: isAdmin ? 'theses' : 'catalog',
        });
      }
    });

    return hits.slice(0, 14);
  }, [db.books, db.journals, db.members, db.theses, isAdmin, query]);

  const groupStyle: Record<SearchHit['group'], { icon: typeof BookOpen; box: string; meta: string }> = {
    Book: {
      icon: BookOpen,
      box: 'bg-indigo-50 text-[#4F46E5]',
      meta: 'text-indigo-700',
    },
    Member: {
      icon: Users,
      box: 'bg-emerald-50 text-emerald-600',
      meta: 'text-emerald-700',
    },
    Journal: {
      icon: Newspaper,
      box: 'bg-sky-50 text-sky-600',
      meta: 'text-sky-700',
    },
    Thesis: {
      icon: GraduationCap,
      box: 'bg-violet-50 text-violet-600',
      meta: 'text-violet-700',
    },
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-[#1E293B]/45 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-[14px] border border-indigo-100 bg-white shadow-xl"
          >
            <div className="flex items-center gap-3 border-b border-[#1E293B]/10 bg-gradient-to-r from-indigo-50/40 via-white to-sky-50/40 px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[#4F46E5]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isAdmin
                    ? 'Search books, members, journals, or theses...'
                    : 'Search books, journals, or theses in the catalog...'
                }
                className="w-full bg-transparent text-sm text-[#1E293B] placeholder:text-[#1E293B]/45 outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick search"
                className="rounded-[8px] p-1 text-[#1E293B]/55 hover:bg-[#1E293B]/5 hover:text-[#1E293B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] divide-y divide-[#1E293B]/10 overflow-y-auto">
              {results.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-[#1E293B]">
                    No matching records found
                  </p>
                  <p className="mt-1 text-xs text-[#1E293B]/55">
                    Try searching with another title, author, ISBN, or ID.
                  </p>
                </div>
              ) : (
                results.map((hit) => {
                  const cfg = groupStyle[hit.group];
                  const Icon = cfg.icon;
                  return (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        onNavigatePage(hit.targetPage);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-indigo-50/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${cfg.box}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#1E293B]">
                            {hit.title}
                          </p>
                          <p className="truncate text-xs text-[#1E293B]/60">
                            {hit.group} · {hit.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`text-xs font-semibold tabular-nums ${cfg.meta}`}>
                          {hit.meta}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#1E293B]/35" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#1E293B]/10 bg-[#F8FAFC] px-4 py-2.5 text-[11px] text-[#1E293B]/55">
              <span>Click any result to jump straight to that section</span>
              <span className="font-mono">ESC to close</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
