import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  BookOpen,
  FolderTree,
  Newspaper,
  GraduationCap,
  ArrowLeftRight,
  Users,
  Clock,
  CreditCard,
  Bell,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Library,
  History,
  Search,
  ShieldCheck,
  Sparkles,
  UserCircle,
  Globe,
  FolderArchive,
  ClipboardList,
  UserCheck,
} from 'lucide-react';
import type { AdminNavPage, MemberNavPage, Role, TeacherNavPage } from '../types/library';
import { useLibrary } from '../context/LibraryContext';

interface SidebarProps {
  role: Role;
  activePage: string;
  onSelectPage: (page: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ADMIN_NAV: { id: AdminNavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'e-library', label: 'e-Library', icon: Globe },
  { id: 'digital-library', label: 'Digital Library', icon: FolderArchive },
  { id: 'academic-search', label: 'Academic Search', icon: Search },
  { id: 'student-report', label: 'Student Report (UMS)', icon: ClipboardList },
  { id: 'ums-directory', label: 'UMS & Verification', icon: UserCheck },
  { id: 'books', label: 'Books', icon: BookOpen },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'journals', label: 'Journals', icon: Newspaper },
  { id: 'theses', label: 'Theses', icon: GraduationCap },
  { id: 'issue-return', label: 'Issue & Return', icon: ArrowLeftRight },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'due-fines', label: 'Due & Fines', icon: Clock },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'profile', label: 'Admin Profile', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const TEACHER_NAV: { id: TeacherNavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Teacher Dashboard', icon: LayoutDashboard },
  { id: 'e-library', label: 'e-Library', icon: Globe },
  { id: 'digital-library', label: 'Digital Library', icon: FolderArchive },
  { id: 'academic-search', label: 'Academic Search', icon: Search },
  { id: 'student-report', label: 'Student Report (UMS)', icon: ClipboardList },
  { id: 'profile', label: 'Teacher Profile', icon: UserCircle },
];

const MEMBER_NAV: { id: MemberNavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'e-library', label: 'e-Library', icon: Globe },
  { id: 'digital-library', label: 'Digital Library', icon: FolderArchive },
  { id: 'academic-search', label: 'Academic Search', icon: Search },
  { id: 'catalog', label: 'Library Catalog', icon: BookOpen },
  { id: 'borrowed', label: 'Borrowed Books', icon: BookOpen },
  { id: 'history', label: 'Borrowing History', icon: History },
  { id: 'dues-payments', label: 'Dues & Payments', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'help-desk', label: 'AI Help Desk', icon: Sparkles },
  { id: 'profile', label: 'Student Profile', icon: UserCircle },
];

export function Sidebar({
  role,
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { db, session } = useLibrary();

  const unreadCount = db.notifications.filter((n) => {
    if (n.read) return false;
    if (role === 'admin') return true;
    if (n.targetRole === 'admin') return false;
    if (n.memberId && n.memberId !== session?.memberId) return false;
    return true;
  }).length;

  const navItems =
    role === 'admin' ? ADMIN_NAV : role === 'teacher' ? TEACHER_NAV : MEMBER_NAV;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-indigo-100/80">
      <div
        className={`flex h-16 items-center border-b border-indigo-100/80 bg-gradient-to-r from-indigo-50/60 via-white to-violet-50/40 px-4 ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectPage('dashboard');
            onCloseMobile();
          }}
          title="Go to Dashboard"
          className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-[10px]"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#4F46E5] to-violet-600 text-white shadow-xs transition-transform duration-150 hover:scale-105">
            <Library className="h-4 w-4" />
          </div>
          {!collapsed && (
            <span className="truncate text-sm font-bold tracking-tight text-[#1E293B] whitespace-nowrap">
              {db.settings.libraryName}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-[10px] p-1.5 text-[#1E293B]/60 hover:bg-[#1E293B]/5 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="hidden rounded-[10px] p-1.5 text-[#1E293B]/60 transition-colors hover:bg-[#1E293B]/5 hover:text-[#1E293B] lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="hidden justify-center border-b border-[#1E293B]/10 py-2.5 lg:flex">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="rounded-[10px] p-1.5 text-[#1E293B]/60 transition-colors hover:bg-[#1E293B]/5 hover:text-[#1E293B]"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const showUnread = item.id === 'notifications' && unreadCount > 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectPage(item.id);
                onCloseMobile();
              }}
              title={collapsed ? item.label : undefined}
              className={`relative group flex w-full items-center rounded-[10px] px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                collapsed ? 'justify-center' : 'justify-between'
              } ${
                isActive
                  ? 'text-white'
                  : 'text-[#1E293B]/75 hover:bg-[#4F46E5]/8 hover:text-[#1E293B]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`active-nav-${role}`}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 shadow-xs"
                />
              )}
              <span className="relative z-10 flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#1E293B]/55 group-hover:text-[#4F46E5]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && showUnread && (
                <span
                  className={`relative z-10 ml-2 text-xs font-semibold tabular-nums ${
                    isActive ? 'text-white/95' : 'text-rose-600'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {!collapsed && (
        <div
          className={`border-t border-indigo-100/80 px-4 py-3.5 ${
            role === 'admin'
              ? 'bg-gradient-to-r from-slate-50 via-white to-amber-50/40'
              : role === 'teacher'
              ? 'bg-gradient-to-r from-indigo-50/50 via-white to-sky-50/40'
              : 'bg-gradient-to-r from-emerald-50/50 via-white to-sky-50/40'
          }`}
        >
          <p className="truncate text-xs font-semibold text-[#1E293B]">
            {db.settings.libraryName}
          </p>
          <p
            className={`mt-0.5 truncate text-xs ${
              role === 'admin'
                ? 'text-slate-600'
                : role === 'teacher'
                ? 'text-indigo-700'
                : 'text-emerald-700'
            }`}
          >
            {role === 'admin'
              ? 'Administrator Console'
              : role === 'teacher'
              ? 'Teacher Portal (UMS Verified)'
              : 'Student Portal (UMS Verified)'}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={`no-print hidden shrink-0 transition-[width] duration-200 ease-out lg:block ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-[#1E293B]/40 backdrop-blur-[1px]"
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-[264px] max-w-[85vw] h-full"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
