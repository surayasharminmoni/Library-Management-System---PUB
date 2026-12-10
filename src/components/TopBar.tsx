import { useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  GraduationCap,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePushNotifications } from '../context/PushNotificationContext';
import { ConfirmDialog } from './ConfirmDialog';

interface TopBarProps {
  pageTitle: string;
  onOpenMobileMenu: () => void;
  onOpenQuickSearch: () => void;
  onNavigateNotifications: () => void;
  onNavigateProfile: () => void;
}

export function TopBar({
  pageTitle,
  onOpenMobileMenu,
  onOpenQuickSearch,
  onNavigateNotifications,
  onNavigateProfile,
}: TopBarProps) {
  const { db, session, logout } = useLibrary();
  const { isActive: pushActive, permission: pushPermission, openPromptModal } =
    usePushNotifications();
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const isAdmin = session?.role === 'admin';
  const isTeacher = session?.role === 'teacher';

  const unreadCount = db.notifications.filter((n) => {
    if (n.read) return false;
    if (isAdmin) return true;
    if (n.targetRole === 'admin') return false;
    if (n.memberId && n.memberId !== session?.memberId) return false;
    return true;
  }).length;

  return (
    <>
      <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-indigo-100/80 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="rounded-[10px] p-2 text-[#1E293B]/70 hover:bg-indigo-50 hover:text-[#4F46E5] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span
              className={`hidden font-medium sm:inline whitespace-nowrap ${
                isAdmin
                  ? 'text-slate-800'
                  : isTeacher
                  ? 'text-[#4F46E5]'
                  : 'text-emerald-700'
              }`}
            >
              {isAdmin
                ? 'Admin Console'
                : isTeacher
                ? 'Teacher Portal'
                : 'Student Portal'}
            </span>
            <span className="hidden text-[#1E293B]/25 sm:inline" aria-hidden="true">
              /
            </span>
            <h1 className="truncate text-base font-semibold text-[#1E293B]">
              {pageTitle}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickSearch}
            title="Quick Search (Ctrl+K)"
            aria-label="Open quick search"
            className="inline-flex items-center gap-2 rounded-[10px] border border-indigo-200/70 bg-gradient-to-r from-indigo-50/60 to-sky-50/60 px-3 py-2 text-xs font-medium text-[#1E293B]/80 transition-colors hover:border-[#4F46E5]/45 hover:text-[#4F46E5] whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span className="hidden md:inline">Quick Search</span>
            <span className="hidden rounded border border-indigo-200/80 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700 sm:inline">
              ⌘K
            </span>
          </button>

          {!isTeacher && (
            <>
              <button
                type="button"
                onClick={openPromptModal}
                title={
                  pushActive
                    ? 'Push Notifications Enabled (Manage or Test)'
                    : pushPermission === 'denied'
                    ? 'Push Notifications Blocked in Browser'
                    : 'Enable Push Notifications'
                }
                aria-label={
                  pushActive
                    ? 'Manage push notifications'
                    : 'Enable push notifications'
                }
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  pushActive
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-50'
                    : pushPermission === 'denied'
                    ? 'border-rose-200 bg-rose-50/60 text-rose-700 hover:bg-rose-50'
                    : 'border-[#1E293B]/15 bg-white text-[#1E293B]/75 hover:border-[#4F46E5]/40 hover:text-[#4F46E5]'
                }`}
              >
                {pushPermission === 'denied' ? (
                  <BellOff className="h-3.5 w-3.5" />
                ) : (
                  <BellRing className="h-3.5 w-3.5" />
                )}
                <span className="hidden lg:inline">
                  {pushActive ? 'Push On' : 'Push Alerts'}
                </span>
              </button>

              <button
                type="button"
                onClick={onNavigateNotifications}
                aria-label={`Notifications (${unreadCount} unread)`}
                className={`relative inline-flex items-center gap-2 rounded-[10px] border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  unreadCount > 0
                    ? 'border-amber-200 bg-amber-50/75 text-amber-800 hover:border-amber-300 hover:bg-amber-50'
                    : 'border-[#1E293B]/10 bg-[#F8FAFC] text-[#1E293B] hover:border-[#4F46E5]/30 hover:text-[#4F46E5]'
                }`}
              >
                <Bell className={`h-4 w-4 ${unreadCount > 0 ? 'text-amber-600' : ''}`} />
                <span className="tabular-nums">{unreadCount}</span>
              </button>
            </>
          )}

          <div className="hidden h-6 w-px bg-[#1E293B]/10 sm:block" />

          <button
            type="button"
            onClick={onNavigateProfile}
            title="Open Profile"
            aria-label="Open Profile"
            className={`inline-flex items-center gap-2.5 rounded-[10px] border px-2 py-1.5 sm:px-2.5 text-left transition-colors ${
              isAdmin
                ? 'border-slate-200 bg-slate-50/80 hover:border-slate-300 hover:bg-slate-100/80'
                : isTeacher
                ? 'border-indigo-200/80 bg-indigo-50/50 hover:border-indigo-300 hover:bg-indigo-50'
                : 'border-emerald-200/80 bg-emerald-50/50 hover:border-emerald-300 hover:bg-emerald-50'
            }`}
          >
            {isAdmin ? (
              <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#0F172A] text-amber-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
            ) : isTeacher ? (
              <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#4F46E5] text-white">
                <GraduationCap className="h-4 w-4" />
              </div>
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-emerald-600 to-teal-600 text-white">
                <UserCircle className="h-4 w-4" />
              </div>
            )}
            <div className="hidden text-left sm:block">
              <p className="text-xs font-semibold text-[#1E293B] leading-tight whitespace-nowrap">
                {session?.name}
              </p>
              <p
                className={`text-[11px] leading-tight whitespace-nowrap ${
                  isAdmin
                    ? 'text-slate-600 font-medium'
                    : isTeacher
                    ? 'text-indigo-700 font-mono'
                    : 'text-emerald-700 font-mono'
                }`}
              >
                {session?.universityId ||
                  (isAdmin ? 'Admin' : isTeacher ? 'Teacher' : 'Student')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setConfirmLogoutOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <ConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={logout}
        title="Sign Out"
        message="Are you sure you want to sign out of your verified session?"
        confirmLabel="Yes, Sign Out"
        variant="warning"
      />
    </>
  );
}
