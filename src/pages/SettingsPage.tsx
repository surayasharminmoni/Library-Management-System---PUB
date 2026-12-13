import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLibrary } from '../context/LibraryContext';
import { AdminNavPage } from '../types/library';
import { downloadJSON, todayISO } from '../utils/libraryHelpers';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { PasswordStrengthChecklist } from '../components/PasswordStrengthChecklist';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

interface SettingsPageProps {
  onNavigate?: (page: AdminNavPage) => void;
}

interface AdminAccountItem {
  id: number;
  universityId: string;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  createdAt?: string;
}

export function SettingsPage({ onNavigate }: SettingsPageProps) {
  const { user, apiFetch } = useAuth();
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

  // Admin Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Admin Accounts & Add Admin state
  const [admins, setAdmins] = useState<AdminAccountItem[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminDesignation, setNewAdminDesignation] = useState('Assistant Librarian');
  const [newAdminPhone, setNewAdminPhone] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminConfirm, setNewAdminConfirm] = useState('');
  const [showAddAdminPass, setShowAddAdminPass] = useState(false);
  const [addAdminError, setAddAdminError] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    data: unknown;
  } | null>(null);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    try {
      const res = await apiFetch<{ admins: AdminAccountItem[] }>('/api/auth/admins');
      setAdmins(res.admins || []);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingAdmins(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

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

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.isStrong) {
      setPasswordError(strength.errorMessage);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('success', res.message || 'Admin password updated.');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const openAddAdminModal = () => {
    setNewAdminName('');
    setNewAdminEmail('');
    setNewAdminDesignation('Assistant Librarian');
    setNewAdminPhone('');
    setNewAdminPassword('');
    setNewAdminConfirm('');
    setShowAddAdminPass(false);
    setAddAdminError('');
    setAddAdminOpen(true);
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddAdminError('');
    const strength = evaluatePasswordStrength(newAdminPassword);
    if (!strength.isStrong) {
      setAddAdminError(strength.errorMessage);
      return;
    }
    if (newAdminPassword !== newAdminConfirm) {
      setAddAdminError('Passwords do not match.');
      return;
    }

    setCreatingAdmin(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/admins', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newAdminName.trim(),
          email: newAdminEmail.trim(),
          designation: newAdminDesignation.trim() || 'Assistant Librarian',
          phone: newAdminPhone.trim(),
          password: newAdminPassword,
          confirmPassword: newAdminConfirm,
        }),
      });
      setAddAdminOpen(false);
      showToast('success', res.message || 'New administrator added.');
      await loadAdmins();
    } catch (err) {
      setAddAdminError(err instanceof Error ? err.message : 'Unable to create administrator.');
    } finally {
      setCreatingAdmin(false);
    }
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

  const newPassStrong = evaluatePasswordStrength(newPassword).isStrong;
  const addAdminPassStrong = evaluatePasswordStrength(newAdminPassword).isStrong;

  return (
    <div className="space-y-6">
      {/* Administrator Security & Accounts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Change Admin Password */}
        <form
          onSubmit={(e) => void handleChangeAdminPassword(e)}
          className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#1E293B]/10 pb-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#0B1F3A] text-amber-300">
                <KeyRound className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#1E293B]">
                  Change Admin Password
                </h2>
                <p className="truncate text-[11px] text-[#1E293B]/60">
                  Signed in as {user?.email || db.settings.adminEmail}
                </p>
              </div>
            </div>
          </div>

          {passwordError && (
            <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {passwordError}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Current Password
              </label>
              <div className="relative mt-1">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    setPasswordError('');
                  }}
                  placeholder="Enter current password"
                  className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                >
                  {showCurrentPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  New Strong Password
                </label>
                <div className="relative mt-1">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => {
                      const next = e.target.value;
                      setNewPassword(next);
                      setPasswordError('');
                      if (!evaluatePasswordStrength(next).isStrong) {
                        setConfirmPassword('');
                      }
                    }}
                    placeholder="8+ chars strong password"
                    className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                  >
                    {showNewPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E293B]">
                  Confirm New Password
                </label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  disabled={!newPassStrong}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setPasswordError('');
                  }}
                  placeholder={newPassStrong ? 'Re-enter new password' : 'Enter strong password first'}
                  className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white disabled:opacity-55"
                />
              </div>
            </div>

            <PasswordStrengthChecklist password={newPassword} theme="light" />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={
                changingPassword ||
                !currentPassword ||
                !newPassStrong ||
                newPassword !== confirmPassword
              }
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-300" />
              <span>{changingPassword ? 'Updating...' : 'Update Password'}</span>
            </button>
          </div>
        </form>

        {/* Manage & Add Administrators */}
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B]/10 pb-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#1D4ED8]/10 text-[#1D4ED8]">
                  <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-[#1E293B]">
                    Administrator Accounts
                  </h2>
                  <p className="text-[11px] text-[#1E293B]/60">
                    {admins.length} active administrator{admins.length === 1 ? '' : 's'} synced across devices
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openAddAdminModal}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Admin</span>
              </button>
            </div>

            {loadingAdmins ? (
              <p className="py-6 text-center text-xs text-[#1E293B]/55">
                Loading administrator accounts...
              </p>
            ) : admins.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#1E293B]/55">
                No administrator accounts found.
              </p>
            ) : (
              <div className="divide-y divide-[#1E293B]/10 max-h-[270px] overflow-y-auto pr-1">
                {admins.map((adm) => {
                  const isCurrent =
                    user?.email && adm.email.toLowerCase() === user.email.toLowerCase();
                  return (
                    <div
                      key={adm.universityId}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-xs font-semibold text-[#1E293B]">
                            {adm.fullName}
                          </p>
                          {isCurrent && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[#1E293B]/65">
                          <Mail className="h-3 w-3 shrink-0 text-[#1D4ED8]" />
                          <span className="truncate">{adm.email}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] font-medium text-[#1E293B]/75">
                          {adm.designation}
                        </p>
                        <p className="font-mono text-[10px] text-[#1E293B]/50">
                          {adm.universityId}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Library Info & Borrowing Rules */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#1E293B]">
              Library Information
            </h2>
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
          </div>

          <div className="space-y-6">
            {/* Dedicated Admin Profile Link Card */}
            <div className="rounded-[12px] border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#0B1F3A] text-amber-300">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[#1E293B]">
                      {user?.fullName || db.settings.adminName}
                    </h2>
                    <p className="truncate text-xs text-[#1E293B]/65">
                      {user?.designation || db.settings.adminDesignation || 'Assistant Librarian'} ·{' '}
                      <span className="font-mono">{user?.universityId || db.settings.adminId || 'PUB-LIB-ADM-01'}</span>
                    </p>
                  </div>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('profile')}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0B1F3A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 w-fit whitespace-nowrap"
                  >
                    <span>Manage Admin Profile</span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-300" />
                  </button>
                )}
              </div>
            </div>

            {/* Borrowing & Fine Rules */}
            <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#1E293B]">
                Borrowing &amp; Fine Rules
              </h2>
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
            <h2 className="text-sm font-semibold text-[#1E293B]">
              Notification Preferences
            </h2>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] w-fit whitespace-nowrap"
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

      {/* Data Backup, Restore & Reset */}
      <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold text-[#1E293B]">
          Data Backup, Restore &amp; Reset
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] whitespace-nowrap"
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
            <Upload className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>Restore from JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-amber-200 bg-amber-50/70 px-4 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100/80 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 text-amber-700" />
            <span>Restore Default Data</span>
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

      {/* Add New Administrator Modal */}
      <Modal
        open={addAdminOpen}
        onClose={() => setAddAdminOpen(false)}
        title="Add New Administrator"
        subtitle="Create an administrator account with immediate cross-device sign-in access."
      >
        <form onSubmit={(e) => void handleCreateAdmin(e)} className="space-y-4">
          {addAdminError && (
            <div className="rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {addAdminError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="e.g., Md. Mahmudul Hasan"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Admin Email *
              </label>
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="name@pundrauniversity.edu.bd"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Designation
              </label>
              <input
                type="text"
                value={newAdminDesignation}
                onChange={(e) => setNewAdminDesignation(e.target.value)}
                placeholder="Assistant Librarian"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Phone (Optional)
              </label>
              <input
                type="text"
                value={newAdminPhone}
                onChange={(e) => setNewAdminPhone(e.target.value)}
                placeholder="+880 17XX-XXXXXX"
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Strong Password *
              </label>
              <div className="relative mt-1">
                <input
                  type={showAddAdminPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newAdminPassword}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNewAdminPassword(next);
                    if (!evaluatePasswordStrength(next).isStrong) {
                      setNewAdminConfirm('');
                    }
                  }}
                  placeholder="8+ chars strong password"
                  className="w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] py-2 pl-3 pr-9 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowAddAdminPass((v) => !v)}
                  aria-label={showAddAdminPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1E293B]/45 hover:text-[#1E293B]"
                >
                  {showAddAdminPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Confirm Password *
              </label>
              <input
                type={showAddAdminPass ? 'text' : 'password'}
                required
                minLength={8}
                disabled={!addAdminPassStrong}
                value={newAdminConfirm}
                onChange={(e) => setNewAdminConfirm(e.target.value)}
                placeholder={addAdminPassStrong ? 'Re-enter password' : 'Complete strong password first'}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-sm text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white disabled:opacity-55"
              />
            </div>
          </div>

          <PasswordStrengthChecklist password={newAdminPassword} theme="light" />

          <div className="flex items-center justify-end gap-2.5 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => setAddAdminOpen(false)}
              className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                creatingAdmin ||
                newAdminName.trim().length < 2 ||
                !newAdminEmail.trim() ||
                !addAdminPassStrong ||
                newAdminPassword !== newAdminConfirm
              }
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{creatingAdmin ? 'Creating...' : 'Create Admin Account'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) importBackup(pendingImport.data);
        }}
        title="Confirm JSON Backup Restore"
        message={`Overwrite current records with "${pendingImport?.fileName}"?`}
        confirmLabel="Overwrite & Restore"
      />

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={resetToDemoData}
        title="Restore Default Data"
        message="Replace current catalog, members, and circulation records with default data?"
        confirmLabel="Restore Default"
      />

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearAllData}
        title="Clear All Library Data"
        message="Permanently erase all library records?"
        confirmLabel="Clear Everything"
      />
    </div>
  );
}
