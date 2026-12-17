'use client';

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { authApi } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { evaluatePasswordStrength } from '@/lib/utils/password';

interface ChangePasswordFieldErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const authUser = useAuthSession((s) => s.user);
  const mustChangePasswordState = useAuthSession((s) => s.mustChangePassword);
  const mustChangePassword = mustChangePasswordState || Boolean(authUser?.mustChangePassword);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ChangePasswordFieldErrors>({});

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = newPassword === confirmPassword;
  const isFormValid =
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    passwordsMatch;

  const handleSignOut = async () => {
    await authApi.logout();
    router.replace('/login');
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    setFieldErrors({});

    if (!currentPassword) {
      setFieldErrors({ currentPassword: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8) {
      setFieldErrors({ newPassword: 'New password must be at least 8 characters.' });
      return;
    }
    if (!passwordsMatch) {
      setFieldErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }

    setSubmitting(true);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      useAuthSession.getState().setMustChangePassword(false);

      try {
        const [me, perms] = await Promise.all([
          authApi.getMe(),
          authApi.getMyPermissions(),
        ]);
        const currentToken = useAuthSession.getState().accessToken;
        if (currentToken) {
          useAuthSession.getState().setSession(currentToken, { ...me, mustChangePassword: false });
        }
        useAuthSession.getState().setPermissions(perms);
      } catch {
        // Proceed cleanly even if background profile/permissions refresh is unavailable
      }

      pushToast({ kind: 'success', title: 'Password updated successfully' });
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.title || 'Could not update password.');
        if (err.fieldErrors) {
          setFieldErrors({
            currentPassword: err.fieldErrors.currentPassword,
            newPassword: err.fieldErrors.newPassword,
            confirmPassword: err.fieldErrors.confirmPassword,
          });
        }
      } else {
        setSubmitError('Unable to change password right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className="w-full max-w-[500px] mx-auto flex flex-col gap-4">
      {mustChangePassword && (
        <div
          role="alert"
          className="p-3.5 rounded-md border border-warning bg-warning-tint text-on-warning-tint flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="font-body text-body-sm">
            <strong className="font-label block">Initial password must be changed</strong>
            <span>
              Your account is still using its initial password. Set a new password before opening any other page.
            </span>
          </div>
        </div>
      )}

      <div className="bg-surface border border-border rounded-lg p-gutter-xl flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-md bg-primary-tint text-on-primary-tint flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">
                Change password
              </h1>
              <p className="font-body text-body-sm text-text-secondary">
                {authUser?.email ? `Account: ${authUser.email}` : 'Update your account password.'}
              </p>
            </div>
          </div>

          {mustChangePassword ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="h-8 px-2.5 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-sm text-text-secondary inline-flex items-center gap-1 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          ) : (
            <Link
              href="/profile"
              className="h-8 px-2.5 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-sm text-on-surface inline-flex items-center shrink-0"
            >
              Back to Profile
            </Link>
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="p-3 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="cp-current" className="block font-label text-label-md text-on-surface mb-1">
              Current password <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="cp-current"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, currentPassword: undefined }));
                }}
                placeholder="Enter current password"
                className="w-full h-10 pl-9 pr-10 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((prev) => !prev)}
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.currentPassword && (
              <p className="mt-1 text-label-sm text-danger">{fieldErrors.currentPassword}</p>
            )}
          </div>

          <div>
            <label htmlFor="cp-new" className="block font-label text-label-md text-on-surface mb-1">
              New password <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="cp-new"
                type={showNew ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, newPassword: undefined }));
                }}
                placeholder="Minimum 8 characters"
                className="w-full h-10 pl-9 pr-10 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p
              className={`mt-1 text-label-sm ${
                newPassword.length === 0
                  ? 'text-text-secondary'
                  : strength.label === 'Strong'
                  ? 'text-success'
                  : strength.label === 'Fair'
                  ? 'text-primary'
                  : 'text-danger'
              }`}
            >
              {newPassword.length > 0 ? `${strength.label}: ${strength.hint}` : strength.hint}
            </p>
            {fieldErrors.newPassword && (
              <p className="mt-1 text-label-sm text-danger">{fieldErrors.newPassword}</p>
            )}
          </div>

          <div>
            <label htmlFor="cp-confirm" className="block font-label text-label-md text-on-surface mb-1">
              Confirm password <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="cp-confirm"
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
                }}
                placeholder="Re-enter your new password"
                className="w-full h-10 pl-9 pr-10 rounded border border-border-strong bg-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {hasConfirmInput && (
              <p
                className={`mt-1 text-label-sm inline-flex items-center gap-1 ${
                  passwordsMatch ? 'text-success' : 'text-danger'
                }`}
              >
                {passwordsMatch ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Passwords match
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Passwords do not match
                  </>
                )}
              </p>
            )}
            {fieldErrors.confirmPassword && (
              <p className="mt-1 text-label-sm text-danger">{fieldErrors.confirmPassword}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={!isFormValid || submitting}
            className="h-10 mt-1 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-label-lg focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {submitting ? 'Updating password...' : 'Update password'}
          </button>
        </form>
      </div>
    </div>
  );

  if (mustChangePassword) {
    return (
      <div className="min-h-screen bg-background text-on-background flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-[500px] mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Image
              src="/assets/logo/logo-nav_264725b3.png"
              alt="Simba Tech"
              width={120}
              height={34}
              unoptimized
              className="h-7 w-auto object-contain"
              priority
            />
            <span className="font-label text-label-sm text-text-secondary">· Security</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-surface-subtle border border-border font-mono text-mono-sm text-text-secondary">
            EAT · UTC+3
          </span>
        </div>
        {content}
      </div>
    );
  }

  return <AppShell breadcrumb={['Profile', 'Change Password']}>{content}</AppShell>;
}
