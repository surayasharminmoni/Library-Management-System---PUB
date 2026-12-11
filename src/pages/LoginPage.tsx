import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Library,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { PasswordStrengthChecklist } from '../components/PasswordStrengthChecklist';
import { evaluatePasswordStrength } from '../utils/passwordStrength';
import type { OtpVerifyResult } from '../types/library';

type AuthMode = 'login' | 'otp-verify';
type UserRoleOption = '' | 'student' | 'teacher';

const SMOOTH_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function FieldLabel({
  step,
  label,
  unlocked,
  completed,
  htmlFor,
}: {
  step: number;
  label: string;
  unlocked: boolean;
  completed: boolean;
  htmlFor?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <label
        htmlFor={htmlFor}
        className={`inline-flex items-center gap-2 text-xs font-medium tracking-[0.01em] transition-colors duration-200 ${
          unlocked ? 'text-white' : 'text-blue-100/50'
        }`}
      >
        <span
          className={`inline-flex h-5 w-5 items-center justify-center rounded-[6px] font-mono text-[10px] font-bold tabular-nums transition-all duration-200 ${
            completed
              ? 'bg-emerald-500 text-white shadow-[0_0_12px_rgba(16,185,129,0.45)]'
              : unlocked
              ? 'bg-gradient-to-br from-[#3B82F6] to-[#2563EB] text-white shadow-[0_0_12px_rgba(59,130,246,0.5)]'
              : 'bg-white/10 text-blue-100/50'
          }`}
        >
          {step}
        </span>
        <span>{label}</span>
      </label>
      {!unlocked && <Lock className="h-3 w-3 text-blue-100/45 transition-opacity duration-200" />}
    </div>
  );
}

const glassInputClass =
  'auth-glass-field w-full rounded-[11px] border border-sky-200/20 bg-white/[0.09] px-3.5 py-2.5 text-sm text-white placeholder:text-blue-100/50 outline-none transition-all duration-200 focus:border-sky-400/90 focus:bg-white/[0.14] focus:shadow-[0_0_0_3px_rgba(56,189,248,0.16)] disabled:border-white/10 disabled:bg-white/[0.04] disabled:text-blue-100/45 disabled:placeholder:text-blue-100/35';

