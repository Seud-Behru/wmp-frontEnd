import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiProposalCard } from '@/components/ai/AiProposalCard';
import { aiApi, type AiProposalActionResponse } from '@/lib/api/ai';
import { ApiClientError } from '@/lib/api/client';
import { queryKeys } from '@/lib/api/queryKeys';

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

describe('AI Step 3 proposals (human in the loop)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls nothing before Confirm, sends one request on double-click, and invalidates affected queries', async () => {
    let resolveConfirm!: (v: AiProposalActionResponse) => void;
    const confirmSpy = vi.spyOn(aiApi, 'confirmProposal').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveConfirm = resolve;
        })
    );
    const rejectSpy = vi.spyOn(aiApi, 'rejectProposal').mockResolvedValue({});

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');

    const user = userEvent.setup();
    renderWithQuery(
      <AiProposalCard
        proposal={{
          proposalId: 'prop-1',
          action: 'add_comment',
          preview: { taskKey: 'ERP-12', body: 'Add comment to ERP-12' },
        }}
      />,
      qc
    );

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(rejectSpy).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', { name: 'Confirm' });
    await user.dblClick(confirmBtn);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy).toHaveBeenCalledWith('prop-1');

    act(() => {
      resolveConfirm({
        proposalId: 'prop-1',
        action: 'add_comment',
        entityId: 'c-1',
        entityKey: 'ERP-12',
        status: 'CONFIRMED',
      });
    });

    expect(await screen.findByRole('status')).toHaveTextContent('Action confirmed (ERP-12).');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['tasks'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.dashboardMe });
  });

  it('calls reject endpoint when Cancel is clicked', async () => {
    const rejectSpy = vi
      .spyOn(aiApi, 'rejectProposal')
      .mockResolvedValue({ proposalId: 'prop-2', status: 'REJECTED' });

    const user = userEvent.setup();
    renderWithQuery(
      <AiProposalCard
        proposal={{
          proposalId: 'prop-2',
          action: 'log_work',
          preview: { taskKey: 'ERP-12', hours: 2 },
        }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(rejectSpy).toHaveBeenCalledWith('prop-2'));
    expect(await screen.findByRole('status')).toHaveTextContent('Proposal cancelled.');
  });

  it('handles 404 (expired or not yours) and 409/422 server title', async () => {
    const confirmSpy = vi
      .spyOn(aiApi, 'confirmProposal')
      .mockRejectedValueOnce(new ApiClientError({ code: 'CONFLICT', status: 409, title: 'Task was modified.' }))
      .mockRejectedValueOnce(new ApiClientError({ code: 'NOT_FOUND', status: 404, title: 'Missing' }));

    const user = userEvent.setup();
    const first = renderWithQuery(
      <AiProposalCard
        proposal={{
          proposalId: 'prop-409',
          action: 'create_task',
          preview: { title: 'Create task ERP-?' },
        }}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Task was modified.');
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    first.unmount();

    renderWithQuery(
      <AiProposalCard
        proposal={{
          proposalId: 'prop-404',
          action: 'create_task',
          preview: { title: 'Create task ERP-?' },
        }}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This proposal has expired or does not belong to you.'
    );
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
  });

  it('shows expires soon countdown and disables Confirm when expired', () => {
    const soon = new Date(Date.now() + 90_000).toISOString();
    const past = new Date(Date.now() - 5_000).toISOString();

    const first = renderWithQuery(
      <AiProposalCard
        proposal={{
          proposalId: 'prop-soon',
          action: 'add_comment',
          preview: { body: 'Add comment to ERP-12' },
          expiresAt: soon,
        }}
      />
    );
    expect(screen.getByText(/Expires soon/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    first.unmount();

    renderWithQuery(
      <AiProposalCard
        proposal={{
          proposalId: 'prop-expired',
          action: 'add_comment',
          preview: { body: 'Log 1h on ERP-12' },
          expiresAt: past,
        }}
      />
    );
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
  });
});
