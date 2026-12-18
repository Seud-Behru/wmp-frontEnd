'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, KeyRound, Moon, ShieldCheck, Sun } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { LoadingState } from '@/components/feedback/States';
import { AppShell } from '@/components/layout/AppShell';
import { TelegramNotificationsSettings } from '@/components/notifications/TelegramNotificationsSettings';
import { AvatarCircle } from '@/components/ui/Badges';
import { authApi } from '@/lib/api/auth';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { usersApi } from '@/lib/api/users';
import { getPrimaryRoleLabel } from '@/lib/auth/permissions';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';
import { formatTimestampAddis } from '@/lib/utils/dates';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters.'),
  jobTitle: z.string().max(120, 'Job title is too long.').optional().or(z.literal('')),
  phone: z.string().max(40, 'Phone number is too long.').optional().or(z.literal('')),
  locale: z.enum(['en', 'am']),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

function toInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function MyProfilePreferencesPage() {
  const queryClient = useQueryClient();
  const accessToken = useAuthSession((s) => s.accessToken);
  const authUser = useAuthSession((s) => s.user);
  const setSession = useAuthSession((s) => s.setSession);
  const setPermissions = useAuthSession((s) => s.setPermissions);
  const pushToast = useFeedbackStore((s) => s.pushToast);

  const [darkMode, setDarkMode] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setDarkMode(document.documentElement.classList.contains('dark'));
    }
  }, []);

  const toggleDarkMode = () => {
    const next = !darkMode;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next);
    }
    setDarkMode(next);
  };

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => authApi.getMe(),
    enabled: Boolean(accessToken),
  });

  const userId = meQuery.data?.id ?? authUser?.id;

  const userDetailQuery = useQuery({
    queryKey: userId ? queryKeys.user(userId) : ['users', 'none'],
    queryFn: () => usersApi.getById(userId!),
    enabled: Boolean(accessToken && userId),
  });

  const permissionsQuery = useQuery({
    queryKey: queryKeys.myPermissions,
    queryFn: () => authApi.getMyPermissions(),
    enabled: Boolean(accessToken),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      jobTitle: '',
      phone: '',
      locale: 'en',
    },
  });

  useEffect(() => {
    const detail = userDetailQuery.data;
    const me = meQuery.data;
    if (detail || me) {
      reset({
        fullName: detail?.fullName ?? me?.fullName ?? '',
        jobTitle: detail?.jobTitle ?? '',
        phone: detail?.phone ?? '',
        locale: detail?.locale === 'am' ? 'am' : 'en',
      });
    }
  }, [userDetailQuery.data, meQuery.data, reset]);

  useEffect(() => {
    if (permissionsQuery.data) {
      setPermissions(permissionsQuery.data);
    }
  }, [permissionsQuery.data, setPermissions]);

  const updateMutation = useMutation({
    mutationFn: (values: ProfileFormValues) => {
      if (!userId) throw new Error('No signed-in user.');
      return usersApi.update(userId, {
        fullName: values.fullName.trim(),
        jobTitle: values.jobTitle?.trim() || undefined,
        phone: values.phone?.trim() || undefined,
        locale: values.locale,
      });
    },
    onSuccess: (updated) => {
      setFormError(null);
      if (userId) {
        queryClient.setQueryData(queryKeys.user(userId), updated);
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.me });
      if (accessToken && authUser && updated.fullName) {
        setSession(accessToken, { ...authUser, fullName: updated.fullName });
      }
      pushToast({ kind: 'success', title: 'Profile updated' });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.title : 'Unable to update profile.';
      setFormError(msg);
      pushToast({ kind: 'error', title: 'Update failed', description: msg });
    },
  });

  if (meQuery.isLoading || (userId && userDetailQuery.isLoading)) {
    return (
      <AppShell breadcrumb={['My Profile & Preferences']}>
        <LoadingState message="Loading your profile..." />
      </AppShell>
    );
  }

  if (meQuery.isError) {
    const msg = meQuery.error instanceof ApiClientError ? meQuery.error.title : 'Failed to load profile.';
    return (
      <AppShell breadcrumb={['My Profile & Preferences']}>
        <div role="alert" className="p-4 rounded-md border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      </AppShell>
    );
  }

  const profile = userDetailQuery.data;
  const me = meQuery.data;
  const effectivePermissions = permissionsQuery.data;
  const displayName = profile?.fullName ?? me?.fullName ?? authUser?.fullName ?? 'User';
  const displayEmail = profile?.email ?? me?.email ?? authUser?.email ?? '';
  const displayStatus = profile?.status ?? me?.status ?? 'ACTIVE';
  const roleLabel = getPrimaryRoleLabel(effectivePermissions ?? null);

  return (
    <AppShell breadcrumb={['My Profile & Preferences']}>
      {/* Profile Header Card */}
      <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AvatarCircle initials={toInitials(displayName)} size="lg" highlight />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-headline text-headline-lg text-on-surface">{displayName}</h1>
              <span className="px-2 py-0.5 rounded bg-success-tint text-on-success-tint font-label text-label-sm">
                {displayStatus}
              </span>
            </div>
            <p className="font-body text-body-sm text-text-secondary">
              {profile?.jobTitle || 'Team Member'} · {roleLabel} · {displayEmail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/change-password"
            className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            <span>Change password</span>
          </Link>
          <button
            type="button"
            onClick={toggleDarkMode}
            className="h-9 px-3.5 rounded border border-border-strong bg-surface hover:bg-surface-subtle font-label text-label-md inline-flex items-center gap-2"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Editable Profile Form */}
        <form
          onSubmit={handleSubmit((vals) => {
            if (!updateMutation.isPending) {
              updateMutation.mutate(vals);
            }
          })}
          className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4"
        >
          <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">
            Personal Details &amp; Language
          </h2>

          {formError && (
            <div role="alert" className="p-3 rounded border border-danger bg-danger-tint text-on-danger-tint font-label text-label-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {updateMutation.isSuccess && !isDirty && (
            <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Profile changes saved.</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="prof-name" className="block font-label text-label-md text-on-surface mb-1">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                {...register('fullName')}
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              {errors.fullName && <p className="mt-1 text-label-sm text-danger">{errors.fullName.message}</p>}
            </div>

            <div>
              <label htmlFor="prof-title" className="block font-label text-label-md text-on-surface mb-1">
                Job Title
              </label>
              <input
                id="prof-title"
                type="text"
                {...register('jobTitle')}
                placeholder="e.g., Full Stack Developer"
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              {errors.jobTitle && <p className="mt-1 text-label-sm text-danger">{errors.jobTitle.message}</p>}
            </div>

            <div>
              <label htmlFor="prof-phone" className="block font-label text-label-md text-on-surface mb-1">
                Phone
              </label>
              <input
                id="prof-phone"
                type="tel"
                {...register('phone')}
                placeholder="+251 9..."
                className="w-full h-9 px-3 rounded border border-border-strong bg-surface text-body-sm"
              />
              {errors.phone && <p className="mt-1 text-label-sm text-danger">{errors.phone.message}</p>}
            </div>

            <div>
              <label htmlFor="prof-locale" className="block font-label text-label-md text-on-surface mb-1">
                Interface Language
              </label>
              <select
                id="prof-locale"
                {...register('locale')}
                className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="en">English (en)</option>
                <option value="am">አማርኛ — Amharic (am)</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-border flex justify-end">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>

        {/* Account Metadata & Effective Permissions */}
        <aside className="lg:col-span-5 flex flex-col gap-gutter-md">
          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-2.5">
            <h2 className="font-title text-title-md text-on-surface border-b border-border pb-2">
              Account Details (EAT · UTC+3)
            </h2>
            <div className="text-body-sm flex justify-between gap-2">
              <span className="text-text-secondary">Email verified</span>
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {formatTimestampAddis(profile?.emailVerifiedAt ?? me?.emailVerifiedAt)}
              </span>
            </div>
            <div className="text-body-sm flex justify-between gap-2">
              <span className="text-text-secondary">Account created</span>
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {formatTimestampAddis(profile?.createdAt)}
              </span>
            </div>
          </section>

          <section className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Roles &amp; Effective Permissions</span>
            </h2>
            {effectivePermissions?.roles && effectivePermissions.roles.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {effectivePermissions.roles.map((r, i) => (
                  <span
                    key={r.id ?? i}
                    className="px-2.5 py-1 rounded bg-primary-tint text-on-primary-tint font-label text-label-sm"
                  >
                    {r.roleName}
                    {r.scopeType ? ` (${r.scopeType})` : ''}
                  </span>
                ))}
              </div>
            ) : (
              <p className="font-body text-body-sm text-text-secondary">No explicit role assignments returned.</p>
            )}

            {effectivePermissions?.permissions && effectivePermissions.permissions.length > 0 && (
              <div className="max-h-48 overflow-y-auto border border-border rounded divide-y divide-border">
                {effectivePermissions.permissions.map((p, idx) => (
                  <div key={idx} className="px-3 py-1.5 flex items-center justify-between text-label-sm">
                    <span className="font-mono text-on-surface">
                      {p.resource}:{p.action}
                    </span>
                    <span className="text-text-secondary">{p.scope ?? 'org'}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      <TelegramNotificationsSettings />
    </AppShell>
  );
}
