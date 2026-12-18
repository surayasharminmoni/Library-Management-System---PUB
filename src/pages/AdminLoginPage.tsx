import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';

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
  const { loginUser } = useAuth();
  const { showToast } = useLibrary();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const emailInputRef = React.useRef<HTMLInputElement | null>(null);
  const passwordInputRef = React.useRef<HTMLInputElement | null>(null);

  const identifierValid = email.trim().length >= 3;
  const canSignIn = identifierValid && password.length >= 1 && !submitting;

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const resolvedEmail = (email || emailInputRef.current?.value || '').trim();
    const resolvedPassword = password || passwordInputRef.current?.value || '';
    if (resolvedEmail.length < 3 || resolvedPassword.length < 1) {
      setErrorMessage('Enter your admin email and password.');
      return;
    }
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await loginUser(resolvedEmail, resolvedPassword, {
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

        <form
          onSubmit={(e) => void handleAdminSignIn(e)}
          autoComplete="off"
          className="mt-5 space-y-4"
        >
          <div className="space-y-1.5">
            <AdminFieldLabel
              step={1}
              label="Admin Email"
              htmlFor="admin-login-email"
              unlocked={true}
              completed={identifierValid}
            />
            <input
              ref={emailInputRef}
              id="admin-login-email"
              name="pub_admin_email"
              type="text"
              inputMode="email"
              required
              autoComplete="off"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrorMessage('');
              }}
              placeholder="Enter admin email address"
              className={adminGlassInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <AdminFieldLabel
              step={2}
              label="Password"
              htmlFor="admin-login-password"
              unlocked={true}
              completed={password.length > 0}
            />
            <div className="relative">
              <input
                ref={passwordInputRef}
                id="admin-login-password"
                name="pub_admin_password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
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
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-amber-200/85 transition-colors hover:bg-white/10 hover:text-white"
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
        </form>
      </motion.section>
    </div>
  );
}
