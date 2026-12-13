import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { MemberHelpDeskProvider } from './context/MemberHelpDeskContext';
import { PushNotificationProvider } from './context/PushNotificationContext';
import type { AdminNavPage, MemberNavPage, TeacherNavPage } from './types/library';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ToastContainer } from './components/ToastContainer';
import { QuickSearchModal } from './components/QuickSearchModal';
import { MemberHelpDeskFloatingModal } from './components/MemberHelpDeskFloatingModal';
import { PushNotificationModal } from './components/PushNotificationModal';
import { LoginPage } from './pages/LoginPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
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
import { DigitalRepositoryPage } from './pages/DigitalRepositoryPage';
import { AcademicSearchPage } from './pages/AcademicSearchPage';
import { BatchStudentReportPage } from './pages/BatchStudentReportPage';
import { UmsManagementPage } from './pages/UmsManagementPage';
import { TeacherPortalPage } from './pages/TeacherPortalPage';

const ADMIN_TITLES: Record<AdminNavPage, string> = {
  dashboard: 'Dashboard',
  'e-library': 'e-Library',
  'digital-library': 'Digital Library',
  'academic-search': 'Academic Search',
  'student-report': 'Batch Wise Student Report',
  'ums-directory': 'UMS & Account Verification',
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

const TEACHER_TITLES: Record<TeacherNavPage, string> = {
  dashboard: 'Teacher Dashboard',
  'e-library': 'e-Library',
  'digital-library': 'Digital Library',
  'academic-search': 'Academic Search',
  'student-report': 'Batch Wise Student Report',
  profile: 'Teacher Profile',
};

const MEMBER_TITLES: Record<MemberNavPage, string> = {
  dashboard: 'Student Dashboard',
  'e-library': 'e-Library',
  'digital-library': 'Digital Library',
  'academic-search': 'Academic Search',
  catalog: 'Library Catalog',
  borrowed: 'Borrowed Books',
  history: 'Borrowing History',
  'dues-payments': 'Dues & Payments',
  notifications: 'Notifications',
  'help-desk': 'AI Help Desk',
  profile: 'Student Profile',
};

function AppShell() {
  const { isRestoringSession } = useAuth();
  const { session } = useLibrary();
  const [adminPage, setAdminPage] = useState<AdminNavPage>('dashboard');
  const [teacherPage, setTeacherPage] = useState<TeacherNavPage>('dashboard');
  const [memberPage, setMemberPage] = useState<MemberNavPage>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = window.location.pathname.toLowerCase();
    const h = window.location.hash.toLowerCase();
    return p === '/admin' || p === '/admin/' || p.startsWith('/admin/') || h.startsWith('#/admin');
  });

  useEffect(() => {
    const syncRoute = () => {
      const p = window.location.pathname.toLowerCase();
      const h = window.location.hash.toLowerCase();
      setIsAdminRoute(
        p === '/admin' || p === '/admin/' || p.startsWith('/admin/') || h.startsWith('#/admin')
      );
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    setAdminPage('dashboard');
    setTeacherPage('dashboard');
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

  const isAdmin = session?.role === 'admin';
  const isTeacher = session?.role === 'teacher';
  const activePage = isAdmin ? adminPage : isTeacher ? teacherPage : memberPage;
  const pageTitle = isAdmin
    ? ADMIN_TITLES[adminPage]
    : isTeacher
    ? TEACHER_TITLES[teacherPage]
    : MEMBER_TITLES[memberPage];

  const handleSelectPage = (page: string) => {
    if (isAdmin) {
      setAdminPage(page as AdminNavPage);
    } else if (isTeacher) {
      setTeacherPage(page as TeacherNavPage);
    } else {
      setMemberPage(page as MemberNavPage);
    }
  };

  return (
    <>
      <AnimatePresence mode="wait">
        {isRestoringSession && !session ? (
          <motion.div
            key="portal-session-restore"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex min-h-screen flex-col items-center justify-center bg-[#0A1931] px-4 text-white"
          >
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-sky-300/25 border-t-sky-400" />
            <p className="mt-3 text-xs font-medium tracking-wide text-blue-100/80">
              Restoring session...
            </p>
          </motion.div>
        ) : !session ? (
          <motion.div
            key={isAdminRoute ? 'portal-admin-auth' : 'portal-user-auth'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            {isAdminRoute ? <AdminLoginPage /> : <LoginPage />}
          </motion.div>
        ) : (
          <motion.div
            key={`portal-shell-${session.role}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="flex min-h-screen bg-[#F8FAFC] text-[#1E293B]"
          >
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
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${session.role}-${activePage}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {isAdmin ? (
                      <>
                        {adminPage === 'dashboard' && <DashboardPage onNavigate={setAdminPage} />}
                        {adminPage === 'e-library' && <DigitalRepositoryPage scope="e-library" />}
                        {adminPage === 'digital-library' && (
                          <DigitalRepositoryPage scope="digital-library" />
                        )}
                        {adminPage === 'academic-search' && <AcademicSearchPage />}
                        {adminPage === 'student-report' && <BatchStudentReportPage />}
                        {adminPage === 'ums-directory' && <UmsManagementPage />}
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
                        {adminPage === 'profile' && <AdminProfilePage onNavigate={setAdminPage} />}
                        {adminPage === 'settings' && <SettingsPage onNavigate={setAdminPage} />}
                      </>
                    ) : isTeacher ? (
                      <>
                        {teacherPage === 'dashboard' && (
                          <TeacherPortalPage mode="dashboard" onNavigate={setTeacherPage} />
                        )}
                        {teacherPage === 'e-library' && <DigitalRepositoryPage scope="e-library" />}
                        {teacherPage === 'digital-library' && (
                          <DigitalRepositoryPage scope="digital-library" />
                        )}
                        {teacherPage === 'academic-search' && <AcademicSearchPage />}
                        {teacherPage === 'student-report' && <BatchStudentReportPage />}
                        {teacherPage === 'profile' && (
                          <TeacherPortalPage mode="profile" onNavigate={setTeacherPage} />
                        )}
                      </>
                    ) : (
                      <>
                        {memberPage === 'e-library' ? (
                          <DigitalRepositoryPage scope="e-library" />
                        ) : memberPage === 'digital-library' ? (
                          <DigitalRepositoryPage scope="digital-library" />
                        ) : memberPage === 'academic-search' ? (
                          <AcademicSearchPage />
                        ) : (
                          <MemberPortalPage activePage={memberPage} onNavigate={setMemberPage} />
                        )}
                      </>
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

            {!isAdmin && !isTeacher && (
              <MemberHelpDeskFloatingModal activePage={memberPage} onNavigate={setMemberPage} />
            )}

            <PushNotificationModal />
          </motion.div>
        )}
      </AnimatePresence>

      <ToastContainer />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <LibraryProvider>
          <PushNotificationProvider>
            <MemberHelpDeskProvider>
              <AppShell />
            </MemberHelpDeskProvider>
          </PushNotificationProvider>
        </LibraryProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
