import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useLibrary } from './LibraryContext';
import {
  answerMemberHelpDeskQuery,
  HelpDeskAction,
} from '../utils/memberHelpDeskEngine';

export interface HelpDeskChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  actions?: HelpDeskAction[];
}

export const HELP_DESK_SUGGESTED_QUESTIONS = [
  'What books do I currently have borrowed and when are they due?',
  'How do I borrow, renew, or place a hold on a book?',
  'Do I have any overdue books or unpaid fines?',
  'Which books are available right now in the catalog?',
  'What is in my holds and saved reading list?',
  'আমার বর্তমানে কোন বই borrow করা আছে আর নিয়ম কী?',
];

export const HELP_DESK_QUICK_MODAL_PROMPTS = [
  'My borrowed books & due dates',
  'Overdue books or unpaid fines?',
  'How to borrow or renew?',
  'আমার কোন বই নেওয়া আছে?',
];

const STORAGE_PREFIX = 'pub_member_helpdesk_chat_v1_';

function formatClockTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildWelcomeMessage(
  firstName: string,
  libraryName: string
): HelpDeskChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    text: `Hello ${firstName}! Welcome to the **${libraryName} Member AI Help Desk**.\n\nEverything here answers directly from the live **${libraryName}** database (no external API needed). Ask in English, Bangla, or Banglish about:\n- Your currently borrowed books, due dates, and renewal eligibility\n- How to borrow books, place holds, return books, or pay library fines\n- Your borrowing history, active holds, unread notices, and saved reading list\n- Any book title, author, ISBN, shelf number, journal, or thesis in our catalog`,
    timestamp: formatClockTime(),
  };
}

function loadSavedMessages(memberId: string): HelpDeskChatMessage[] | null {
  if (!memberId) return null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${memberId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as HelpDeskChatMessage[];
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function saveMessages(memberId: string, messages: HelpDeskChatMessage[]): void {
  if (!memberId) return;
  try {
    sessionStorage.setItem(
      `${STORAGE_PREFIX}${memberId}`,
      JSON.stringify(messages.slice(-60))
    );
  } catch {
    // Ignore storage quota errors
  }
}

interface MemberHelpDeskContextValue {
  messages: HelpDeskChatMessage[];
  hasUserMessages: boolean;
  userMessageCount: number;
  isModalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  toggleModal: () => void;
  sendQuestion: (rawQuestion: string) => boolean;
  clearChat: () => void;
}

const MemberHelpDeskContext = createContext<MemberHelpDeskContextValue | null>(
  null
);

export function MemberHelpDeskProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { db, session, showToast } = useLibrary();
  const isMember = session?.role === 'member';
  const memberId = isMember ? session?.memberId || '' : '';
  const member = db.members.find((m) => m.id === memberId);

  const firstName = (member?.fullName || session?.name || 'Member').split(
    ' '
  )[0];
  const libraryName = db.settings.libraryName || 'Pundra University Central Library';

  const [messages, setMessages] = useState<HelpDeskChatMessage[]>(() => {
    if (memberId) {
      const saved = loadSavedMessages(memberId);
      if (saved) return saved;
    }
    return [buildWelcomeMessage(firstName, libraryName)];
  });

  const [isModalOpen, setIsModalOpen] = useState(false);

  // Sync chat session when switching logged-in member or logging out
  useEffect(() => {
    if (!isMember || !memberId) {
      setIsModalOpen(false);
      return;
    }
    const saved = loadSavedMessages(memberId);
    if (saved) {
      setMessages(saved);
    } else {
      setMessages([buildWelcomeMessage(firstName, libraryName)]);
    }
  }, [isMember, memberId, firstName, libraryName]);

  // Keep welcome message library/member name fresh if no user messages yet
  useEffect(() => {
    if (!memberId) return;
    saveMessages(memberId, messages);
  }, [memberId, messages]);

  const sendQuestion = useCallback(
    (rawQuestion: string): boolean => {
      const trimmed = rawQuestion.trim();
      if (!trimmed || !memberId) return false;

      const now = Date.now();
      const userMsg: HelpDeskChatMessage = {
        id: `user-${now}`,
        role: 'user',
        text: trimmed,
        timestamp: formatClockTime(),
      };

      const answer = answerMemberHelpDeskQuery(trimmed, db, memberId);
      const assistantMsg: HelpDeskChatMessage = {
        id: `assistant-${now + 1}`,
        role: 'assistant',
        text: answer.text,
        timestamp: formatClockTime(),
        actions: answer.actions,
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      return true;
    },
    [db, memberId]
  );

  const clearChat = useCallback(() => {
    const fresh = [buildWelcomeMessage(firstName, libraryName)];
    setMessages(fresh);
    if (memberId) {
      saveMessages(memberId, fresh);
    }
    showToast('info', 'Help Desk conversation cleared.');
  }, [firstName, libraryName, memberId, showToast]);

  const openModal = useCallback(() => setIsModalOpen(true), []);
  const closeModal = useCallback(() => setIsModalOpen(false), []);
  const toggleModal = useCallback(() => setIsModalOpen((prev) => !prev), []);

  const userMessageCount = useMemo(
    () => messages.filter((m) => m.role === 'user').length,
    [messages]
  );

  const value = useMemo<MemberHelpDeskContextValue>(
    () => ({
      messages,
      hasUserMessages: userMessageCount > 0,
      userMessageCount,
      isModalOpen,
      openModal,
      closeModal,
      toggleModal,
      sendQuestion,
      clearChat,
    }),
    [
      messages,
      userMessageCount,
      isModalOpen,
      openModal,
      closeModal,
      toggleModal,
      sendQuestion,
      clearChat,
    ]
  );

  return (
    <MemberHelpDeskContext.Provider value={value}>
      {children}
    </MemberHelpDeskContext.Provider>
  );
}

export function useMemberHelpDesk(): MemberHelpDeskContextValue {
  const ctx = useContext(MemberHelpDeskContext);
  if (!ctx) {
    throw new Error(
      'useMemberHelpDesk must be used inside MemberHelpDeskProvider'
    );
  }
  return ctx;
}
