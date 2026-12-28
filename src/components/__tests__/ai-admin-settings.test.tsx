import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminAiSettingsPage from '@/app/admin/ai/page';
import { aiApi, type AiSettingsResponse } from '@/lib/api/ai';
import { useAuthSession } from '@/lib/auth/tokenStore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/admin/ai',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('AI Step 4 admin settings page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    act(() => {
      useAuthSession.getState().setSession('tok-admin', {
        id: 'u-admin',
        orgId: 'o-1',
        email: 'admin@example.com',
        fullName: 'Admin User',
        status: 'ACTIVE',
      });
      useAuthSession.getState().setPermissions({
        userId: 'u-admin',
        orgId: 'o-1',
        role: 'ADMIN',
        roles: [{ roleName: 'ADMIN', scopeType: 'ORGANIZATION' }],
        permissions: [{ resource: '*', action: '*', scope: 'ORGANIZATION' }],
      });
    });
  });

  afterEach(() => {
    act(() => {
      useAuthSession.getState().clearSession();
    });
  });

  it('denies access when /me/permissions lacks AI/admin rights', () => {
    act(() => {
      useAuthSession.getState().setPermissions({
        userId: 'u-member',
        orgId: 'o-1',
        role: 'MEMBER',
        roles: [{ roleName: 'MEMBER', scopeType: 'OWN' }],
        permissions: [{ resource: 'tasks', action: 'read', scope: 'OWN' }],
      });
    });
    const spy = vi.spyOn(aiApi, 'getSettings');
    renderWithQuery(<AdminAiSettingsPage />);
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: /access forbidden/i })).toBeInTheDocument();
  });

  it('renders warning, token usage bar, hides API keys, and saves settings', async () => {
    const responseWithKey = {
      enabled: true,
      enabledFeatures: ['chat', 'proposals'],
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      monthlyTokenBudget: 100000,
      perUserDailyRequests: 25,
      retentionDays: 30,
      storeContent: false,
      allowedDataClasses: ['tasks', 'projects'],
      apiKey: 'sk-SUPER-SECRET-NEVER-SHOW',
    } as AiSettingsResponse;

    vi.spyOn(aiApi, 'getSettings').mockResolvedValue(responseWithKey);
    vi.spyOn(aiApi, 'getUsage').mockResolvedValue({
      orgId: 'o-1',
      totalRequestsMonth: 42,
      failedRequestsMonth: 3,
      monthlyTokensUsed: 25000,
      monthlyTokenBudget: 100000,
    });
    const updateSpy = vi.spyOn(aiApi, 'updateSettings').mockResolvedValue({
      ...responseWithKey,
      enabled: false,
    });

    const user = userEvent.setup();
    renderWithQuery(<AdminAiSettingsPage />);

    expect(
      await screen.findByText('Do not send confidential evaluation data to external AI.')
    ).toBeInTheDocument();

    // Never render API key values even if returned by the server
    expect(await screen.findByText(/Hidden sensitive field/i)).toHaveTextContent('apiKey');
    expect(document.body.textContent).not.toContain('sk-SUPER-SECRET-NEVER-SHOW');

    // Token usage progress bar and monthly request counters
    const tokenBar = await screen.findByRole('progressbar', { name: 'Monthly tokens used' });
    expect(tokenBar).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    // Toggle AI off and save
    await user.click(screen.getByLabelText(/Enable AI assistant/i));
    await user.click(screen.getByRole('button', { name: /Save settings/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({
        enabled: false,
        storeContent: false,
        enabledFeatures: ['chat', 'proposals'],
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        monthlyTokenBudget: 100000,
        perUserDailyRequests: 25,
        retentionDays: 30,
        allowedDataClasses: ['tasks', 'projects'],
      });
    });
  });
});
