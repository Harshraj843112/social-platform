import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  FieldError,
  Badge,
  Spinner,
  EmptyState,
} from '@social-platform/ui';
import { useMyTickets, useCreateTicket } from './useSupport.js';

const STATUS_TONE = { OPEN: 'warning', RESOLVED: 'success', CLOSED: 'neutral' };

// Client-side mirror of the server's createTicketSchema (subject 3..120,
// message 5..2000), so obvious mistakes are caught before a network round-trip.
function validate({ subject, message }) {
  const errors = {};
  const s = subject.trim();
  const m = message.trim();
  if (s.length < 3) errors.subject = 'Subject is too short.';
  else if (s.length > 120) errors.subject = 'Subject is too long.';
  if (m.length < 5) errors.message = 'Please describe your issue.';
  else if (m.length > 2000) errors.message = 'Message is too long.';
  return errors;
}

export default function SupportPage() {
  const { data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useMyTickets();
  const create = useCreateTicket();

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setSent(false);
    const next = validate({ subject, message });
    setErrors(next);
    if (Object.keys(next).length) return;
    try {
      await create.mutateAsync({ subject: subject.trim(), message: message.trim() });
      setSubject('');
      setMessage('');
      setSent(true);
    } catch {
      // create.error (ApiError) is shown below.
    }
  }

  const tickets = data?.pages.flatMap((p) => p.tickets) ?? [];

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-xl">
        <Link
          to="/app"
          className="mb-4 inline-block rounded text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          ← Back
        </Link>

        <Card>
          <CardHeader>
            <CardTitle>Contact support</CardTitle>
            <CardDescription>Tell us what went wrong and we will get back to you.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="space-y-4">
              <Input
                label="Subject"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setSent(false);
                }}
                error={errors.subject}
                maxLength={120}
                placeholder="A short summary"
              />
              <div>
                <label htmlFor="support-message" className="mb-1 block text-sm font-medium text-ink">
                  Message
                </label>
                <textarea
                  id="support-message"
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setSent(false);
                  }}
                  rows={5}
                  maxLength={2000}
                  placeholder="Describe your issue in detail"
                  aria-invalid={errors.message ? true : undefined}
                  className="w-full rounded-xl border border-primary/30 bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary"
                />
                <p className="mt-1 text-xs text-ink opacity-60">{message.length}/2000</p>
                <FieldError>{errors.message}</FieldError>
              </div>

              {create.isError && (
                <p role="alert" className="text-sm text-error">
                  {create.error?.message || 'Could not send your message. Please try again.'}
                </p>
              )}
              {sent && !create.isPending && (
                <p role="status" className="text-sm text-success">
                  Thanks — your request has been sent.
                </p>
              )}

              <Button type="submit" loading={create.isPending} className="w-full">
                Send
              </Button>
            </form>
          </CardContent>
        </Card>

        <h2 className="mb-3 mt-8 text-lg font-semibold text-ink">Your requests</h2>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Spinner label="Loading your requests" />
          </div>
        ) : isError ? (
          <EmptyState
            title="Could not load your requests"
            message={error?.message || 'Please try again.'}
          />
        ) : tickets.length === 0 ? (
          <EmptyState title="No requests yet" message="Your support requests will appear here." />
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <Card key={t.id}>
                <CardContent className="space-y-2 pt-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-medium text-ink">{t.subject}</h3>
                    <Badge tone={STATUS_TONE[t.status] ?? 'neutral'}>{t.status}</Badge>
                  </div>
                  <p className="text-sm text-ink opacity-70">{t.message}</p>
                  {t.adminReply && (
                    <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                      <p className="text-xs font-medium text-primary">Support replied</p>
                      <p className="mt-1 text-sm text-ink">{t.adminReply}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}

            {hasNextPage && (
              <Button
                variant="outline"
                className="w-full"
                loading={isFetchingNextPage}
                onClick={() => fetchNextPage()}
              >
                Load more
              </Button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
