'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState, type FormEvent } from 'react';
import { LoadingState } from '@/components/feedback/States';
import { RoleBadge } from '@/components/ui/Badges';
import { authApi } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';
import { invitationsApi } from '@/lib/api/invitations';
import { queryKeys } from '@/lib/api/queryKeys';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

interface PasswordStrength {
  label: 'Weak' | 'Fair' | 'Strong';
  hint: string;
  valid: boolean;
}

function evaluatePasswordStrength(password: string): PasswordStrength {
  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const score = [hasMinLen, hasUpper && hasLower, hasNumber, hasSymbol].filter(Boolean).length;

  if (!hasMinLen) {
    return {
      label: 'Weak',
      hint: 'Use at least 8 characters with uppercase, lowercase, and a number.',
      valid: false,
    };
  }
  if (score >= 4 || (password.length >= 12 && score >= 3)) {
    return {
      label: 'Strong',
      hint: 'Strong password.',
      valid: true,
    };
  }
  if (score >= 2) {
    return {
      label: 'Fair',
      hint: 'Add a number or symbol for a stronger password.',
      valid: true,
    };
  }
  return {
    label: 'Weak',
    hint: 'Include uppercase, lowercase, and a number or symbol.',
    valid: true,
  };
}

function resolveInviteErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case 'INVITE_EXPIRED':
        return 'This invitation has expired. Ask your admin for a new invitation.';
      case 'INVITE_ALREADY_ACCEPTED':
        return 'This invitation has already been used. Ask your admin for a new invitation.';
      case 'INVITE_REVOKED':
        return 'This invitation has been revoked. Ask your admin for a new invitation.';
      case 'NOT_FOUND':
        return 'This invitation link is invalid or could not be found. Ask your admin for a new invitation.';
      default:
        return err.title || 'This invitation link is unavailable. Ask your admin for a new invitation.';
    }
  }
  return 'This invitation link is unavailable. Ask your admin for a new invitation.';
}

function AcceptInviteInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pushToast = useFeedbackStore((s) => s.pushToast);
  const token = (searchParams.get('token') ?? '').trim();

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateQuery = useQuery({
    queryKey: queryKeys.invitationValidate(token),
    queryFn: () => invitationsApi.validate(token),
    enabled: token.length > 0,
    retry: false,
  });

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const trimmedName = fullName.trim();
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = password === confirmPassword;
  const isNameValid = trimmedName.length >= 2 && trimmedName.length <= 120;
  const isFormValid =
    token.length > 0 &&
    validateQuery.isSuccess &&
    isNameValid &&
    password.length >= 8 &&
    passwordsMatch;

  const invalidLinkMessage = useMemo(() => {
    if (!token) {
      return 'This invitation link is missing a token. Ask your admin for a new invitation.';
    }
    if (validateQuery.isError) {
      return resolveInviteErrorMessage(validateQuery.error);
    }
    return null;
  }, [token, validateQuery.isError, validateQuery.error]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    if (!isNameValid) {
      setSubmitError('Full name must be between 2 and 120 characters.');
      return;
    }
    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters.');
      return;
    }
    if (!passwordsMatch) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.acceptInvite({
        token,
        fullName: trimmedName,
        password,
        confirmPassword,
      });
      const perms = await authApi.getMyPermissions();
      useAuthSession.getState().setPermissions(perms);
      pushToast({ kind: 'success', title: 'Invitation accepted. Welcome to WMP!' });
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(resolveInviteErrorMessage(err));
      } else {
        setSubmitError('Unable to accept invitation right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const invitation = validateQuery.data;

  return (
    <div className="min-h-screen bg-background text-on-background flex items-center justify-center p-4">
      <div className="w-full max-w-[500px] bg-surface border border-border rounded-lg p-gutter-xl flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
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
            <span className="font-label text-label-sm text-text-secondary">· Invitation</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-surface-subtle border border-border font-mono text-mono-sm text-text-secondary">
            EAT · UTC+3
          </span>
        </div>

        {token.length > 0 && validateQuery.isLoading ? (
          <LoadingState message="Validating invitation..." />
        ) : invalidLinkMessage ? (
          <div className="flex flex-col gap-4">
            <div
              role="alert"
              className="p-4 rounded-md border border-danger bg-danger-tint text-on-danger-tint flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <h1 className="font-title text-title-md">Invitation unavailable</h1>
                <p className="font-body text-body-sm mt-1">{invalidLinkMessage}</p>
              </div>
            </div>
            <Link
              href="/login"
              className="h-10 rounded border border-border-strong hover:bg-surface-subtle font-label text-label-md text-on-surface flex items-center justify-center"
            >
              Back to Sign in
            </Link>
          </div>
        ) : invitation ? (
          <>
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">
                Accept your invitation
              </h1>
              <p className="font-body text-body-sm text-text-secondary mt-1">
                Complete your profile and set a password to join your team.
              </p>
            </div>

            <div className="p-3.5 rounded-md border border-border bg-surface-subtle flex flex-col gap-2 text-body-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-text-secondary">Role</span>
                <RoleBadge role={invitation.role} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-text-secondary">Department</span>
                <span className="font-label text-label-md text-on-surface">
                  {invitation.departmentName || '—'}
                </span>
              </div>
              {invitation.teamName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-text-secondary">Team</span>
                  <span className="font-label text-label-md text-on-surface">
                    {invitation.teamName}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border">
                <span className="font-label text-label-sm text-text-secondary inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Expires
                </span>
                <span className="font-mono text-mono-sm text-on-surface">
                  {formatTimestampAddis(invitation.expiresAt)} EAT
                </span>
              </div>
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

            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              <div>
                <label htmlFor="invite-email" className="block font-label text-label-md text-on-surface mb-1">
                  Invited Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="invite-email"
                    type="email"
                    value={invitation.email ?? ''}
                    readOnly
                    aria-readonly="true"
                    className="w-full h-10 pl-9 pr-3 rounded border border-border bg-surface-subtle text-text-secondary text-body-sm cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="invite-fullname" className="block font-label text-label-md text-on-surface mb-1">
                  Full name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="invite-fullname"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Abebe Bikila"
                    className="w-full h-10 pl-9 pr-3 rounded border border-border-strong bg-surface text-body-sm"
                  />
                </div>
                {fullName.length > 0 && !isNameValid && (
                  <p className="mt-1 text-label-sm text-danger">
                    Enter your full name (at least 2 characters).
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="invite-password" className="block font-label text-label-md text-on-surface mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="invite-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full h-10 pl-9 pr-10 rounded border border-border-strong bg-surface text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p
                  className={`mt-1 text-label-sm ${
                    password.length === 0
                      ? 'text-text-secondary'
                      : strength.label === 'Strong'
                      ? 'text-success'
                      : strength.label === 'Fair'
                      ? 'text-primary'
                      : 'text-danger'
                  }`}
                >
                  {password.length > 0 ? `${strength.label}: ${strength.hint}` : strength.hint}
                </p>
              </div>

              <div>
                <label htmlFor="invite-confirm-password" className="block font-label text-label-md text-on-surface mb-1">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="invite-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full h-10 pl-9 pr-10 rounded border border-border-strong bg-surface text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-on-surface"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
              </div>

              <button
                type="submit"
                disabled={!isFormValid || submitting}
                className="h-10 mt-1 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-label-lg"
              >
                {submitting ? 'Activating account...' : 'Activate account'}
              </button>
            </form>
          </>
        ) : null}
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <LoadingState message="Validating invitation..." />
        </div>
      }
    >
      <AcceptInviteInner />
    </Suspense>
  );
}
