import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminRolesPermissionsPage from '@/app/admin/roles/page';
import ScoringModelsPage from '@/app/evaluation/models/page';
import MilestonesAndCategoriesPage from '@/app/milestones/page';
import ProjectOverviewPage from '@/app/projects/[id]/page';
import { useAuthSession } from '@/lib/auth/tokenStore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/projects/proj-1',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: 'proj-1' }),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/projects/ProjectTabsHeader', () => ({
  ProjectTabsHeader: ({ project }: { project: { name?: string } }) => <div>{project.name}</div>,
}));

const projectMocks = vi.hoisted(() => ({
  list: vi.fn(),
  getById: vi.fn(),
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  listMilestones: vi.fn(),
  createMilestone: vi.fn(),
  updateMilestone: vi.fn(),
  listMembers: vi.fn(),
  getKpis: vi.fn(),
}));

vi.mock('@/lib/api/projects', () => ({
  projectsApi: projectMocks,
}));

const roleMocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/lib/api/users', () => ({
  rolesApi: roleMocks,
}));

const evaluationMocks = vi.hoisted(() => ({
  getModels: vi.fn(),
  updateModel: vi.fn(),
}));

vi.mock('@/lib/api/evaluations', () => ({
  evaluationsApi: evaluationMocks,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Newly wired endpoint UIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useAuthSession.getState().setSession('admin-tok', {
      id: 'u-admin',
      orgId: 'org-1',
      email: 'admin@simbatech.et',
      fullName: 'Abebe Admin',
      status: 'ACTIVE',
    });
    useAuthSession.getState().setPermissions({
      userId: 'u-admin',
      orgId: 'org-1',
      role: 'OWNER',
      roles: [{ roleName: 'OWNER', scopeType: 'ORG' }],
      permissions: [{ resource: '*', action: '*', scope: 'ORG' }],
    });
  });

  it('edits a project milestone via PATCH /projects/{id}/milestones/{milestoneId}', async () => {
    const user = userEvent.setup();
    projectMocks.getById.mockResolvedValue({ id: 'proj-1', name: 'Core ERP', percentComplete: 40 });
    projectMocks.listCategories.mockResolvedValue({ items: [] });
    projectMocks.listMilestones.mockResolvedValue({
      items: [
        {
          id: 'ms-1',
          projectId: 'proj-1',
          name: 'Phase 1 Launch',
          description: 'Initial rollout',
          dueDate: '2026-12-20',
          status: 'PLANNED',
          completedTaskCount: 1,
          taskCount: 3,
          percentComplete: 33,
        },
      ],
    });
    projectMocks.listMembers.mockResolvedValue({ items: [] });
    projectMocks.getKpis.mockResolvedValue({});
    projectMocks.updateMilestone.mockResolvedValue({
      id: 'ms-1',
      projectId: 'proj-1',
      name: 'Phase 1 Go-Live',
      description: 'Updated description',
      dueDate: '2026-12-24',
      status: 'IN_PROGRESS',
    });

    renderWithQuery(<ProjectOverviewPage />);

    const editBtn = await screen.findByRole('button', { name: /edit milestone phase 1 launch/i });
    await user.click(editBtn);

    const nameInput = screen.getByLabelText(/name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Phase 1 Go-Live');
    await user.selectOptions(screen.getByLabelText(/status/i), 'IN_PROGRESS');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() =>
      expect(projectMocks.updateMilestone).toHaveBeenCalledWith('proj-1', 'ms-1', {
        name: 'Phase 1 Go-Live',
        description: 'Initial rollout',
        dueDate: '2026-12-20',
        status: 'IN_PROGRESS',
      })
    );
  });

  it('updates milestone status on global milestones page', async () => {
    const user = userEvent.setup();
    projectMocks.list.mockResolvedValue({ items: [{ id: 'proj-1', name: 'Core ERP', key: 'ERP' }] });
    projectMocks.listCategories.mockResolvedValue({ items: [] });
    projectMocks.listMilestones.mockResolvedValue({
      items: [
        {
          id: 'ms-1',
          projectId: 'proj-1',
          name: 'Phase 1 Launch',
          dueDate: '2026-12-20',
          status: 'PLANNED',
        },
      ],
    });
    projectMocks.updateMilestone.mockResolvedValue({
      id: 'ms-1',
      projectId: 'proj-1',
      name: 'Phase 1 Launch',
      status: 'COMPLETED',
    });

    renderWithQuery(<MilestonesAndCategoriesPage />);

    const statusSelect = await screen.findByLabelText(/status for milestone phase 1 launch/i);
    await user.selectOptions(statusSelect, 'COMPLETED');

    await waitFor(() =>
      expect(projectMocks.updateMilestone).toHaveBeenCalledWith('proj-1', 'ms-1', {
        status: 'COMPLETED',
      })
    );
  });

  it('updates a role and its permissions via PATCH /roles/{id}', async () => {
    const user = userEvent.setup();
    roleMocks.list.mockResolvedValue({
      items: [
        {
          id: 'role-custom-1',
          name: 'QA Reviewer',
          description: 'Reviews QA tasks',
          isSystem: false,
          permissions: [{ resource: 'tasks', action: 'read', scope: 'PROJECT' }],
        },
      ],
    });
    roleMocks.update.mockResolvedValue({
      id: 'role-custom-1',
      name: 'Senior QA Reviewer',
      description: 'Reviews QA tasks and milestones',
      isSystem: false,
      permissions: [{ resource: 'tasks', action: 'update', scope: 'TEAM' }],
    });

    renderWithQuery(<AdminRolesPermissionsPage />);

    const editRoleBtn = await screen.findByRole('button', { name: /edit role/i });
    await user.click(editRoleBtn);

    const roleNameInput = screen.getByLabelText(/role name/i);
    await user.clear(roleNameInput);
    await user.type(roleNameInput, 'Senior QA Reviewer');

    const actionInput = screen.getByLabelText(/edit permission 1 action/i);
    await user.clear(actionInput);
    await user.type(actionInput, 'update');
    await user.selectOptions(screen.getByLabelText(/edit permission 1 scope/i), 'TEAM');

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() =>
      expect(roleMocks.update).toHaveBeenCalledWith('role-custom-1', {
        name: 'Senior QA Reviewer',
        description: 'Reviews QA tasks',
        permissions: [{ resource: 'tasks', action: 'update', scope: 'TEAM' }],
      })
    );
  });

  it('saves scoring model changes via PATCH /evaluations/models/{id}', async () => {
    const user = userEvent.setup();
    evaluationMocks.getModels.mockResolvedValue({
      items: [
        {
          id: 'sm-daily',
          name: 'Daily Delivery (0-20)',
          description: 'Task scoring scale',
          min: 0,
          max: 20,
          capPerDay: 20,
          maxPerPeriod: 100,
          capPolicy: 'CAP',
        },
      ],
    });
    evaluationMocks.updateModel.mockResolvedValue({
      id: 'sm-daily',
      name: 'Daily Delivery (0-20)',
      description: 'Task scoring scale',
      min: 0,
      max: 20,
      capPerDay: 25,
      maxPerPeriod: 120,
      capPolicy: 'REJECT',
    });

    renderWithQuery(<ScoringModelsPage />);

    const capInput = await screen.findByLabelText(/daily cap/i);
    await user.clear(capInput);
    await user.type(capInput, '25');
    await user.selectOptions(screen.getByLabelText(/cap policy/i), 'REJECT');
    await user.click(screen.getByRole('button', { name: /save model/i }));

    await waitFor(() =>
      expect(evaluationMocks.updateModel).toHaveBeenCalledWith('sm-daily', {
        capPerDay: 25,
        maxPerPeriod: 100,
        capPolicy: 'REJECT',
      })
    );
  });
});
