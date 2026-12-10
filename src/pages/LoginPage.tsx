import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Library, ArrowRight, ShieldCheck, User, Eye, EyeOff } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

export function LoginPage() {
  const { db, login, showToast } = useLibrary();
  const [identifier, setIdentifier] = useState(
    db.settings.adminEmail || 'library@pundrauniversity.edu.bd'
  );
  const [password, setPassword] = useState(
    db.settings.adminPassword || 'admin123'
  );
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(identifier, password);
    if (!res.ok) {
      setError(res.message);
    }
  };

  const fillAdmin = () => {
    setIdentifier(db.settings.adminEmail || 'library@pundrauniversity.edu.bd');
    setPassword(db.settings.adminPassword || 'admin123');
    setError('');
    showToast('info', 'Admin demo credentials filled — click Sign In to continue.');
  };

  const fillMember = () => {
    const firstActive = db.members.find((m) => m.status === 'Active');
    setIdentifier(firstActive?.memberCode || '0322310205101038');
    setPassword(firstActive?.password || 'member123');
    setError('');
    showToast('info', 'Member demo credentials filled — click Sign In to continue.');
  };

  const firstActiveMember = db.members.find((m) => m.status === 'Active');

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#F8FAFC] via-indigo-50/45 to-sky-50/45 px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md rounded-[14px] border border-indigo-100 bg-white p-7 shadow-sm sm:p-8"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#4F46E5] to-violet-600 text-white shadow-xs">
            <Library className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[#1E293B]">
              {db.settings.libraryName}
            </h1>
            <p className="text-xs text-[#1E293B]/60">
              Pundra University of Science &amp; Technology · Gokul, Bogura
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div>
            <label
              htmlFor="login-identifier"
              className="block text-xs font-medium text-[#1E293B]"
            >
              Member ID or Email Address
            </label>
            <input
              id="login-identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="0322310205101038 or library@pundrauniversity.edu.bd"
              required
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2.5 pl-3.5 pr-10 text-sm text-[#1E293B] outline-none transition-colors focus:border-[#4F46E5] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#1E293B]/50 hover:text-[#4F46E5]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-justify text-xs font-medium text-rose-800"
            >
              {error}
            </motion.p>
          )}

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-gradient-to-r from-[#4F46E5] to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:opacity-95"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-6 border-t border-[#1E293B]/10 pt-5">
          <p className="text-xs font-medium text-[#1E293B]/65">
            Demo Accounts
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={fillAdmin}
              className="flex flex-col items-start rounded-[10px] border border-indigo-100 bg-indigo-50/50 p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-900">
                <ShieldCheck className="h-3.5 w-3.5 text-[#4F46E5]" />
                Admin
              </span>
              <span className="mt-1 font-mono text-[11px] text-[#1E293B]/70 truncate w-full">
                {db.settings.adminEmail || 'library@pundrauniversity.edu.bd'}
              </span>
              <span className="font-mono text-[11px] text-indigo-700/75">
                {db.settings.adminPassword || 'admin123'}
              </span>
            </button>

            <button
              type="button"
              onClick={fillMember}
              className="flex flex-col items-start rounded-[10px] border border-emerald-100 bg-emerald-50/50 p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                <User className="h-3.5 w-3.5 text-emerald-600" />
                Member
              </span>
              <span className="mt-1 font-mono text-[11px] text-[#1E293B]/70 truncate w-full">
                {firstActiveMember?.memberCode || '0322310205101038'}
              </span>
              <span className="font-mono text-[11px] text-emerald-700/75">
                {firstActiveMember?.password || 'member123'}
              </span>
            </button>
          </div>
          <p className="mt-3 text-justify text-[11px] leading-relaxed text-[#1E293B]/55">
            Member accounts are registered by the Library Administrator in the
            Members directory with a custom Member ID and password.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B]/8 pt-3 text-[11px] text-[#1E293B]/55">
            <span>Hours: 09:00 AM – 05:00 PM</span>
            <span className="font-mono text-[#4F46E5]/85">library.pundrauniversity.ac.bd</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
