import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { signupSchema, PASSWORD_POLICY, ROLES } from '@social-platform/shared';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
  FieldError,
} from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import GoogleAuthButton from './GoogleAuthButton.jsx';

const ROLE_OPTIONS = [
  { value: ROLES.CUSTOMER, title: 'Meet people', hint: 'Discover and talk' },
  { value: ROLES.HOST, title: 'Host & earn', hint: 'Take calls, get paid' },
];

export default function SignupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setSession = useAuth((s) => s.setSession);
  const [serverError, setServerError] = useState(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signupSchema),
    // Prefill the invite code from a shared link (/signup?ref=CODE).
    defaultValues: {
      role: ROLES.CUSTOMER,
      acceptedTerms: false,
      referralCode: searchParams.get('ref') || '',
    },
  });

  async function onSubmit(values) {
    setServerError(null);
    try {
      const data = await api.post('/auth/signup', values, { auth: false });
      setSession(data);
      navigate('/app', { replace: true });
    } catch (err) {
      setServerError(err.message || 'Could not create your account. Please try again.');
    }
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="mb-6 flex items-center justify-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span className="h-8 w-8 rounded-lg bg-primary" />
          <span className="font-semibold text-ink">social-platform</span>
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>Create your account</CardTitle>
            <CardDescription>Verified adults only — you must be 18 or older.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <Input
                label="Display name"
                autoComplete="name"
                {...register('displayName')}
                error={errors.displayName?.message}
              />
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                {...register('email')}
                error={errors.email?.message}
              />
              <div>
                <Input
                  label="Password"
                  type="password"
                  autoComplete="new-password"
                  aria-describedby="password-help"
                  {...register('password')}
                  error={errors.password?.message}
                />
                {!errors.password && (
                  <p id="password-help" className="mt-1 text-sm text-ink opacity-70">
                    {PASSWORD_POLICY.message}
                  </p>
                )}
              </div>
              <Input
                label="Date of birth"
                type="date"
                autoComplete="bday"
                {...register('dateOfBirth')}
                error={errors.dateOfBirth?.message}
              />
              <Input
                label="Referral code (optional)"
                autoComplete="off"
                placeholder="A friend's invite code"
                {...register('referralCode')}
                error={errors.referralCode?.message}
              />

              <fieldset>
                <legend className="mb-1 block text-sm font-medium text-ink">I want to…</legend>
                <div className="grid grid-cols-2 gap-2">
                  {ROLE_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className="flex cursor-pointer flex-col rounded-xl border border-primary/30 p-3 text-sm transition-colors has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary"
                    >
                      <input
                        type="radio"
                        value={option.value}
                        className="sr-only"
                        {...register('role')}
                      />
                      <span className="font-medium text-ink">{option.title}</span>
                      <span className="text-ink opacity-70">{option.hint}</span>
                    </label>
                  ))}
                </div>
                <FieldError>{errors.role?.message}</FieldError>
              </fieldset>

              <div>
                <label className="flex items-start gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-primary/30 text-primary focus-visible:ring-2 focus-visible:ring-primary"
                    {...register('acceptedTerms')}
                  />
                  <span>
                    I am 18 or older and I agree to the terms and privacy policy.
                  </span>
                </label>
                <FieldError>{errors.acceptedTerms?.message}</FieldError>
              </div>

              {serverError && (
                <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                  {serverError}
                </p>
              )}

              <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
                Create account
              </Button>
            </form>

            <GoogleAuthButton
              getExtra={() => ({ dateOfBirth: getValues('dateOfBirth') })}
              onSuccess={(data) => {
                setSession(data);
                navigate('/app', { replace: true });
              }}
              onError={(err) => {
                // The server asks for a date of birth before it will create a brand-new
                // Google account (the 18+ gate); point the person at the field.
                if (err.code === 'DOB_REQUIRED') {
                  setServerError('Please fill in your date of birth, then continue with Google.');
                  return;
                }
                setServerError(err.message || 'Could not sign you up with Google.');
              }}
            />

            <p className="mt-4 text-center text-sm text-ink opacity-70">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
