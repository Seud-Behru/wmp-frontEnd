'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ProjectTabsHeader } from '@/components/projects/ProjectTabsHeader';
import { AvatarCircle } from '@/components/ui/Badges';
import { useWmpStore } from '@/lib/store/wmpStore';
import type { ProjectCompletionRule, ProjectVisibility, RoleCode } from '@/lib/types/wmp';

export default function ProjectMembersSettingsPage() {
  const params = useParams<{ id: string }>();
  const projects = useWmpStore((s) => s.projects);
  const users = useWmpStore((s) => s.users);
  const updateProject = useWmpStore((s) => s.updateProject);
  const project = projects.find((p) => p.id === params.id);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<RoleCode>('MEMBER');

  if (!project) {
    return (
      <AppShell breadcrumb={['Projects', 'Settings']}>
        <p className="text-body-md text-text-secondary">Project not found.</p>
      </AppShell>
    );
  }

  const nonMembers = users.filter((u) => !project.members.some((m) => m.userId === u.id));

  return (
    <AppShell breadcrumb={['Projects', project.name, 'Settings']}>
      <ProjectTabsHeader project={project} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-7 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface">Project Members &amp; Per-Project Roles (FR-RBAC-03)</h2>
          <div className="divide-y divide-border">
            {project.members.map((m) => {
              const u = users.find((x) => x.id === m.userId);
              return (
                <div key={m.userId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarCircle initials={u?.initials ?? 'U'} />
                    <div className="min-w-0">
                      <div className="font-title text-title-sm text-on-surface truncate">{u?.fullName}</div>
                      <div className="font-body text-body-sm text-text-secondary truncate">{u?.email}</div>
                    </div>
                  </div>
                  <select
                    value={m.projectRole}
                    onChange={(e) =>
                      updateProject(project.id, {
                        members: project.members.map((x) =>
                          x.userId === m.userId ? { ...x, projectRole: e.target.value as RoleCode } : x
                        ),
                      })
                    }
                    className="h-8 px-2 rounded border border-border-strong bg-surface text-label-sm"
                  >
                    <option value="OWNER">Owner</option>
                    <option value="MANAGER">Manager</option>
                    <option value="TEAM_LEAD">Team Lead</option>
                    <option value="MEMBER">Member</option>
                    <option value="GUEST">Guest</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                </div>
              );
            })}
          </div>

          {nonMembers.length > 0 && (
            <div className="pt-3 border-t border-border flex flex-wrap items-center gap-2">
              <select
                value={newMemberId}
                onChange={(e) => setNewMemberId(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="">Add member to project...</option>
                {nonMembers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.role})
                  </option>
                ))}
              </select>
              <select
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value as RoleCode)}
                className="h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
              >
                <option value="MEMBER">Member</option>
                <option value="TEAM_LEAD">Team Lead</option>
                <option value="GUEST">Guest</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!newMemberId) return;
                  updateProject(project.id, {
                    members: [...project.members, { userId: newMemberId, projectRole: newMemberRole }],
                  });
                  setNewMemberId('');
                }}
                className="h-9 px-3.5 rounded bg-primary text-on-primary font-label text-label-md"
              >
                Add
              </button>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-4">
          <h2 className="font-title text-title-md text-on-surface">Access, Completion &amp; Governance</h2>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Visibility Level (FR-RBAC-05)</label>
            <select
              value={project.visibility}
              onChange={(e) => updateProject(project.id, { visibility: e.target.value as ProjectVisibility })}
              className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="PRIVATE">Private (members only)</option>
              <option value="TEAM">Team</option>
              <option value="DEPARTMENT">Department</option>
              <option value="COMPANY">Company</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface mb-1">Task Overall Status Rule (FR-TSK-06)</label>
            <select
              value={project.completionRule}
              onChange={(e) => updateProject(project.id, { completionRule: e.target.value as ProjectCompletionRule })}
              className="w-full h-9 px-2.5 rounded border border-border-strong bg-surface text-body-sm"
            >
              <option value="ALL_ASSIGNEES_DONE">Done when all assignees are done</option>
              <option value="ANY_ASSIGNEE_DONE">Done when any assignee is done</option>
              <option value="MANUAL">Manual</option>
            </select>
          </div>
          <label className="flex items-center gap-2 font-label text-label-md text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(project.noExternalAi)}
              onChange={(e) => updateProject(project.id, { noExternalAi: e.target.checked })}
              className="w-4 h-4 rounded-sm border-border-strong text-primary"
            />
            <span>No external AI (FR-AI-19)</span>
          </label>
          <div className="pt-3 border-t border-border">
            <button
              type="button"
              onClick={() => updateProject(project.id, { status: project.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED' })}
              className="h-9 px-3.5 rounded border border-danger text-danger hover:bg-danger-tint font-label text-label-md"
            >
              {project.status === 'ARCHIVED' ? 'Restore Project' : 'Archive Project (FR-PRJ-10)'}
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
