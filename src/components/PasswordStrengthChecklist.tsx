import React from 'react';
import { Check, Circle } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

interface PasswordStrengthChecklistProps {
  password: string;
  theme?: 'dark' | 'light';
}

export function PasswordStrengthChecklist({
  password,
  theme = 'dark',
}: PasswordStrengthChecklistProps) {
  const report = evaluatePasswordStrength(password);

  const items = [
    { key: 'len', label: '8+ chars', ok: report.minLength },
    { key: 'upper', label: 'Uppercase (A-Z)', ok: report.hasUppercase },
    { key: 'lower', label: 'Lowercase (a-z)', ok: report.hasLowercase },
    { key: 'num', label: 'Number (0-9)', ok: report.hasNumber },
    { key: 'spec', label: 'Special (@#$!)', ok: report.hasSpecial },
  ];

  const isDark = theme === 'dark';

  const barColor =
    report.label === 'Strong'
      ? 'bg-emerald-400'
      : report.label === 'Fair'
      ? 'bg-amber-400'
      : 'bg-rose-400';

  const labelColor =
    report.label === 'Strong'
      ? isDark
        ? 'text-emerald-300'
        : 'text-emerald-700'
      : report.label === 'Fair'
      ? isDark
        ? 'text-amber-300'
        : 'text-amber-700'
      : report.label === 'Weak'
      ? isDark
        ? 'text-rose-300'
        : 'text-rose-600'
      : isDark
      ? 'text-blue-100/55'
      : 'text-slate-400';

  return (
    <div
      className={`rounded-[10px] border px-3 py-2.5 transition-colors duration-200 ${
        isDark
          ? 'border-sky-200/15 bg-white/[0.05]'
          : 'border-slate-200 bg-slate-50/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-5 gap-1">
          {[1, 2, 3, 4, 5].map((segment) => {
            const active = report.passedCount >= segment;
            return (
              <div
                key={segment}
                className={`h-1 rounded-full transition-all duration-200 ${
                  active
                    ? barColor
                    : isDark
                    ? 'bg-white/12'
                    : 'bg-slate-200'
                }`}
              />
            );
          })}
        </div>
        <span className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${labelColor}`}>
          {report.label === 'Empty' ? 'Required' : report.label}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {items.map((item) => (
          <span
            key={item.key}
            className={`inline-flex items-center gap-1 text-[11px] transition-colors duration-150 ${
              item.ok
                ? isDark
                  ? 'font-medium text-emerald-300'
                  : 'font-medium text-emerald-700'
                : isDark
                ? 'text-blue-100/60'
                : 'text-slate-500'
            }`}
          >
            {item.ok ? (
              <Check className="h-3 w-3 shrink-0" />
            ) : (
              <Circle className="h-2.5 w-2.5 shrink-0 opacity-60" />
            )}
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
