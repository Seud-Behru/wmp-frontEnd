'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useWmpStore } from '@/lib/store/wmpStore';
import { ROLE_LABELS } from '@/lib/utils/permissions';

const signInSchema = z.object({
  email: z.string().email('Enter a valid company email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

type SignInForm = z.infer<typeof signInSchema>;

export default function SignInPage() {
  const router = useRouter();
  const users = useWmpStore((s) => s.users);
  const signInAs = useWmpStore((s) => s.signInAs);
  const [view, setView] = useState<'signin' | 'forgot'>('signin');
  const [failedCount, setFailedCount] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInForm>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: 'teferi.abebe@simbatech.et', password: '••••••••' },
  });

  const onSubmit = (values: SignInForm) => {
    setAuthError(null);
    if (failedCount >= 5) {
      setAuthError('Account temporarily locked for 15 minutes after 5 failed sign-in attempts (FR-AUTH-05).');
      return;
    }
    const found = users.find((u) => u.email.toLowerCase() === values.email.toLowerCase() && u.status !== 'DEACTIVATED');
    if (!found) {
      const next = failedCount + 1;
      setFailedCount(next);
      setAuthError(
        next >= 5
          ? 'Account temporarily locked after 5 failed sign-ins in 15 minutes (FR-AUTH-05).'
          : `Invalid credentials (${next}/5 attempts before temporary lockout).`
      );
      return;
    }
    signInAs(found.id);
    router.push('/');
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-background text-on-background">
      {/* Left Brand & Product Preview */}
      <aside className="lg:col-span-6 bg-surface border-b lg:border-b-0 lg:border-r border-border p-gutter-xl flex flex-col justify-between min-h-[300px]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-on-primary">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <path d="M14 17.5h7" />
              </svg>
            </div>
            <div>
              <div className="font-title text-title-sm text-on-surface">WMP</div>
              <div className="font-label text-label-sm text-text-muted">Simbatech Trading PLC</div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded bg-surface-subtle border border-border font-mono text-mono-sm text-text-secondary">
            EAT · UTC+3
          </span>
        </div>

        <div className="my-8 max-w-md">
          <h1 className="font-headline text-display-md text-on-surface">Your work, organized.</h1>
          <p className="font-body text-body-md text-text-secondary mt-2">
            One workspace for Simbatech projects, multi-assignee tasks, daily work logs, evaluations, Telegram updates, and permission-aware AI assistance.
          </p>

          <div className="mt-6 bg-background border border-border rounded-md p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between text-label-sm text-text-muted">
              <span className="font-mono">ERP-123 · ERP Implementation</span>
              <span className="px-2 py-0.5 rounded-full bg-primary-tint text-on-primary-tint">In Progress</span>
            </div>
            <div className="font-title text-title-sm text-on-surface">Complete Purchase Request UI</div>
            <div className="flex items-center justify-between text-label-sm text-text-secondary">
              <span>Assigned to 3 people</span>
              <span className="tabular-nums">Due 04-Dec-2026</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-text-muted">
          <span>Self-hosted · Role-based access · Append-only audit</span>
          <Link href="/privacy" className="text-primary hover:underline">
            Privacy notice
          </Link>
        </div>
      </aside>

      {/* Right Sign-In Form */}
      <main className="lg:col-span-6 p-gutter-lg sm:p-gutter-xl flex items-center justify-center">
        <div className="w-full max-w-[420px] flex flex-col gap-gutter-lg">
          {view === 'signin' ? (
            <>
              <div>
                <h2 className="font-headline text-headline-lg text-on-surface">Welcome back</h2>
                <p className="font-body text-body-sm text-text-secondary mt-1">
                  Sign in with your Simbatech Trading PLC account.
                </p>
              </div>

              {authError && (
                <div role="alert" className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-4">
                <div>
                  <label className="block font-label text-label-md text-on-surface mb-1">Work Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      {...register('email')}
                      className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-md"
                    />
                  </div>
                  {errors.email && <p className="mt-1 text-label-sm text-danger">{errors.email.message}</p>}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-label text-label-md text-on-surface">Password</label>
                    <button
                      type="button"
                      onClick={() => setView('forgot')}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      {...register('password')}
                      className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-md"
                    />
                  </div>
                  {errors.password && <p className="mt-1 text-label-sm text-danger">{errors.password.message}</p>}
                </div>

                <button
                  type="submit"
                  className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                >
                  Sign in
                </button>

                <div className="relative py-1 flex items-center">
                  <div className="flex-1 border-t border-border" />
                  <span className="px-2.5 text-label-sm text-text-muted">Single Sign-On (FR-AUTH-09)</span>
                  <div className="flex-1 border-t border-border" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      signInAs('u-teferi');
                      router.push('/');
                    }}
                    className="h-9 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
                  >
                    Google OIDC
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      signInAs('u-abebe');
                      router.push('/');
                    }}
                    className="h-9 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md text-on-surface"
                  >
                    Microsoft Entra
                  </button>
                </div>
              </form>

              {/* Quick Demo Persona Sign-In */}
              <div className="bg-surface border border-border rounded-lg p-4">
                <div className="flex items-center gap-1.5 font-label text-label-md text-on-surface mb-2">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  <span>Quick Demo Access by Role</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {users
                    .filter((u) => ['u-abebe', 'u-teferi', 'u-sara', 'u-samuel', 'u-guest', 'u-viewer'].includes(u.id))
                    .map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          signInAs(u.id);
                          router.push('/');
                        }}
                        className="px-2.5 py-1.5 rounded border border-border hover:bg-surface-subtle text-left"
                      >
                        <div className="font-label text-label-sm text-on-surface truncate">{u.fullName}</div>
                        <div className="font-label text-label-sm text-primary">{ROLE_LABELS[u.role]}</div>
                      </button>
                    ))}
                </div>
                <div className="mt-2 pt-2 border-t border-border flex items-center justify-between text-label-sm text-text-secondary">
                  <span>Invited to Cohort 2?</span>
                  <Link href="/invite/demo-invite-72h" className="text-primary hover:underline">
                    Accept invitation →
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-4">
              <div>
                <h2 className="font-headline text-headline-lg text-on-surface">Reset your password</h2>
                <p className="font-body text-body-sm text-text-secondary mt-1">
                  Enter your email to receive a single-use reset link valid for 30 minutes (FR-AUTH-04).
                </p>
              </div>
              {resetSent ? (
                <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Reset link queued for {resetEmail} (expires in 30m).</span>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="name@simbatech.et"
                    className="h-10 px-3 rounded border border-border-strong bg-surface text-body-md"
                  />
                  <button
                    type="button"
                    onClick={() => resetEmail && setResetSent(true)}
                    className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                  >
                    Send reset link
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setView('signin');
                  setResetSent(false);
                }}
                className="text-left font-label text-label-md text-primary hover:underline"
              >
                ← Back to sign in
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
