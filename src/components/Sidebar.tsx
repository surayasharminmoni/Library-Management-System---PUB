import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  BookMarked,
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
  { id: 'student-report', label: 'Student Report (UIMS)', icon: ClipboardList },
  { id: 'ums-directory', label: 'UIMS & Verification', icon: UserCheck },
  { id: 'books', label: 'Books', icon: BookOpen },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'journals', label: 'Journals', icon: Newspaper },
  { id: 'theses', label: 'Thesis', icon: GraduationCap },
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
  { id: 'student-report', label: 'Student Report (UIMS)', icon: ClipboardList },
  { id: 'profile', label: 'Teacher Profile', icon: UserCircle },
];

const MEMBER_NAV: { id: MemberNavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'e-library', label: 'e-Library', icon: Globe },
  { id: 'digital-library', label: 'Digital Library', icon: FolderArchive },
  { id: 'academic-search', label: 'Academic Search', icon: Search },
  { id: 'catalog', label: 'Library Catalog', icon: BookOpen },
  { id: 'borrowed', label: 'Borrowed Books', icon: BookMarked },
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
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div
        className={`flex h-16 items-center border-b border-slate-200 bg-white px-4 ${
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
          className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-[10px]"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#0B1F3A] text-white transition-transform duration-150 hover:scale-105">
            <Library className="h-4 w-4" />
          </div>
          {!collapsed && (
            <span className="truncate text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {db.settings.libraryName}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-[9px] p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="hidden rounded-[9px] p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="hidden justify-center border-b border-slate-200 py-2.5 lg:flex">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="rounded-[9px] p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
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
              className={`relative group flex w-full items-center rounded-[9px] px-3 py-2 text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                collapsed ? 'justify-center' : 'justify-between'
              } ${
                isActive
                  ? 'text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`active-nav-${role}`}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-[9px] bg-[#1D4ED8] shadow-[0_6px_16px_-4px_rgba(29,78,216,0.45)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-400 group-hover:text-[#1D4ED8]'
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
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-3.5">
          <p className="truncate text-xs font-semibold text-slate-900">
            {db.settings.libraryName}
          </p>
          <p
            className={`mt-0.5 truncate text-xs font-medium ${
              role === 'admin'
                ? 'text-slate-600'
                : role === 'teacher'
                ? 'text-[#1D4ED8]'
                : 'text-emerald-700'
            }`}
          >
            {role === 'admin'
              ? 'Administrator Console'
              : role === 'teacher'
              ? 'Teacher Portal · UIMS Verified'
              : 'Student Portal · UIMS Verified'}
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
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]"
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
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
