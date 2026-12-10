import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BellOff,
  BellRing,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  MailCheck,
  Send,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePushNotifications } from '../context/PushNotificationContext';

export function PushNotificationModal() {
  const { db, session } = useLibrary();
  const {
    permission,
    isActive,
    isPromptModalOpen,
    closePromptModal,
    dismissPromptForLater,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPush,
  } = usePushNotifications();

  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!isPromptModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePromptModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPromptModalOpen, closePromptModal]);

  if (!session) return null;

  const isAdmin = session.role === 'admin';

  const features = isAdmin
    ? [
        {
          icon: BookOpen,
          title: 'Live Borrow, Return & Hold Alerts',
          detail:
            'Receive instant desktop notifications whenever a member borrows, renews, reserves, or returns a book.',
        },
        {
          icon: CalendarClock,
          title: 'Overdue & Fine Settlement Updates',
          detail:
            'Stay updated in real time on overdue deadlines and newly recorded bKash, Nagad, or desk fine payments.',
        },
        {
          icon: MailCheck,
          title: 'Follow-up & Notice Confirmations',
          detail:
            'Synchronized directly with your Firebase Firestore database across admin and member sessions.',
        },
      ]
    : [
        {
          icon: CalendarClock,
          title: 'Return Deadline & Overdue Reminders',
          detail:
            'Get timely push alerts before your borrowed books are due so you never miss a return date or incur fines.',
        },
        {
          icon: MailCheck,
          title: 'Admin Follow-ups & Hold Pickup Notices',
          detail:
            'Know right away when the librarian sends a follow-up reminder or when your reserved book is ready.',
        },
        {
          icon: BookOpen,
          title: 'Borrow, Renewal & Fine Confirmations',
          detail:
            'Instant browser notifications whenever a book is issued, renewed, returned, or a fine is settled.',
        },
      ];

  const handleAllowClick = async () => {
    if (requesting) return;
    setRequesting(true);
    try {
      const res = await enablePushNotifications();
      if (res.ok) {
        closePromptModal();
      }
    } finally {
      setRequesting(false);
    }
  };

  return (
    <AnimatePresence>
      {isPromptModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Enable Push Notifications"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closePromptModal}
            className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-[16px] border border-[#1E293B]/15 bg-white shadow-2xl"
          >
            {/* Dark Executive Header */}
            <div className="relative bg-[#0F172A] px-6 py-5 text-white">
              <button
                type="button"
                onClick={closePromptModal}
                aria-label="Close push notification dialog"
                className="absolute right-4 top-4 rounded-[8px] p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex items-start gap-3.5 pr-8">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#4F46E5] text-white">
                  {permission === 'denied' ? (
                    <BellOff className="h-5 w-5" />
                  ) : (
                    <BellRing className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-medium text-indigo-300">
                    {db.settings.libraryName} · {isAdmin ? 'Admin Console' : 'Member Portal'}
                  </p>
                  <h2 className="mt-0.5 text-base font-bold tracking-tight text-white">
                    {isActive
                      ? 'Push Notifications Active'
                      : 'Allow Real-Time Push Notifications'}
                  </h2>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-4 px-6 py-5">
              {isActive && (
                <div className="flex items-start gap-2.5 rounded-[10px] border border-emerald-200 bg-emerald-50/75 px-3.5 py-3 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Browser push alerts are enabled</p>
                    <p className="mt-0.5 text-emerald-800/80">
                      New library notifications from Firestore will appear immediately on this device.
                    </p>
                  </div>
                </div>
              )}

              {permission === 'denied' && (
                <div className="flex items-start gap-2.5 rounded-[10px] border border-rose-200 bg-rose-50/75 px-3.5 py-3 text-xs text-rose-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">Blocked in Browser Settings</p>
                    <p className="mt-0.5 leading-relaxed text-rose-800/85">
                      To re-enable push alerts, click the site settings (lock) icon in your browser
                      address bar, set <strong>Notifications</strong> to <strong>Allow</strong>, and reload.
                    </p>
                  </div>
                </div>
              )}

              {permission === 'unsupported' && (
                <div className="flex items-start gap-2.5 rounded-[10px] border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Desktop Push Unavailable Here</p>
                    <p className="mt-0.5 leading-relaxed text-amber-800/85">
                      This browser or embedded preview blocks system push prompts. Open the deployed
                      app directly in a standard tab to allow OS push notifications; in-app alerts work normally.
                    </p>
                  </div>
                </div>
              )}

              {/* Feature List with Hairline Dividers */}
              <div className="divide-y divide-[#1E293B]/10">
                {features.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#F8FAFC] text-[#4F46E5] border border-[#1E293B]/10">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E293B]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#1E293B]/65">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
                {isActive ? (
                  <>
                    <button
                      type="button"
                      onClick={disablePushNotifications}
                      className="rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
                    >
                      Pause Alerts
                    </button>
                    <button
                      type="button"
                      onClick={sendTestPush}
                      className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send Test Push</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={dismissPromptForLater}
                      className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
                    >
                      Maybe Later
                    </button>
                    {permission !== 'denied' && permission !== 'unsupported' && (
                      <button
                        type="button"
                        disabled={requesting}
                        onClick={() => void handleAllowClick()}
                        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]/90 disabled:opacity-60 whitespace-nowrap"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>
                          {requesting ? 'Requesting...' : 'Allow Push Notifications'}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
