import React from 'react';

interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#1E293B]/15 bg-white px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#4F46E5]/10 text-[#4F46E5]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3.5 text-sm font-semibold text-[#1E293B]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#1E293B]/60">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4F46E5]/90 whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
