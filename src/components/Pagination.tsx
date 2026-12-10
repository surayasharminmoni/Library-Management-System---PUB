import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="flex flex-col gap-3 border-t border-[#1E293B]/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-[#1E293B]/65 tabular-nums">
        Showing <span className="font-medium text-[#1E293B]">{start}</span> to{' '}
        <span className="font-medium text-[#1E293B]">{end}</span> of{' '}
        <span className="font-medium text-[#1E293B]">{totalItems}</span> entries
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#1E293B]/15 bg-white text-[#1E293B] transition-colors hover:bg-[#1E293B]/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
          <button
            key={page}
            type="button"
            onClick={() => onPageChange(page)}
            className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-[10px] px-2 text-xs font-medium tabular-nums transition-colors ${
              page === currentPage
                ? 'bg-[#4F46E5] text-white'
                : 'border border-[#1E293B]/15 bg-white text-[#1E293B] hover:bg-[#1E293B]/5'
            }`}
          >
            {page}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#1E293B]/15 bg-white text-[#1E293B] transition-colors hover:bg-[#1E293B]/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
