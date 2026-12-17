'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
});

type ForgotForm = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: ForgotForm) => {
    if (submitting) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(values);
      setStatusMsg(res.message || 'If your account is eligible, a 30-minute reset OTP was emailed.');
      setTimeout(() => {
        router.push(`/reset-password?email=${encodeURIComponent(values.email)}`);
      }, 1000);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.title : 'Unable to send reset OTP.');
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
          <h1 className="font-headline text-headline-lg text-on-surface">Forgot password</h1>
          <p className="font-body text-body-sm text-text-secondary mt-1">
            Enter your email to receive a 6-digit password reset code (valid for 30 minutes).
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
            <label htmlFor="fp-email" className="block font-label text-label-md text-on-surface mb-1">Work Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="fp-email" type="email" {...register('email')} placeholder="name@simbatech.et" className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.email && <p className="mt-1 text-label-sm text-danger">{errors.email.message}</p>}
          </div>

          <button type="submit" disabled={submitting} className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg">
            {submitting ? 'Sending...' : 'Send reset code'}
          </button>
        </form>

        <div className="pt-2 border-t border-border flex items-center justify-between text-label-md">
          <Link href="/reset-password" className="text-text-secondary hover:text-on-surface">Already have a code?</Link>
          <Link href="/login" className="text-primary hover:underline">Back to sign in</Link>
        </div>
      </div>
    </div>
  );
}
