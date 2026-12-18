import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ApiAuthUser, OtpVerifyResult, UmsCheckResult, UmsTaxonomy } from '../types/library';

export interface SampleUmsStudent {
  student_id: string;
  full_name: string;
  status: string;
  batch_name: string;
  dept_code: string;
  is_registered: number;
}

export interface SampleUmsTeacher {
  teacher_id: string;
  full_name: string;
  designation: string;
  status: string;
  dept_code: string;
  is_registered: number;
}

export interface BootstrapStatus {
  adminConfigured: boolean;
  envLocked: boolean;
  sampleStudents: SampleUmsStudent[];
  sampleTeachers: SampleUmsTeacher[];
}

export interface AuthActionResult {
  ok: boolean;
  status?: 'Verified' | 'Pending' | 'Invalid ID';
  message: string;
}

interface AuthContextValue {
  user: ApiAuthUser | null;
  token: string | null;
  taxonomy: UmsTaxonomy | null;
  bootstrapStatus: BootstrapStatus | null;
  isLoadingBootstrap: boolean;
  isRestoringSession: boolean;
  refreshBootstrapStatus: () => Promise<void>;
  refreshTaxonomy: () => Promise<void>;
  checkUmsId: (role: 'student' | 'teacher', universityId: string) => Promise<UmsCheckResult>;
  verifyAdminOtp: (input: {
    role: 'student' | 'teacher';
    universityId: string;
    otp: string;
  }) => Promise<OtpVerifyResult>;
  completeOtpPasswordSetup: (input: {
    setupToken: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthActionResult>;
  registerUser: (input: {
    role: 'student' | 'teacher';
    universityId: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthActionResult>;
  loginUser: (
    identifier: string,
    password: string,
    options?: { portal?: 'user' | 'admin'; role?: 'student' | 'teacher' | 'admin' }
  ) => Promise<AuthActionResult>;
  setupInitialAdmin: (input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthActionResult>;
  logoutUser: () => void;
  setAuthenticatedUser: (nextUser: ApiAuthUser) => void;
  apiFetch: <T>(path: string, init?: RequestInit) => Promise<T>;
  apiFetchBlob: (path: string) => Promise<{ blob: Blob; filename: string; contentType: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Security: Keep optional bearer token in React memory only; browser session persistence uses HttpOnly cookie
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ApiAuthUser | null>(null);
  const [taxonomy, setTaxonomy] = useState<UmsTaxonomy | null>(null);
  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus | null>(null);
  const [isLoadingBootstrap, setIsLoadingBootstrap] = useState(true);
  const [isRestoringSession, setIsRestoringSession] = useState(true);

  const refreshBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/bootstrap-status', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (res.ok) {
        const data = (await res.json()) as BootstrapStatus;
        setBootstrapStatus(data);
      }
    } catch {
      // Ignore transient load error; UI handles null gracefully
    } finally {
      setIsLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrapStatus();
  }, [refreshBootstrapStatus]);

  // Restore verified session across page refresh using server-verified HttpOnly cookie
  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!active) return;
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = (await res.json()) as { user?: ApiAuthUser };
            if (data?.user) {
              setUser(data.user);
            }
          }
        }
      } catch {
        // Unauthenticated or transient network error
      } finally {
        if (active) {
          setIsRestoringSession(false);
        }
      }
    };
    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const apiFetch = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const headers = new Headers(init?.headers || {});
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(path, {
        ...init,
        credentials: 'include',
        headers,
      });

      const contentType = res.headers.get('content-type') || '';
      const payload = contentType.includes('application/json') ? await res.json() : null;

      if (!res.ok) {
        const errMsg =
          (payload && (payload.error || payload.message)) ||
          `Request failed with status ${res.status}.`;
        throw new Error(errMsg);
      }

      return payload as T;
    },
    [token]
  );

  const apiFetchBlob = useCallback(
    async (path: string): Promise<{ blob: Blob; filename: string; contentType: string }> => {
      const headers = new Headers();
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(path, { credentials: 'include', headers });
      if (!res.ok) {
        let message = 'Unable to retrieve document file.';
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // ignore
        }
        throw new Error(message);
      }
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || 'document.pdf';
      const contentType = res.headers.get('content-type') || 'application/pdf';
      const blob = await res.blob();
      return { blob, filename, contentType };
    },
    [token]
  );

  const refreshTaxonomy = useCallback(async () => {
    if (!user) {
      setTaxonomy(null);
      return;
    }
    try {
      const data = await apiFetch<UmsTaxonomy>('/api/ums/taxonomy');
      setTaxonomy(data);
    } catch {
      // Handled per view
    }
  }, [apiFetch, user]);

  useEffect(() => {
    if (user) {
      void refreshTaxonomy();
    } else {
      setTaxonomy(null);
    }
  }, [refreshTaxonomy, user]);

  const safeJson = async <T,>(res: Response): Promise<T | null> => {
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    try {
      return (await res.json()) as T;
    } catch {
      return null;
    }
  };

  const checkUmsId = useCallback(
    async (role: 'student' | 'teacher', universityId: string): Promise<UmsCheckResult> => {
      try {
        const res = await fetch('/api/auth/check-ums', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ role, universityId }),
        });
        const data = await safeJson<UmsCheckResult>(res);
        if (!data) {
          return {
            status: 'Invalid ID',
            message: 'Unable to reach verification server. Please try again.',
          };
        }
        return data;
      } catch {
        return {
          status: 'Invalid ID',
          message: 'Network error while verifying ID. Please try again.',
        };
      }
    },
    []
  );

  const verifyAdminOtp = useCallback(
    async (input: {
      role: 'student' | 'teacher';
      universityId: string;
      otp: string;
    }): Promise<OtpVerifyResult> => {
      try {
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify(input),
        });
        const data = await safeJson<{
          status?: 'Verified' | 'Pending' | 'Invalid ID';
          message?: string;
          error?: string;
          setupToken?: string;
          profile?: UmsCheckResult['profile'];
        }>(res);
        if (!res.ok || !data?.setupToken) {
          return {
            ok: false,
            status: data?.status || 'Invalid ID',
            message: data?.error || data?.message || 'Invalid or expired One-Time Password.',
          };
        }
        return {
          ok: true,
          status: data.status || 'Verified',
          message: data.message || 'One-Time Password verified.',
          setupToken: data.setupToken,
          profile: data.profile,
        };
      } catch {
        return {
          ok: false,
          status: 'Invalid ID',
          message: 'Unable to reach verification server. Check your connection and try again.',
        };
      }
    },
    []
  );

  const completeOtpPasswordSetup = useCallback(
    async (input: {
      setupToken: string;
      password: string;
      confirmPassword: string;
    }): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/complete-otp-setup', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify(input),
        });
        const data = await safeJson<{
          status?: 'Verified' | 'Pending' | 'Invalid ID';
          message?: string;
          error?: string;
        }>(res);
        if (!res.ok) {
          return {
            ok: false,
            status: data?.status || 'Invalid ID',
            message: data?.error || data?.message || 'Unable to set new password.',
          };
        }
        void refreshBootstrapStatus();
        return {
          ok: true,
          status: data?.status || 'Verified',
          message: data?.message || 'New password set successfully.',
        };
      } catch {
        return {
          ok: false,
          status: 'Invalid ID',
          message: 'Unable to save new password. Check your connection and try again.',
        };
      }
    },
    [refreshBootstrapStatus]
  );

  const registerUser = useCallback(
    async (input: {
      role: 'student' | 'teacher';
      universityId: string;
      password: string;
      confirmPassword: string;
    }): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify(input),
        });
        const data = await safeJson<{
          status?: 'Verified' | 'Pending' | 'Invalid ID';
          message?: string;
          error?: string;
        }>(res);
        if (!res.ok) {
          return {
            ok: false,
            status: data?.status || 'Invalid ID',
            message: data?.error || data?.message || 'Registration failed.',
          };
        }
        void refreshBootstrapStatus();
        return {
          ok: true,
          status: data?.status || 'Verified',
          message: data?.message || 'Registration completed.',
        };
      } catch {
        return {
          ok: false,
          status: 'Invalid ID',
          message: 'Unable to reach server. Please try again.',
        };
      }
    },
    [refreshBootstrapStatus]
  );

  const loginUser = useCallback(
    async (
      identifier: string,
      password: string,
      options?: { portal?: 'user' | 'admin'; role?: 'student' | 'teacher' | 'admin' }
    ): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            identifier,
            password,
            portal: options?.portal,
            role: options?.role,
          }),
        });
        const data = await safeJson<{
          status?: 'Verified' | 'Pending' | 'Invalid ID';
          message?: string;
          error?: string;
          token?: string;
          user?: ApiAuthUser;
        }>(res);

        if (!res.ok || !data?.token || !data?.user) {
          return {
            ok: false,
            status: data?.status || 'Invalid ID',
            message:
              data?.error ||
              data?.message ||
              (res.status >= 500
                ? 'Server temporarily unavailable. Please try again in a moment.'
                : 'Sign in failed.'),
          };
        }

        setToken(data.token);
        setUser(data.user);
        setIsRestoringSession(false);
        return {
          ok: true,
          status: 'Verified',
          message: data.message || 'Signed in successfully.',
        };
      } catch {
        return {
          ok: false,
          status: 'Invalid ID',
          message: 'Unable to connect to the authentication server. Please try again.',
        };
      }
    },
    []
  );

  const setupInitialAdmin = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      confirmPassword: string;
    }): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/setup-admin', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify(input),
        });
        const data = await safeJson<{
          status?: 'Verified' | 'Pending' | 'Invalid ID';
          message?: string;
          error?: string;
          token?: string;
          user?: ApiAuthUser;
        }>(res);
        if (!res.ok || !data?.token || !data?.user) {
          return {
            ok: false,
            message: data?.error || data?.message || 'Unable to configure admin account.',
          };
        }
        setToken(data.token);
        setUser(data.user);
        setIsRestoringSession(false);
        void refreshBootstrapStatus();
        return {
          ok: true,
          status: 'Verified',
          message: data.message || 'Administrator initialized.',
        };
      } catch {
        return {
          ok: false,
          message: 'Unable to reach server. Please try again.',
        };
      }
    },
    [refreshBootstrapStatus]
  );

  const logoutUser = useCallback(() => {
    const activeToken = token;
    setToken(null);
    setUser(null);
    setTaxonomy(null);
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (activeToken) {
      headers.Authorization = `Bearer ${activeToken}`;
    }
    void fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers,
    }).catch(() => undefined);
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        taxonomy,
        bootstrapStatus,
        isLoadingBootstrap,
        isRestoringSession,
        refreshBootstrapStatus,
        refreshTaxonomy,
        checkUmsId,
        verifyAdminOtp,
        completeOtpPasswordSetup,
        registerUser,
        loginUser,
        setupInitialAdmin,
        logoutUser,
        setAuthenticatedUser: setUser,
        apiFetch,
        apiFetchBlob,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
