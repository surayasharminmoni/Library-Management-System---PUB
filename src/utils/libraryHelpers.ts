import { LibraryDatabase, Loan } from '../types/library';

export function todayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDays(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const dt1 = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const dt2 = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((dt2 - dt1) / (1000 * 60 * 60 * 24));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const clean = iso.slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCurrency(amount: number, symbol = '৳'): string {
  return `${symbol}${amount.toFixed(2)}`;
}

export function computeLoanOverdueDays(loan: Loan, referenceDate = todayISO()): number {
  const endDate = loan.status === 'Returned' && loan.actualReturnDate ? loan.actualReturnDate : referenceDate;
  const delta = diffDays(loan.expectedReturnDate, endDate);
  return Math.max(0, delta);
}

export function computeLoanFine(loan: Loan, fineRatePerDay: number, referenceDate = todayISO()): number {
  if (loan.status === 'Returned') {
    return loan.fineAmount;
  }
  const overdueDays = computeLoanOverdueDays(loan, referenceDate);
  return Number((overdueDays * fineRatePerDay).toFixed(2));
}

export function isLoanOverdue(loan: Loan, referenceDate = todayISO()): boolean {
  return loan.status === 'Issued' && diffDays(loan.expectedReturnDate, referenceDate) > 0;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function escapeCSV(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const lines = [
    headers.map(escapeCSV).join(','),
    ...rows.map((row) => row.map(escapeCSV).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJSON(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const MAX_LOAN_RENEWALS = 2;

export function validateLibraryBackup(raw: unknown): raw is LibraryDatabase {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  const requiredArrays = [
    'categories',
    'books',
    'journals',
    'theses',
    'members',
    'loans',
    'payments',
    'notifications',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) return false;
  }
  if (obj.reservations !== undefined && !Array.isArray(obj.reservations)) {
    return false;
  }
  if (obj.auditLogs !== undefined && !Array.isArray(obj.auditLogs)) {
    return false;
  }
  if (
    obj.wishlist !== undefined &&
    (typeof obj.wishlist !== 'object' || obj.wishlist === null || Array.isArray(obj.wishlist))
  ) {
    return false;
  }
  if (!obj.settings || typeof obj.settings !== 'object') return false;
  const settings = obj.settings as Record<string, unknown>;
  if (typeof settings.libraryName !== 'string' || typeof settings.fineRatePerDay !== 'number') {
    return false;
  }
  return true;
}