export function LoginPage() {
  const { verifyAdminOtp, completeOtpPasswordSetup, loginUser } = useAuth();
  const { showToast } = useLibrary();

  const [mode, setMode] = useState<AuthMode>('login');

  // Sign In state — strictly Student & Teacher only (Role -> ID -> Password -> Sign In)
  const [loginRole, setLoginRole] = useState<UserRoleOption>('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStatus, setLoginStatus] = useState<'Verified' | 'Pending' | 'Invalid ID' | null>(null);
  const [loginMessage, setLoginMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Admin OTP Verification & New Password Setup state
  // Strict sequence: Role -> University ID -> Admin OTP (+ Verify) -> New Password -> Confirm Password
  const [otpRole, setOtpRole] = useState<UserRoleOption>('');
  const [otpUniversityId, setOtpUniversityId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpResult, setOtpResult] = useState<OtpVerifyResult | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [setupFeedback, setSetupFeedback] = useState<{
    status: 'Verified' | 'Pending' | 'Invalid ID';
    message: string;
    ok: boolean;
  } | null>(null);

  // Sequential unlock conditions — Sign In
  const loginStep2Unlocked = loginRole !== '';
  const loginStep3Unlocked = loginStep2Unlocked && identifier.trim().length >= 3;
  const loginCanSubmit = loginStep3Unlocked && password.length >= 1 && !submitting;

  // Sequential unlock conditions — OTP Verify & Set Password
  const otpStep2Unlocked = otpRole !== '';
  const otpStep3Unlocked = otpStep2Unlocked && otpUniversityId.trim().length >= 3;
  const otpVerified = Boolean(otpResult?.ok && otpResult.setupToken);
  const otpStep4Unlocked = otpStep3Unlocked && otpVerified;
  const newPasswordReport = evaluatePasswordStrength(newPassword);
  const otpStep5Unlocked = otpStep4Unlocked && newPasswordReport.isStrong;
  const otpCanSubmit =
    otpStep5Unlocked &&
    confirmNewPassword.length >= 8 &&
    newPassword === confirmNewPassword &&
    !submitting;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginCanSubmit || !loginRole) return;
    setLoginMessage('');
    setLoginStatus(null);
    setSubmitting(true);
    try {
      const res = await loginUser(identifier.trim(), password, {
        portal: 'user',
        role: loginRole,
      });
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

  const handleVerifyOtp = async () => {
    if (!otpRole || otpUniversityId.trim().length < 3) return;
    if (otpCode.trim().length < 4) {
      setOtpResult({
        ok: false,
        status: 'Invalid ID',
        message: 'Enter the One-Time Password provided by Admin.',
      });
      return;
    }

    setVerifyingOtp(true);
    setSetupFeedback(null);
    try {
      const result = await verifyAdminOtp({
        role: otpRole,
        universityId: otpUniversityId.trim(),
        otp: otpCode.trim(),
      });
      setOtpResult(result);
      if (!result.ok) {
        setNewPassword('');
        setConfirmNewPassword('');
      }
    } catch {
      setOtpResult({
        ok: false,
        status: 'Invalid ID',
        message: 'Verification failed. Try again.',
      });
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleCompleteOtpSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCanSubmit || !otpResult?.setupToken || !otpRole) return;
    setSetupFeedback(null);
    setSubmitting(true);
    try {
      const res = await completeOtpPasswordSetup({
        setupToken: otpResult.setupToken,
        password: newPassword,
        confirmPassword: confirmNewPassword,
      });
      setSetupFeedback({
        ok: res.ok,
        status: res.status || (res.ok ? 'Verified' : 'Invalid ID'),
        message: res.message,
      });
      if (res.ok) {
        showToast('success', res.message);
        setLoginRole(otpRole);
        setIdentifier(otpResult.profile?.universityId || otpUniversityId.trim());
        setPassword('');
        setOtpCode('');
        setOtpResult(null);
        setNewPassword('');
        setConfirmNewPassword('');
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
            box: 'border-emerald-400/40 bg-emerald-500/18 text-emerald-50',
            icon: CheckCircle2,
            iconColor: 'text-emerald-300',
          }
        : status === 'Pending'
        ? {
            box: 'border-amber-400/40 bg-amber-500/18 text-amber-50',
            icon: Clock,
            iconColor: 'text-amber-300',
          }
        : {
            box: 'border-rose-400/40 bg-rose-500/18 text-rose-50',
            icon: AlertCircle,
            iconColor: 'text-rose-300',
          };
    const Icon = config.icon;
    return (
      <motion.div
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2, ease: SMOOTH_EASE }}
        className={`flex items-start gap-2.5 rounded-[11px] border px-3.5 py-2.5 text-xs ${config.box}`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${config.iconColor}`} />
        <div className="min-w-0">
          <p className="font-semibold">{status}</p>
          <p className="mt-0.5 leading-relaxed opacity-90">{message}</p>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0A1931] px-4 py-10">
      {/* Full-bleed Library Interior Background */}
      <div className="pointer-events-none absolute inset-0 select-none" aria-hidden="true">
        <motion.img
          initial={{ scale: 1.05, opacity: 0.85 }}
          animate={{ scale: 1.01, opacity: 1 }}
          transition={{ duration: 0.7, ease: SMOOTH_EASE }}
          src="/assets/aistudio/12d56eb1-1f36-43f7-ac7b-22a39ee60ba0_f27e6463.png"
          alt="Pundra University Central Library interior"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B1E3D]/46 via-[#10284D]/34 to-[#081529]/58 backdrop-blur-[1.5px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(11,30,61,0.08)_0%,rgba(7,17,34,0.52)_100%)]" />
      </div>

      {/* Luminous Frosted Sapphire-Glass Auth Card */}
      <motion.section
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: SMOOTH_EASE }}
        className="relative z-10 w-full max-w-[436px] rounded-[22px] border border-sky-200/22 bg-gradient-to-b from-[#0E2447]/74 via-[#0B1D3B]/80 to-[#09162E]/86 p-6 shadow-[0_32px_90px_-14px_rgba(4,12,28,0.72),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl sm:p-7"
      >
        {/* Integrated Minimal Brand Header */}
        <div className="flex items-center gap-3 border-b border-white/12 pb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-amber-300/35 bg-gradient-to-br from-amber-400/25 via-amber-500/15 to-blue-500/20 text-amber-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
            <Library className="h-5 w-5" />
          </div>
          <h1 className="text-[15.5px] font-semibold tracking-[0.01em] text-white">
            Pundra University Central Library
          </h1>
        </div>

        {/* Mode Switcher with Smooth Sliding Pill */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-[12px] border border-sky-200/15 bg-[#061022]/45 p-1">
          {(
            [
              { id: 'login', label: 'Sign In' },
              { id: 'otp-verify', label: 'OTP Verify' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`relative rounded-[9px] px-3 py-2 text-xs font-semibold transition-colors duration-200 whitespace-nowrap ${
                  active ? 'text-white' : 'text-blue-100/70 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-[9px] bg-gradient-to-r from-[#2563EB] to-[#3B82F6] shadow-[0_6px_18px_-3px_rgba(37,99,235,0.65)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {/* SIGN IN */}
          {mode === 'login' ? (
            <motion.form
              key="form-login"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: SMOOTH_EASE }}
              onSubmit={(e) => void handleLogin(e)}
              className="mt-5 space-y-4"
            >
              <div className="space-y-2">
                <FieldLabel
                  step={1}
                  label="Role"
                  unlocked={true}
                  completed={loginRole !== ''}
                />
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { id: 'student', title: 'Student', icon: GraduationCap },
                      { id: 'teacher', title: 'Teacher', icon: UserCheck },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = loginRole === opt.id;
                    return (
                      <motion.button
                        key={opt.id}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          setLoginRole(opt.id);
                          setIdentifier('');
                          setPassword('');
                          setLoginStatus(null);
                          setLoginMessage('');
                        }}
                        className={`flex items-center justify-center gap-2 rounded-[11px] border px-3 py-2.5 text-xs font-semibold transition-all duration-200 ${
                          active
                            ? 'border-sky-400/80 bg-blue-500/25 text-white shadow-[0_8px_22px_-6px_rgba(56,189,248,0.5)]'
                            : 'border-sky-200/16 bg-white/[0.06] text-blue-50/90 hover:border-sky-300/35 hover:bg-white/[0.11]'
                        }`}
                      >
                        <Icon className={`h-4 w-4 transition-colors duration-200 ${active ? 'text-sky-300' : 'text-blue-200/75'}`} />
                        <span>{opt.title}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  step={2}
                  label={
                    loginRole === 'student'
                      ? 'Student ID'
                      : loginRole === 'teacher'
                      ? 'Teacher ID'
                      : 'University ID'
                  }
                  htmlFor="login-identifier"
                  unlocked={loginStep2Unlocked}
                  completed={loginStep3Unlocked}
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
                    loginRole === 'student'
                      ? 'Student ID'
                      : loginRole === 'teacher'
                      ? 'Teacher ID'
                      : 'Select role first'
                  }
                  className={glassInputClass}
                />
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  step={3}
                  label="Password"
                  htmlFor="login-password"
                  unlocked={loginStep3Unlocked}
                  completed={loginStep3Unlocked && password.length > 0}
                />
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={!loginStep3Unlocked}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className={`${glassInputClass} pr-10`}
                  />
                  <button
                    type="button"
                    disabled={!loginStep3Unlocked}
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-blue-100/75 transition-colors hover:text-white disabled:opacity-35"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {loginStatus && loginMessage && renderStatusBanner(loginStatus, loginMessage)}
              </AnimatePresence>

              <button
                type="submit"
                disabled={!loginCanSubmit}
                className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#3B82F6] via-[#2563EB] to-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_28px_-6px_rgba(37,99,235,0.65)] transition-all duration-200 hover:brightness-110 disabled:border disabled:border-sky-200/18 disabled:bg-blue-400/14 disabled:bg-none disabled:text-blue-100/55 disabled:shadow-none"
              >
                <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Refined Admin OTP Action Row */}
              <div className="border-t border-white/12 pt-4">
                <button
                  type="button"
                  onClick={() => setMode('otp-verify')}
                  className="group flex w-full items-center justify-between gap-3 rounded-[12px] border border-amber-300/24 bg-amber-400/[0.08] px-3.5 py-2.5 text-left transition-all duration-200 hover:border-amber-300/50 hover:bg-amber-400/[0.15]"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-amber-300/30 bg-amber-400/18 text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-white">
                        Have an Admin OTP?
                      </span>
                      <span className="block text-[11px] text-amber-200/85">
                        Verify &amp; set new password
                      </span>
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-amber-300 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </motion.form>
          ) : (
            /* OTP VERIFICATION & NEW PASSWORD SETUP */
            <motion.form
              key="form-otp"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: SMOOTH_EASE }}
              onSubmit={(e) => void handleCompleteOtpSetup(e)}
              className="mt-5 space-y-4"
            >
              <div className="space-y-2">
                <FieldLabel
                  step={1}
                  label="Role"
                  unlocked={true}
                  completed={otpRole !== ''}
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setOtpRole('student');
                      setOtpUniversityId('');
                      setOtpCode('');
                      setOtpResult(null);
                      setNewPassword('');
                      setConfirmNewPassword('');
                      setSetupFeedback(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-[11px] border px-3 py-2.5 text-xs font-semibold transition-all duration-200 ${
                      otpRole === 'student'
                        ? 'border-sky-400/80 bg-blue-500/25 text-white shadow-[0_8px_22px_-6px_rgba(56,189,248,0.5)]'
                        : 'border-sky-200/16 bg-white/[0.06] text-blue-50/90 hover:border-sky-300/35 hover:bg-white/[0.11]'
                    }`}
                  >
                    <GraduationCap className={`h-4 w-4 ${otpRole === 'student' ? 'text-sky-300' : 'text-blue-200/75'}`} />
                    <span>Student</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setOtpRole('teacher');
                      setOtpUniversityId('');
                      setOtpCode('');
                      setOtpResult(null);
                      setNewPassword('');
                      setConfirmNewPassword('');
                      setSetupFeedback(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-[11px] border px-3 py-2.5 text-xs font-semibold transition-all duration-200 ${
                      otpRole === 'teacher'
                        ? 'border-sky-400/80 bg-blue-500/25 text-white shadow-[0_8px_22px_-6px_rgba(56,189,248,0.5)]'
                        : 'border-sky-200/16 bg-white/[0.06] text-blue-50/90 hover:border-sky-300/35 hover:bg-white/[0.11]'
                    }`}
                  >
                    <UserCheck className={`h-4 w-4 ${otpRole === 'teacher' ? 'text-sky-300' : 'text-blue-200/75'}`} />
                    <span>Teacher</span>
                  </motion.button>
                </div>
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  step={2}
                  label={otpRole === 'teacher' ? 'Teacher ID' : 'Student ID'}
                  htmlFor="otp-university-id"
                  unlocked={otpStep2Unlocked}
                  completed={otpStep3Unlocked}
                />
                <input
                  id="otp-university-id"
                  type="text"
                  required
                  disabled={!otpStep2Unlocked}
                  value={otpUniversityId}
                  onChange={(e) => {
                    setOtpUniversityId(e.target.value);
                    setOtpResult(null);
                    setNewPassword('');
                    setConfirmNewPassword('');
                    setSetupFeedback(null);
                    if (e.target.value.trim().length < 3) {
                      setOtpCode('');
                    }
                  }}
                  placeholder={
                    !otpStep2Unlocked
                      ? 'Select role first'
                      : otpRole === 'student'
                      ? 'Student ID'
                      : 'Teacher ID'
                  }
                  className={`${glassInputClass} font-mono placeholder:font-sans`}
                />
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  step={3}
                  label="One-Time Password (Admin OTP)"
                  htmlFor="otp-code-input"
                  unlocked={otpStep3Unlocked}
                  completed={otpVerified}
                />
                <div className="flex gap-2">
                  <input
                    id="otp-code-input"
                    type="text"
                    required
                    disabled={!otpStep3Unlocked || otpVerified}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value.toUpperCase());
                      setOtpResult(null);
                      setNewPassword('');
                      setConfirmNewPassword('');
                    }}
                    placeholder={!otpStep3Unlocked ? 'Enter ID first' : 'XXXX-XXXX'}
                    className={`${glassInputClass} flex-1 font-mono uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal`}
                  />
                  <button
                    type="button"
                    disabled={!otpStep3Unlocked || otpCode.trim().length < 4 || verifyingOtp || otpVerified}
                    onClick={() => void handleVerifyOtp()}
                    className="inline-flex items-center gap-1.5 rounded-[11px] border border-amber-300/45 bg-amber-400/20 px-3.5 py-2 text-xs font-semibold text-amber-100 transition-all duration-200 hover:bg-amber-400/30 disabled:border-white/12 disabled:bg-white/[0.05] disabled:text-blue-100/45 whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{verifyingOtp ? 'Checking...' : otpVerified ? 'Verified' : 'Verify'}</span>
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {otpResult && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                    className="space-y-2"
                  >
                    {renderStatusBanner(otpResult.status, otpResult.message)}
                    {otpResult.ok && otpResult.profile && (
                      <div className="rounded-[11px] border border-sky-200/18 bg-white/[0.07] px-3.5 py-2.5 text-xs text-white">
                        <p className="font-semibold">{otpResult.profile.fullName}</p>
                        <p className="mt-0.5 text-blue-100/80">
                          {otpResult.profile.departmentName}
                          {otpResult.profile.programName ? ` · ${otpResult.profile.programName}` : ''}
                          {otpResult.profile.batchName ? ` · ${otpResult.profile.batchName}` : ''}
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-1.5">
                <FieldLabel
                  step={4}
                  label="New Password"
                  htmlFor="otp-new-password"
                  unlocked={otpStep4Unlocked}
                  completed={otpStep5Unlocked}
                />
                <div className="relative">
                  <input
                    id="otp-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    disabled={!otpStep4Unlocked}
                    value={newPassword}
                    onChange={(e) => {
                      const next = e.target.value;
                      setNewPassword(next);
                      if (!evaluatePasswordStrength(next).isStrong) {
                        setConfirmNewPassword('');
                      }
                    }}
                    placeholder={!otpStep4Unlocked ? 'Verify OTP first' : 'Strong password (8+ chars)'}
                    className={`${glassInputClass} pr-10`}
                  />
                  <button
                    type="button"
                    disabled={!otpStep4Unlocked}
                    onClick={() => setShowNewPassword((s) => !s)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-blue-100/75 transition-colors hover:text-white disabled:opacity-35"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {otpStep4Unlocked && (
                  <PasswordStrengthChecklist password={newPassword} theme="dark" />
                )}
              </div>

              <div className="space-y-1.5">
                <FieldLabel
                  step={5}
                  label="Confirm Password"
                  htmlFor="otp-confirm-password"
                  unlocked={otpStep5Unlocked}
                  completed={otpStep5Unlocked && confirmNewPassword === newPassword}
                />
                <input
                  id="otp-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  disabled={!otpStep5Unlocked}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder={!otpStep5Unlocked ? 'Complete strong password first' : 'Confirm new password'}
                  className={glassInputClass}
                />
              </div>

              {otpStep5Unlocked &&
                confirmNewPassword.length > 0 &&
                confirmNewPassword !== newPassword && (
                  <p className="text-xs font-medium text-rose-300">
                    Passwords do not match.
                  </p>
                )}

              <AnimatePresence>
                {setupFeedback && renderStatusBanner(setupFeedback.status, setupFeedback.message)}
              </AnimatePresence>

              <button
                type="submit"
                disabled={!otpCanSubmit}
                className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-[#3B82F6] via-[#2563EB] to-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_28px_-6px_rgba(37,99,235,0.65)] transition-all duration-200 hover:brightness-110 disabled:border disabled:border-sky-200/18 disabled:bg-blue-400/14 disabled:bg-none disabled:text-blue-100/55 disabled:shadow-none"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{submitting ? 'Saving Password...' : 'Set New Password'}</span>
              </button>

              {setupFeedback?.ok && (
                <button
                  type="button"
                  onClick={() => {
                    setSetupFeedback(null);
                    setMode('login');
                  }}
                  className="w-full rounded-[11px] border border-emerald-400/45 bg-emerald-500/22 px-4 py-2.5 text-xs font-semibold text-emerald-50 transition-colors hover:bg-emerald-500/32"
                >
                  Go to Sign In
                </button>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </motion.section>
    </div>
  );
}
