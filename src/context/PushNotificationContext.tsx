import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLibrary } from './LibraryContext';
import {
  dispatchBrowserPushNotification,
  getPushPermission,
  getPushPreferenceEnabled,
  markPushPromptDismissed,
  PushPermissionState,
  requestPushPermission,
  setPushPreferenceEnabled,
  wasPushPromptDismissed,
} from '../utils/pushNotifications';

interface PushNotificationContextValue {
  permission: PushPermissionState;
  enabled: boolean;
  isActive: boolean;
  isPromptModalOpen: boolean;
  openPromptModal: () => void;
  closePromptModal: () => void;
  dismissPromptForLater: () => void;
  enablePushNotifications: () => Promise<{
    ok: boolean;
    status: PushPermissionState;
    message: string;
  }>;
  disablePushNotifications: () => void;
  sendTestPush: () => void;
}

const PushNotificationContext =
  createContext<PushNotificationContextValue | null>(null);

export function PushNotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { db, session, isDbLoading, showToast } = useLibrary();

  const [permission, setPermission] = useState<PushPermissionState>(
    getPushPermission
  );
  const [enabled, setEnabled] = useState<boolean>(getPushPreferenceEnabled);
  const [isPromptModalOpen, setIsPromptModalOpen] = useState(false);

  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const initializedFeedRef = useRef<boolean>(false);

  const sessionKey = session
    ? `${session.role}_${session.memberId || session.email}`
    : '';

  const isActive = permission === 'granted' && enabled;

  // Refresh permission state if user changed browser settings in another tab
  useEffect(() => {
    const syncPermission = () => {
      const current = getPushPermission();
      setPermission(current);
      if (current !== 'granted') {
        setEnabled(false);
      }
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  // Reset notification watcher when session changes
  useEffect(() => {
    seenNotificationIdsRef.current = new Set();
    initializedFeedRef.current = false;
    if (!session) {
      setIsPromptModalOpen(false);
    }
  }, [sessionKey, session]);

  // Open the Push Permission modal gracefully once per session after login if not yet enabled
  useEffect(() => {
    if (!session || isDbLoading) return;
    const currentPerm = getPushPermission();
    setPermission(currentPerm);

    if (currentPerm === 'granted' && getPushPreferenceEnabled()) {
      return;
    }
    if (wasPushPromptDismissed(sessionKey)) {
      return;
    }

    const timer = window.setTimeout(() => {
      setIsPromptModalOpen(true);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [session, isDbLoading, sessionKey]);

  // Real-time Firestore notification push listener
  useEffect(() => {
    if (!session || isDbLoading) return;

    const isAdmin = session.role === 'admin';
    const relevant = db.notifications.filter((n) => {
      if (isAdmin) return true;
      if (n.targetRole === 'admin') return false;
      if (n.memberId && n.memberId !== session.memberId) return false;
      return true;
    });

    if (!initializedFeedRef.current) {
      relevant.forEach((n) => seenNotificationIdsRef.current.add(n.id));
      initializedFeedRef.current = true;
      return;
    }

    const newlyArrived = relevant.filter(
      (n) => !seenNotificationIdsRef.current.has(n.id)
    );
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((n) => seenNotificationIdsRef.current.add(n.id));

    // Dispatch push for the newest arrived unread notification(s)
    const unreadNew = newlyArrived.filter((n) => !n.read).slice(0, 2);
    unreadNew.forEach((notice) => {
      dispatchBrowserPushNotification({
        title: `${db.settings.libraryName} — ${notice.title}`,
        body: notice.message,
        tag: notice.id,
      });
    });
  }, [db.notifications, db.settings.libraryName, isDbLoading, session]);

  const openPromptModal = useCallback(() => {
    setPermission(getPushPermission());
    setIsPromptModalOpen(true);
  }, []);

  const closePromptModal = useCallback(() => {
    if (sessionKey) {
      markPushPromptDismissed(sessionKey);
    }
    setIsPromptModalOpen(false);
  }, [sessionKey]);

  const dismissPromptForLater = useCallback(() => {
    if (sessionKey) {
      markPushPromptDismissed(sessionKey);
    }
    setIsPromptModalOpen(false);
    showToast(
      'info',
      'You can enable push notifications anytime from the top bar or Notifications page.'
    );
  }, [sessionKey, showToast]);

  const enablePushNotifications = useCallback(async () => {
    const current = getPushPermission();
    if (current === 'unsupported') {
      setPermission('unsupported');
      showToast(
        'info',
        'Browser desktop notifications are unavailable in this environment. In-app real-time alerts remain active.'
      );
      return {
        ok: false,
        status: 'unsupported' as PushPermissionState,
        message: 'Browser does not support Web Push Notifications.',
      };
    }

    if (current === 'granted') {
      setPushPreferenceEnabled(true);
      setPermission('granted');
      setEnabled(true);
      if (sessionKey) markPushPromptDismissed(sessionKey);
      dispatchBrowserPushNotification({
        title: `${db.settings.libraryName} Push Alerts Enabled`,
        body: 'You will now receive instant alerts for book borrowing, return deadlines, and follow-up notices.',
        tag: 'pub-push-enabled',
      });
      showToast('success', 'Push notifications enabled.');
      return {
        ok: true,
        status: 'granted' as PushPermissionState,
        message: 'Push notifications enabled.',
      };
    }

    const result = await requestPushPermission();
    setPermission(result);

    if (result === 'granted') {
      setPushPreferenceEnabled(true);
      setEnabled(true);
      if (sessionKey) markPushPromptDismissed(sessionKey);
      dispatchBrowserPushNotification({
        title: `${db.settings.libraryName} Push Alerts Enabled`,
        body: 'Real-time library push notifications are now active on this browser.',
        tag: 'pub-push-enabled',
      });
      showToast('success', 'Push notifications allowed and activated!');
      return {
        ok: true,
        status: 'granted' as PushPermissionState,
        message: 'Push notifications enabled.',
      };
    }

    if (result === 'denied') {
      setPushPreferenceEnabled(false);
      setEnabled(false);
      showToast(
        'error',
        'Notifications were blocked in your browser. Please allow them from your browser address bar settings.'
      );
      return {
        ok: false,
        status: 'denied' as PushPermissionState,
        message: 'Browser notification permission denied.',
      };
    }

    return {
      ok: false,
      status: result,
      message: 'Notification permission prompt was dismissed.',
    };
  }, [db.settings.libraryName, sessionKey, showToast]);

  const disablePushNotifications = useCallback(() => {
    setPushPreferenceEnabled(false);
    setEnabled(false);
    showToast('info', 'Browser push notifications paused.');
  }, [showToast]);

  const sendTestPush = useCallback(() => {
    const sent = dispatchBrowserPushNotification({
      title: `${db.settings.libraryName} — Test Push Alert`,
      body:
        session?.role === 'admin'
          ? 'Admin live push alerts are active for member borrowing, returns, and overdue updates.'
          : 'Member live push alerts are active for due dates, book borrows, and admin follow-ups.',
      tag: `pub-test-${Date.now()}`,
    });
    if (sent) {
      showToast('success', 'Test push notification sent to your device!');
    } else {
      showToast(
        'info',
        'Enable browser notification permission first to receive desktop push alerts.'
      );
    }
  }, [db.settings.libraryName, session?.role, showToast]);

  const value = useMemo<PushNotificationContextValue>(
    () => ({
      permission,
      enabled,
      isActive,
      isPromptModalOpen,
      openPromptModal,
      closePromptModal,
      dismissPromptForLater,
      enablePushNotifications,
      disablePushNotifications,
      sendTestPush,
    }),
    [
      permission,
      enabled,
      isActive,
      isPromptModalOpen,
      openPromptModal,
      closePromptModal,
      dismissPromptForLater,
      enablePushNotifications,
      disablePushNotifications,
      sendTestPush,
    ]
  );

  return (
    <PushNotificationContext.Provider value={value}>
      {children}
    </PushNotificationContext.Provider>
  );
}

export function usePushNotifications(): PushNotificationContextValue {
  const ctx = useContext(PushNotificationContext);
  if (!ctx) {
    throw new Error(
      'usePushNotifications must be used inside PushNotificationProvider'
    );
  }
  return ctx;
}
