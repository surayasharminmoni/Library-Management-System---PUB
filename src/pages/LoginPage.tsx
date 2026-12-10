import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Library,
  SearchCheck,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type { UmsCheckResult } from '../types/library';

type AuthMode = 'login' | 'register' | 'admin-setup';

export function LoginPage() {
  const {
    bootstrapStatus,
    checkUmsId,
    registerUser,
    loginUser,
    setupInitialAdmin,
  } = useAuth();
  const { showToast } = useLibrary();

  const [mode, setMode] = useState<AuthMode>('login');

  // Login form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStatus, setLoginStatus] = useState<'Verified' | 'Pending' | 'Invalid ID' | null>(null);
  const [loginMessage, setLoginMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Registration form state
  const [regRole, setRegRole] = useState<'student' | 'teacher'>('student');
  const [regUniversityId, setRegUniversityId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [checkingUms, setCheckingUms] = useState(false);
  const [umsCheck, setUmsCheck] = useState<UmsCheckResult | null>(null);
  const [regFeedback, setRegFeedback] = useState<{
    status: 'Verified' | 'Pending' | 'Invalid ID';
    message: string;
    ok: boolean;
  } | null>(null);

  // First-time Admin setup state
  const [adminName, setAdminName] = useState('Md. Rafiqul Islam');
  const [adminEmail, setAdminEmail] = useState('library@pundrauniversity.edu.bd');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminSetupError, setAdminSetupError] = useState('');

  const showAdminSetupTab = Boolean(
    bootstrapStatus && !bootstrapStatus.adminConfigured && !bootstrapStatus.envLocked
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginMessage('');
    setLoginStatus(null);
    setSubmitting(true);
    try {
      const res = await loginUser(identifier, password);
      if (!res.ok) {
        setLoginStatus(res.status || 'Invalid ID');
        setLoginMessage(res.message);
      } else {
        showToast('success', res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckUms = async () => {
    if (!regUniversityId.trim()) {
      setUmsCheck({
        status: 'Invalid ID',
        message: 'Invalid ID — Please enter a Student ID or Teacher ID to check against UMS.',
      });
      return;
    }
    setCheckingUms(true);
    setRegFeedback(null);
    try {
      const result = await checkUmsId(regRole, regUniversityId.trim());
      setUmsCheck(result);
    } catch {
      setUmsCheck({
        status: 'Invalid ID',
        message: 'Unable to reach UMS verification service. Please try again.',
      });
    } finally {
      setCheckingUms(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegFeedback(null);
    setSubmitting(true);
    try {
      const res = await registerUser({
        role: regRole,
        universityId: regUniversityId.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
      });
      setRegFeedback({
        ok: res.ok,
        status: res.status || (res.ok ? 'Verified' : 'Invalid ID'),
        message: res.message,
      });
      if (res.ok) {
        showToast(res.status === 'Verified' ? 'success' : 'info', res.message);
        if (res.status === 'Verified') {
          setIdentifier(regUniversityId.trim());
          setPassword('');
        }
        setRegPassword('');
        setRegConfirmPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminSetupError('');
    setSubmitting(true);
    try {
      const res = await setupInitialAdmin({
        fullName: adminName,
        email: adminEmail,
        password: adminPassword,
        confirmPassword: adminConfirmPassword,
      });
      if (!res.ok) {
        setAdminSetupError(res.message);
      } else {
        showToast('success', res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBanner = (
    status: 'Verified' | 'Pending' | 'Invalid ID',
    message: string
  ) => {
    const config =
      status === 'Verified'
        ? {
            box: 'border-emerald-200 bg-emerald-50/80 text-emerald-900',
            icon: CheckCircle2,
            iconColor: 'text-emerald-600',
          }
        : status === 'Pending'
        ? {
            box: 'border-amber-200 bg-amber-50/80 text-amber-900',
            icon: Clock,
            iconColor: 'text-amber-600',
          }
        : {
            box: 'border-rose-200 bg-rose-50/80 text-rose-900',
            icon: AlertCircle,
            iconColor: 'text-rose-600',
          };
    const Icon = config.icon;
    return (
      <div className={`flex items-start gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-xs ${config.box}`}>
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconColor}`} />
        <div className="min-w-0">
          <p className="font-semibold">{status}</p>
          <p className="mt-0.5 leading-relaxed opacity-90">{message}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-5xl grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left column: Institutional Context + UMS Sample Directory */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[#1E293B]/10 bg-[#0F172A] p-7 text-white lg:col-span-5">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#4F46E5] text-white">
                <Library className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight text-white">
                  Pundra University Central Library
                </p>
                <p className="text-xs text-slate-300">
                  Gokul, Bogura · UMS-Verified Digital Portal
                </p>
              </div>
            </div>

            <h1 className="mt-7 text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
              e-Library, Digital Repository &amp; UMS Verification
            </h1>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
              Students and faculty register with their official University ID. Each ID is checked against the Pundra University Management System (UMS) before login access is granted.
            </p>

            <div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-semibold text-white">Role-Based Access Control</p>
                  <p className="text-slate-300">
                    Students view &amp; download resources; Teachers upload &amp; view batch reports; Admins oversee UMS verification.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                <div>
                  <p className="font-semibold text-white">Verified Security Safeguards</p>
                  <p className="text-slate-300">
                    Salted scrypt password hashing, parameterized SQL queries, and strict role middleware.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Sample UMS IDs for quick registration & verification testing */}
          {bootstrapStatus && (
            <div className="mt-7 border-t border-white/10 pt-5">
              <p className="text-xs font-semibold text-slate-200">
                Sample UMS IDs for Registration Testing
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Click any ID to pre-fill the UMS Registration tab (choose your own password).
              </p>

              <div className="mt-3 space-y-2">
                <p className="text-[11px] font-semibold text-indigo-300">Students</p>
                <div className="grid grid-cols-1 gap-1.5">
                  {bootstrapStatus.sampleStudents.slice(0, 3).map((s) => (
                    <button
                      key={s.student_id}
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setRegRole('student');
                        setRegUniversityId(s.student_id);
                        setUmsCheck(null);
                        setRegFeedback(null);
                      }}
                      className="flex items-center justify-between rounded-[8px] border border-white/10 bg-white/5 px-3 py-2 text-left text-xs transition-colors hover:bg-white/10"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {s.student_id}
                        </span>
                        <span className="ml-2 text-slate-300">{s.full_name}</span>
                      </span>
                      <span
                        className={`ml-2 shrink-0 text-[11px] font-medium ${
                          s.status === 'Active' ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {s.status}
                      </span>
                    </button>
                  ))}
                </div>

                <p className="pt-1 text-[11px] font-semibold text-sky-300">Teachers</p>
                <div className="grid grid-cols-1 gap-1.5">
                  {bootstrapStatus.sampleTeachers.slice(0, 2).map((t) => (
                    <button
                      key={t.teacher_id}
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setRegRole('teacher');
                        setRegUniversityId(t.teacher_id);
                        setUmsCheck(null);
                        setRegFeedback(null);
                      }}
                      className="flex items-center justify-between rounded-[8px] border border-white/10 bg-white/5 px-3 py-2 text-left text-xs transition-colors hover:bg-white/10"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {t.teacher_id}
                        </span>
                        <span className="ml-2 text-slate-300">{t.full_name}</span>
                      </span>
                      <span
                        className={`ml-2 shrink-0 text-[11px] font-medium ${
                          t.status === 'Active' ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {t.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right column: Sign In / UMS Registration / First-Time Admin Setup */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col justify-center rounded-[14px] border border-[#1E293B]/10 bg-white p-6 sm:p-8 lg:col-span-7"
        >
          {/* Mode Switcher */}
          <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] p-1">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 rounded-[8px] px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 rounded-[8px] px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-[#4F46E5] shadow-xs'
                  : 'text-[#1E293B]/65 hover:text-[#1E293B]'
              }`}
            >
              UMS Registration
            </button>
            {showAdminSetupTab && (
              <button
                type="button"
                onClick={() => setMode('admin-setup')}
                className={`flex-1 rounded-[8px] px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'admin-setup'
                    ? 'bg-white text-[#4F46E5] shadow-xs'
                    : 'text-[#1E293B]/65 hover:text-[#1E293B]'
                }`}
              >
                First-Run Admin Setup
              </button>
            )}
          </div>

          {showAdminSetupTab && mode !== 'admin-setup' && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-[10px] border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-950">
              <span>No Administrator account configured yet on this server.</span>
              <button
                type="button"
                onClick={() => setMode('admin-setup')}
                className="shrink-0 font-semibold text-[#4F46E5] hover:underline whitespace-nowrap"
              >
                Set Admin Password
              </button>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={(e) => void handleLogin(e)} className="mt-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#1E293B]">
                  Sign In to Verified Account
                </h2>
                <p className="mt-0.5 text-xs text-[#1E293B]/60">
                  Enter your verified Student ID, Teacher ID, or Admin Email.
                </p>
              </div>

              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-medium text-[#1E293B]"
                >
                  Student ID / Teacher ID / Email
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g., 0322310205101038, PUB-T-1001, or admin email"
                  className="mt-1.5 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#1E293B] outline-none transition-colors focus:border-[#4F46E5] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[#1E293B]"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2.5 pl-3.5 pr-10 text-sm text-[#1E293B] outline-none transition-colors focus:border-[#4F46E5] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#1E293B]/50 hover:text-[#4F46E5]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {loginStatus && loginMessage && renderStatusBanner(loginStatus, loginMessage)}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4338CA] disabled:opacity-60"
              >
                <span>{submitting ? 'Verifying...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="text-center text-xs text-[#1E293B]/60">
                New Student or Teacher?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="font-semibold text-[#4F46E5] hover:underline"
                >
                  Register &amp; verify with your UMS ID
                </button>
              </p>
            </form>
          )}

          {/* REGISTRATION + UMS VERIFICATION FORM */}
          {mode === 'register' && (
            <form onSubmit={(e) => void handleRegister(e)} className="mt-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#1E293B]">
                  Student &amp; Teacher Registration
                </h2>
                <p className="mt-0.5 text-xs text-[#1E293B]/60">
                  Your University ID is verified automatically against UMS records before activating login.
                </p>
              </div>

              {/* Role Toggle */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRegRole('student');
                    setUmsCheck(null);
                    setRegFeedback(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-[10px] border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    regRole === 'student'
                      ? 'border-[#4F46E5] bg-indigo-50/70 text-[#4F46E5]'
                      : 'border-[#1E293B]/15 bg-white text-[#1E293B]/70 hover:bg-[#F8FAFC]'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  <span>Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegRole('teacher');
                    setUmsCheck(null);
                    setRegFeedback(null);
                  }}
                  className={`flex items-center justify-center gap-2 rounded-[10px] border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    regRole === 'teacher'
                      ? 'border-[#4F46E5] bg-indigo-50/70 text-[#4F46E5]'
                      : 'border-[#1E293B]/15 bg-white text-[#1E293B]/70 hover:bg-[#F8FAFC]'
                  }`}
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Teacher</span>
                </button>
              </div>

              {/* UMS ID + Live Check */}
              <div>
                <label
                  htmlFor="reg-university-id"
                  className="block text-xs font-medium text-[#1E293B]"
                >
                  {regRole === 'student' ? 'Student ID (UMS)' : 'Teacher ID (UMS)'}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="reg-university-id"
                    type="text"
                    required
                    value={regUniversityId}
                    onChange={(e) => {
                      setRegUniversityId(e.target.value);
                      setUmsCheck(null);
                    }}
                    placeholder={
                      regRole === 'student' ? 'e.g., 0322310205101038' : 'e.g., PUB-T-1001'
                    }
                    className="flex-1 rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={checkingUms}
                    onClick={() => void handleCheckUms()}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#4F46E5]/30 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-[#4F46E5] transition-colors hover:bg-indigo-100/70 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <SearchCheck className="h-4 w-4" />
                    <span>{checkingUms ? 'Checking...' : 'Check UMS'}</span>
                  </button>
                </div>
              </div>

              {umsCheck && (
                <div className="space-y-2">
                  {renderStatusBanner(umsCheck.status, umsCheck.message)}
                  {umsCheck.profile && (
                    <div className="rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#1E293B]">
                      <p className="font-semibold">{umsCheck.profile.fullName}</p>
                      <p className="mt-0.5 text-[#1E293B]/70">
                        {umsCheck.profile.departmentName} · {umsCheck.profile.facultyName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#1E293B]/60">
                        {umsCheck.profile.programName
                          ? `${umsCheck.profile.programName} · ${umsCheck.profile.batchName} · Sec ${umsCheck.profile.section}`
                          : umsCheck.profile.designation}{' '}
                        · {umsCheck.profile.email}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-medium text-[#1E293B]"
                  >
                    Create Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="reg-password"
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2.5 pl-3.5 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((s) => !s)}
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#1E293B]/50 hover:text-[#4F46E5]"
                    >
                      {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-medium text-[#1E293B]"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="reg-confirm-password"
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1.5 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
              </div>

              {regFeedback && renderStatusBanner(regFeedback.status, regFeedback.message)}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#4F46E5] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4338CA] disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Verifying with UMS...'
                    : `Register ${regRole === 'student' ? 'Student' : 'Teacher'} Account`}
                </span>
              </button>

              {regFeedback?.ok && regFeedback.status === 'Verified' && (
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full rounded-[10px] border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Proceed to Sign In
                </button>
              )}
            </form>
          )}

          {/* FIRST-RUN ADMIN SETUP */}
          {mode === 'admin-setup' && showAdminSetupTab && (
            <form onSubmit={(e) => void handleSetupAdmin(e)} className="mt-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#1E293B]">
                  Initialize Library Administrator
                </h2>
                <p className="mt-0.5 text-xs text-[#1E293B]/60">
                  Set your administrator password once. It will be salted and hashed with scrypt on the server, and this setup form will lock automatically.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="mt-1.5 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Administrator Email
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Admin Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="mt-1.5 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminConfirmPassword}
                    onChange={(e) => setAdminConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1.5 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
              </div>

              {adminSetupError && renderStatusBanner('Invalid ID', adminSetupError)}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{submitting ? 'Creating Admin...' : 'Create Admin Account & Sign In'}</span>
              </button>
            </form>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B]/10 pt-4 text-[11px] text-[#1E293B]/55">
            <span>Central Library Hours: 09:00 AM – 05:00 PM</span>
            <span className="font-mono text-[#4F46E5]">library.pundrauniversity.ac.bd</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
