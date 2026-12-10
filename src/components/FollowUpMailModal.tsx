import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Mail,
  RefreshCw,
  Send,
  UserCheck,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { Member } from '../types/library';
import { formatCurrency } from '../utils/libraryHelpers';
import {
  buildMailtoHref,
  detectBestFollowUpTemplate,
  FollowUpMailTemplate,
  generateMemberFollowUpEmail,
} from '../utils/followUpEmailBuilder';
import { Modal } from './Modal';

interface FollowUpMailModalProps {
  open: boolean;
  onClose: () => void;
  initialMemberId?: string;
  focusLoanId?: string;
}

const TEMPLATE_OPTIONS: { id: FollowUpMailTemplate; label: string }[] = [
  { id: 'overdue', label: 'Overdue Follow-up' },
  { id: 'due-reminder', label: 'Return Reminder' },
  { id: 'borrow-summary', label: 'Borrow Details' },
  { id: 'fine-notice', label: 'Fine Notice' },
];

export function FollowUpMailModal({
  open,
  onClose,
  initialMemberId,
  focusLoanId,
}: FollowUpMailModalProps) {
  const { db, sendNotification, recordAuditLog, showToast } = useLibrary();

  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [template, setTemplate] = useState<FollowUpMailTemplate>('overdue');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [alsoNotifyMember, setAlsoNotifyMember] = useState(true);
  const [copied, setCopied] = useState(false);

  const selectedMember: Member | undefined = useMemo(
    () => db.members.find((m) => m.id === selectedMemberId) ?? db.members[0],
    [db.members, selectedMemberId]
  );

  // Initialize selected member + smart template whenever modal opens
  useEffect(() => {
    if (!open) return;
    const targetId =
      initialMemberId && db.members.some((m) => m.id === initialMemberId)
        ? initialMemberId
        : db.members[0]?.id || '';
    setSelectedMemberId(targetId);

    if (targetId) {
      const smartTemplate = detectBestFollowUpTemplate(db, targetId, focusLoanId);
      setTemplate(smartTemplate);
      const mem = db.members.find((m) => m.id === targetId);
      if (mem) {
        const draft = generateMemberFollowUpEmail(
          db,
          mem,
          smartTemplate,
          focusLoanId
        );
        setSubject(draft.subject);
        setBody(draft.body);
      }
    }
    setCopied(false);
  }, [open, initialMemberId, focusLoanId, db]);

  const generated = useMemo(() => {
    if (!selectedMember) return null;
    return generateMemberFollowUpEmail(db, selectedMember, template, focusLoanId);
  }, [db, selectedMember, template, focusLoanId]);

  const handleMemberChange = (nextMemberId: string) => {
    setSelectedMemberId(nextMemberId);
    const nextMember = db.members.find((m) => m.id === nextMemberId);
    if (!nextMember) return;
    const smartTemplate = detectBestFollowUpTemplate(db, nextMemberId);
    setTemplate(smartTemplate);
    const draft = generateMemberFollowUpEmail(db, nextMember, smartTemplate);
    setSubject(draft.subject);
    setBody(draft.body);
  };

  const handleTemplateChange = (nextTemplate: FollowUpMailTemplate) => {
    setTemplate(nextTemplate);
    if (!selectedMember) return;
    const draft = generateMemberFollowUpEmail(
      db,
      selectedMember,
      nextTemplate,
      focusLoanId
    );
    setSubject(draft.subject);
    setBody(draft.body);
  };

  const handleRegenerate = () => {
    if (!selectedMember) return;
    const draft = generateMemberFollowUpEmail(
      db,
      selectedMember,
      template,
      focusLoanId
    );
    setSubject(draft.subject);
    setBody(draft.body);
    showToast('info', 'Email auto-regenerated with latest book borrow details.');
  };

  const handleCopyEmail = async () => {
    if (!selectedMember) return;
    const fullText = `From: ${db.settings.adminName} <${db.settings.adminEmail}>\nTo: ${selectedMember.fullName} <${selectedMember.email}>\nSubject: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      showToast('success', 'Follow-up email copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('error', 'Unable to copy to clipboard.');
    }
  };

  const mailtoHref = useMemo(() => {
    if (!selectedMember) return '#';
    return buildMailtoHref(selectedMember.email, subject, body);
  }, [selectedMember, subject, body]);

  const handleDirectSendClick = () => {
    if (!selectedMember || !generated) return;
    if (alsoNotifyMember) {
      sendNotification({
        title: generated.notificationTitle,
        message: `${generated.notificationSummary} (From: ${db.settings.adminEmail})`,
        type:
          template === 'overdue'
            ? 'overdue'
            : template === 'fine-notice'
            ? 'fine'
            : template === 'due-reminder'
            ? 'deadline'
            : 'announcement',
        targetRole: 'member',
        memberId: selectedMember.id,
      });
    }
    recordAuditLog({
      category: 'members',
      action: 'Follow-up Mail Sent',
      details: `Prepared direct follow-up email ("${subject}") to ${selectedMember.fullName} (${selectedMember.email}) from ${db.settings.adminEmail}.`,
      entityLabel: selectedMember.memberCode,
    });
    showToast(
      'success',
      `Direct mail composer opened for ${selectedMember.email} from ${db.settings.adminEmail}.`
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Direct Follow-up Mail"
      subtitle="Auto-generated with live book borrowing details, return deadlines, and dues — ready to send from admin mail."
      maxWidthClass="max-w-2xl"
    >
      {!selectedMember || !generated ? (
        <p className="py-6 text-center text-xs text-[#1E293B]/60">
          No registered members available to email.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Recipient Selector & Admin Sender Identity */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#1E293B]">
                Recipient Member (Registered Email)
              </label>
              <select
                value={selectedMember.id}
                onChange={(e) => handleMemberChange(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
              >
                {db.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.memberCode}) — {m.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-2">
              <p className="text-[11px] font-medium text-[#1E293B]/55">
                Sender (Admin Mail)
              </p>
              <p className="mt-0.5 truncate text-xs font-semibold text-[#1E293B]">
                {db.settings.adminName}
              </p>
              <p className="truncate font-mono text-[11px] text-[#4F46E5]">
                {db.settings.adminEmail}
              </p>
            </div>
          </div>

          {/* Live Borrow Summary Bar (unboxed hairline metadata) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#1E293B]/10 py-2.5 text-xs text-[#1E293B]/70">
            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium text-[#1E293B]">
                <UserCheck className="h-3.5 w-3.5 text-[#4F46E5]" />
                <span>To: {selectedMember.email}</span>
              </span>
              <span aria-hidden="true" className="text-[#1E293B]/30">
                ·
              </span>
              <span>
                Borrowed:{' '}
                <strong className="font-semibold text-[#1E293B]">
                  {generated.activeBorrowedCount}
                </strong>
              </span>
              <span aria-hidden="true" className="text-[#1E293B]/30">
                ·
              </span>
              <span>
                Overdue:{' '}
                <strong
                  className={`font-semibold ${
                    generated.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {generated.overdueCount}
                </strong>
              </span>
              <span aria-hidden="true" className="text-[#1E293B]/30">
                ·
              </span>
              <span>
                Dues:{' '}
                <strong
                  className={`font-semibold ${
                    generated.totalOutstandingDues > 0
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(
                    generated.totalOutstandingDues,
                    db.settings.currencySymbol
                  )}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4F46E5] hover:underline whitespace-nowrap"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Auto-Regenerate</span>
            </button>
          </div>

          {/* Template Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {TEMPLATE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleTemplateChange(opt.id)}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  template === opt.id
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-[#1E293B]/15 bg-white text-[#1E293B]/75 hover:bg-[#F8FAFC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Email Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>

          {/* Auto-generated Body */}
          <div>
            <label className="block text-xs font-medium text-[#1E293B]">
              Auto-Generated Message (with Live Book Borrow Details)
            </label>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-[#1E293B]/15 bg-[#F8FAFC] px-3 py-2.5 font-mono text-xs leading-relaxed text-[#1E293B] outline-none focus:border-[#4F46E5] focus:bg-white"
            />
          </div>

          {/* Real-Time Push & In-App Notification Sync Checkbox */}
          <label className="flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-[#1E293B]/10 bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#1E293B]">
            <input
              type="checkbox"
              checked={alsoNotifyMember}
              onChange={(e) => setAlsoNotifyMember(e.target.checked)}
              className="h-4 w-4 accent-[#4F46E5]"
            />
            <span>
              Also send an instant real-time push &amp; in-app follow-up alert to{' '}
              <strong>{selectedMember.fullName}</strong>
            </span>
          </label>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#1E293B]/10 pt-4">
            <button
              type="button"
              onClick={() => void handleCopyEmail()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied Email</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#4F46E5]" />
                  <span>Copy Full Email</span>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                Cancel
              </button>
              <a
                href={mailtoHref}
                onClick={handleDirectSendClick}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4F46E5]/90 whitespace-nowrap"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Send Direct from Admin Mail</span>
                <Send className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
