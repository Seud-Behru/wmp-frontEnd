import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TelegramNotificationsSettings } from '@/components/notifications/TelegramNotificationsSettings';
import { ApiClientError } from '@/lib/api/client';

const apiMocks = vi.hoisted(() => ({
  getStatus: vi.fn(),
  createLink: vi.fn(),
  disconnect: vi.fn(),
  listPrefs: vi.fn(),
  upsertPref: vi.fn(),
}));

vi.mock('@/lib/api/telegram', () => ({
  telegramApi: {
    getStatus: apiMocks.getStatus,
    createLink: apiMocks.createLink,
    disconnect: apiMocks.disconnect,
  },
}));

vi.mock('@/lib/api/notifications', () => ({
  NOTIFICATION_EVENT_TYPE_OPTIONS: [
    { value: 'TASK_ASSIGNED', label: 'Task Assigned' },
    { value: 'TASK_OVERDUE', label: 'Task Overdue / Deadline' },
    { value: 'WORKLOG_REMINDER', label: 'Missing Work Log Reminder' },
  ],
  notificationsApi: {
    listPrefs: apiMocks.listPrefs,
    upsertPref: apiMocks.upsertPref,
  },
}));

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TelegramNotificationsSettings />
    </QueryClientProvider>
  );
}

describe('TelegramNotificationsSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.getStatus.mockResolvedValue({ linked: false });
    apiMocks.createLink.mockResolvedValue({
      linkUrl: 'https://t.me/wmp_bot?start=one-time-code',
      expiresInSeconds: 600,
    });
    apiMocks.disconnect.mockResolvedValue(undefined);
    apiMocks.listPrefs.mockResolvedValue([]);
    apiMocks.upsertPref.mockResolvedValue({});
  });

  it('creates a private Telegram link and explains its expiry', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Connect Telegram' }));

    const openLink = await screen.findByRole('link', { name: 'Open Telegram' });
    expect(openLink).toHaveAttribute('href', 'https://t.me/wmp_bot?start=one-time-code');
    expect(openLink).toHaveAttribute('target', '_blank');
    expect(screen.getByText(/valid for 10 minutes/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /check status/i })).toBeInTheDocument();
    expect(apiMocks.createLink).toHaveBeenCalledTimes(1);
    expect(apiMocks.listPrefs).not.toHaveBeenCalled();
  });

  it('lets the user request a fresh link after the generated link expires', async () => {
    const user = userEvent.setup();
    apiMocks.createLink.mockResolvedValueOnce({
      linkUrl: 'https://t.me/wmp_bot?start=short-lived-code',
      expiresInSeconds: 1,
    });
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Connect Telegram' }));
    expect(await screen.findByRole('link', { name: 'Open Telegram' })).toBeInTheDocument();

    await screen.findByText('This link has expired. Request a fresh one.', {}, { timeout: 3000 });
    await user.click(screen.getByRole('button', { name: 'Request a fresh link' }));

    expect(await screen.findByRole('link', { name: 'Open Telegram' })).toHaveAttribute(
      'href',
      'https://t.me/wmp_bot?start=one-time-code'
    );
    expect(apiMocks.createLink).toHaveBeenCalledTimes(2);
  });

  it('loads Telegram-only preferences and saves a changed event without changing other channels', async () => {
    const user = userEvent.setup();
    apiMocks.getStatus.mockResolvedValue({ linked: true });
    apiMocks.listPrefs.mockResolvedValue([
      { eventType: 'TASK_ASSIGNED', channel: 'TELEGRAM', enabled: true },
      { eventType: 'TASK_OVERDUE', channel: 'EMAIL', enabled: true },
      { eventType: 'TASK_OVERDUE', channel: 'telegram', enabled: false },
    ]);

    renderSettings();

    const assignedSwitch = await screen.findByRole('switch', {
      name: 'Telegram notifications for Task Assigned',
    });
    const overdueSwitch = screen.getByRole('switch', {
      name: 'Telegram notifications for Task Overdue / Deadline',
    });
    expect(assignedSwitch).toHaveAttribute('aria-checked', 'true');
    expect(overdueSwitch).toHaveAttribute('aria-checked', 'false');

    await user.click(overdueSwitch);

    await waitFor(() =>
      expect(apiMocks.upsertPref).toHaveBeenCalledWith({
        eventType: 'TASK_OVERDUE',
        channel: 'telegram',
        enabled: true,
      })
    );
    expect(screen.getByRole('status')).toHaveTextContent(/telegram notifications turned on/i);
  });

  it('requires confirmation before disconnecting and returns focus to the control', async () => {
    const user = userEvent.setup();
    apiMocks.getStatus.mockResolvedValueOnce({ linked: true }).mockResolvedValue({ linked: false });
    renderSettings();

    const disconnectButton = await screen.findByRole('button', { name: 'Disconnect' });
    await user.click(disconnectButton);

    let dialog = screen.getByRole('alertdialog');
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Keep connected' })
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(document.activeElement).toBe(disconnectButton);

    await user.click(disconnectButton);
    dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Disconnect' }));

    expect(await screen.findByRole('button', { name: 'Connect Telegram' })).toBeInTheDocument();
    expect(apiMocks.disconnect).toHaveBeenCalledTimes(1);
    expect(apiMocks.getStatus).toHaveBeenCalledTimes(2);
  });

  it('shows actionable guidance when link creation fails', async () => {
    const user = userEvent.setup();
    apiMocks.createLink.mockRejectedValue(
      new ApiClientError({
        code: 'NETWORK_ERROR',
        status: 503,
        title: 'Network error while contacting the server.',
      })
    );
    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Connect Telegram' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check your internet connection, then try again.'
    );
    expect(screen.getByRole('button', { name: 'Connect Telegram' })).toBeEnabled();
  });

  it('automatically polls for Telegram connection after creating a link', async () => {
    const user = userEvent.setup();
    apiMocks.getStatus
      .mockResolvedValueOnce({ linked: false })
      .mockResolvedValueOnce({ linked: true });

    renderSettings();

    await user.click(await screen.findByRole('button', { name: 'Connect Telegram' }));
    expect(await screen.findByRole('link', { name: 'Open Telegram' })).toBeInTheDocument();

    expect(
      await screen.findByText('Your Telegram account is connected', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(apiMocks.getStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status')).toHaveTextContent('Your Telegram account is now connected.');
  });
});
