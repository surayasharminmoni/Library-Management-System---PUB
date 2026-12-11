import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { PasswordStrengthChecklist } from '../components/PasswordStrengthChecklist';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

type AdminAuthMode = 'login' | 'setup';

const SMOOTH_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function AdminFieldLabel({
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
              ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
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

const adminGlassInputClass =
  'auth-glass-field w-full rounded-[11px] border border-sky-200/20 bg-white/[0.09] px-3.5 py-2.5 text-sm text-white placeholder:text-blue-100/50 outline-none transition-all duration-200 focus:border-amber-300/85 focus:bg-white/[0.14] focus:shadow-[0_0_0_3px_rgba(251,191,36,0.16)] disabled:border-white/10 disabled:bg-white/[0.04] disabled:text-blue-100/45 disabled:placeholder:text-blue-100/35';

export function AdminLoginPage() {
  const { bootstrapStatus, loginUser, setupInitialAdmin } = useAuth();
  const { showToast } = useLibrary();

  const [mode, setMode] = useState<AdminAuthMode>('login');

  // Admin Sign In state (Email -> Password -> Sign In)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-time Admin Setup state
  const [adminName, setAdminName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [setupError, setSetupError] = useState('');

  const canInitializeAdmin = Boolean(
    bootstrapStatus && !bootstrapStatus.adminConfigured && !bootstrapStatus.envLocked
  );

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const passwordUnlocked = emailValid;
  const canSignIn = passwordUnlocked && password.length >= 1 && !submitting;

  const setupStep2Unlocked = adminName.trim().length >= 2;
  const setupEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(setupEmail.trim());
  const setupStep3Unlocked = setupStep2Unlocked && setupEmailValid;
  const setupPasswordReport = evaluatePasswordStrength(setupPassword);
  const setupStep4Unlocked = setupStep3Unlocked && setupPasswordReport.isStrong;
  const setupCanSubmit =
    setupStep4Unlocked &&
    setupConfirmPassword.length >= 8 &&
    setupPassword === setupConfirmPassword &&
    !submitting;

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSignIn) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await loginUser(email.trim(), password, {
        portal: 'admin',
        role: 'admin',
      });
      if (!res.ok) {
        setErrorMessage(res.message);
      } else {
        showToast('success', res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupCanSubmit) return;
    setSetupError('');
    setSubmitting(true);
    try {
      const res = await setupInitialAdmin({
        fullName: adminName.trim(),
        email: setupEmail.trim(),
        password: setupPassword,
        confirmPassword: setupConfirmPassword,
      });
      if (!res.ok) {
        setSetupError(res.message);
      } else {
        showToast('success', res.message);
      }
    } finally {
      setSubmitting(false);
    }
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
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B1E3D]/52 via-[#10284D]/40 to-[#081529]/64 backdrop-blur-[1.5px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(11,30,61,0.1)_0%,rgba(7,17,34,0.58)_100%)]" />
      </div>

      <motion.section
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: SMOOTH_EASE }}
        className="relative z-10 w-full max-w-[428px] rounded-[22px] border border-sky-200/22 bg-gradient-to-b from-[#0E2447]/76 via-[#0B1D3B]/82 to-[#09162E]/88 p-6 shadow-[0_32px_90px_-14px_rgba(4,12,28,0.75),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl sm:p-7"
      >
        <div className="flex items-center gap-3 border-b border-white/12 pb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-amber-300/35 bg-gradient-to-br from-amber-400/25 via-amber-500/15 to-blue-500/20 text-amber-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-[15.5px] font-semibold tracking-[0.01em] text-white">
            Admin Portal
          </h1>
        </div>

        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            {mode === 'login' ? (
              <motion.form
                key="admin-login"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                onSubmit={(e) => void handleAdminSignIn(e)}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <AdminFieldLabel
                    step={1}
                    label="Admin Email"
                    htmlFor="admin-login-email"
                    unlocked={true}
                    completed={emailValid}
                  />
                  <input
                    id="admin-login-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMessage('');
                      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.target.value.trim())) {
                        setPassword('');
                      }
                    }}
                    placeholder="admin@pundrauniversity.edu.bd"
                    className={adminGlassInputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <AdminFieldLabel
                    step={2}
                    label="Password"
                    htmlFor="admin-login-password"
                    unlocked={passwordUnlocked}
                    completed={passwordUnlocked && password.length > 0}
                  />
                  <div className="relative">
                    <input
                      id="admin-login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      disabled={!passwordUnlocked}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrorMessage('');
                      }}
                      placeholder="Password"
                      className={`${adminGlassInputClass} pr-10`}
                    />
                    <button
                      type="button"
                      disabled={!passwordUnlocked}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-blue-100/75 transition-colors hover:text-white disabled:opacity-35"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {errorMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                      className="flex items-start gap-2.5 rounded-[11px] border border-rose-400/40 bg-rose-500/18 px-3.5 py-2.5 text-xs text-rose-50"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                      <p className="leading-relaxed">{errorMessage}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={!canSignIn}
                  className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-amber-400 via-amber-400 to-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_28px_-6px_rgba(245,158,11,0.5)] transition-all duration-200 hover:brightness-105 disabled:border disabled:border-sky-200/18 disabled:bg-blue-400/14 disabled:bg-none disabled:text-blue-100/55 disabled:shadow-none"
                >
                  <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                {canInitializeAdmin && (
                  <div className="border-t border-white/12 pt-4">
                    <button
                      type="button"
                      onClick={() => setMode('setup')}
                      className="group flex w-full items-center justify-between gap-3 rounded-[12px] border border-amber-300/24 bg-amber-400/[0.08] px-3.5 py-2.5 text-left transition-all duration-200 hover:border-amber-300/50 hover:bg-amber-400/[0.15]"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-amber-300/30 bg-amber-400/18 text-amber-300">
                          <KeyRound className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-white">
                            First-time Admin Setup
                          </span>
                          <span className="block text-[11px] text-amber-200/85">
                            Create initial administrator password
                          </span>
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-amber-300 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                )}
              </motion.form>
            ) : (
              canInitializeAdmin && (
                <motion.form
                  key="admin-setup"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                  onSubmit={(e) => void handleSetupAdmin(e)}
                  className="space-y-4"
                >
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-100/80 transition-colors hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Sign In</span>
                  </button>

                  <h2 className="text-sm font-semibold text-white">Admin Setup</h2>

                  <div className="space-y-1.5">
                    <AdminFieldLabel
                      step={1}
                      label="Full Name"
                      htmlFor="admin-setup-name"
                      unlocked={true}
                      completed={setupStep2Unlocked}
                    />
                    <input
                      id="admin-setup-name"
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => {
                        setAdminName(e.target.value);
                        if (e.target.value.trim().length < 2) {
                          setSetupEmail('');
                          setSetupPassword('');
                          setSetupConfirmPassword('');
                        }
                      }}
                      placeholder="Full name"
                      className={adminGlassInputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <AdminFieldLabel
                      step={2}
                      label="Admin Email"
                      htmlFor="admin-setup-email"
                      unlocked={setupStep2Unlocked}
                      completed={setupStep3Unlocked}
                    />
                    <input
                      id="admin-setup-email"
                      type="email"
                      required
                      disabled={!setupStep2Unlocked}
                      value={setupEmail}
                      onChange={(e) => {
                        setSetupEmail(e.target.value);
                        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.target.value.trim())) {
                          setSetupPassword('');
                          setSetupConfirmPassword('');
                        }
                      }}
                      placeholder="Email address"
                      className={adminGlassInputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <AdminFieldLabel
                      step={3}
                      label="Password"
                      htmlFor="admin-setup-password"
                      unlocked={setupStep3Unlocked}
                      completed={setupStep4Unlocked}
                    />
                    <div className="relative">
                      <input
                        id="admin-setup-password"
                        type={showSetupPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        disabled={!setupStep3Unlocked}
                        value={setupPassword}
                        onChange={(e) => {
                          const next = e.target.value;
                          setSetupPassword(next);
                          if (!evaluatePasswordStrength(next).isStrong) {
                            setSetupConfirmPassword('');
                          }
                        }}
                        placeholder="Strong password (8+ chars)"
                        className={`${adminGlassInputClass} pr-10`}
                      />
                      <button
                        type="button"
                        disabled={!setupStep3Unlocked}
                        onClick={() => setShowSetupPassword((s) => !s)}
                        aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-blue-100/75 transition-colors hover:text-white disabled:opacity-35"
                      >
                        {showSetupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {setupStep3Unlocked && (
                      <PasswordStrengthChecklist password={setupPassword} theme="dark" />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <AdminFieldLabel
                      step={4}
                      label="Confirm Password"
                      htmlFor="admin-setup-confirm"
                      unlocked={setupStep4Unlocked}
                      completed={setupStep4Unlocked && setupConfirmPassword === setupPassword}
                    />
                    <input
                      id="admin-setup-confirm"
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      disabled={!setupStep4Unlocked}
                      value={setupConfirmPassword}
                      onChange={(e) => setSetupConfirmPassword(e.target.value)}
                      placeholder={!setupStep4Unlocked ? 'Complete strong password first' : 'Confirm password'}
                      className={adminGlassInputClass}
                    />
                  </div>

                  {setupStep4Unlocked &&
                    setupConfirmPassword.length > 0 &&
                    setupConfirmPassword !== setupPassword && (
                      <p className="text-xs font-medium text-rose-300">
                        Passwords do not match.
                      </p>
                    )}

                  <AnimatePresence>
                    {setupError && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2, ease: SMOOTH_EASE }}
                        className="flex items-start gap-2.5 rounded-[11px] border border-rose-400/40 bg-rose-500/18 px-3.5 py-2.5 text-xs text-rose-50"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                        <p className="leading-relaxed">{setupError}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <button
                    type="submit"
                    disabled={!setupCanSubmit}
                    className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-gradient-to-r from-amber-400 via-amber-400 to-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_12px_28px_-6px_rgba(245,158,11,0.5)] transition-all duration-200 hover:brightness-105 disabled:border disabled:border-sky-200/18 disabled:bg-blue-400/14 disabled:bg-none disabled:text-blue-100/55 disabled:shadow-none"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{submitting ? 'Creating...' : 'Create Admin Account'}</span>
                  </button>
                </motion.form>
              )
            )}
          </AnimatePresence>
        </div>
      </motion.section>
    </div>
  );
}
