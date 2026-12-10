import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  CreditCard,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  HELP_DESK_SUGGESTED_QUESTIONS,
  useMemberHelpDesk,
} from '../context/MemberHelpDeskContext';
import { MemberNavPage } from '../types/library';
import {
  computeLoanFine,
  formatCurrency,
  isLoanOverdue,
  todayISO,
} from '../utils/libraryHelpers';
import { HelpDeskMessageFeed } from './HelpDeskMessageFeed';
import { ConfirmDialog } from './ConfirmDialog';

interface MemberHelpDeskProps {
  onNavigate: (page: MemberNavPage) => void;
}

export function MemberHelpDesk({ onNavigate }: MemberHelpDeskProps) {
  const { db, session } = useLibrary();
  const { messages, hasUserMessages, sendQuestion, clearChat } =
    useMemberHelpDesk();
  const today = todayISO();

  const memberId = session?.memberId || '';

  const [input, setInput] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  const myLoans = useMemo(
    () => db.loans.filter((l) => l.memberId === memberId),
    [db.loans, memberId]
  );

  const activeBorrowed = useMemo(
    () => myLoans.filter((l) => l.status === 'Issued'),
    [myLoans]
  );

  const overdueLoans = useMemo(
    () => activeBorrowed.filter((l) => isLoanOverdue(l, today)),
    [activeBorrowed, today]
  );

  const unpaidFinalized = useMemo(
    () =>
      myLoans.filter(
        (l) => l.status === 'Returned' && !l.finePaid && l.fineAmount > 0
      ),
    [myLoans]
  );

  const activeReservations = useMemo(
    () =>
      (db.reservations ?? []).filter(
        (r) => r.memberId === memberId && r.status === 'Active'
      ),
    [db.reservations, memberId]
  );

  const remainingQuota = Math.max(
    0,
    db.settings.maxBooksPerMember - activeBorrowed.length
  );

  const totalOutstandingDues = useMemo(() => {
    const finalizedTotal = unpaidFinalized.reduce(
      (sum, l) => sum + l.fineAmount,
      0
    );
    const accruingTotal = overdueLoans.reduce(
      (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
      0
    );
    return finalizedTotal + accruingTotal;
  }, [unpaidFinalized, overdueLoans, db.settings.fineRatePerDay, today]);

  const handleSend = (text: string) => {
    if (sendQuestion(text)) {
      setInput('');
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleSend(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(input);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#0F172A] text-white">
            <Bot className="h-5 w-5 text-indigo-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#1E293B]">
              {db.settings.libraryName} AI Help Desk
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#1E293B]/65">
              Powered directly by your live library database and synchronized with the
              floating Help Desk popup — ask in English, Bangla, or Banglish about
              borrowed books, rules, due dates, holds, fines, or any catalog title.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Library Catalog</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('borrowed')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Borrowed Books</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('dues-payments')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            <CreditCard className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Dues &amp; Payments</span>
          </button>
          {hasUserMessages && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Account Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#1E293B]/60">Active Borrowed</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#1E293B]">
            {activeBorrowed.length}{' '}
            <span className="text-xs font-normal text-[#1E293B]/50">
              / {db.settings.maxBooksPerMember}
            </span>
          </p>
        </div>
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#1E293B]/60">Remaining Quota</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
            {remainingQuota}{' '}
            <span className="text-xs font-normal text-[#1E293B]/50">slot(s)</span>
          </p>
        </div>
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#1E293B]/60">Active Holds</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#4F46E5]">
            {activeReservations.length}
          </p>
        </div>
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white px-4 py-3">
          <p className="text-[11px] font-medium text-[#1E293B]/60">Outstanding Dues</p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums ${
              totalOutstandingDues > 0 ? 'text-rose-600' : 'text-[#1E293B]'
            }`}
          >
            {formatCurrency(totalOutstandingDues, db.settings.currencySymbol)}
          </p>
        </div>
      </div>

      {/* Synchronized Chat Workspace */}
      <div className="flex flex-col overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
        {/* Quick Prompts */}
        <div className="border-b border-[#1E293B]/10 bg-[#F8FAFC] px-4 py-3">
          <p className="mb-2 text-xs font-medium text-[#1E293B]/65">
            Quick Questions
          </p>
          <div className="flex flex-wrap gap-2">
            {HELP_DESK_SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSend(q)}
                className="rounded-[8px] border border-[#1E293B]/12 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-[#1E293B]/80 transition-colors hover:border-[#4F46E5]/50 hover:bg-indigo-50/70 hover:text-[#4F46E5]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Shared Messages Feed */}
        <div className="h-[440px] overflow-y-auto px-4 py-5 sm:px-6">
          <HelpDeskMessageFeed messages={messages} onNavigate={onNavigate} />
          <div ref={messagesEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-[#1E293B]/10 bg-[#F8FAFC] p-3 sm:p-4"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={1000}
              placeholder="Ask about your borrowed books, due dates, rules, holds, fines, or search any book/author/ISBN..."
              className="flex-1 resize-none rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2.5 text-sm text-[#1E293B] placeholder:text-[#1E293B]/45 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-[10px] bg-[#4F46E5] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#4F46E5]/90 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-[#1E293B]/55">
            Press Enter to send · Shift+Enter for a new line · Synced live with the floating Help Desk popup.
          </p>
        </form>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearChat}
        title="Clear Help Desk Conversation"
        message="Are you sure you want to clear all messages in this Help Desk session? This clears both this page and the floating popup."
        confirmLabel="Clear Chat"
        variant="warning"
      />
    </div>
  );
}
