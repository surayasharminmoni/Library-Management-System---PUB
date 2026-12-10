import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePushNotifications } from '../context/PushNotificationContext';
import { NotificationType } from '../types/library';
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { FollowUpMailModal } from '../components/FollowUpMailModal';

export function NotificationsPage() {
  const {
    db,
    session,
    sendNotification,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    scanDeadlinesForNotifications,
    updateSettings,
    showToast,
  } = useLibrary();

  const isAdmin = session?.role === 'admin';
  const {
    isActive: pushActive,
    permission: pushPermission,
    openPromptModal,
    disablePushNotifications,
    sendTestPush,
  } = usePushNotifications();

  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmMarkAllOpen, setConfirmMarkAllOpen] = useState(false);
  const [followUpMailOpen, setFollowUpMailOpen] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [noticeRecipient, setNoticeRecipient] = useState('all');
  const [noticeType, setNoticeType] = useState<NotificationType>('announcement');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeError, setNoticeError] = useState('');

  const handleSendNotice = (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeError('');
    const res = sendNotification({
      title: noticeTitle,
      message: noticeMessage,
      type: noticeType,
      targetRole: noticeRecipient === 'all' ? 'all' : 'member',
      memberId: noticeRecipient === 'all' ? undefined : noticeRecipient,
    });
    if (!res.ok) {
      setNoticeError(res.message);
      return;
    }
    setNoticeTitle('');
    setNoticeMessage('');
    setNoticeRecipient('all');
    setNoticeType('announcement');
    setComposeOpen(false);
  };

  const unreadForSessionCount = db.notifications.filter((n) => {
    if (n.read) return false;
    if (!isAdmin && n.targetRole === 'admin') return false;
    if (!isAdmin && n.memberId && n.memberId !== session?.memberId) return false;
    return true;
  }).length;

  const visibleNotifications = db.notifications.filter((n) => {
    if (!isAdmin && n.targetRole === 'admin') return false;
    if (!isAdmin && n.memberId && n.memberId !== session?.memberId) return false;
    if (readFilter === 'unread' && n.read) return false;
    if (typeFilter !== 'all' && n.type !== typeFilter) return false;
    return true;
  });

  const typeLabel: Record<NotificationType, string> = {
    announcement: 'Library Notice',
    deadline: 'Return Deadline',
    overdue: 'Overdue Alert',
    fine: 'Fine Notice',
    issue: 'Book Issued',
    return: 'Book Returned',
    renewal: 'Loan Renewed',
    reservation: 'Book Hold',
  };

  const toggleEmail = () => {
    updateSettings({
      notifications: {
        ...db.settings.notifications,
        emailEnabled: !db.settings.notifications.emailEnabled,
      },
    });
  };

  const toggleSms = () => {
    updateSettings({
      notifications: {
        ...db.settings.notifications,
        smsEnabled: !db.settings.notifications.smsEnabled,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/35 to-sky-50/40 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Notification Center
          </h2>
          <p className="text-xs text-[#1E293B]/65">
            Deadlines, overdue alerts, fine assessments, renewals, holds, and circulation history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setFollowUpMailOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Mail className="h-3.5 w-3.5 text-indigo-300" />
              <span>Follow-up Mail</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setNoticeError('');
                setComposeOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Notice</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={scanDeadlinesForNotifications}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#4F46E5]" />
              <span>Check Deadlines</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (unreadForSessionCount === 0) {
                showToast('info', 'All notifications are already marked as read.');
              } else {
                setConfirmMarkAllOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5 whitespace-nowrap"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Mark All Read</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Read</span>
            </button>
          )}
        </div>
      </div>

      {/* Browser Push Notification Control Strip */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
              pushActive
                ? 'bg-emerald-50 text-emerald-700'
                : pushPermission === 'denied'
                ? 'bg-rose-50 text-rose-600'
                : 'bg-indigo-50 text-[#4F46E5]'
            }`}
          >
            {pushPermission === 'denied' ? (
              <BellOff className="h-4.5 w-4.5" />
            ) : (
              <BellRing className="h-4.5 w-4.5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <h3 className="font-semibold text-[#1E293B]">
                Real-Time Browser Push Notifications
              </h3>
              <span aria-hidden="true" className="text-[#1E293B]/30">
                ·
              </span>
              <span
                className={`font-semibold ${
                  pushActive
                    ? 'text-emerald-700'
                    : pushPermission === 'denied'
                    ? 'text-rose-600'
                    : 'text-[#4F46E5]'
                }`}
              >
                {pushActive
                  ? 'Allowed & Active'
                  : pushPermission === 'denied'
                  ? 'Blocked in Browser'
                  : pushPermission === 'unsupported'
                  ? 'In-App Alerts Only'
                  : 'Not Enabled Yet'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#1E293B]/65">
              Receive instant desktop alerts whenever books are borrowed, due dates approach, or follow-up notices arrive.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pushActive ? (
            <>
              <button
                type="button"
                onClick={sendTestPush}
                className="rounded-[8px] border border-[#1E293B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                Send Test Push
              </button>
              <button
                type="button"
                onClick={disablePushNotifications}
                className="rounded-[8px] border border-rose-200 bg-rose-50/60 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100/70 whitespace-nowrap"
              >
                Pause Push
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openPromptModal}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>Allow Push Notifications</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-[12px] border border-[#1E293B]/10 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1 w-fit">
          {(['all', 'unread'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setReadFilter(mode)}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                readFilter === mode
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <select
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(e.target.value as 'all' | NotificationType)
          }
          aria-label="Filter notifications by type"
          className="rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5]"
        >
          <option value="all">All Notification Types</option>
          <option value="announcement">Library Notices</option>
          <option value="deadline">Return Deadlines</option>
          <option value="overdue">Overdue Books</option>
          <option value="fine">Outstanding Fines</option>
          <option value="issue">Book Issue</option>
          <option value="return">Book Return</option>
          <option value="renewal">Loan Renewals</option>
          <option value="reservation">Book Holds</option>
        </select>
      </div>

      {/* Notification List */}
      {visibleNotifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You are caught up. New circulation and deadline alerts will appear here."
        />
      ) : (
        <div className="divide-y divide-[#1E293B]/10 overflow-hidden rounded-[12px] border border-[#1E293B]/10 bg-white">
          {visibleNotifications.map((n) => {
            const typeColor =
              n.type === 'overdue' || n.type === 'fine'
                ? 'text-rose-600'
                : n.type === 'deadline' || n.type === 'reservation'
                ? 'text-amber-600'
                : n.type === 'return'
                ? 'text-emerald-600'
                : n.type === 'renewal'
                ? 'text-sky-600'
                : n.type === 'announcement'
                ? 'text-violet-700'
                : 'text-[#4F46E5]';
            const unreadBg =
              n.type === 'overdue' || n.type === 'fine'
                ? 'bg-rose-50/40'
                : n.type === 'deadline' || n.type === 'reservation'
                ? 'bg-amber-50/40'
                : n.type === 'renewal'
                ? 'bg-sky-50/40'
                : n.type === 'announcement'
                ? 'bg-violet-50/45'
                : 'bg-indigo-50/40';

            return (
              <div
                key={n.id}
                className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                  n.read ? 'bg-white' : unreadBg
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        n.read ? 'text-[#1E293B]/75' : typeColor
                      }`}
                    >
                      {n.title}
                    </span>
                    <span className="text-[#1E293B]/30" aria-hidden="true">
                      ·
                    </span>
                    <span className={`font-medium ${n.read ? 'text-[#1E293B]/60' : typeColor}`}>
                      {typeLabel[n.type]}
                    </span>
                    <span className="text-[#1E293B]/30" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#1E293B]/50">
                      {new Date(n.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-justify text-sm text-[#1E293B]">{n.message}</p>
                </div>

                <button
                  type="button"
                  onClick={() => markNotificationRead(n.id, !n.read)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-[#1E293B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:border-indigo-200 hover:bg-indigo-50/50 w-fit whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5 text-[#4F46E5]" />
                  <span>{n.read ? 'Mark Unread' : 'Mark Read'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Email / SMS Channel Settings (Admin only) */}
      {isAdmin && (
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              External Channel Preferences (Integration Configuration)
            </h3>
            <p className="mt-1 text-justify text-xs leading-relaxed text-[#1E293B]/60">
              Configure Email and SMS gateway options. Note: External Email/SMS
              delivery requires connecting a server-side provider; toggles below
              store configuration preferences locally.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex items-start justify-between gap-4 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-sky-50 text-sky-600">
                  <Mail className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#1E293B]">
                    Email Notifications
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#1E293B]/60">
                    Provider: {db.settings.notifications.emailProvider}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleEmail}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  db.settings.notifications.emailEnabled
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-[#1E293B]/15 bg-white text-[#1E293B]'
                }`}
              >
                {db.settings.notifications.emailEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="flex items-start justify-between gap-4 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-violet-50 text-violet-600">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#1E293B]">
                    SMS Reminders
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#1E293B]/60">
                    Provider: {db.settings.notifications.smsProvider}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleSms}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  db.settings.notifications.smsEnabled
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-[#1E293B]/15 bg-white text-[#1E293B]'
                }`}
              >
                {db.settings.notifications.smsEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Send Library Notice"
        subtitle="Broadcast an announcement to all members or send a direct reminder to an individual member."
      >
        <form onSubmit={handleSendNotice} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Recipient
              </label>
              <select
                value={noticeRecipient}
                onChange={(e) => setNoticeRecipient(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="all">All Registered Members</option>
                {db.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.memberCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Notice Category
              </label>
              <select
                value={noticeType}
                onChange={(e) => setNoticeType(e.target.value as NotificationType)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                <option value="announcement">Library Notice / Announcement</option>
                <option value="deadline">Return Deadline Reminder</option>
                <option value="overdue">Overdue Warning</option>
                <option value="fine">Fine Reminder</option>
                <option value="reservation">Hold Pickup Ready</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Notice Title
            </label>
            <input
              type="text"
              required
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="e.g., Extended Exam Week Library Hours"
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Message
            </label>
            <textarea
              rows={3}
              required
              value={noticeMessage}
              onChange={(e) => setNoticeMessage(e.target.value)}
              placeholder="Write clear instructions or details for the recipient(s)..."
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>

          {noticeError && (
            <p className="rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {noticeError}
            </p>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white hover:bg-[#4F46E5]/90"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Notice</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmMarkAllOpen}
        onClose={() => setConfirmMarkAllOpen(false)}
        onConfirm={markAllNotificationsRead}
        title="Mark All Notifications Read"
        message={`Are you sure you want to mark all ${unreadForSessionCount} unread notification(s) as read?`}
        confirmLabel="Mark All Read"
        variant="warning"
      />

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearReadNotifications}
        title="Clear Read Notifications"
        message="Are you sure you want to permanently remove all read notifications from your notification history? Unread alerts will remain."
        confirmLabel="Clear Read"
      />

      {isAdmin && (
        <FollowUpMailModal
          open={followUpMailOpen}
          onClose={() => setFollowUpMailOpen(false)}
        />
      )}
    </div>
  );
}
