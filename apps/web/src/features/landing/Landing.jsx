import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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

// Public marketing landing. Keeps a live backend health check (via the /api
// proxy) and routes both calls-to-action to signup. All copy is truthful — no
// invented stats, testimonials or logos.
const FEATURES = [
  {
    icon: '🔒',
    title: 'Meet real people',
    desc: 'Verified, 18+ profiles — no fake accounts or bots.',
    body: 'Discover by interests and language; like and match before you talk.',
  },
  {
    icon: '⏱️',
    title: 'Pay only when connected',
    desc: 'A free intro, then per-second billing.',
    body: 'You are never charged for unanswered, rejected or failed calls.',
  },
  {
    icon: '💸',
    title: 'Hosts earn fairly',
    desc: 'Transparent, configurable commission.',
    body: 'Clear earnings and withdrawals — no misleading promises.',
  },
];

const STEPS = [
  { n: '1', title: 'Create your profile', body: 'Sign up as an 18+ adult and set your interests.' },
  { n: '2', title: 'Discover & match', body: 'Browse people, like, and match before any call.' },
  { n: '3', title: 'Talk — pay fairly', body: 'A free intro, then per-second billing only while connected.' },
];

export default function Landing() {
  const navigate = useNavigate();
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setApiStatus(d.status === 'ok' ? 'connected' : 'unexpected'))
      .catch(() => setApiStatus('offline'));
  }, []);

  const tone = apiStatus === 'connected' ? 'success' : apiStatus === 'checking' ? 'neutral' : 'warning';

  return (
    <main className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Link
          to="/"
          className="flex items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="h-8 w-8 rounded-lg bg-primary" />
          <span className="font-semibold text-ink">social-platform</span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <Link
            to="/login"
            className="rounded font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Sign in
          </Link>
          {apiStatus === 'checking' ? (
            <Spinner size="sm" label="Checking API" />
          ) : (
            <Badge tone={tone}>API: {apiStatus}</Badge>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-6 pb-16 pt-10 text-center">
        <Badge tone="primary" className="mb-4">
          Private preview
        </Badge>
        <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          Discover. Talk. Connect — safely.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-ink opacity-70">
          A privacy-first way for verified adults to meet, chat and make paid audio &amp; video
          calls. Consent-based billing, transparent pricing, real people only.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" onClick={() => navigate('/signup')}>
            Get started
          </Button>
          <Button size="lg" variant="outline" onClick={() => navigate('/signup')}>
            Become a host
          </Button>
        </div>
        <p className="mt-4 text-sm text-ink opacity-60">
          Free to join · No charge for unanswered calls · 18+ only
        </p>
      </section>

      {/* Value props */}
      <section className="mx-auto grid max-w-5xl gap-5 px-6 pb-16 sm:grid-cols-3">
        {FEATURES.map((f) => (
          <Card key={f.title}>
            <CardHeader>
              <div
                aria-hidden="true"
                className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-xl"
              >
                {f.icon}
              </div>
              <CardTitle>{f.title}</CardTitle>
              <CardDescription>{f.desc}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-ink opacity-70">{f.body}</CardContent>
          </Card>
        ))}
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-5xl px-6 pb-20">
        <h2 className="text-center text-2xl font-bold tracking-tight text-ink">How it works</h2>
        <ol className="mt-8 grid gap-5 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-2xl border border-primary/15 bg-surface p-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-semibold text-white">
                {s.n}
              </div>
              <h3 className="mt-3 font-semibold text-ink">{s.title}</h3>
              <p className="mt-1 text-sm text-ink opacity-70">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 text-center">
          <Button size="lg" onClick={() => navigate('/signup')}>
            Create your account
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-primary/10">
        <div className="mx-auto max-w-5xl px-6 py-8 text-center text-sm text-ink opacity-60">
          <p>
            18+ only · Consent-based billing · No fake profiles · Privacy-first — your date of
            birth, contact and banking details are never shown to others.
          </p>
          <p className="mt-2">A private preview. Not yet open to the public.</p>
        </div>
      </footer>
    </main>
  );
}
