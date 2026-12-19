import { useEffect, useId, useRef, useState } from 'react';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@social-platform/ui';
import { REPORT_REASONS } from '@social-platform/shared';
import { useReport } from './useSocial.js';

// Accessible report modal (mirrors RechargeDialog). Reasons come from the shared
// REPORT_REASONS so the UI can never drift from what the server accepts.
const REASON_LABELS = {
  SPAM: 'Spam',
  HARASSMENT: 'Harassment',
  NUDITY: 'Nudity / sexual content',
  SCAM: 'Scam or fraud',
  UNDERAGE: 'Underage user',
  IMPERSONATION: 'Impersonation',
  OTHER: 'Other',
};

export default function ReportDialog({ targetUserId, displayName, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const [reason, setReason] = useState(REPORT_REASONS.SPAM);
  const [note, setNote] = useState('');
  const report = useReport();

  useEffect(() => {
    dialogRef.current?.focus();
    function onKey(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function onSubmit(event) {
    event.preventDefault();
    report.mutate({ targetUserId, reason, note: note.trim() || undefined });
  }

  const fieldClass =
    'w-full rounded-xl border border-gray-300 bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md outline-none"
      >
        <Card>
          <CardHeader>
            <CardTitle id={titleId}>Report {displayName}</CardTitle>
            <CardDescription>
              Our safety team reviews every report. Please don’t misuse this — false reports can
              affect your own account.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {report.isSuccess ? (
              <div className="space-y-4 text-center">
                <p className="text-sm text-ink">Thanks — your report has been submitted.</p>
                <Button className="w-full" onClick={onClose}>
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor={`${titleId}-reason`}
                    className="mb-1 block text-sm font-medium text-ink"
                  >
                    Reason
                  </label>
                  <select
                    id={`${titleId}-reason`}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className={fieldClass}
                  >
                    {Object.values(REPORT_REASONS).map((value) => (
                      <option key={value} value={value}>
                        {REASON_LABELS[value] || value}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`${titleId}-note`}
                    className="mb-1 block text-sm font-medium text-ink"
                  >
                    Note (optional)
                  </label>
                  <textarea
                    id={`${titleId}-note`}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    maxLength={1000}
                    className={fieldClass}
                    placeholder="Anything that helps us understand what happened…"
                  />
                </div>
                {report.isError && (
                  <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                    {report.error?.message || 'Could not submit the report. Please try again.'}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={onClose}
                    disabled={report.isPending}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" loading={report.isPending}>
                    Submit report
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
