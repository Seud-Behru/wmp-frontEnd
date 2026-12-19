import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EvaluationScoringGridPage from '@/app/evaluation/page';
import EvaluationReportsPage from '@/app/evaluation/reports/page';
import { useAuthSession } from '@/lib/auth/tokenStore';

const apiMocks = vi.hoisted(() => ({
  listProjects: vi.fn(),
  listProjectMembers: vi.fn(),
  listTasks: vi.fn(),
  listTeams: vi.fn(),
  listTeamMembers: vi.fn(),
  listWorkLogs: vi.fn(),
  getScores: vi.fn(),
  upsertScore: vi.fn(),
  getPeriodStatus: vi.fn(),
  getModels: vi.fn(),
  getReports: vi.fn(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CartesianGrid: () => null,
  Bar: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api/projects', () => ({
  projectsApi: { list: apiMocks.listProjects, listMembers: apiMocks.listProjectMembers },
}));
vi.mock('@/lib/api/tasks', () => ({
  tasksApi: { list: apiMocks.listTasks },
}));
vi.mock('@/lib/api/org', () => ({
  orgApi: { listTeams: apiMocks.listTeams, listUnitMembers: apiMocks.listTeamMembers },
}));
vi.mock('@/lib/api/worklogs', () => ({
  worklogsApi: { list: apiMocks.listWorkLogs },
}));
vi.mock('@/lib/api/evaluations', () => ({
  evaluationsApi: {
    getScores: apiMocks.getScores,
    upsertScore: apiMocks.upsertScore,
    getPeriodStatus: apiMocks.getPeriodStatus,
    getModels: apiMocks.getModels,
    getReports: apiMocks.getReports,
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Evaluation backend data', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthSession.getState().setSession('manager-token', {
      id: 'manager-1',
      orgId: 'org-1',
      email: 'manager@example.com',
      fullName: 'Manager',
      status: 'ACTIVE',
    });
    useAuthSession.getState().setPermissions({
      userId: 'manager-1',
      orgId: 'org-1',
      role: 'OWNER',
      roles: [{ roleName: 'OWNER', scopeType: 'ORG' }],
      permissions: [{ resource: '*', action: '*', scope: 'ORG' }],
    });

    apiMocks.listProjects.mockResolvedValue({
      items: [{ id: 'render-project-42', name: 'Render Project', departmentId: 'dept-1' }],
    });
    apiMocks.listProjectMembers.mockResolvedValue({
      items: [
        { userId: 'member-1', fullName: 'Aster Member' },
        { userId: 'member-2', fullName: 'Bini Member' },
      ],
    });
    apiMocks.listTasks.mockResolvedValue({
      items: [
        {
          id: 'task-1',
          key: 'RND-1',
          title: 'Backend task',
          projectId: 'render-project-42',
          status: 'IN_PROGRESS',
          assignees: [
            { userId: 'member-1', fullName: 'Aster Member', status: 'ACTIVE' },
            { userId: 'member-2', fullName: 'Bini Member', status: 'ACTIVE' },
          ],
        },
      ],
    });
    apiMocks.listTeams.mockResolvedValue({ items: [{ id: 'team-1', name: 'Backend Team', departmentId: 'dept-1' }] });
    apiMocks.listTeamMembers.mockResolvedValue({ items: [{ userId: 'member-1', fullName: 'Aster Member' }] });
    apiMocks.listWorkLogs.mockResolvedValue({ items: [] });
    apiMocks.getScores.mockResolvedValue({ items: [] });
    apiMocks.upsertScore.mockResolvedValue({ id: 'score-1' });
    apiMocks.getPeriodStatus.mockResolvedValue({ status: 'OPEN', updatedAt: '2026-01-01T00:00:00Z' });
    apiMocks.getModels.mockResolvedValue({
      items: [{
        id: 'render-model',
        name: 'Render Model',
        description: '',
        min: 0,
        max: 10,
        capPerDay: 20,
        maxPerPeriod: 100,
        capPolicy: 'CAP',
      }],
    });
  });

  it('loads project members from the backend and scopes evaluation to a team or individual', async () => {
    const user = userEvent.setup();
    renderWithQuery(<EvaluationScoringGridPage />);

    expect(await screen.findByRole('option', { name: 'Project: Render Project' })).toBeInTheDocument();
    expect(await screen.findByText('Bini Member')).toBeInTheDocument();
    expect(apiMocks.listProjects).toHaveBeenCalled();
    expect(apiMocks.listTasks).toHaveBeenCalledWith({
      projectId: 'render-project-42',
      page: 1,
      pageSize: 200,
    });

    await user.selectOptions(screen.getByLabelText('Evaluation scope'), 'TEAM');
    await waitFor(() => {
      expect(screen.getByText('Aster Member')).toBeInTheDocument();
      expect(screen.queryByText('Bini Member')).not.toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText('Evaluation scope'), 'INDIVIDUAL');
    await user.selectOptions(screen.getByLabelText('Evaluation individual'), 'member-2');
    const scoreInput = await screen.findByLabelText('Score for Bini Member on RND-1');
    await user.type(scoreInput, '7');
    await user.tab();

    await waitFor(() => {
      expect(apiMocks.upsertScore).toHaveBeenCalledWith(expect.objectContaining({
        taskId: 'task-1',
        userId: 'member-2',
        modelId: 'render-model',
        score: 7,
      }));
    });
  });

  it('renders skill analytics returned by the reports endpoint without seeded defaults', async () => {
    apiMocks.getReports.mockResolvedValue({
      cohortMembers: [{
        userId: 'report-user',
        fullName: 'Backend Participant',
        dayCappedScore: 8,
        dayRawScore: 11,
        strongestCategory: 'Backend Skills',
      }],
      skillAnalytics: [{ category: 'Backend Skills', avgPercent: 91 }],
      groupAverage: 82,
    });

    renderWithQuery(<EvaluationReportsPage />);

    expect(await screen.findByText('Backend Participant')).toBeInTheDocument();
    expect(screen.getByText('Backend Skills')).toBeInTheDocument();
    expect(screen.getByText('Week 1 Group Avg: 82.0')).toBeInTheDocument();
    expect(screen.queryByText('Odoo')).not.toBeInTheDocument();
  });
});
