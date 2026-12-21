import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminTelegramConfigPage from '@/app/admin/telegram/page';
import { ApiClientError } from '@/lib/api/client';
import { useAuthSession } from '@/lib/auth/tokenStore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/admin/telegram',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const telegramMocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  updateConfig: vi.fn(),
  testConnection: vi.fn(),
  listLinkedMembers: vi.fn(),
  revokeMemberLink: vi.fn(),
}));

vi.mock('@/lib/api/telegram', () => ({
  telegramAdminApi: telegramMocks,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const baseConfig = {
  enabled: true,
  botUsername: '@SimbatechWMPBot',
  hasBotToken: true,
  botTokenMasked: '1234••••wxyz',
  hasWebhookSecret: true,
  webhookSecretMasked: 'secr••••9876',
  webhookUrl: '/api/v1/telegram/webhook',
  webhookStatus: 'UNVERIFIED' as const,
  rateLimitPerMinute: 30,
  linkCodeExpiryMinutes: 10,
  blockConfidentialEvaluations: true,
  auditChannelTag: 'telegram',
  notifyTaskAssigned: true,
  notifyTaskOverdue: true,
  notifyWorkLogReview: true,
  notifyPenaltyApplied: false,
  allowedCommands: [
    { command: '/mytasks', description: 'List open assigned tasks', enabled: true },
    { command: '/log <KEY> <hours>h <activity>', description: 'Submit daily work log entry', enabled: true },
  ],
  linkedMembersCount: 2,
  updatedAt: '2026-12-20T10:00:00Z',
  updatedByName: 'Seeded Owner',
};

describe('Admin Telegram Configuration Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

    telegramMocks.getConfig.mockResolvedValue(baseConfig);
    telegramMocks.updateConfig.mockImplementation(async (input) => ({
      ...baseConfig,
      ...input,
    }));
    telegramMocks.testConnection.mockResolvedValue({
      ok: true,
      webhookStatus: 'VERIFIED',
      botUsername: '@SimbatechWMPBot',
      message: 'Connected to @SimbatechWMPBot and verified webhook readiness.',
      checkedAt: '2026-12-20T10:05:00Z',
      config: {
        ...baseConfig,
        webhookStatus: 'VERIFIED',
        lastVerifiedAt: '2026-12-20T10:05:00Z',
      },
    });
    telegramMocks.listLinkedMembers.mockResolvedValue({
      items: [
        {
          userId: 'u-dawit',
          fullName: 'Dawit Bekele',
          email: 'dawit@simbatech.et',
          jobTitle: 'Odoo Developer',
          telegramHandle: '@dawit_dev',
          telegramChatId: '84920112',
          linkedAt: '2026-11-18T09:15:00Z',
          status: 'ACTIVE',
        },
        {
          userId: 'u-hana',
          fullName: 'Hana Tesfaye',
          email: 'hana@simbatech.et',
          jobTitle: 'Full Stack Engineer',
          telegramHandle: '@hana_t',
          telegramChatId: '84920113',
          linkedAt: '2026-11-19T11:30:00Z',
          status: 'ACTIVE',
        },
      ],
      total: 2,
    });
    telegramMocks.revokeMemberLink.mockResolvedValue({ message: 'Telegram account link revoked.' });
  });

  it('blocks non-admin members with ForbiddenState', () => {
    useAuthSession.getState().setPermissions({
      userId: 'u-member',
      orgId: 'org-1',
      role: 'MEMBER',
      roles: [{ roleName: 'MEMBER', scopeType: 'PROJECT' }],
      permissions: [{ resource: 'tasks', action: 'read', scope: 'PROJECT' }],
    });

    renderWithQuery(<AdminTelegramConfigPage />);

    expect(screen.getByText('Telegram Configuration Restricted')).toBeInTheDocument();
    expect(telegramMocks.getConfig).not.toHaveBeenCalled();
  });

  it('renders config, validates, and saves without resending untouched tokens', async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminTelegramConfigPage />);

    expect(await screen.findByDisplayValue('@SimbatechWMPBot')).toBeInTheDocument();
    expect(screen.getByText('Stored (1234••••wxyz)')).toBeInTheDocument();
    expect(screen.getByText('Dawit Bekele')).toBeInTheDocument();

    const penaltyCheckbox = screen.getByLabelText(/Penalty & score adjustment alerts/i);
    await user.click(penaltyCheckbox);

    const logCmdCheckbox = screen.getByLabelText('Enable /log <KEY> <hours>h <activity>');
    await user.click(logCmdCheckbox);

    await user.click(screen.getByRole('button', { name: /save configuration/i }));

    await waitFor(() => expect(telegramMocks.updateConfig).toHaveBeenCalledTimes(1));
    const sentPayload = telegramMocks.updateConfig.mock.calls[0][0];
    expect(sentPayload.botToken).toBeUndefined();
    expect(sentPayload.webhookSecret).toBeUndefined();
    expect(sentPayload.notifyPenaltyApplied).toBe(true);
    expect(sentPayload.allowedCommands).toEqual([
      { command: '/mytasks', description: 'List open assigned tasks', enabled: true },
      { command: '/log <KEY> <hours>h <activity>', description: 'Submit daily work log entry', enabled: false },
    ]);
  });

  it('runs connection test and displays verification message', async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminTelegramConfigPage />);

    await screen.findByDisplayValue('@SimbatechWMPBot');
    await user.click(screen.getByRole('button', { name: /test connection/i }));

    expect(
      await screen.findByText(/Connected to @SimbatechWMPBot and verified webhook readiness\./i)
    ).toBeInTheDocument();
  });

  it('handles 404 on linked-members directory cleanly while displaying real count', async () => {
    telegramMocks.listLinkedMembers.mockRejectedValue(
      new ApiClientError({ code: 'NOT_FOUND', status: 404, title: 'Not found' })
    );

    renderWithQuery(<AdminTelegramConfigPage />);

    expect(await screen.findByText('2 linked accounts active')).toBeInTheDocument();
  });

  it('filters linked members and revokes access with confirmation', async () => {
    const user = userEvent.setup();
    renderWithQuery(<AdminTelegramConfigPage />);

    await screen.findByText('Dawit Bekele');
    expect(screen.getByText('Hana Tesfaye')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search linked members');
    await user.type(searchInput, 'hana');
    expect(screen.queryByText('Dawit Bekele')).not.toBeInTheDocument();
    expect(screen.getByText('Hana Tesfaye')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /revoke/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Revoke Telegram link\?/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /confirm revoke/i }));
    await waitFor(() => expect(telegramMocks.revokeMemberLink).toHaveBeenCalledWith('u-hana'));
  });
});
