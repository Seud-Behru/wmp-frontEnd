'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';

const otpSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your email.'),
});

type OtpForm = z.infer<typeof otpSchema>;

function VerifyOtpInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<OtpForm>({
    resolver: zodResolver(otpSchema),
    defaultValues: { email: initialEmail, code: '' },
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const onSubmit = async (values: OtpForm) => {
    if (submitting) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      const res = await authApi.verifyOtp(values);
      setStatusMsg(res.message || 'Email verified. Redirecting to sign in...');
      setTimeout(() => router.push('/login'), 900);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.title : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    const email = getValues('email');
    if (!email) {
      setErrorMsg('Enter your email address first.');
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await authApi.resendOtp({ email });
      setStatusMsg(res.message || 'If eligible, a fresh 6-digit code has been sent.');
      setCooldown(60);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.title : 'Could not resend code.');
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
          <h1 className="font-headline text-headline-lg text-on-surface">Verify your email</h1>
          <p className="font-body text-body-sm text-text-secondary mt-1">
            Enter the 6-digit OTP code sent to your inbox.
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
            <label htmlFor="otp-email" className="block font-label text-label-md text-on-surface mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="otp-email" type="email" {...register('email')} className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.email && <p className="mt-1 text-label-sm text-danger">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="otp-code" className="block font-label text-label-md text-on-surface mb-1">6-Digit OTP Code</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="otp-code" type="text" inputMode="numeric" maxLength={6} {...register('code')} placeholder="123456" className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface font-mono text-mono-sm tracking-widest" />
            </div>
            {errors.code && <p className="mt-1 text-label-sm text-danger">{errors.code.message}</p>}
          </div>

          <button type="submit" disabled={submitting} className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg">
            {submitting ? 'Verifying...' : 'Verify OTP'}
          </button>
        </form>

        <div className="flex items-center justify-between pt-2 border-t border-border text-label-md">
          <button
            type="button"
            disabled={cooldown > 0}
            onClick={handleResend}
            className="text-primary hover:underline disabled:text-text-muted disabled:no-underline tabular-nums"
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend OTP code'}
          </button>
          <Link href="/login" className="text-text-secondary hover:text-on-surface">
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense fallback={null}>
      <VerifyOtpInner />
    </Suspense>
  );
}
