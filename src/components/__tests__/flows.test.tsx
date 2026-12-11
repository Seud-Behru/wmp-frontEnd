import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EvaluatorPenaltiesPage from '@/app/penalties/page';
import SignInPage from '@/app/login/page';
import VerifyOtpPage from '@/app/verify-otp/page';
import { AdvancedAssigneePicker, type AssigneePickerValue } from '@/components/tasks/AdvancedAssigneePicker';
import { ApiClientError } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  usePathname: () => '/penalties',
  useSearchParams: () => new URLSearchParams('email=intern@simbatech.et'),
  useParams: () => ({}),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const authMocks = vi.hoisted(() => ({
  login: vi.fn(),
  getMyPermissions: vi.fn(),
  verifyOtp: vi.fn(),
  resendOtp: vi.fn(),
}));

vi.mock('@/lib/api/auth', () => ({
  authApi: authMocks,
}));

const userMocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  listRoles: vi.fn(),
}));

vi.mock('@/lib/api/users', () => ({
  usersApi: { list: userMocks.listUsers },
  rolesApi: { list: userMocks.listRoles },
}));

const orgMocks = vi.hoisted(() => ({
  listTeams: vi.fn(),
  listGroups: vi.fn(),
  listPrograms: vi.fn(),
}));

vi.mock('@/lib/api/org', () => ({
  orgApi: orgMocks,
}));

const projectMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock('@/lib/api/projects', () => ({
  projectsApi: projectMocks,
}));

const penaltyMocks = vi.hoisted(() => ({
  list: vi.fn(),
  apply: vi.fn(),
  waive: vi.fn(),
}));

vi.mock('@/lib/api/penalties', () => ({
  penaltiesApi: penaltyMocks,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Core UI component flows', () => {
  beforeEach(() => {
    pushMock.mockReset();
    replaceMock.mockReset();
    vi.clearAllMocks();

    useAuthSession.getState().setSession('test-token', {
      id: 'u-eval',
      orgId: 'org-1',
      email: 'lead@simbatech.et',
      fullName: 'Lead User',
      status: 'ACTIVE',
    });
    useAuthSession.getState().setPermissions({
      userId: 'u-eval',
      orgId: 'org-1',
      roles: [{ roleName: 'MANAGER' }],
      permissions: [{ resource: '*', action: '*' }],
    });
  });

  it('Login shows a uniform error message on 401 and redirects to / on success', async () => {
    const user = userEvent.setup();
    authMocks.login.mockRejectedValueOnce(
      new ApiClientError({ code: 'INVALID_CREDENTIALS', status: 401, title: 'Wrong password' })
    );

    renderWithQuery(<SignInPage />);

    await user.type(screen.getByLabelText(/work email/i), 'intern@simbatech.et');
    await user.type(screen.getByLabelText(/password/i), 'badpass123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(
      await screen.findByText(/invalid email or password, or account is not active yet/i)
    ).toBeInTheDocument();

    authMocks.login.mockResolvedValueOnce({ accessToken: 'tok-2', user: { id: 'u-1' } });
    authMocks.getMyPermissions.mockResolvedValueOnce({ roles: [], permissions: [] });

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/'));
  });

  it('Verify OTP validates 6-digit code and enforces 60s cooldown on Resend', async () => {
    const user = userEvent.setup();
    authMocks.resendOtp.mockResolvedValueOnce({ message: 'Fresh code sent' });
    authMocks.verifyOtp.mockResolvedValueOnce({ message: 'Verified!' });

    renderWithQuery(<VerifyOtpPage />);

    const resendBtn = screen.getByRole('button', { name: /resend otp code/i });
    await user.click(resendBtn);

    expect(authMocks.resendOtp).toHaveBeenCalledWith({ email: 'intern@simbatech.et' });
    expect(await screen.findByText(/resend code in \d+s/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resend code in/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/6-digit otp code/i), '654321');
    await user.click(screen.getByRole('button', { name: /^verify otp$/i }));

    await waitFor(() =>
      expect(authMocks.verifyOtp).toHaveBeenCalledWith({
        email: 'intern@simbatech.et',
        code: '654321',
      })
    );
  });

  it('AdvancedAssigneePicker supports search, chips, counter, and select all in this group', async () => {
    const user = userEvent.setup();
    userMocks.listUsers.mockResolvedValue({
      items: [
        { id: 'u-1', fullName: 'Hana Mekonnen', email: 'hana@simbatech.et', jobTitle: 'Engineer' },
        { id: 'u-2', fullName: 'Dawit Kebede', email: 'dawit@simbatech.et', jobTitle: 'QA Analyst' },
      ],
    });
    orgMocks.listTeams.mockResolvedValue({ items: [{ id: 't-1', name: 'Platform Team', memberCount: 2 }] });
    orgMocks.listGroups.mockResolvedValue({ items: [] });
    orgMocks.listPrograms.mockResolvedValue({ items: [] });
    projectMocks.list.mockResolvedValue({ items: [] });
    userMocks.listRoles.mockResolvedValue({ items: [] });

    function Harness() {
      const [val, setVal] = useState<AssigneePickerValue>({
        mode: 'SELECTED',
        userIds: [],
        includeLateJoiners: false,
      });
      return <AdvancedAssigneePicker value={val} onChange={setVal} />;
    }

    renderWithQuery(<Harness />);

    expect(await screen.findByText('Hana Mekonnen')).toBeInTheDocument();
    expect(screen.getByText('Assigned to 0 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /select all in this group \(2\)/i }));
    expect(screen.getByText('Assigned to 2 of 2')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/search people/i), 'Dawit');
    expect(screen.queryByText(/hana@simbatech\.et/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove Hana Mekonnen' }));
    expect(screen.getByText('Assigned to 1 of 2')).toBeInTheDocument();
  });

  it('Evaluator Penalty Waive requires a written reason before enabling Confirm Waive', async () => {
    const user = userEvent.setup();
    projectMocks.list.mockResolvedValue({ items: [] });
    userMocks.listUsers.mockResolvedValue({ items: [] });
    penaltyMocks.list.mockResolvedValue({
      items: [
        {
          id: 'pen-1',
          userName: 'Dawit Kebede',
          taskId: 'task-1',
          taskKey: 'ERP-12',
          taskTitle: 'Prepare UAT report',
          daysLate: 2,
          amount: 10,
          status: 'PROPOSED',
        },
      ],
      total: 1,
    });
    penaltyMocks.waive.mockResolvedValueOnce({
      id: 'pen-1',
      userName: 'Dawit Kebede',
      taskId: 'task-1',
      taskKey: 'ERP-12',
      taskTitle: 'Prepare UAT report',
      daysLate: 2,
      amount: 10,
      status: 'WAIVED',
      waiveReason: 'Blocked waiting on vendor sandbox credentials',
    });

    renderWithQuery(<EvaluatorPenaltiesPage />);

    expect(await screen.findByText('ERP-12')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /waive/i }));

    const confirmBtn = screen.getByRole('button', { name: /confirm waive/i });
    expect(confirmBtn).toBeDisabled();

    await user.type(
      screen.getByLabelText(/written reason/i),
      'Blocked waiting on vendor sandbox credentials'
    );
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);
    await waitFor(() =>
      expect(penaltyMocks.waive).toHaveBeenCalledWith('pen-1', {
        reason: 'Blocked waiting on vendor sandbox credentials',
      })
    );
    expect(await screen.findByText('Waived')).toBeInTheDocument();
  });
});
