import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Badge,
  Spinner,
} from '@social-platform/ui';

// Phase 0 landing — exercises the shared design system (packages/ui) and the
// backend health check via the /api proxy. Real app shell + routing land in Phase 1.
export default function Landing() {
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setApiStatus(d.status === 'ok' ? 'connected' : 'unexpected'))
      .catch(() => setApiStatus('offline'));
  }, []);

  const tone = apiStatus === 'connected' ? 'success' : apiStatus === 'checking' ? 'neutral' : 'warning';

  const features = [
    {
      title: 'Meet real people',
      desc: 'Verified, 18+ profiles — no fake accounts or bots.',
      body: 'Discover by interests and language; like and match before you talk.',
    },
    {
      title: 'Pay only when connected',
      desc: 'A free intro, then per-second billing.',
      body: 'You are never charged for unanswered, rejected or failed calls.',
    },
    {
      title: 'Hosts earn fairly',
      desc: 'Transparent, configurable commission.',
      body: 'Clear earnings and withdrawals — no misleading promises.',
    },
  ];

  return (
    <main className="min-h-screen">
      <header className="mx-auto max-w-5xl px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary" />
          <span className="font-semibold text-ink">social-platform</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          {apiStatus === 'checking' ? (
            <Spinner size="sm" label="Checking API" />
          ) : (
            <Badge tone={tone}>API: {apiStatus}</Badge>
          )}
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 pt-10 pb-16 text-center">
        <Badge tone="primary" className="mb-4">
          Phase 0 · foundation
        </Badge>
        <h1 className="text-4xl sm:text-5xl font-bold text-ink tracking-tight">
          Discover. Talk. Connect — safely.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-600">
          A privacy-first way for verified adults to meet, chat and make paid audio &amp; video
          calls. Consent-based billing, transparent pricing, real people only.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button size="lg">Get started</Button>
          <Button size="lg" variant="outline">
            Become a host
          </Button>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-20 grid gap-5 sm:grid-cols-3">
        {features.map((f) => (
          <Card key={f.title}>
            <CardHeader>
              <CardTitle>{f.title}</CardTitle>
              <CardDescription>{f.desc}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">{f.body}</CardContent>
          </Card>
        ))}
      </section>
    </main>
  );
}
