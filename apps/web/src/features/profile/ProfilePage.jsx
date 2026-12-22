import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { profileUpdateSchema } from '@social-platform/shared';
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
  Avatar,
  EmptyState,
} from '@social-platform/ui';
import { useAuth } from '../../stores/auth.js';
import { useMyProfile, useUpdateProfile } from './useProfile.js';

const MAX_LANGUAGES = 20;
const MAX_INTERESTS = 30;

// A simple chip editor for a list of short strings (languages / interests).
// Type a value and press Enter or comma to add it; click × to remove. Caps the
// list at `max` and ignores blanks/duplicates so the server never rejects it.
function ChipInput({ label, values, onChange, max, placeholder, error }) {
  const [text, setText] = useState('');
  const full = values.length >= max;

  function add(raw) {
    const value = raw.trim();
    if (!value || full) return;
    if (values.some((v) => v.toLowerCase() === value.toLowerCase())) {
      setText('');
      return;
    }
    onChange([...values, value]);
    setText('');
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && values.length) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    <div className="w-full">
      <label className="mb-1 block text-sm font-medium text-ink">{label}</label>
      {values.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label={`${label} chosen`}>
          {values.map((v) => (
            <li key={v}>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-sm text-ink">
                {v}
                <button
                  type="button"
                  onClick={() => onChange(values.filter((x) => x !== v))}
                  className="rounded-full px-1 leading-none text-ink opacity-60 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label={`Remove ${v}`}
                >
                  ×
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => add(text)}
        disabled={full}
        placeholder={full ? `Up to ${max}` : placeholder}
        aria-label={label}
        className="w-full rounded-xl border border-primary/30 bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
      />
      <p className="mt-1 text-xs text-ink opacity-60">
        {values.length}/{max} · press Enter or comma to add
      </p>
      <FieldError>{error}</FieldError>
    </div>
  );
}

const EMPTY = { bio: '', gender: '', city: '', languages: [], interests: [] };

export default function ProfilePage() {
  const user = useAuth((s) => s.user);
  const { data, isLoading, isError, error, refetch } = useMyProfile();
  const update = useUpdateProfile();

  const [form, setForm] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const loadedForId = useRef(null);

  // Seed the form from the server once the profile arrives (and only once per
  // profile, so a background refetch never wipes in-progress edits).
  const profile = data?.profile;
  useEffect(() => {
    if (profile && loadedForId.current !== profile.id) {
      loadedForId.current = profile.id;
      setForm({
        bio: profile.bio ?? '',
        gender: profile.gender ?? '',
        city: profile.city ?? '',
        languages: Array.isArray(profile.languages) ? profile.languages : [],
        interests: Array.isArray(profile.interests) ? profile.interests : [],
      });
    }
  }, [profile]);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setSaved(false);
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaved(false);
    const parsed = profileUpdateSchema.safeParse(form);
    if (!parsed.success) {
      const next = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key && !next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    try {
      await update.mutateAsync(parsed.data);
      setSaved(true);
    } catch {
      // update.error (ApiError) is shown below; nothing else to do here.
    }
  }

  const bioId = 'profile-bio';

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
            <div className="flex items-center gap-3">
              <Avatar src={profile?.avatarUrl} name={user?.displayName} size={56} />
              <div>
                <CardTitle>{user?.displayName || 'Your profile'}</CardTitle>
                <CardDescription>
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {user?.isPremium && <Badge tone="primary">Premium</Badge>}
                    {user?.role && <Badge tone="neutral">{user.role}</Badge>}
                    {user?.isVerified ? (
                      <Badge tone="success">Verified</Badge>
                    ) : (
                      <Badge tone="warning">Unverified</Badge>
                    )}
                  </span>
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-10">
                <Spinner label="Loading your profile" />
              </div>
            ) : isError && error?.code === 'PROFILE_NOT_FOUND' ? (
              <EmptyState
                title="No profile yet"
                message="Your profile could not be found. Try signing out and in again."
              />
            ) : isError ? (
              <EmptyState
                title="Could not load your profile"
                message={error?.message || 'Please try again.'}
                action={
                  <Button variant="outline" onClick={() => refetch()}>
                    Retry
                  </Button>
                }
              />
            ) : (
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor={bioId} className="mb-1 block text-sm font-medium text-ink">
                    About you
                  </label>
                  <textarea
                    id={bioId}
                    value={form.bio}
                    onChange={(e) => set('bio', e.target.value)}
                    rows={4}
                    maxLength={500}
                    placeholder="A short line about you"
                    aria-invalid={fieldErrors.bio ? true : undefined}
                    className="w-full rounded-xl border border-primary/30 bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  <p className="mt-1 text-xs text-ink opacity-60">{form.bio.length}/500</p>
                  <FieldError>{fieldErrors.bio}</FieldError>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Gender"
                    value={form.gender}
                    onChange={(e) => set('gender', e.target.value)}
                    error={fieldErrors.gender}
                    maxLength={40}
                    placeholder="e.g. Woman, Man, Non-binary"
                  />
                  <Input
                    label="City"
                    value={form.city}
                    onChange={(e) => set('city', e.target.value)}
                    error={fieldErrors.city}
                    maxLength={80}
                    placeholder="Where you are"
                  />
                </div>

                <ChipInput
                  label="Languages"
                  values={form.languages}
                  onChange={(v) => set('languages', v)}
                  max={MAX_LANGUAGES}
                  placeholder="e.g. Hindi"
                  error={fieldErrors.languages}
                />
                <ChipInput
                  label="Interests"
                  values={form.interests}
                  onChange={(v) => set('interests', v)}
                  max={MAX_INTERESTS}
                  placeholder="e.g. Music"
                  error={fieldErrors.interests}
                />

                {update.isError && (
                  <p role="alert" className="text-sm text-error">
                    {update.error?.message || 'Could not save your profile. Please try again.'}
                  </p>
                )}
                {saved && !update.isPending && (
                  <p role="status" className="text-sm text-success">
                    Profile saved.
                  </p>
                )}

                <Button type="submit" loading={update.isPending} className="w-full">
                  Save changes
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
