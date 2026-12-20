import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPenaltyPoliciesPage from '@/app/admin/penalty-policies/page';
import ChangePasswordPage from '@/app/change-password/page';
import SignInPage from '@/app/login/page';
import { AuthBootstrap } from '@/components/auth/AuthBootstrap';
import { apiRequest } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentPathname = '/change-password';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  usePathname: () => currentPathname,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const penaltyMocks = vi.hoisted(() => ({
  listPolicies: vi.fn(),
  createPolicy: vi.fn(),
  updatePolicy: vi.fn(),
}));

vi.mock('@/lib/api/penalties', () => ({
  penaltiesApi: penaltyMocks,
}));

const orgMocks = vi.hoisted(() => ({
  listDepartments: vi.fn(),
  listTeams: vi.fn(),
  listUnitMembers: vi.fn(),
}));

vi.mock('@/lib/api/org', () => ({
  orgApi: orgMocks,
}));

const userMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock('@/lib/api/users', () => ({
  usersApi: userMocks,
}));

const projectMocks = vi.hoisted(() => ({
  list: vi.fn(),
  listMembers: vi.fn(),
}));

vi.mock('@/lib/api/projects', () => ({
  projectsApi: projectMocks,
}));

const taskMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock('@/lib/api/tasks', () => ({
  tasksApi: taskMocks,
}));

const worklogMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock('@/lib/api/worklogs', () => ({
  worklogsApi: worklogMocks,
}));

