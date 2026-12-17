'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, KeyRound, Lock, Mail } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/lib/api/auth';
import { ApiClientError, applyApiFieldErrors } from '@/lib/api/client';

const resetSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit OTP code.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

type ResetForm = z.infer<typeof resetSchema>;

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetForm>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: initialEmail, code: '', newPassword: '' },
  });

  const onSubmit = async (values: ResetForm) => {
    if (submitting) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      const res = await authApi.resetPassword(values);
      setStatusMsg(res.message || 'Password updated. Redirecting to sign in...');
      setTimeout(() => router.push('/login'), 900);
    } catch (err) {
      applyApiFieldErrors(err, setError, ['email', 'code', 'newPassword']);
      setErrorMsg(err instanceof ApiClientError ? err.title : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-[440px] bg-surface border border-border rounded-lg p-gutter-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <Image
            src="/assets/logo/logo-nav_264725b3.png"
            alt="Simba Tech"
            width={130}
            height={36}
            unoptimized
            className="h-8 w-auto object-contain"
            priority
          />
          <span className="px-2 py-0.5 rounded bg-surface-subtle border border-border font-mono text-mono-sm text-text-secondary">
            WMP
          </span>
        </div>

        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Reset password</h1>
          <p className="font-body text-body-sm text-text-secondary mt-1">
            Enter your 6-digit reset OTP and choose a new password.
          </p>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="rp-email" className="block font-label text-label-md text-on-surface mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="rp-email" type="email" {...register('email')} className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.email && <p className="mt-1 text-label-sm text-danger">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="rp-code" className="block font-label text-label-md text-on-surface mb-1">6-Digit OTP Code</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="rp-code" type="text" inputMode="numeric" maxLength={6} {...register('code')} className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface font-mono text-mono-sm tracking-widest" />
            </div>
            {errors.code && <p className="mt-1 text-label-sm text-danger">{errors.code.message}</p>}
          </div>

          <div>
            <label htmlFor="rp-pass" className="block font-label text-label-md text-on-surface mb-1">New Password (min 8 chars)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="rp-pass" type="password" {...register('newPassword')} className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.newPassword && <p className="mt-1 text-label-sm text-danger">{errors.newPassword.message}</p>}
          </div>

          <button type="submit" disabled={submitting} className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg">
            {submitting ? 'Updating...' : 'Reset password'}
          </button>
        </form>

        <Link href="/login" className="text-center font-label text-label-md text-primary hover:underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}
