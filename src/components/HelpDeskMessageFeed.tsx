import { ReactNode } from 'react';
import { ArrowRight, Bot, User } from 'lucide-react';
import { HelpDeskChatMessage } from '../context/MemberHelpDeskContext';
import { MemberNavPage } from '../types/library';

interface HelpDeskMessageFeedProps {
  messages: HelpDeskChatMessage[];
  onNavigate: (page: MemberNavPage) => void;
  compact?: boolean;
}

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-[#1E293B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

function renderFormattedMessage(text: string): ReactNode {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`list-${keyPrefix}`} className="my-1.5 space-y-1 pl-4 list-disc">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(index);
      return;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }

    flushList(index);
    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="space-y-1.5">{blocks}</div>;
}

export function HelpDeskMessageFeed({
  messages,
  onNavigate,
  compact = false,
}: HelpDeskMessageFeedProps) {
  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-4'}>
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        return (
          <div
            key={msg.id}
            className={`flex items-start ${compact ? 'gap-2.5' : 'gap-3'} ${
              isUser ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <div
              className={`flex shrink-0 items-center justify-center rounded-[10px] ${
                compact ? 'h-7 w-7' : 'h-8 w-8'
              } ${
                isUser
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#4F46E5] text-white'
              }`}
            >
              {isUser ? (
                <User className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              ) : (
                <Bot className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
              )}
            </div>
            <div
              className={`rounded-[12px] ${
                compact
                  ? 'max-w-[86%] px-3.5 py-2.5 text-[13px]'
                  : 'max-w-[85%] px-4 py-3 text-sm sm:max-w-[78%]'
              } ${
                isUser
                  ? 'bg-[#4F46E5] text-white'
                  : 'border border-[#1E293B]/10 bg-[#F8FAFC] text-[#1E293B]'
              }`}
            >
              {isUser ? (
                <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
              ) : (
                <>
                  {renderFormattedMessage(msg.text)}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#1E293B]/10 pt-2">
                      {msg.actions.map((action) => (
                        <button
                          key={`${msg.id}-${action.page}`}
                          type="button"
                          onClick={() => onNavigate(action.page)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-[#4F46E5]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4F46E5] transition-colors hover:bg-indigo-50 whitespace-nowrap"
                        >
                          <span>Open {action.label}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              <p
                className={`mt-1.5 text-[10px] tabular-nums ${
                  isUser ? 'text-indigo-100/80 text-right' : 'text-[#1E293B]/45'
                }`}
              >
                {isUser ? 'You' : 'Help Desk'} · {msg.timestamp}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
