import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { loginSchema } from '@social-platform/shared';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Input,
} from '@social-platform/ui';
import { api } from '../../lib/api.js';
import { useAuth } from '../../stores/auth.js';
import GoogleAuthButton from './GoogleAuthButton.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuth((s) => s.setSession);
  const [serverError, setServerError] = useState(null);
  const redirectTo = location.state?.from || '/app';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values) {
    setServerError(null);
    try {
      const data = await api.post('/auth/login', values, { auth: false });
      setSession(data);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      // Avoid leaking which part was wrong; the server sends a generic message.
      setServerError(err.message || 'Could not sign you in. Please try again.');
    }
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle>Welcome back</CardTitle>
            <CardDescription>Sign in to continue.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                {...register('email')}
                error={errors.email?.message}
              />
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                {...register('password')}
                error={errors.password?.message}
              />

              {serverError && (
                <p role="alert" className="rounded-lg bg-error/10 px-3 py-2 text-sm text-error">
                  {serverError}
                </p>
              )}

              <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
                Sign in
              </Button>
            </form>

            <GoogleAuthButton
              onSuccess={(data) => {
                setSession(data);
                navigate(redirectTo, { replace: true });
              }}
              onError={(err) =>
                setServerError(err.message || 'Could not sign you in with Google.')
              }
            />

            <p className="mt-4 text-center text-sm text-slate-600">
              New here?{' '}
              <Link to="/signup" className="font-medium text-primary hover:underline">
                Create an account
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
