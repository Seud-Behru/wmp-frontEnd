'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Lock, Mail } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import loginWorkspaceBg from '@/assets/images/login_workspace_bg_1797428542842.jpg';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

const signInSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type SignInForm = z.infer<typeof signInSchema>;

function SignInInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionExpiredNotice = useAuthSession((s) => s.sessionExpiredNotice);
  const clearExpiredNotice = useAuthSession((s) => s.clearExpiredNotice);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isExpired = sessionExpiredNotice || searchParams.get('expired') === '1';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInForm>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: SignInForm) => {
    if (submitting) return;
    setAuthError(null);
    clearExpiredNotice();
    setSubmitting(true);
    try {
      const res = await authApi.login(values);
      if (res.user?.mustChangePassword) {
        pushToast({
          kind: 'info',
          title: 'Password change required',
          description: 'Please replace your initial password to continue.',
        });
        router.replace('/change-password');
        return;
      }
      const perms = await authApi.getMyPermissions();
      useAuthSession.getState().setPermissions(perms);
      pushToast({ kind: 'success', title: 'Signed in' });
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 403 && err.code === 'PASSWORD_CHANGE_REQUIRED') {
          router.replace('/change-password');
          return;
        }
        if (err.status === 429) {
          setAuthError('Too many tries, wait a moment.');
        } else if (err.status === 401 || err.status === 422 || err.status === 400) {
          // Uniform message for every login failure reason (Rule #2)
          setAuthError('Invalid email or password, or account is not active yet.');
        } else {
          setAuthError(err.title);
        }
      } else {
        setAuthError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-on-background">
      <aside className="relative overflow-hidden lg:col-span-6 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 border-b lg:border-b-0 lg:border-r border-border p-gutter-xl flex flex-col justify-between min-h-[260px]">
        <Image
          src={loginWorkspaceBg}
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover object-center pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-slate-950/35 pointer-events-none"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-white/95 backdrop-blur-sm border border-white/60 shadow-sm">
            <Image
              src="/assets/logo/logo-nav_264725b3.png"
              alt="Simba Tech"
              width={160}
              height={46}
              unoptimized
              className="h-9 w-auto object-contain"
              priority
            />
            <span className="px-2 py-0.5 rounded bg-primary-tint text-on-primary-tint font-mono text-label-sm font-semibold tracking-wider">
              WMP
            </span>
          </div>
          <span className="px-2.5 py-1 rounded bg-slate-950/55 backdrop-blur-sm border border-white/15 font-mono text-mono-sm text-white/90">
            EAT · UTC+3
          </span>
        </div>

        <div className="relative z-10 my-8 max-w-md">
          <h1 className="font-headline text-display-md text-white [text-wrap:balance] drop-shadow-sm">
            Your work, organized.
          </h1>
          <p className="font-body text-body-md text-slate-200 mt-2">
            Sign in to manage Simbatech projects, tasks, daily work logs, and team progress.
          </p>
        </div>

        <div className="relative z-10 text-label-sm text-slate-300">
          Role-based access · Africa/Addis_Ababa · Append-only audit
        </div>
      </aside>

      <main className="lg:col-span-6 p-gutter-lg sm:p-gutter-xl flex items-center justify-center">
        <div className="w-full max-w-[420px] flex flex-col gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-lg text-on-surface">Welcome back</h2>
            <p className="font-body text-body-sm text-text-secondary mt-1">
              Sign in with your Simbatech Trading PLC account.
            </p>
          </div>

          {isExpired && (
            <div role="status" className="p-3 rounded-md border border-warning bg-warning-tint text-on-warning-tint font-label text-label-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Your session expired. Please sign in again.</span>
            </div>
          )}

          {authError && (
            <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-4">
            <div>
              <label htmlFor="login-email" className="block font-label text-label-md text-on-surface mb-1">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                  placeholder="name@simbatech.et"
                  className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-md"
                />
              </div>
              {errors.email && <p className="mt-1 text-label-sm text-danger">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="font-label text-label-md text-on-surface">
                  Password
                </label>
                <Link href="/forgot-password" className="font-label text-label-sm text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  {...register('password')}
                  className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-md"
                />
              </div>
              {errors.password && <p className="mt-1 text-label-sm text-danger">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInInner />
    </Suspense>
  );
}
