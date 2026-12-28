import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiAssistantPanel } from '@/components/ai/AiAssistantPanel';
import { SafeMarkdown } from '@/components/ai/SafeMarkdown';
import { aiApi } from '@/lib/api/ai';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';
import { useAuthSession } from '@/lib/auth/tokenStore';
import { useFeedbackStore } from '@/lib/feedback/feedbackStore';

let mockPathname = '/projects/proj-1';
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

function renderWithQuery(ui: React.ReactElement, client?: QueryClient) {
  const qc =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  return {
    qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

describe('AI Step 2 chat panel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPathname = '/projects/proj-1';
    window.localStorage.clear();
    window.sessionStorage.clear();
    act(() => {
      useFeedbackStore.setState({ toasts: [], slowRequestCount: 0 });
      useAuthSession.getState().setSession('tok-1', {
        id: 'u-1',
        orgId: 'o-1',
        email: 'dev@example.com',
        fullName: 'Dev User',
        status: 'ACTIVE',
      });
    });
  });

  afterEach(() => {
    act(() => {
      useAuthSession.getState().clearSession();
    });
  });

  it('renders NOTHING AI-related when disabled or 404', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: false });
    const { container } = renderWithQuery(<AiAssistantPanel />);
    await waitFor(() => expect(aiApi.getStatus).toHaveBeenCalledTimes(1));
    expect(container).toBeEmptyDOMElement();
  });

  it('sends message with project context chip, lets user remove context, renders sources & one-shot feedback', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: true, features: ['chat'] });
    const chatSpy = vi.spyOn(aiApi, 'chat').mockResolvedValue({
      requestId: 'req-1',
      answer: 'Task **ERP-12** is in progress. See [ERP-12](/tasks/ERP-12).',
      sources: [{ type: 'task', key: 'ERP-12' }],
      proposals: [],
    });
    const feedbackSpy = vi.spyOn(aiApi, 'sendFeedback').mockResolvedValue(undefined);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(queryKeys.project('proj-1'), { name: 'ERP Rollout', key: 'ERP' });

    const user = userEvent.setup();
    renderWithQuery(<AiAssistantPanel />, qc);

    const trigger = await screen.findByRole('button', { name: /Open AI assistant/i });
    await user.click(trigger);

    expect(screen.getByText('Context: ERP Rollout')).toBeInTheDocument();

    const input = screen.getByLabelText('Message AI Assistant');
    await user.type(input, 'Status?{Enter}');

    await waitFor(() => {
      expect(chatSpy).toHaveBeenCalledWith(
        { message: 'Status?', context: { projectId: 'proj-1' } },
        expect.objectContaining({ timeoutMs: 30_000 })
      );
    });

    expect(await screen.findByText('AI-generated')).toBeInTheDocument();
    const sourceLink = screen.getAllByRole('link', { name: 'ERP-12' })[0];
    expect(sourceLink).toHaveAttribute('href', '/tasks/ERP-12');

    // One-shot feedback disables both buttons
    const upBtn = screen.getByRole('button', { name: 'Helpful' });
    const downBtn = screen.getByRole('button', { name: 'Not helpful' });
    await user.click(upBtn);
    await waitFor(() =>
      expect(feedbackSpy).toHaveBeenCalledWith({ requestId: 'req-1', rating: 1 })
    );
    expect(upBtn).toBeDisabled();
    expect(downBtn).toBeDisabled();
    expect(upBtn).toHaveAttribute('aria-pressed', 'true');

    // Remove context chip and confirm next request omits projectId
    await user.click(screen.getByRole('button', { name: /Remove project context/i }));
    await user.type(input, 'No context{Enter}');
    await waitFor(() => {
      expect(chatSpy).toHaveBeenLastCalledWith(
        { message: 'No context', context: undefined },
        expect.anything()
      );
    });

    // History is never persisted in localStorage/sessionStorage
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('supports cancel via AbortController', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: true });
    vi.spyOn(aiApi, 'chat').mockImplementation((_input, opts) => {
      return new Promise((_resolve, reject) => {
        opts?.signal?.addEventListener('abort', () => {
          reject(new ApiClientError({ code: 'CANCELLED', status: 499, title: 'Cancelled' }));
        });
      });
    });

    const user = userEvent.setup();
    renderWithQuery(<AiAssistantPanel />);
    await user.click(await screen.findByRole('button', { name: /Open AI assistant/i }));
    await user.type(screen.getByLabelText('Message AI Assistant'), 'Slow query{Enter}');

    expect(await screen.findByRole('status')).toHaveTextContent('AI is thinking...');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Request cancelled.');
  });

  it('shows timeout message with Retry and handles 429', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: true });
    const chatSpy = vi
      .spyOn(aiApi, 'chat')
      .mockRejectedValueOnce(new ApiClientError({ code: 'TIMEOUT', status: 504, title: 'Timeout' }))
      .mockRejectedValueOnce(
        new ApiClientError({ code: 'RATE_LIMITED', status: 429, title: 'Limit reached' })
      );

    const user = userEvent.setup();
    renderWithQuery(<AiAssistantPanel />);
    await user.click(await screen.findByRole('button', { name: /Open AI assistant/i }));
    await user.type(screen.getByLabelText('Message AI Assistant'), 'Hello{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The assistant took too long. Try again.'
    );
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Usage limit reached, try later.');
    });
    expect(chatSpy).toHaveBeenCalledTimes(2);
  });

  it('hides feature and shows notice on 403', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: true });
    vi.spyOn(aiApi, 'chat').mockRejectedValue(
      new ApiClientError({ code: 'FORBIDDEN', status: 403, title: 'Forbidden' })
    );

    const user = userEvent.setup();
    const { container } = renderWithQuery(<AiAssistantPanel />);
    await user.click(await screen.findByRole('button', { name: /Open AI assistant/i }));
    await user.type(screen.getByLabelText('Message AI Assistant'), 'Secret{Enter}');

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(useFeedbackStore.getState().toasts.some((t) => /cannot use/i.test(t.title))).toBe(true);
  });

  it('clears history on logout', async () => {
    vi.spyOn(aiApi, 'getStatus').mockResolvedValue({ enabled: true });
    vi.spyOn(aiApi, 'chat').mockResolvedValue({
      requestId: 'req-2',
      answer: 'Sensitive reply',
      sources: [],
      proposals: [],
    });

    const user = userEvent.setup();
    renderWithQuery(<AiAssistantPanel />);
    await user.click(await screen.findByRole('button', { name: /Open AI assistant/i }));
    await user.type(screen.getByLabelText('Message AI Assistant'), 'Hi{Enter}');
    expect(await screen.findByText('Sensitive reply')).toBeInTheDocument();

    act(() => {
      useAuthSession.getState().clearSession();
    });
    act(() => {
      useAuthSession.getState().setSession('tok-2', {
        id: 'u-2',
        orgId: 'o-1',
        email: 'other@example.com',
        fullName: 'Other User',
        status: 'ACTIVE',
      });
    });

    const trigger = await screen.findByRole('button', { name: /Open AI assistant/i });
    await user.click(trigger);
    expect(screen.queryByText('Sensitive reply')).not.toBeInTheDocument();
  });

  it('SafeMarkdown blocks injected HTML and javascript: links while allowing internal routes', () => {
    const { container } = render(
      <SafeMarkdown
        content={'<img src=x onerror=alert(1)> [bad](javascript:alert(1)) [ok](/tasks/ERP-12) ![img](https://evil.test/x.png)'}
      />
    );
    expect(container.querySelector('img')).toBeNull();
    const links = Array.from(container.querySelectorAll('a'));
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', '/tasks/ERP-12');
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(container.textContent).toContain('[bad](javascript:alert(1))');
  });
});
