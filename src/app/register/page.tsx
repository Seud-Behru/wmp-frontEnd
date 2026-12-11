'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Lock, Mail, User as UserIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { authApi } from '@/lib/api/auth';
import { ApiClientError, applyApiFieldErrors } from '@/lib/api/client';

const registerSchema = z.object({
  fullName: z.string().min(2, 'Enter your full name.'),
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterForm) => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await authApi.register(values);
      setSuccessMsg(res.message || 'Verification code sent to your email.');
      setTimeout(() => {
        router.push(`/verify-otp?email=${encodeURIComponent(values.email)}`);
      }, 900);
    } catch (err) {
      if (err instanceof ApiClientError) {
        applyApiFieldErrors(err, setError, ['fullName', 'email', 'password']);
        setErrorMsg(err.title);
      } else {
        setErrorMsg('Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-[440px] bg-surface border border-border rounded-lg p-gutter-xl flex flex-col gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Create your WMP account</h1>
          <p className="font-body text-body-sm text-text-secondary mt-1">
            We&apos;ll email a 6-digit verification code to activate your account.
          </p>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="reg-name" className="block font-label text-label-md text-on-surface mb-1">Full Name</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="reg-name" type="text" {...register('fullName')} placeholder="Teferi Tesfaye" className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.fullName && <p className="mt-1 text-label-sm text-danger">{errors.fullName.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-email" className="block font-label text-label-md text-on-surface mb-1">Work Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="reg-email" type="email" {...register('email')} placeholder="name@simbatech.et" className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.email && <p className="mt-1 text-label-sm text-danger">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-pass" className="block font-label text-label-md text-on-surface mb-1">Password (min 8 chars)</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input id="reg-pass" type="password" {...register('password')} className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm" />
            </div>
            {errors.password && <p className="mt-1 text-label-sm text-danger">{errors.password.message}</p>}
          </div>

          <button type="submit" disabled={submitting} className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-lg">
            {submitting ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <div className="pt-2 border-t border-border flex items-center justify-between text-label-md">
          <Link href="/verify-otp" className="text-text-secondary hover:text-on-surface">Have a code?</Link>
          <Link href="/login" className="text-primary hover:underline">Sign in →</Link>
        </div>
      </div>
    </div>
  );
}
