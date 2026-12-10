import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { MemberHelpDeskProvider } from './context/MemberHelpDeskContext';
import { PushNotificationProvider } from './context/PushNotificationContext';
import { AdminNavPage, MemberNavPage } from './types/library';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ToastContainer } from './components/ToastContainer';
import { QuickSearchModal } from './components/QuickSearchModal';
import { MemberHelpDeskFloatingModal } from './components/MemberHelpDeskFloatingModal';
import { PushNotificationModal } from './components/PushNotificationModal';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { BooksPage } from './pages/BooksPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { JournalsPage } from './pages/JournalsPage';
import { ThesesPage } from './pages/ThesesPage';
import { IssueReturnPage } from './pages/IssueReturnPage';
import { MembersPage } from './pages/MembersPage';
import { DueFinesPage } from './pages/DueFinesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ReportsPage } from './pages/ReportsPage';
import { AdminProfilePage } from './pages/AdminProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { MemberPortalPage } from './pages/MemberPortalPage';

const ADMIN_TITLES: Record<AdminNavPage, string> = {
  dashboard: 'Dashboard',
  books: 'Books',
  categories: 'Categories',
  journals: 'Journals',
  theses: 'Theses',
  'issue-return': 'Issue & Return',
  members: 'Members',
  'due-fines': 'Due & Fines',
  payments: 'Payments',
  notifications: 'Notifications',
  reports: 'Reports & Export',
  profile: 'Admin Profile',
  settings: 'Settings',
};

const MEMBER_TITLES: Record<MemberNavPage, string> = {
  dashboard: 'My Dashboard',
  catalog: 'Library Catalog',
  borrowed: 'Borrowed Books',
  history: 'Borrowing History',
  'dues-payments': 'Dues & Payments',
  notifications: 'Notifications',
  'help-desk': 'AI Help Desk',
  profile: 'Member Profile',
};

function AppShell() {
  const { session, isDbLoading, dbError, dbErrorType, retryDbConnection } = useLibrary();
  const [adminPage, setAdminPage] = useState<AdminNavPage>('dashboard');
  const [memberPage, setMemberPage] = useState<MemberNavPage>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  useEffect(() => {
    setAdminPage('dashboard');
    setMemberPage('dashboard');
    setMobileOpen(false);
    setQuickSearchOpen(false);
  }, [session?.role, session?.email]);

  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session]);

  if (isDbLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-indigo-50/40 to-sky-50/40 p-6 text-[#1E293B]">
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-indigo-100 bg-white px-8 py-7 text-center shadow-xs">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-indigo-100 border-t-[#4F46E5]" />
          <div>
            <p className="text-sm font-semibold text-[#1E293B]">
              Pundra University Central Library
            </p>
            <p className="mt-0.5 text-xs text-[#1E293B]/60">
              Loading live library database...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (dbError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-indigo-50/40 to-sky-50/40 p-6 text-[#1E293B]">
        <div className="w-full max-w-lg rounded-[14px] border border-rose-200 bg-white p-6 shadow-sm">
          <h1 className="text-base font-bold text-[#1E293B]">
            {dbErrorType === 'auth-disabled'
              ? 'Enable Anonymous Sign-In in Firebase Console'
              : 'Firestore Permission Setup Required'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#1E293B]/75">
            {dbError}
          </p>

          {(dbErrorType === 'auth-disabled' || dbErrorType === 'permission-denied') && (
            <div className="mt-4 space-y-2 rounded-[10px] border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
              <p className="font-semibold">Quick Fix (Firebase Console → final-year-defense):</p>
              <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed">
                <li>
                  Open{' '}
                  <span className="font-semibold">
                    Authentication → Sign-in method → Anonymous
                  </span>{' '}
                  and toggle <span className="font-semibold">Enable → Save</span>.
                </li>
                <li>
                  Open <span className="font-semibold">Firestore Database → Rules</span> and
                  verify the rules are published for{' '}
                  <span className="font-mono text-[11px]">settings/library</span> and all library
                  collections.
                </li>
                <li>
                  Come back here and click <span className="font-semibold">Retry Connection</span>.
                </li>
              </ol>
            </div>
          )}

          <div className="mt-5 flex justify-end border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={retryDbConnection}
              className="rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95"
            >
              Retry Connection
            </button>
          </div>
        </div>
        <ToastContainer />
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }

  const isAdmin = session.role === 'admin';
  const activePage = isAdmin ? adminPage : memberPage;
  const pageTitle = isAdmin
    ? ADMIN_TITLES[adminPage]
    : MEMBER_TITLES[memberPage];

  const handleSelectPage = (page: string) => {
    if (isAdmin) {
      setAdminPage(page as AdminNavPage);
    } else {
      setMemberPage(page as MemberNavPage);
    }
  };

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-[#F8FAFC] via-indigo-50/30 to-sky-50/35 text-[#1E293B]">
      <Sidebar
        role={session.role}
        activePage={activePage}
        onSelectPage={handleSelectPage}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          pageTitle={pageTitle}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenQuickSearch={() => setQuickSearchOpen(true)}
          onNavigateNotifications={() => handleSelectPage('notifications')}
          onNavigateProfile={() => handleSelectPage('profile')}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${session.role}-${activePage}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {isAdmin ? (
                <>
                  {adminPage === 'dashboard' && (
                    <DashboardPage onNavigate={setAdminPage} />
                  )}
                  {adminPage === 'books' && <BooksPage />}
                  {adminPage === 'categories' && <CategoriesPage />}
                  {adminPage === 'journals' && <JournalsPage />}
                  {adminPage === 'theses' && <ThesesPage />}
                  {adminPage === 'issue-return' && <IssueReturnPage />}
                  {adminPage === 'members' && <MembersPage />}
                  {adminPage === 'due-fines' && <DueFinesPage />}
                  {adminPage === 'payments' && <PaymentsPage />}
                  {adminPage === 'notifications' && <NotificationsPage />}
                  {adminPage === 'reports' && <ReportsPage />}
                  {adminPage === 'profile' && (
                    <AdminProfilePage onNavigate={setAdminPage} />
                  )}
                  {adminPage === 'settings' && (
                    <SettingsPage onNavigate={setAdminPage} />
                  )}
                </>
              ) : (
                <MemberPortalPage
                  activePage={memberPage}
                  onNavigate={setMemberPage}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <QuickSearchModal
        open={quickSearchOpen}
        onClose={() => setQuickSearchOpen(false)}
        onNavigatePage={handleSelectPage}
      />

      {!isAdmin && (
        <MemberHelpDeskFloatingModal
          activePage={memberPage}
          onNavigate={setMemberPage}
        />
      )}

      <PushNotificationModal />

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LibraryProvider>
        <PushNotificationProvider>
          <MemberHelpDeskProvider>
            <AppShell />
          </MemberHelpDeskProvider>
        </PushNotificationProvider>
      </LibraryProvider>
    </MotionConfig>
  );
}