const authMocks = vi.hoisted(() => ({
  login: vi.fn(),
  changePassword: vi.fn(),
  getMe: vi.fn(),
  getMyPermissions: vi.fn(),
  bootstrapSession: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('@/lib/api/auth', () => ({
  authApi: authMocks,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Tasks 1 and 3 behavioral checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentPathname = '/change-password';
    useAuthSession.getState().setSession('tok-owner', {
      id: 'u-owner',
      orgId: 'org-1',
      email: 'owner@simbatech.et',
      fullName: 'Seeded Owner',
      status: 'ACTIVE',
      mustChangePassword: false,
    });
    useAuthSession.getState().setPermissions({
      userId: 'u-owner',
      orgId: 'org-1',
      role: 'OWNER',
      roles: [{ roleName: 'OWNER', scopeType: 'ORGANIZATION' }],
      permissions: [{ resource: '*', action: '*', scope: 'ORGANIZATION' }],
    });
    projectMocks.list.mockResolvedValue({ items: [], total: 0 });
    projectMocks.listMembers.mockResolvedValue({ items: [], total: 0 });
    taskMocks.list.mockResolvedValue({ items: [], total: 0 });
    worklogMocks.list.mockResolvedValue({ items: [], total: 0 });
  });

  describe('Task 1: Penalty Policy modal pickers and Individual scope', () => {
    it('supports Organization/Department/Team/Individual scopes, clears target on switch, lists users, and sends IDs', async () => {
      const user = userEvent.setup();
      penaltyMocks.listPolicies.mockResolvedValue({
        items: [
          {
            id: 'pp-1',
            name: 'Backend Late Fee',
            mode: 'FLAT',
            amount: 5,
            graceHours: 2,
            appliesToType: 'TEAM',
            appliesToId: 'team-backend',
            targetName: 'Backend',
            active: true,
            version: 1,
          },
        ],
        total: 1,
      });
      orgMocks.listDepartments.mockResolvedValue({
        items: [{ id: 'dept-eng', name: 'Engineering' }],
        total: 1,
      });
      orgMocks.listTeams.mockResolvedValue({
        items: [{ id: 'team-backend', name: 'Backend', departmentId: 'dept-eng' }],
        total: 1,
      });
      userMocks.list.mockResolvedValue({
        items: [
          {
            id: 'user-abebe',
            fullName: 'Abebe Kebede',
            email: 'abebe@simbatech.et',
            jobTitle: 'Backend Engineer',
            status: 'ACTIVE',
          },
        ],
        total: 1,
      });
      penaltyMocks.createPolicy.mockResolvedValue({
        id: 'pp-2',
        name: 'Individual Rule',
        appliesToType: 'USER',
        appliesToId: 'user-abebe',
        targetUserId: 'user-abebe',
        targetName: 'Abebe Kebede',
      });

      renderWithQuery(<AdminPenaltyPoliciesPage />);

      expect(await screen.findByText('TEAM · Backend')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /new policy/i }));

      const scopeSelect = screen.getByLabelText(/applies to/i) as HTMLSelectElement;
      expect(Array.from(scopeSelect.options).map((o) => o.text)).toEqual([
        'Organization',
        'Department',
        'Team',
        'Individual (Person)',
        'Project',
        'Task',
        'Activity',
      ]);
      expect(screen.queryByPlaceholderText('UUID')).not.toBeInTheDocument();

      // Switch to Team and pick Backend
      await user.selectOptions(scopeSelect, 'TEAM');
      const teamCombo = screen.getByRole('combobox', { name: /team/i });
      await user.click(teamCombo);
      expect(await screen.findByText('Engineering')).toBeInTheDocument();
      await user.click(screen.getByRole('option', { name: /backend/i }));
      expect((teamCombo as HTMLInputElement).value).toBe('Backend');

      // Switch to Individual -> previous Team selection must clear
      await user.selectOptions(scopeSelect, 'USER');
      const indCombo = screen.getByRole('combobox', { name: /individual/i }) as HTMLInputElement;
      expect(indCombo.value).toBe('');

      const saveBtn = screen.getByRole('button', { name: /save policy/i });
      expect(saveBtn).toBeDisabled();

      await user.type(screen.getByLabelText(/policy name/i), 'Individual Late Rule');
      await user.click(indCombo);
      await user.click(await screen.findByRole('option', { name: /abebe kebede/i }));
      expect(saveBtn).toBeEnabled();

      await user.click(saveBtn);
      await waitFor(() => {
        expect(penaltyMocks.createPolicy).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Individual Late Rule',
            appliesToType: 'USER',
            appliesToId: 'user-abebe',
            targetUserId: 'user-abebe',
          })
        );
      });
    });

    it('lets admin narrow an Individual policy to a project or task assigned to that person', async () => {
      const user = userEvent.setup();
      penaltyMocks.listPolicies.mockResolvedValue({ items: [], total: 0 });
      userMocks.list.mockResolvedValue({
        items: [
          {
            id: 'user-abebe',
            fullName: 'Abebe Kebede',
            email: 'abebe@simbatech.et',
            jobTitle: 'Backend Engineer',
            status: 'ACTIVE',
          },
        ],
        total: 1,
      });
      projectMocks.list.mockResolvedValue({
        items: [
          { id: 'proj-erp', key: 'ERP', name: 'ERP Migration', ownerId: 'u-owner' },
          { id: 'proj-other', key: 'OTH', name: 'Unassigned Project', ownerId: 'u-owner' },
        ],
        total: 2,
      });
      projectMocks.listMembers.mockImplementation(async (projectId: string) => ({
        items: projectId === 'proj-erp' ? [{ userId: 'user-abebe' }] : [],
        total: projectId === 'proj-erp' ? 1 : 0,
      }));
      taskMocks.list.mockResolvedValue({
        items: [
          {
            id: 'task-db',
            key: 'ERP-12',
            title: 'Database Migration',
            projectId: 'proj-erp',
            status: 'IN_PROGRESS',
            assignees: [{ userId: 'user-abebe', status: 'IN_PROGRESS' }],
          },
          {
            id: 'task-other',
            key: 'OTH-1',
            title: 'Someone Else Task',
            projectId: 'proj-other',
            status: 'TODO',
            assignees: [{ userId: 'u-owner', status: 'TODO' }],
          },
        ],
        total: 2,
      });
      penaltyMocks.createPolicy.mockResolvedValue({
        id: 'pp-3',
        name: 'Task Penalty',
        appliesToType: 'USER',
        appliesToId: 'user-abebe',
        targetUserId: 'user-abebe',
        projectId: 'proj-erp',
        taskId: 'task-db',
      });

      renderWithQuery(<AdminPenaltyPoliciesPage />);
      await user.click(await screen.findByRole('button', { name: /create policy/i }));

      await user.type(screen.getByLabelText(/policy name/i), 'ERP Task Penalty');
      await user.selectOptions(screen.getByLabelText(/applies to/i), 'USER');

      const indCombo = screen.getByRole('combobox', { name: /individual/i });
      await user.click(indCombo);
      await user.click(await screen.findByRole('option', { name: /abebe kebede/i }));

      const personScopeSelect = await screen.findByLabelText(/target scope for/i);
      await user.selectOptions(personScopeSelect, 'PROJECT');

      const projCombo = screen.getByRole('combobox', { name: /assigned project/i });
      await user.click(projCombo);
      expect(await screen.findByRole('option', { name: /erp migration/i })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /unassigned project/i })).not.toBeInTheDocument();

      await user.selectOptions(personScopeSelect, 'TASK');
      const taskCombo = screen.getByRole('combobox', { name: /assigned task/i });
      await user.click(taskCombo);
      expect(await screen.findByRole('option', { name: /database migration/i })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /someone else task/i })).not.toBeInTheDocument();

      await user.click(screen.getByRole('option', { name: /database migration/i }));
      await user.click(screen.getByRole('button', { name: /save policy/i }));

      await waitFor(() => {
        expect(penaltyMocks.createPolicy).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'ERP Task Penalty',
            appliesToType: 'USER',
            appliesToId: 'user-abebe',
            targetUserId: 'user-abebe',
            projectId: 'proj-erp',
            taskId: 'task-db',
          })
        );
      });
    });

    it('restricts DEPARTMENT_HEAD pickers to their own department', async () => {
      const user = userEvent.setup();
      useAuthSession.getState().setSession('tok-dh', {
        id: 'u-dh',
        orgId: 'org-1',
        email: 'dh@simbatech.et',
        fullName: 'Dept Head',
        status: 'ACTIVE',
      });
      useAuthSession.getState().setPermissions({
        userId: 'u-dh',
        orgId: 'org-1',
        role: 'DEPARTMENT_HEAD',
        roles: [{ roleName: 'DEPARTMENT_HEAD', scopeType: 'DEPARTMENT', scopeId: 'dept-1' }],
        permissions: [{ resource: 'penalty_policies', action: 'create', scope: 'DEPARTMENT' }],
      });

      penaltyMocks.listPolicies.mockResolvedValue({ items: [], total: 0 });
      orgMocks.listDepartments.mockResolvedValue({
        items: [
          { id: 'dept-1', name: 'My Engineering' },
          { id: 'dept-2', name: 'Other Finance' },
        ],
        total: 2,
      });

      renderWithQuery(<AdminPenaltyPoliciesPage />);
      await user.click(await screen.findByRole('button', { name: /create policy/i }));

      const deptCombo = screen.getByRole('combobox', { name: /department/i });
      await user.click(deptCombo);

      expect(await screen.findByRole('option', { name: /my engineering/i })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /other finance/i })).not.toBeInTheDocument();
    });
  });

  describe('Task 3: Forced password change and guard', () => {
    it('redirects login directly to /change-password when mustChangePassword is true', async () => {
      const user = userEvent.setup();
      authMocks.login.mockResolvedValueOnce({
        accessToken: 'tok-init',
        user: {
          id: 'u-owner',
          orgId: 'org-1',
          email: 'admin@simbatech.et',
          fullName: 'Seeded Admin',
          status: 'ACTIVE',
          mustChangePassword: true,
        },
      });

      renderWithQuery(<SignInPage />);
      await user.type(screen.getByLabelText(/work email/i), 'admin@simbatech.et');
      await user.type(screen.getByLabelText(/^password/i), 'InitialPass123!');
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/change-password');
      });
      expect(authMocks.getMyPermissions).not.toHaveBeenCalled();
    });

    it('blocks non-password-change routes in AuthBootstrap when mustChangePassword is true', async () => {
      currentPathname = '/projects';
      useAuthSession.getState().setSession('tok-init', {
        id: 'u-owner',
        orgId: 'org-1',
        email: 'admin@simbatech.et',
        fullName: 'Seeded Admin',
        status: 'ACTIVE',
        mustChangePassword: true,
      });

      render(
        <AuthBootstrap>
          <div>Protected Dashboard Content</div>
        </AuthBootstrap>
      );

      expect(screen.queryByText('Protected Dashboard Content')).not.toBeInTheDocument();
      expect(screen.getByText(/password change required/i)).toBeInTheDocument();
      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/change-password');
      });
    });

    it('flips mustChangePassword on PASSWORD_CHANGE_REQUIRED 403 response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              code: 'PASSWORD_CHANGE_REQUIRED',
              status: 403,
              title: 'Password change is required',
            }),
            { status: 403, headers: { 'Content-Type': 'application/json' } }
          )
        )
      );

      await expect(apiRequest('/projects')).rejects.toMatchObject({
        code: 'PASSWORD_CHANGE_REQUIRED',
        status: 403,
      });
      expect(useAuthSession.getState().mustChangePassword).toBe(true);
    });

    it('renders persistent banner on /change-password, blocks mismatch submit, and redirects to / on success', async () => {
      const user = userEvent.setup();
      useAuthSession.getState().setSession('tok-init', {
        id: 'u-owner',
        orgId: 'org-1',
        email: 'admin@simbatech.et',
        fullName: 'Seeded Admin',
        status: 'ACTIVE',
        mustChangePassword: true,
      });
      authMocks.changePassword.mockResolvedValueOnce({ message: 'Password changed' });
      authMocks.getMe.mockResolvedValueOnce({
        id: 'u-owner',
        orgId: 'org-1',
        email: 'admin@simbatech.et',
        fullName: 'Seeded Admin',
        status: 'ACTIVE',
        mustChangePassword: false,
      });
      authMocks.getMyPermissions.mockResolvedValueOnce({
        userId: 'u-owner',
        orgId: 'org-1',
        role: 'OWNER',
        roles: [{ roleName: 'OWNER', scopeType: 'ORGANIZATION' }],
        permissions: [{ resource: '*', action: '*' }],
      });

      renderWithQuery(<ChangePasswordPage />);

      expect(screen.getByText(/initial password must be changed/i)).toBeInTheDocument();
      const submitBtn = screen.getByRole('button', { name: /update password/i });
      expect(submitBtn).toBeDisabled();

      await user.type(screen.getByLabelText(/^current password/i), 'Initial123!');
      await user.type(screen.getByLabelText(/^new password/i), 'NewStrongPass123!');
      await user.type(screen.getByLabelText(/^confirm password/i), 'Mismatch999!');

      expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
      expect(submitBtn).toBeDisabled();

      await user.clear(screen.getByLabelText(/^confirm password/i));
      await user.type(screen.getByLabelText(/^confirm password/i), 'NewStrongPass123!');
      expect(screen.getByText('Passwords match')).toBeInTheDocument();
      expect(submitBtn).toBeEnabled();

      await user.click(submitBtn);

      await waitFor(() => {
        expect(authMocks.changePassword).toHaveBeenCalledWith({
          currentPassword: 'Initial123!',
          newPassword: 'NewStrongPass123!',
          confirmPassword: 'NewStrongPass123!',
        });
        expect(replaceMock).toHaveBeenCalledWith('/');
      });
    });
  });
});
