'use client';

import { Shield } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';

const MATRIX = [
  { resource: 'Organization settings', OWNER: 'CRUD', MANAGER: 'R', TEAM_LEAD: 'R', MEMBER: 'R', GUEST: '—', VIEWER: 'R' },
  { resource: 'Users, teams, groups', OWNER: 'CRUD', MANAGER: 'CRU (scope)', TEAM_LEAD: 'RU (own team)', MEMBER: 'R', GUEST: '—', VIEWER: 'R' },
  { resource: 'Projects', OWNER: 'CRUD', MANAGER: 'CRUD (scope)', TEAM_LEAD: 'RU (scope)', MEMBER: 'R (member)', GUEST: 'R (shared)', VIEWER: 'R' },
  { resource: 'Tasks', OWNER: 'CRUD', MANAGER: 'CRUD (scope)', TEAM_LEAD: 'CRUD (scope)', MEMBER: 'CRU (assigned)', GUEST: 'RU (shared)', VIEWER: 'R' },
  { resource: 'Work logs & time', OWNER: 'R', MANAGER: 'R (scope)', TEAM_LEAD: 'R (scope)', MEMBER: 'own CRU', GUEST: 'own CRU', VIEWER: 'aggregated' },
  { resource: 'Evaluations & scores (BR-07)', OWNER: 'R', MANAGER: 'CRU (scope)', TEAM_LEAD: 'CRU (if granted)', MEMBER: 'Policy only', GUEST: '—', VIEWER: 'aggregated' },
  { resource: 'Workflows & automation', OWNER: 'CRUD', MANAGER: 'RU (own)', TEAM_LEAD: 'R', MEMBER: 'R', GUEST: '—', VIEWER: '—' },
  { resource: 'Audit log', OWNER: 'R', MANAGER: 'R (scope)', TEAM_LEAD: '—', MEMBER: '—', GUEST: '—', VIEWER: '—' },
];

export default function AdminRolesPermissionsPage() {
  const [selectedRole, setSelectedRole] = useState('MANAGER');

  return (
    <AppShell breadcrumb={['Administration', 'Roles & Permissions']}>
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">Roles &amp; Permissions</h1>
        <p className="font-body text-body-sm text-text-secondary mt-0.5">
          Least-privilege, deny-by-default RBAC matrix and confidential evaluation separation (SRS §3.3, FR-RBAC-01 to FR-RBAC-08).
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['OWNER', 'ADMIN', 'MANAGER', 'TEAM_LEAD', 'MEMBER', 'GUEST', 'VIEWER'].map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setSelectedRole(r)}
            className={`px-3 py-1.5 rounded font-label text-label-sm border ${
              selectedRole === r ? 'bg-primary-tint border-primary text-on-primary-tint' : 'bg-surface border-border text-text-secondary'
            }`}
          >
            <Shield className="w-3.5 h-3.5 inline mr-1" />
            {r}
          </button>
        ))}
      </div>

      <section className="bg-surface border border-border rounded-md overflow-x-auto">
        <table className="w-full min-w-[820px] text-left border-collapse">
          <thead className="bg-surface-subtle border-b border-border">
            <tr>
              <th className="px-4 py-2.5 font-label text-label-sm text-text-secondary uppercase">Resource</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Owner / Admin</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Manager</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Team Lead</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Member</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Guest</th>
              <th className="px-3 py-2.5 font-label text-label-sm text-text-secondary uppercase">Viewer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-body-sm">
            {MATRIX.map((row) => (
              <tr key={row.resource}>
                <td className="px-4 py-3 font-title text-title-sm text-on-surface">{row.resource}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">{row.OWNER}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">{row.MANAGER}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">{row.TEAM_LEAD}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">{row.MEMBER}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">{row.GUEST}</td>
                <td className="px-3 py-3 font-mono text-mono-sm">{row.VIEWER}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
