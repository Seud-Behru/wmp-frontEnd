import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CreateProjectPage from '@/app/projects/new/page';
import { useAuthSession } from '@/lib/auth/tokenStore';

const projectMocks = vi.hoisted(() => ({
  create: vi.fn(),
  listCategories: vi.fn(),
  listUsers: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: projectMocks.push }),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api/projects', () => ({
  projectsApi: {
    create: projectMocks.create,
    listCategories: projectMocks.listCategories,
  },
}));

vi.mock('@/lib/api/users', () => ({
  usersApi: { list: projectMocks.listUsers },
}));

describe('CreateProjectPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthSession.getState().setSession('admin-token', {
      id: 'u-admin',
      orgId: 'org-1',
      email: 'admin@example.com',
      fullName: 'Admin User',
      status: 'ACTIVE',
    });
    useAuthSession.getState().setPermissions({
      userId: 'u-admin',
      orgId: 'org-1',
      role: 'OWNER',
      roles: [{ roleName: 'OWNER', scopeType: 'ORG' }],
      permissions: [{ resource: '*', action: '*', scope: 'ORG' }],
    });
    projectMocks.create.mockResolvedValue({ id: 'project-1', key: 'OPS' });
    projectMocks.listCategories.mockResolvedValue({ items: [] });
    projectMocks.listUsers.mockResolvedValue({
      items: [
        {
          id: 'u-assignee',
          fullName: 'Sally Member',
          email: 'sally@example.com',
          jobTitle: 'Project Manager',
        },
      ],
    });
  });

  it('creates an assigned project without sending a completion rule', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <CreateProjectPage />
      </QueryClientProvider>
    );

    await user.type(screen.getByLabelText('Project Key'), 'OPS');
    await user.type(screen.getByLabelText('Project Name'), 'Operations');
    await user.click(await screen.findByRole('radio', { name: /Sally Member/i }));
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    await waitFor(() => expect(projectMocks.create).toHaveBeenCalledTimes(1));
    const createInput = projectMocks.create.mock.calls[0][0];
    expect(createInput).toMatchObject({ key: 'OPS', ownerId: 'u-assignee' });
    expect(createInput).not.toHaveProperty('completionRule');
  });
});
