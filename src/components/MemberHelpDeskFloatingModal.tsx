import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Maximize2,
  MessageSquareText,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  HELP_DESK_QUICK_MODAL_PROMPTS,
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

interface MemberHelpDeskFloatingModalProps {
  activePage: MemberNavPage;
  onNavigate: (page: MemberNavPage) => void;
}

export function MemberHelpDeskFloatingModal({
  activePage,
  onNavigate,
}: MemberHelpDeskFloatingModalProps) {
  const { db, session } = useLibrary();
  const {
    messages,
    hasUserMessages,
    userMessageCount,
    isModalOpen,
    openModal,
    closeModal,
    sendQuestion,
    clearChat,
  } = useMemberHelpDesk();

  const [input, setInput] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const isMember = session?.role === 'member';
  const memberId = session?.memberId || '';
  const today = todayISO();

  // Close floating modal automatically when navigating to the full Help Desk page
  useEffect(() => {
    if (activePage === 'help-desk' && isModalOpen) {
      closeModal();
    }
  }, [activePage, isModalOpen, closeModal]);

  // Escape key closes modal (when confirm dialog is not open)
  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmClearOpen) {
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, confirmClearOpen, closeModal]);

  // Scroll to newest message when modal opens or messages change
  useEffect(() => {
    if (!isModalOpen) return;
    const timer = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isModalOpen, messages]);

  // Focus input cleanly when opening modal
  useEffect(() => {
    if (!isModalOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isModalOpen]);

  const activeBorrowed = useMemo(
    () => db.loans.filter((l) => l.memberId === memberId && l.status === 'Issued'),
    [db.loans, memberId]
  );

  const activeHoldsCount = useMemo(
    () =>
      (db.reservations ?? []).filter(
        (r) => r.memberId === memberId && r.status === 'Active'
      ).length,
    [db.reservations, memberId]
  );

  const totalOutstandingDues = useMemo(() => {
    const overdueTotal = activeBorrowed
      .filter((l) => isLoanOverdue(l, today))
      .reduce(
        (sum, l) => sum + computeLoanFine(l, db.settings.fineRatePerDay, today),
        0
      );
    const unpaidReturned = db.loans
      .filter(
        (l) =>
          l.memberId === memberId &&
          l.status === 'Returned' &&
          !l.finePaid &&
          l.fineAmount > 0
      )
      .reduce((sum, l) => sum + l.fineAmount, 0);
    return overdueTotal + unpaidReturned;
  }, [activeBorrowed, db.loans, db.settings.fineRatePerDay, memberId, today]);

  // Strictly member panel only; never render in admin panel
  if (!isMember) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (sendQuestion(input)) {
      setInput('');
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (sendQuestion(input)) {
        setInput('');
        inputRef.current?.focus();
      }
    }
  };

  const handleActionNavigate = (page: MemberNavPage) => {
    closeModal();
    onNavigate(page);
  };

  const handleExpandToFullPage = () => {
    closeModal();
    onNavigate('help-desk');
  };

  return (
    <div className="no-print">
      {/* Floating Launcher Button (hidden while on the dedicated Help Desk page or while modal is open) */}
      <AnimatePresence>
        {!isModalOpen && activePage !== 'help-desk' && (
          <motion.button
            key="helpdesk-fab"
            type="button"
            onClick={openModal}
            initial={{ opacity: 0, scale: 0.92, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 10 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Open Member AI Help Desk"
            className="fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2.5 rounded-[14px] border border-indigo-400/30 bg-[#0F172A] px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/20 transition-transform hover:-translate-y-0.5 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 sm:bottom-6 sm:right-6"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[#4F46E5] text-white">
              <MessageSquareText className="h-4 w-4" />
            </span>
            <span className="whitespace-nowrap">AI Help Desk</span>
            {userMessageCount > 0 && (
              <span className="font-mono text-xs font-medium tabular-nums text-indigo-300">
                ({userMessageCount})
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Synchronized Chat Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-end sm:p-5">
            {/* Subtle Backdrop */}
            <motion.div
              key="helpdesk-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={closeModal}
              aria-hidden="true"
              className="fixed inset-0 bg-[#0F172A]/35 backdrop-blur-[2px]"
            />

            {/* Floating Modal Panel */}
            <motion.section
              key="helpdesk-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Member AI Help Desk Chat"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-[86vh] w-full flex-col overflow-hidden rounded-t-[16px] border border-[#1E293B]/15 bg-white shadow-2xl sm:h-[640px] sm:max-h-[calc(100vh-2.5rem)] sm:w-[440px] sm:rounded-[16px]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-3 bg-[#0F172A] px-4 py-3.5 text-white">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#4F46E5] text-white">
                    <Bot className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold tracking-tight text-white">
                      {db.settings.libraryName} Help Desk
                    </h2>
                    <p className="truncate text-[11px] text-slate-300">
                      Live Database · English &amp; বাংলা
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {hasUserMessages && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearOpen(true)}
                      title="Clear conversation"
                      aria-label="Clear Help Desk conversation"
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-300 transition-colors hover:bg-white/10 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExpandToFullPage}
                    title="Open full Help Desk page"
                    aria-label="Open full Help Desk page"
                    className="flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    title="Close Help Desk"
                    aria-label="Close Help Desk modal"
                    className="flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Clean Live Member Context Bar (unboxed hairline metadata) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B]/10 bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#1E293B]/70">
                <div className="flex items-center gap-2 tabular-nums">
                  <span>
                    Borrowed{' '}
                    <strong className="font-semibold text-[#1E293B]">
                      {activeBorrowed.length}/{db.settings.maxBooksPerMember}
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#1E293B]/30">
                    ·
                  </span>
                  <span>
                    Holds{' '}
                    <strong className="font-semibold text-[#1E293B]">
                      {activeHoldsCount}
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#1E293B]/30">
                    ·
                  </span>
                  <span>
                    Dues{' '}
                    <strong
                      className={`font-semibold ${
                        totalOutstandingDues > 0
                          ? 'text-rose-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrency(
                        totalOutstandingDues,
                        db.settings.currencySymbol
                      )}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleExpandToFullPage}
                  className="font-medium text-[#4F46E5] hover:underline whitespace-nowrap shrink-0"
                >
                  Full view
                </button>
              </div>

              {/* Quick Prompts Bar */}
              <div className="border-b border-[#1E293B]/10 bg-white px-4 py-2.5">
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {HELP_DESK_QUICK_MODAL_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        sendQuestion(prompt);
                        inputRef.current?.focus();
                      }}
                      className="shrink-0 rounded-[8px] border border-[#1E293B]/12 bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-medium text-[#1E293B]/80 transition-colors hover:border-[#4F46E5]/40 hover:bg-indigo-50/70 hover:text-[#4F46E5] whitespace-nowrap"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Synchronized Messages Feed */}
              <div className="flex-1 overflow-y-auto px-4 py-4">
                <HelpDeskMessageFeed
                  messages={messages}
                  onNavigate={handleActionNavigate}
                  compact
                />
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSubmit}
                className="border-t border-[#1E293B]/10 bg-[#F8FAFC] p-3"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    maxLength={1000}
                    placeholder="Ask about books, due dates, fines, or rules..."
                    className="max-h-24 min-h-[42px] flex-1 resize-none rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-2.5 text-sm text-[#1E293B] placeholder:text-[#1E293B]/45 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/15"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send message"
                    className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[10px] bg-[#4F46E5] text-white transition-colors hover:bg-[#4F46E5]/90 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] text-[#1E293B]/50">
                  Synced with the AI Help Desk page · Enter to send
                </p>
              </form>
            </motion.section>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearChat}
        title="Clear Help Desk Conversation"
        message="This will clear your current Help Desk chat history from both this popup and the AI Help Desk page. Continue?"
        confirmLabel="Clear Chat"
        variant="warning"
      />
    </div>
  );
}
