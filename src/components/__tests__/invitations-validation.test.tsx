import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AcceptInvitePage from '@/app/accept-invite/page';
import AdminInvitationsPage from '@/app/admin/invitations/page';
import { validateInviteExpiry } from '@/lib/api/invitations';
import { useAuthSession } from '@/lib/auth/tokenStore';

const pushMock = vi.fn();
const replaceMock = vi.fn();
let currentSearch = new URLSearchParams('token=valid-invite-tok');

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  usePathname: () => '/accept-invite',
  useSearchParams: () => currentSearch,
  useParams: () => ({}),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const authMocks = vi.hoisted(() => ({
  acceptInvite: vi.fn(),
  getMyPermissions: vi.fn(),
}));

vi.mock('@/lib/api/auth', () => ({
  authApi: authMocks,
}));

const invitationMocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  resend: vi.fn(),
  revoke: vi.fn(),
  validate: vi.fn(),
}));

vi.mock('@/lib/api/invitations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api/invitations')>();
  return {
    ...actual,
    invitationsApi: invitationMocks,
  };
});

const orgMocks = vi.hoisted(() => ({
  listDepartments: vi.fn(),
  listTeams: vi.fn(),
}));

vi.mock('@/lib/api/org', () => ({
  orgApi: orgMocks,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Invitations validation and password match suites', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentSearch = new URLSearchParams('token=valid-invite-tok');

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
      roles: [{ roleName: 'ORG_ADMIN', scopeType: 'ORGANIZATION' }],
      permissions: [
        { resource: '*', action: '*' },
        { resource: 'invitations', action: 'create', scope: 'ORGANIZATION' },
        { resource: 'invitations', action: 'read', scope: 'ORGANIZATION' },
      ],
    });
  });

  describe('validateInviteExpiry pure function', () => {
    it('rejects empty or whitespace date and time values', () => {
      const res = validateInviteExpiry('', '10:00');
      expect(res.valid).toBe(false);
      expect(res.error).toBe('Expiration date and time are required.');

      const resTime = validateInviteExpiry('2026-12-25', '');
      expect(resTime.valid).toBe(false);
      expect(resTime.error).toBe('Expiration date and time are required.');
    });

    it('rejects dates in the past with specific error message', () => {
      const pastAddisDate = '2020-01-01';
      const pastTime = '09:00';
      const fixedNow = new Date('2026-06-15T12:00:00Z');

      const res = validateInviteExpiry(pastAddisDate, pastTime, fixedNow);
      expect(res.valid).toBe(false);
      expect(res.error).toBe('Expiration time cannot be in the past.');
      expect(res.utcIso).toBeNull();
    });

    it('accepts future dates in Addis and converts to valid UTC ISO timestamp', () => {
      const futureAddisDate = '2026-12-31';
      const futureTime = '18:00';
      const fixedNow = new Date('2026-06-15T12:00:00Z');

      const res = validateInviteExpiry(futureAddisDate, futureTime, fixedNow);
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
      // Addis is UTC+3, so 18:00 Addis = 15:00 UTC
      expect(res.utcIso).toBe('2026-12-31T15:00:00.000Z');
    });
  });

  describe('Admin Invitations Page: Expiry past date enforcement', () => {
    it('disables submit and shows error message when expiration date is in the past', async () => {
      orgMocks.listDepartments.mockResolvedValue({
        items: [{ id: 'dept-1', name: 'Software Engineering' }],
        total: 1,
      });
      orgMocks.listTeams.mockResolvedValue({ items: [], total: 0 });
      invitationMocks.list.mockResolvedValue({ items: [], total: 0 });

      renderWithQuery(<AdminInvitationsPage />);

      // Wait for single department to load and auto-select into combobox
      expect(await screen.findByDisplayValue('Software Engineering')).toBeInTheDocument();

      const dateInput = screen.getByLabelText(/expires at date \(eat\)/i);
      const submitBtn = screen.getByRole('button', { name: /send invite/i });

      // Change date to past date
      fireEvent.change(dateInput, { target: { value: '2020-01-01' } });

      // The validation error should appear
      expect(await screen.findByText('Expiration time cannot be in the past.')).toBeInTheDocument();
      // The submit button must be disabled
      expect(submitBtn).toBeDisabled();
    });

    it('defaults role to EMPLOYEE, configures role scope fields, and prevents department heads from creating employees', async () => {
      const user = userEvent.setup();
      orgMocks.listDepartments.mockResolvedValue({
        items: [{ id: 'dept-1', name: 'Engineering' }],
        total: 1,
      });
      orgMocks.listTeams.mockResolvedValue({
        items: [{ id: 'team-1', name: 'Backend', departmentId: 'dept-1' }],
        total: 1,
      });
      invitationMocks.list.mockResolvedValue({
        items: [{ id: 'inv-1', email: 'a@simbatech.et', role: 'INTERN', status: 'PENDING' }],
        total: 1,
      });

      const { unmount } = renderWithQuery(<AdminInvitationsPage />);
      const roleSelect = screen.getByLabelText(/^role/i) as HTMLSelectElement;
      expect(roleSelect.value).toBe('EMPLOYEE');
      expect(screen.getByRole('option', { name: /intern — work logs need leader approval/i })).toBeInTheDocument();
      expect(screen.getByLabelText(/^department/i)).toBeInTheDocument();

      // Switch to ADMIN -> department and team pickers disappear
      await user.selectOptions(roleSelect, 'ADMIN');
      expect(screen.queryByLabelText(/^department/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/^team/i)).not.toBeInTheDocument();

      // Switch to TEAM_LEADER -> department and required team pickers appear
      await user.selectOptions(roleSelect, 'TEAM_LEADER');
      expect(screen.getByLabelText(/^department/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/^team \*/i)).toBeInTheDocument();
      unmount();

      // Department heads can read invitations but cannot create employees.
      useAuthSession.getState().setPermissions({
        userId: 'u-dh',
        orgId: 'org-1',
        role: 'DEPARTMENT_HEAD',
        roles: [{ roleName: 'DEPARTMENT_HEAD', scopeType: 'DEPARTMENT', scopeId: 'dept-1' }],
        permissions: [
          { resource: 'invitations', action: 'create', scope: 'DEPARTMENT' },
          { resource: 'invitations', action: 'read', scope: 'DEPARTMENT' },
        ],
      });

      renderWithQuery(<AdminInvitationsPage />);
      expect(await screen.findByText('a@simbatech.et')).toBeInTheDocument();
      expect(screen.queryByLabelText(/^role/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /send invite/i })).not.toBeInTheDocument();
    });
  });

  describe('Accept Invite Page: Password match and validation flow', () => {
    it('displays "Passwords do not match" and blocks submit until passwords match', async () => {
      const user = userEvent.setup();
      invitationMocks.validate.mockResolvedValue({
        id: 'inv-123',
        email: 'newuser@simbatech.et',
        role: 'EMPLOYEE',
        departmentName: 'Engineering',
        expiresAt: '2026-12-31T18:00:00Z',
      });

      renderWithQuery(<AcceptInvitePage />);

      // Wait for invitation details to load
      expect(await screen.findByText('Accept your invitation')).toBeInTheDocument();
      expect(screen.getByDisplayValue('newuser@simbatech.et')).toBeInTheDocument();

      const nameInput = screen.getByLabelText(/^full name/i);
      const passInput = screen.getByLabelText(/^password/i);
      const confirmInput = screen.getByLabelText(/^confirm password$/i);
      const submitBtn = screen.getByRole('button', { name: /activate account/i });

      // Fill in valid full name
      await user.type(nameInput, 'Sara Mengistu');
      await user.type(passInput, 'StrongPassword123!');

      // Type mismatching password
      await user.type(confirmInput, 'DifferentPassword456!');
      expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
      expect(submitBtn).toBeDisabled();

      // Clear and type matching password
      await user.clear(confirmInput);
      await user.type(confirmInput, 'StrongPassword123!');

      expect(screen.getByText('Passwords match')).toBeInTheDocument();
      expect(submitBtn).toBeEnabled();

      // Submit form
      authMocks.acceptInvite.mockResolvedValue({
        accessToken: 'new-user-access-token',
        user: { id: 'u-new', fullName: 'Sara Mengistu' },
      });
      authMocks.getMyPermissions.mockResolvedValue({
        userId: 'u-new',
        orgId: 'org-1',
        roles: [],
        permissions: [],
      });

      await user.click(submitBtn);

      await waitFor(() => {
        expect(authMocks.acceptInvite).toHaveBeenCalledWith({
          token: 'valid-invite-tok',
          fullName: 'Sara Mengistu',
          password: 'StrongPassword123!',
          confirmPassword: 'StrongPassword123!',
        });
        expect(replaceMock).toHaveBeenCalledWith('/');
      });
    });
  });
});
