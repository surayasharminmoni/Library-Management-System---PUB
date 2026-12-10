import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FolderArchive,
  Globe,
  GraduationCap,
  Library,
  Lock,
  Mail,
  MapPin,
  Phone,
  SearchCheck,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import type { UmsCheckResult } from '../types/library';

type AuthMode = 'login' | 'register' | 'admin-setup';
type LoginRole = '' | 'student' | 'teacher' | 'admin';
type RegisterRole = '' | 'student' | 'teacher';

function StepHeader({
  step,
  label,
  unlocked,
  completed,
  lockedHint,
  htmlFor,
}: {
  step: number;
  label: string;
  unlocked: boolean;
  completed: boolean;
  lockedHint?: string;
  htmlFor?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <label
        htmlFor={htmlFor}
        className={`inline-flex items-center gap-2 text-xs font-semibold ${
          unlocked ? 'text-slate-800' : 'text-slate-400'
        }`}
      >
        <span
          className={`inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[11px] font-bold tabular-nums ${
            completed
              ? 'bg-emerald-600 text-white'
              : unlocked
              ? 'bg-[#1D4ED8] text-white'
              : 'bg-slate-200 text-slate-500'
          }`}
        >
          {step}
        </span>
        <span>{label}</span>
      </label>
      {!unlocked && lockedHint ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
          <Lock className="h-3 w-3" />
          <span>{lockedHint}</span>
        </span>
      ) : completed ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Selected</span>
        </span>
      ) : null}
    </div>
  );
}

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

  // Sign In state (strict sequential flow: Role -> ID/Email -> Password -> Sign In)
  const [loginRole, setLoginRole] = useState<LoginRole>('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStatus, setLoginStatus] = useState<'Verified' | 'Pending' | 'Invalid ID' | null>(null);
  const [loginMessage, setLoginMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Registration state (strict sequential flow: Role -> UMS ID & Verify -> Password -> Confirm -> Register)
  const [regRole, setRegRole] = useState<RegisterRole>('');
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

  // First-time Admin setup state (strict sequential flow)
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminSetupError, setAdminSetupError] = useState('');

  const canInitializeAdmin = Boolean(
    bootstrapStatus && !bootstrapStatus.adminConfigured && !bootstrapStatus.envLocked
  );

  // Sequential unlock conditions — Sign In
  const loginStep2Unlocked = loginRole !== '';
  const loginStep3Unlocked = loginStep2Unlocked && identifier.trim().length >= 3;
  const loginCanSubmit = loginStep3Unlocked && password.length >= 1 && !submitting;

  // Sequential unlock conditions — Registration
  const regStep2Unlocked = regRole !== '';
  const regUmsPassed = Boolean(
    umsCheck &&
      (umsCheck.status === 'Verified' || umsCheck.status === 'Pending') &&
      !umsCheck.alreadyRegistered
  );
  const regStep3Unlocked = regStep2Unlocked && regUmsPassed;
  const regStep4Unlocked = regStep3Unlocked && regPassword.length >= 6;
  const regCanSubmit =
    regStep4Unlocked &&
    regConfirmPassword.length >= 6 &&
    regPassword === regConfirmPassword &&
    !submitting;

  // Sequential unlock conditions — Admin Setup
  const adminStep2Unlocked = adminName.trim().length >= 2;
  const adminEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim());
  const adminStep3Unlocked = adminStep2Unlocked && adminEmailValid;
  const adminStep4Unlocked = adminStep3Unlocked && adminPassword.length >= 8;
  const adminCanSubmit =
    adminStep4Unlocked &&
    adminConfirmPassword.length >= 8 &&
    adminPassword === adminConfirmPassword &&
    !submitting;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginCanSubmit) return;
    setLoginMessage('');
    setLoginStatus(null);
    setSubmitting(true);
    try {
      const res = await loginUser(identifier.trim(), password);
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
    if (!regRole) return;
    if (!regUniversityId.trim()) {
      setUmsCheck({
        status: 'Invalid ID',
        message: 'Invalid ID — Please enter your official University ID to verify with UMS.',
      });
      return;
    }
    setCheckingUms(true);
    setRegFeedback(null);
    try {
      const result = await checkUmsId(regRole, regUniversityId.trim());
      setUmsCheck(result);
      if (result.status === 'Invalid ID' || result.alreadyRegistered) {
        setRegPassword('');
        setRegConfirmPassword('');
      }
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
    if (!regRole || !regCanSubmit) return;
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
          setLoginRole(regRole);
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
    if (!adminCanSubmit) return;
    setAdminSetupError('');
    setSubmitting(true);
    try {
      const res = await setupInitialAdmin({
        fullName: adminName.trim(),
        email: adminEmail.trim(),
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
            box: 'border-emerald-200 bg-emerald-50 text-emerald-950',
            icon: CheckCircle2,
            iconColor: 'text-emerald-700',
          }
        : status === 'Pending'
        ? {
            box: 'border-amber-200 bg-amber-50 text-amber-950',
            icon: Clock,
            iconColor: 'text-amber-700',
          }
        : {
            box: 'border-rose-200 bg-rose-50 text-rose-950',
            icon: AlertCircle,
            iconColor: 'text-rose-700',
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
    <div className="flex min-h-screen flex-col bg-[#F4F7FA]">
      {/* Official Top Institutional Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#0B1F3A] text-white">
              <Library className="h-4.5 w-4.5" />
            </div>
            <span className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base whitespace-nowrap">
              Pundra University Central Library
            </span>
          </div>

          <div className="hidden items-center gap-5 text-xs text-slate-600 md:flex whitespace-nowrap shrink-0">
            <span>Hours: 09:00 AM – 05:00 PM</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>Gokul, Bogura</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono font-medium text-slate-800">+880 1313-377056</span>
          </div>
        </div>
      </header>

      {/* Main Centered Two-Column Portal Layout */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Left Column: Official Pundra University Central Library Overview (No Demo Logins) */}
          <section className="flex flex-col justify-between rounded-[14px] border border-slate-800 bg-[#0B1F3A] p-7 text-white sm:p-8 lg:col-span-5">
            <div>
              <p className="text-xs font-semibold text-sky-300">
                Pundra University of Science &amp; Technology (PUB)
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-white [text-wrap:balance]">
                Central &amp; Digital Library Portal
              </h1>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Access the university&apos;s Library OPAC, e-Books, academic journals, lecture notes, thesis archive, and UMS-verified student &amp; faculty services in one unified portal.
              </p>

              {/* Official Library Services & Collections */}
              <div className="mt-7 space-y-4 border-t border-white/10 pt-6">
                <p className="text-xs font-semibold text-white">
                  Library Collections &amp; Services
                </p>

                <div className="grid grid-cols-1 gap-3.5 text-xs">
                  <div className="flex items-start gap-3">
                    <Globe className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <div>
                      <p className="font-semibold text-white">e-Library &amp; Database A–Z</p>
                      <p className="mt-0.5 text-slate-300">
                        Printed &amp; e-Books across Engineering, ICT, Business, Law, English, plus academic journals and course materials.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <FolderArchive className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <div>
                      <p className="font-semibold text-white">Digital Research Repository</p>
                      <p className="mt-0.5 text-slate-300">
                        Undergraduate &amp; postgraduate thesis papers, capstone project reports, research publications, and Special Collections.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <div>
                      <p className="font-semibold text-white">Library OPAC &amp; Circulation Desk</p>
                      <p className="mt-0.5 text-slate-300">
                        Book borrowing, renewals, requisition requests, daily newspapers, and Ask a Librarian research support.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Official Contact Details from library.pundrauniversity.ac.bd */}
            <div className="mt-8 space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-300">
              <p className="font-semibold text-white">Central Library Office</p>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span>Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span>Opening Hours: 09:00 AM – 05:00 PM</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span className="font-mono tabular-nums">+880 1313-377056 · +880 1713-377076</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span>library@pundrauniversity.ac.bd</span>
              </div>
              <p className="pt-1 text-[11px] text-slate-400">
                Assistant Librarian: Md. Abdul Karim · library.pundrauniversity.ac.bd
              </p>
            </div>
          </section>

          {/* Right Column: Clean, Organized Sign In & Registration Card */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-between rounded-[14px] border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7"
          >
            <div>
              {/* Clean 2-Option Segmented Switcher (Sign In / New Registration) */}
              {mode !== 'admin-setup' ? (
                <div className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-slate-200 bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className={`rounded-[8px] px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className={`rounded-[8px] px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    New Registration
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1D4ED8]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Sign In</span>
                </button>
              )}

              {/* SIGN IN FLOW (STRICT STEP-BY-STEP UNLOCKING) */}
              {mode === 'login' && (
                <form onSubmit={(e) => void handleLogin(e)} className="mt-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      Member &amp; Faculty Sign In
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Select your account category first. Each next field unlocks automatically after the previous step.
                    </p>
                  </div>

                  {/* Step 1: Account Category Cards */}
                  <div className="space-y-2">
                    <StepHeader
                      step={1}
                      label="Choose Account Category"
                      unlocked={true}
                      completed={loginRole !== ''}
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {(
                        [
                          {
                            id: 'student',
                            title: 'Student',
                            subtitle: 'UMS Student ID',
                            icon: GraduationCap,
                          },
                          {
                            id: 'teacher',
                            title: 'Teacher',
                            subtitle: 'UMS Faculty ID',
                            icon: UserCheck,
                          },
                          {
                            id: 'admin',
                            title: 'Librarian / Admin',
                            subtitle: 'Library Office Email',
                            icon: ShieldCheck,
                          },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = loginRole === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setLoginRole(opt.id);
                              setIdentifier('');
                              setPassword('');
                              setLoginStatus(null);
                              setLoginMessage('');
                            }}
                            className={`flex items-start gap-2.5 rounded-[10px] border p-3 text-left transition-colors ${
                              active
                                ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <Icon
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                active ? 'text-[#1D4ED8]' : 'text-slate-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold leading-tight">{opt.title}</p>
                              <p
                                className={`mt-0.5 text-[11px] leading-tight ${
                                  active ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                                }`}
                              >
                                {opt.subtitle}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: ID / Email (Locked until Step 1) */}
                  <div className="space-y-1.5">
                    <StepHeader
                      step={2}
                      label={
                        loginRole === 'student'
                          ? 'Student ID (UMS)'
                          : loginRole === 'teacher'
                          ? 'Teacher ID (UMS)'
                          : loginRole === 'admin'
                          ? 'Administrator Email'
                          : 'University ID or Email'
                      }
                      htmlFor="login-identifier"
                      unlocked={loginStep2Unlocked}
                      completed={loginStep3Unlocked}
                      lockedHint="Select category in Step 1"
                    />
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      disabled={!loginStep2Unlocked}
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (e.target.value.trim().length < 3) {
                          setPassword('');
                        }
                      }}
                      placeholder={
                        !loginStep2Unlocked
                          ? 'Choose Student, Teacher, or Admin in Step 1 first'
                          : loginRole === 'student'
                          ? 'Enter your Student ID'
                          : loginRole === 'teacher'
                          ? 'Enter your Teacher ID'
                          : 'Enter your official library email'
                      }
                      className="w-full rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-[#1D4ED8]"
                    />
                  </div>

                  {/* Step 3: Password (Locked until Step 2) */}
                  <div className="space-y-1.5">
                    <StepHeader
                      step={3}
                      label="Account Password"
                      htmlFor="login-password"
                      unlocked={loginStep3Unlocked}
                      completed={loginStep3Unlocked && password.length > 0}
                      lockedHint="Enter ID / Email in Step 2"
                    />
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        disabled={!loginStep3Unlocked}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          loginStep3Unlocked
                            ? 'Enter your password'
                            : 'Complete Step 2 to unlock password'
                        }
                        className="w-full rounded-[10px] border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-[#1D4ED8]"
                      />
                      <button
                        type="button"
                        disabled={!loginStep3Unlocked}
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-[#1D4ED8] disabled:opacity-40"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {loginStatus && loginMessage && renderStatusBanner(loginStatus, loginMessage)}

                  <button
                    type="submit"
                    disabled={!loginCanSubmit}
                    className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    Don&apos;t have a library portal account yet?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('register')}
                      className="font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Register with UMS ID
                    </button>
                  </p>
                </form>
              )}

              {/* REGISTRATION + UMS VERIFICATION FLOW (STRICT STEP-BY-STEP UNLOCKING) */}
              {mode === 'register' && (
                <form onSubmit={(e) => void handleRegister(e)} className="mt-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      UMS Account Registration
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Register using your official Pundra University ID. Password setup unlocks only after UMS verification confirms your record.
                    </p>
                  </div>

                  {/* Step 1: Registration Role Cards */}
                  <div className="space-y-2">
                    <StepHeader
                      step={1}
                      label="Select Registration Type"
                      unlocked={true}
                      completed={regRole !== ''}
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRegRole('student');
                          setRegUniversityId('');
                          setUmsCheck(null);
                          setRegPassword('');
                          setRegConfirmPassword('');
                          setRegFeedback(null);
                        }}
                        className={`flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-colors ${
                          regRole === 'student'
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <GraduationCap
                          className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${
                            regRole === 'student' ? 'text-[#1D4ED8]' : 'text-slate-500'
                          }`}
                        />
                        <div>
                          <p className="text-xs font-semibold">Student Registration</p>
                          <p
                            className={`mt-0.5 text-[11px] ${
                              regRole === 'student' ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                            }`}
                          >
                            Verify with official PUB Student ID
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRegRole('teacher');
                          setRegUniversityId('');
                          setUmsCheck(null);
                          setRegPassword('');
                          setRegConfirmPassword('');
                          setRegFeedback(null);
                        }}
                        className={`flex items-start gap-3 rounded-[10px] border p-3.5 text-left transition-colors ${
                          regRole === 'teacher'
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <UserCheck
                          className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${
                            regRole === 'teacher' ? 'text-[#1D4ED8]' : 'text-slate-500'
                          }`}
                        />
                        <div>
                          <p className="text-xs font-semibold">Teacher Registration</p>
                          <p
                            className={`mt-0.5 text-[11px] ${
                              regRole === 'teacher' ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                            }`}
                          >
                            Verify with official Faculty ID
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Step 2: Official UMS ID + Verify Button (Locked until Step 1) */}
                  <div className="space-y-1.5">
                    <StepHeader
                      step={2}
                      label={
                        regRole === 'teacher'
                          ? 'Verify Teacher ID with UMS'
                          : 'Verify Student ID with UMS'
                      }
                      htmlFor="reg-university-id"
                      unlocked={regStep2Unlocked}
                      completed={regUmsPassed}
                      lockedHint="Select role in Step 1"
                    />
                    <div className="flex gap-2">
                      <input
                        id="reg-university-id"
                        type="text"
                        required
                        disabled={!regStep2Unlocked}
                        value={regUniversityId}
                        onChange={(e) => {
                          setRegUniversityId(e.target.value);
                          setUmsCheck(null);
                          setRegPassword('');
                          setRegConfirmPassword('');
                        }}
                        placeholder={
                          !regStep2Unlocked
                            ? 'Select Student or Teacher in Step 1 first'
                            : regRole === 'student'
                            ? 'Enter your official Student ID'
                            : 'Enter your official Teacher ID'
                        }
                        className="flex-1 rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="button"
                        disabled={!regStep2Unlocked || !regUniversityId.trim() || checkingUms}
                        onClick={() => void handleCheckUms()}
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1D4ED8] bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 whitespace-nowrap shrink-0"
                      >
                        <SearchCheck className="h-4 w-4" />
                        <span>{checkingUms ? 'Checking...' : 'Verify UMS ID'}</span>
                      </button>
                    </div>
                  </div>

                  {umsCheck && (
                    <div className="space-y-2">
                      {renderStatusBanner(umsCheck.status, umsCheck.message)}
                      {umsCheck.profile && (
                        <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900">
                          <p className="font-semibold">{umsCheck.profile.fullName}</p>
                          <p className="mt-0.5 text-slate-600">
                            {umsCheck.profile.departmentName} · {umsCheck.profile.facultyName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {umsCheck.profile.programName
                              ? `${umsCheck.profile.programName} · ${umsCheck.profile.batchName} · Sec ${umsCheck.profile.section}`
                              : umsCheck.profile.designation}{' '}
                            · {umsCheck.profile.email}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step 3 & Step 4: Password Setup (Locked until UMS check succeeds) */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <StepHeader
                        step={3}
                        label="Create Password"
                        htmlFor="reg-password"
                        unlocked={regStep3Unlocked}
                        completed={regStep4Unlocked}
                        lockedHint="Verify UMS ID first"
                      />
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          disabled={!regStep3Unlocked}
                          value={regPassword}
                          onChange={(e) => {
                            setRegPassword(e.target.value);
                            if (e.target.value.length < 6) {
                              setRegConfirmPassword('');
                            }
                          }}
                          placeholder={
                            regStep3Unlocked ? 'Minimum 6 characters' : 'Verify UMS ID first'
                          }
                          className="w-full rounded-[10px] border border-slate-300 bg-white py-2.5 pl-3.5 pr-9 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                        />
                        <button
                          type="button"
                          disabled={!regStep3Unlocked}
                          onClick={() => setShowRegPassword((s) => !s)}
                          aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#1D4ED8] disabled:opacity-40"
                        >
                          {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <StepHeader
                        step={4}
                        label="Confirm Password"
                        htmlFor="reg-confirm-password"
                        unlocked={regStep4Unlocked}
                        completed={regStep4Unlocked && regConfirmPassword === regPassword}
                        lockedHint="Enter password first"
                      />
                      <input
                        id="reg-confirm-password"
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        disabled={!regStep4Unlocked}
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        placeholder={
                          regStep4Unlocked ? 'Re-enter password' : 'Complete Step 3 first'
                        }
                        className="w-full rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  {regStep4Unlocked &&
                    regConfirmPassword.length > 0 &&
                    regConfirmPassword !== regPassword && (
                      <p className="text-xs font-medium text-rose-700">
                        Passwords do not match.
                      </p>
                    )}

                  {regFeedback && renderStatusBanner(regFeedback.status, regFeedback.message)}

                  <button
                    type="submit"
                    disabled={!regCanSubmit}
                    className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>
                      {submitting
                        ? 'Submitting Registration...'
                        : `Complete ${
                            regRole === 'teacher'
                              ? 'Teacher'
                              : regRole === 'student'
                              ? 'Student'
                              : ''
                          } Registration`}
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

              {/* FIRST-RUN ADMINISTRATOR INITIALIZATION (QUIETLY ACCESSED FROM FOOTER) */}
              {mode === 'admin-setup' && canInitializeAdmin && (
                <form onSubmit={(e) => void handleSetupAdmin(e)} className="mt-6 space-y-4">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      Administrator Account Setup
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Complete Steps 1–4 in order to configure the Chief Librarian administrator credentials.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <StepHeader
                        step={1}
                        label="Administrator Name"
                        htmlFor="admin-name"
                        unlocked={true}
                        completed={adminStep2Unlocked}
                      />
                      <input
                        id="admin-name"
                        type="text"
                        required
                        value={adminName}
                        onChange={(e) => {
                          setAdminName(e.target.value);
                          if (e.target.value.trim().length < 2) {
                            setAdminEmail('');
                            setAdminPassword('');
                            setAdminConfirmPassword('');
                          }
                        }}
                        placeholder="e.g., Md. Abdul Karim"
                        className="w-full rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <StepHeader
                        step={2}
                        label="Official Email"
                        htmlFor="admin-email"
                        unlocked={adminStep2Unlocked}
                        completed={adminStep3Unlocked}
                        lockedHint="Enter name first"
                      />
                      <input
                        id="admin-email"
                        type="email"
                        required
                        disabled={!adminStep2Unlocked}
                        value={adminEmail}
                        onChange={(e) => {
                          setAdminEmail(e.target.value);
                          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.target.value.trim())) {
                            setAdminPassword('');
                            setAdminConfirmPassword('');
                          }
                        }}
                        placeholder={
                          adminStep2Unlocked
                            ? 'library@pundrauniversity.ac.bd'
                            : 'Complete Step 1 first'
                        }
                        className="w-full rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <StepHeader
                        step={3}
                        label="Admin Password"
                        htmlFor="admin-password"
                        unlocked={adminStep3Unlocked}
                        completed={adminStep4Unlocked}
                        lockedHint="Enter valid email first"
                      />
                      <input
                        id="admin-password"
                        type="password"
                        required
                        minLength={8}
                        disabled={!adminStep3Unlocked}
                        value={adminPassword}
                        onChange={(e) => {
                          setAdminPassword(e.target.value);
                          if (e.target.value.length < 8) {
                            setAdminConfirmPassword('');
                          }
                        }}
                        placeholder={
                          adminStep3Unlocked ? 'Minimum 8 characters' : 'Complete Step 2 first'
                        }
                        className="w-full rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <StepHeader
                        step={4}
                        label="Confirm Password"
                        htmlFor="admin-confirm-password"
                        unlocked={adminStep4Unlocked}
                        completed={adminStep4Unlocked && adminConfirmPassword === adminPassword}
                        lockedHint="Enter password first"
                      />
                      <input
                        id="admin-confirm-password"
                        type="password"
                        required
                        minLength={8}
                        disabled={!adminStep4Unlocked}
                        value={adminConfirmPassword}
                        onChange={(e) => setAdminConfirmPassword(e.target.value)}
                        placeholder={
                          adminStep4Unlocked ? 'Re-enter password' : 'Complete Step 3 first'
                        }
                        className="w-full rounded-[10px] border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  {adminStep4Unlocked &&
                    adminConfirmPassword.length > 0 &&
                    adminConfirmPassword !== adminPassword && (
                      <p className="text-xs font-medium text-rose-700">
                        Passwords do not match.
                      </p>
                    )}

                  {adminSetupError && renderStatusBanner('Invalid ID', adminSetupError)}

                  <button
                    type="submit"
                    disabled={!adminCanSubmit}
                    className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{submitting ? 'Setting Up...' : 'Create Administrator Account'}</span>
                  </button>
                </form>
              )}
            </div>

            {/* Clean Footer */}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-[11px] text-slate-500">
              <span>Pundra University Central Library · Bogura</span>
              <div className="flex items-center gap-3">
                {canInitializeAdmin && mode !== 'admin-setup' && (
                  <button
                    type="button"
                    onClick={() => setMode('admin-setup')}
                    className="font-medium text-slate-600 hover:text-[#1D4ED8] hover:underline"
                  >
                    First-time Admin Setup
                  </button>
                )}
                <a
                  href="https://library.pundrauniversity.ac.bd/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono font-medium text-[#1D4ED8] hover:underline"
                >
                  library.pundrauniversity.ac.bd
                </a>
              </div>
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
}
