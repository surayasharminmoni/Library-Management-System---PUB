export type PushPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

const PREF_ENABLED_KEY = 'pub_push_notifications_enabled_v1';
const PROMPT_DISMISSED_PREFIX = 'pub_push_prompt_dismissed_v1_';

export function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getPushPermission(): PushPermissionState {
  if (!isPushSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function getPushPreferenceEnabled(): boolean {
  try {
    const raw = localStorage.getItem(PREF_ENABLED_KEY);
    if (raw === null) return getPushPermission() === 'granted';
    return raw === 'true';
  } catch {
    return getPushPermission() === 'granted';
  }
}

export function setPushPreferenceEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(PREF_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function wasPushPromptDismissed(sessionKey: string): boolean {
  if (!sessionKey) return false;
  try {
    return sessionStorage.getItem(`${PROMPT_DISMISSED_PREFIX}${sessionKey}`) === 'true';
  } catch {
    return false;
  }
}

export function markPushPromptDismissed(sessionKey: string): void {
  if (!sessionKey) return;
  try {
    sessionStorage.setItem(`${PROMPT_DISMISSED_PREFIX}${sessionKey}`, 'true');
  } catch {
    // Ignore storage errors
  }
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (!isPushSupported()) return 'unsupported';

  try {
    const result = await window.Notification.requestPermission();
    if (result === 'granted') {
      setPushPreferenceEnabled(true);
    }
    return result;
  } catch {
    // Fallback for legacy callback-based Notification.requestPermission
    return new Promise<PushPermissionState>((resolve) => {
      try {
        window.Notification.requestPermission((perm) => {
          if (perm === 'granted') {
            setPushPreferenceEnabled(true);
          }
          resolve(perm);
        });
      } catch {
        resolve(getPushPermission());
      }
    });
  }
}

export interface BrowserPushPayload {
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}

export function dispatchBrowserPushNotification(
  payload: BrowserPushPayload
): boolean {
  if (!isPushSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;
  if (!getPushPreferenceEnabled()) return false;

  try {
    const notification = new window.Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      silent: false,
    });

    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction inside embedded preview
      }
      payload.onClick?.();
      notification.close();
    };

    return true;
  } catch {
    return false;
  }
}
