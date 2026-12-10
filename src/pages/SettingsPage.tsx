import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { AdminNavPage } from '../types/library';
import { downloadJSON, todayISO } from '../utils/libraryHelpers';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsPageProps {
  onNavigate?: (page: AdminNavPage) => void;
}

export function SettingsPage({ onNavigate }: SettingsPageProps) {
  const {
    db,
    updateSettings,
    importBackup,
    resetToDemoData,
    clearAllData,
    showToast,
  } = useLibrary();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [libraryName, setLibraryName] = useState(db.settings.libraryName);
  const [libraryCode, setLibraryCode] = useState(db.settings.libraryCode);
  const [contactEmail, setContactEmail] = useState(db.settings.contactEmail);
  const [contactPhone, setContactPhone] = useState(db.settings.contactPhone);
  const [address, setAddress] = useState(db.settings.address);

  const [borrowingDurationDays, setBorrowingDurationDays] = useState(
    String(db.settings.borrowingDurationDays)
  );
  const [fineRatePerDay, setFineRatePerDay] = useState(
    String(db.settings.fineRatePerDay)
  );
  const [maxBooksPerMember, setMaxBooksPerMember] = useState(
    String(db.settings.maxBooksPerMember)
  );
  const [currencySymbol, setCurrencySymbol] = useState(
    db.settings.currencySymbol
  );

  const [emailEnabled, setEmailEnabled] = useState(
    db.settings.notifications.emailEnabled
  );
  const [smsEnabled, setSmsEnabled] = useState(
    db.settings.notifications.smsEnabled
  );
  const [reminderDaysBeforeDue, setReminderDaysBeforeDue] = useState(
    String(db.settings.notifications.reminderDaysBeforeDue)
  );
  const [notifyOnIssueReturn, setNotifyOnIssueReturn] = useState(
    db.settings.notifications.notifyOnIssueReturn
  );

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    data: unknown;
  } | null>(null);

  useEffect(() => {
    setLibraryName(db.settings.libraryName);
    setLibraryCode(db.settings.libraryCode);
    setContactEmail(db.settings.contactEmail);
    setContactPhone(db.settings.contactPhone);
    setAddress(db.settings.address);
    setBorrowingDurationDays(String(db.settings.borrowingDurationDays));
    setFineRatePerDay(String(db.settings.fineRatePerDay));
    setMaxBooksPerMember(String(db.settings.maxBooksPerMember));
    setCurrencySymbol(db.settings.currencySymbol);
    setEmailEnabled(db.settings.notifications.emailEnabled);
    setSmsEnabled(db.settings.notifications.smsEnabled);
    setReminderDaysBeforeDue(String(db.settings.notifications.reminderDaysBeforeDue));
    setNotifyOnIssueReturn(db.settings.notifications.notifyOnIssueReturn);
  }, [db.settings]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const duration = Math.max(1, Number(borrowingDurationDays) || 14);
    const fineRate = Math.max(0, Number(fineRatePerDay) || 0);
    const maxBooks = Math.max(1, Number(maxBooksPerMember) || 5);
    const reminderDays = Math.max(0, Number(reminderDaysBeforeDue) || 2);

    updateSettings({
      libraryName: libraryName.trim() || 'Pundra University Central Library',
      libraryCode: libraryCode.trim() || 'PUB-LIB-01',
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      address: address.trim(),
      borrowingDurationDays: duration,
      fineRatePerDay: fineRate,
      maxBooksPerMember: maxBooks,
      currencySymbol: currencySymbol.trim() || '৳',
      notifications: {
        ...db.settings.notifications,
        emailEnabled,
        smsEnabled,
        reminderDaysBeforeDue: reminderDays,
        notifyOnIssueReturn,
      },
    });
  };

  const handleExportJSON = () => {
    downloadJSON(`pub-central-library-backup-${todayISO()}.json`, db);
    showToast('success', 'Library backup exported as JSON.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        setPendingImport({ fileName: file.name, data: parsed });
      } catch {
        showToast('error', 'Failed to parse JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Library Info & Admin Profile */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1E293B]">
                Library Information
              </h2>
              <p className="text-xs text-[#1E293B]/60">
                Institutional details displayed in headers and printable reports
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B]">
                  Library Name
                </label>
                <input
                  type="text"
                  required
                  value={libraryName}
                  onChange={(e) => setLibraryName(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Library Code
                </label>
                <input
                  type="text"
                  value={libraryCode}
                  onChange={(e) => setLibraryCode(e.target.value)}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+880 1313-377056, +880 1713-377076"
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B]">
                  Desk Email
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="library@pundrauniversity.edu.bd"
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1E293B]">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Main Building, Rangpur Road, Baghopara, Gokul, Bogura-5800, Bangladesh"
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
              </div>
            </div>
            <div className="rounded-[10px] border border-indigo-100 bg-indigo-50/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-[#1E293B]/75">
              <p className="font-semibold text-indigo-950">
                Official Portal &amp; Service Desk
              </p>
              <p className="mt-0.5">
                Portal: <span className="font-mono text-indigo-700">https://library.pundrauniversity.ac.bd/</span> · Hours: <span className="font-medium text-[#1E293B]">09:00 AM – 05:00 PM</span>
              </p>
              <p className="mt-0.5">
                Library Office: Most. Rehena Khatun (Administrator, +880 1571-786959) · Mst. Sweety Khatun &amp; Mst. Shahinur Begum (Circulation &amp; Book Sorting)
              </p>
            </div>
          </div>

          <div className="space-y-6">
            {/* Dedicated Admin Profile Link Card */}
            <div className="rounded-[12px] border border-slate-200 bg-gradient-to-r from-slate-50/90 via-white to-amber-50/40 p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#0F172A] text-amber-300">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[#1E293B]">
                      {db.settings.adminName}
                    </h2>
                    <p className="truncate text-xs text-[#1E293B]/65">
                      {db.settings.adminDesignation || 'Assistant Librarian'} ·{' '}
                      <span className="font-mono">{db.settings.adminId || 'PUB-LIB-ADM-01'}</span>
                    </p>
                  </div>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('profile')}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 w-fit whitespace-nowrap"
                  >
                    <span>Manage Admin Profile</span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
                  </button>
                )}
              </div>
              <p className="mt-3 text-justify text-xs leading-relaxed text-[#1E293B]/60">
                Administrator staff identity, office location, sign-in email ({db.settings.adminEmail}), and console password are managed separately on your dedicated Admin Profile page.
              </p>
            </div>

            {/* Borrowing & Fine Rules */}
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-[#1E293B]">
                  Borrowing & Fine Rules
                </h2>
                <p className="text-xs text-[#1E293B]/60">
                  Defaults applied automatically when issuing or returning books
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Loan Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    required
                    value={borrowingDurationDays}
                    onChange={(e) => setBorrowingDurationDays(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Fine / Day
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={fineRatePerDay}
                    onChange={(e) => setFineRatePerDay(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Max Books
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    required
                    value={maxBooksPerMember}
                    onChange={(e) => setMaxBooksPerMember(e.target.value)}
                    className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm tabular-nums text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E293B]">
                    Currency
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    required
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    placeholder="৳"
                    className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1E293B]">
                Notification Preferences
              </h2>
              <p className="text-xs text-[#1E293B]/60">
                Control reminder lead time and automated in-app circulation alerts
              </p>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4F46E5]/90 w-fit whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save All Settings</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-3 text-xs font-medium text-[#1E293B]">
              <span>In-App Issue/Return Alerts</span>
              <input
                type="checkbox"
                checked={notifyOnIssueReturn}
                onChange={(e) => setNotifyOnIssueReturn(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-3 text-xs font-medium text-[#1E293B]">
              <span>Email Channel Preference</span>
              <input
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-3 text-xs font-medium text-[#1E293B]">
              <span>SMS Channel Preference</span>
              <input
                type="checkbox"
                checked={smsEnabled}
                onChange={(e) => setSmsEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>
            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-[#1E293B]">
              <span>Reminder Days Before Due</span>
              <input
                type="number"
                min={0}
                max={30}
                value={reminderDaysBeforeDue}
                onChange={(e) => setReminderDaysBeforeDue(e.target.value)}
                className="w-16 rounded-[8px] border border-[#1E293B]/15 bg-white px-2 py-1 text-right tabular-nums outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>
        </div>
      </form>

      {/* Data Backup, Restore & Demo Controls */}
      <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-[#1E293B]">
            Data Backup, Restore & Reset
          </h2>
          <p className="mt-1 text-justify text-xs leading-relaxed text-[#1E293B]/60">
            All library data is stored and synchronized in real time via Firebase
            Firestore. Export a JSON backup anytime or restore from a snapshot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#1E293B]/5 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Restore from JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-amber-200 bg-amber-50/70 px-4 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100/80 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 text-amber-700" />
            <span>Restore Demo Data</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear All Data</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) importBackup(pendingImport.data);
        }}
        title="Confirm JSON Backup Restore"
        message={`Restoring from "${pendingImport?.fileName}" will overwrite all current books, categories, journals, theses, members, loans, payments, and settings. Do you want to proceed?`}
        confirmLabel="Overwrite & Restore"
      />

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={resetToDemoData}
        title="Restore Demo Data"
        message="This will replace your current catalog, members, and circulation records with the initial demo dataset."
        confirmLabel="Restore Demo"
      />

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearAllData}
        title="Clear All Library Data"
        message="This will permanently erase all books, categories, journals, theses, members, loans, reservations, wishlists, payments, and notifications from the Firebase Firestore database."
        confirmLabel="Clear Everything"
      />
    </div>
  );
}
