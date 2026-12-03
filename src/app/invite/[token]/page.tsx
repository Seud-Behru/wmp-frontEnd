'use client';

import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useWmpStore } from '@/lib/store/wmpStore';

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const signInAs = useWmpStore((s) => s.signInAs);
  const [fullName, setFullName] = useState('Mekdes Kebede');
  const [password, setPassword] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [done, setDone] = useState(false);

  const isExpired = params.token === 'expired';

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-[500px] bg-surface border border-border rounded-lg p-gutter-xl flex flex-col gap-4">
        <div className="flex items-center gap-2 text-primary font-label text-label-md">
          <ShieldCheck className="w-4 h-4" />
          <span>Simbatech Trading PLC · Invitation Onboarding</span>
        </div>

        {isExpired ? (
          <div className="p-4 rounded border border-danger bg-danger-tint text-on-danger-tint">
            <h2 className="font-title text-title-md">This invitation link has expired or is invalid</h2>
            <p className="font-body text-body-sm mt-1">
              Invitation links expire after 72 hours and are single-use (FR-AUTH-03). Ask your administrator to resend an invite.
            </p>
          </div>
        ) : done ? (
          <div className="flex flex-col gap-3">
            <div className="p-4 rounded border border-success bg-success-tint text-on-success-tint flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span className="font-label text-label-md">Account activated and privacy notice accepted.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                signInAs('u-samuel');
                router.push('/');
              }}
              className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              Enter WMP Workspace
            </button>
          </div>
        ) : (
          <>
            <h1 className="font-headline text-headline-lg text-on-surface">
              You&apos;ve been invited to join your organization.
            </h1>
            <p className="font-body text-body-sm text-text-secondary">
              Complete quick setup and set a personal password to activate your account (FR-AUTH-07).
            </p>
            <div className="flex flex-col gap-3">
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
              </div>
              <div>
                <label className="block font-label text-label-md text-on-surface mb-1">New Password (min 8 chars)</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choose a strong password"
                  className="w-full h-10 px-3 rounded border border-border-strong bg-surface text-body-sm"
                />
              </div>
              <div className="p-3 rounded border border-border bg-surface-subtle text-body-sm text-text-secondary">
                <strong className="text-on-surface block mb-1">Privacy Notice (NFR-PRV-02)</strong>
                WMP collects your profile, task activity, work logs, and audit history to coordinate company work. Confidential evaluation data is restricted by role.
              </div>
              <label className="flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedPrivacy}
                  onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                  className="w-4 h-4 rounded-sm border-border-strong text-primary"
                />
                <span>I understand and accept the company privacy notice.</span>
              </label>
              <button
                type="button"
                disabled={!acceptedPrivacy || password.length < 8}
                onClick={() => setDone(true)}
                className="h-10 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-label-lg"
              >
                Activate Account
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
