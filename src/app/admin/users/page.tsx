'use client';

import { Plus, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { RoleCode } from '@/lib/types/wmp';

export default function AdminUsersPage() {
  const users = useWmpStore((s) => s.users);
  const departments = useWmpStore((s) => s.departments);
  const inviteUser = useWmpStore((s) => s.inviteUser);
  const deactivateUser = useWmpStore((s) => s.deactivateUser);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<RoleCode>('MEMBER');
  const [jobTitle, setJobTitle] = useState('Software Engineer');
  const [deactivateTarget, setDeactivateTarget] = useState<string | null>(null);
  const [reassignTo, setReassignTo] = useState('u-teferi');
  const [banner, setBanner] = useState<string | null>(null);

  return (
    <AppShell breadcrumb={['Administration', 'Users']}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Users</h1>
          <p className="font-body text-body-sm text-text-secondary mt-0.5">
            Invite staff (72h single-use link), manage statuses, and reassign tasks on deactivation (FR-ORG-08, FR-TSK-21).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="h-9 px-4 rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Invite User
        </button>
      </div>

      {banner && (
        <div role="status" className="p-3 rounded border border-success bg-success-tint text-on-success-tint font-label text-label-md">
          {banner}
        </div>
      )}

      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[760px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">User</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Role</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Status</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Telegram</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <AvatarCircle initials={u.initials} size="sm" />
                    <div>
                      <div className="font-title text-title-sm text-on-surface">{u.fullName}</div>
                      <div className="font-body text-body-sm text-text-secondary">{u.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3 font-label text-label-md">{u.role}</td>
                <td className="px-3 py-3">
                  <span
                    className={`px-2 py-0.5 rounded font-label text-label-sm ${
                      u.status === 'ACTIVE'
                        ? 'bg-success-tint text-on-success-tint'
                        : u.status === 'DEACTIVATED'
                        ? 'bg-surface-muted text-text-secondary'
                        : 'bg-warning-tint text-on-warning-tint'
                    }`}
                  >
                    {u.status}
                  </span>
                </td>
                <td className="px-3 py-3 font-mono text-label-sm text-text-secondary">
                  {u.telegramLinked ? u.telegramHandle : 'Unlinked'}
                </td>
                <td className="px-3 py-3">
                  {u.status !== 'DEACTIVATED' && (
                    <button
                      type="button"
                      onClick={() => setDeactivateTarget(u.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border-strong hover:border-danger hover:text-danger font-label text-label-sm"
                    >
                      <UserMinus className="w-3.5 h-3.5" /> Deactivate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Invite User (FR-AUTH-03)</h2>
            <input type="text" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-9 px-3 rounded border border-border-strong text-body-sm" />
            <input type="email" placeholder="Work email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 px-3 rounded border border-border-strong text-body-sm" />
            <input type="text" placeholder="Job title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} className="h-9 px-3 rounded border border-border-strong text-body-sm" />
            <select value={role} onChange={(e) => setRole(e.target.value as RoleCode)} className="h-9 px-2.5 rounded border border-border-strong text-body-sm">
              <option value="MEMBER">Member</option>
              <option value="TEAM_LEAD">Team Lead</option>
              <option value="MANAGER">Manager</option>
              <option value="GUEST">Guest</option>
              <option value="VIEWER">Viewer</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setInviteOpen(false)} className="h-9 px-3 rounded border border-border-strong">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  if (!fullName || !email) return;
                  inviteUser({ fullName, email, role, jobTitle, departmentId: departments[0].id });
                  setBanner(`Invitation sent to ${email} (72-hour single-use link).`);
                  setFullName('');
                  setEmail('');
                  setInviteOpen(false);
                }}
                className="h-9 px-4 rounded bg-primary text-on-primary font-label text-label-md"
              >
                Send Invite
              </button>
            </div>
          </div>
        </div>
      )}

      {deactivateTarget && (
        <div className="fixed inset-0 z-50 bg-on-background/30 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">Deactivate &amp; Reassign Open Tasks (FR-ORG-08)</h2>
            <p className="font-body text-body-sm text-text-secondary">
              Historical logs, scores, and audit trails are preserved. Select a teammate to receive open tasks:
            </p>
            <select value={reassignTo} onChange={(e) => setReassignTo(e.target.value)} className="h-9 px-2.5 rounded border border-border-strong text-body-sm">
              {users
                .filter((u) => u.id !== deactivateTarget && u.status === 'ACTIVE')
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeactivateTarget(null)} className="h-9 px-3 rounded border border-border-strong">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  deactivateUser(deactivateTarget, reassignTo);
                  setBanner('User deactivated without deleting history; open tasks reassigned.');
                  setDeactivateTarget(null);
                }}
                className="h-9 px-4 rounded bg-danger text-on-danger font-label text-label-md"
              >
                Deactivate &amp; Reassign
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
