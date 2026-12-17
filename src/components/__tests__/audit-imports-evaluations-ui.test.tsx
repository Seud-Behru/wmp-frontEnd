import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminAuditLogPage from '@/app/admin/audit/page';
import AdminDataImportPage from '@/app/admin/import/page';
import { useAuthSession } from '@/lib/auth/tokenStore';

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  usePathname: () => '/admin/audit',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const auditMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));

vi.mock('@/lib/api/audit', () => ({
  auditApi: auditMocks,
}));

const importMocks = vi.hoisted(() => ({
  upload: vi.fn(),
  get: vi.fn(),
  commit: vi.fn(),
  rollback: vi.fn(),
}));

vi.mock('@/lib/api/imports', () => ({
  importsApi: importMocks,
}));

const userMocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
}));

vi.mock('@/lib/api/users', () => ({
  usersApi: { list: userMocks.listUsers },
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Audit and Data Imports UI flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();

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
        { resource: 'audit_log', action: 'read', scope: 'ORGANIZATION' },
        { resource: 'imports', action: '*', scope: 'ORGANIZATION' },
      ],
    });
  });

  describe('AdminAuditLogPage', () => {
    it('renders audit events from API and opens diff inspector modal', async () => {
      userMocks.listUsers.mockResolvedValue({
        items: [{ id: 'u-samuel', fullName: 'Samuel Tefera' }],
      });
      auditMocks.list.mockResolvedValue({
        items: [
          {
            id: 101,
            orgId: 'org-1',
            userId: 'u-samuel',
            action: 'TASK_CREATED',
            entity: 'task',
            entityId: 't-erp-123',
            channel: 'web',
            ip: '196.189.44.12',
            at: '2026-11-23T08:00:00Z',
            before: null,
            after: { title: 'New ERP Task' },
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      });

      renderWithQuery(<AdminAuditLogPage />);

      expect(await screen.findByText('#101')).toBeInTheDocument();
      expect(screen.getByText('Samuel Tefera')).toBeInTheDocument();
      expect(screen.getByText('TASK_CREATED')).toBeInTheDocument();

      // Open Inspect modal
      fireEvent.click(screen.getByRole('button', { name: /inspect/i }));
      expect(await screen.findByText('Audit Event — #101')).toBeInTheDocument();
      expect(screen.getByText(/New ERP Task/i)).toBeInTheDocument();

      // Close modal
      fireEvent.click(screen.getByRole('button', { name: /close/i }));
      expect(screen.queryByText('Audit Event — #101')).not.toBeInTheDocument();
    });
  });

  describe('AdminDataImportPage', () => {
    it('runs dry run, displays validation row counts, commits, and enables rollback', async () => {
      const user = userEvent.setup();

      importMocks.upload.mockResolvedValue({
        id: 'imp-2026',
        orgId: 'org-1',
        sourceFilename: 'Intern_Training_Tracker.xlsx',
        status: 'VALIDATED',
        validationReport: {
          valid: true,
          rowCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
          errors: [],
          warnings: [{ sheet: 'Tasks', row: 4, field: 'milestone', message: 'Assigned default milestone M1' }],
        },
        reconciliationReport: {
          matched: true,
          sourceCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
          committedCounts: { Members: 4, Tasks: 6, WorkLogs: 18, DailyScores: 12 },
          sourceHoursSum: 72,
          committedHoursSum: 72,
          sourceDailyScoreSum: 180,
          committedDailyScoreSum: 180,
          sourceWeek1GroupAverage: 75.0,
          committedWeek1GroupAverage: 75.0,
        },
      });

      importMocks.commit.mockResolvedValue({
        id: 'imp-2026',
        orgId: 'org-1',
        status: 'COMMITTED',
        committedAt: '2026-12-16T08:00:00Z',
        reconciliationReport: {
          matched: true,
          sourceCounts: { Members: 4, Tasks: 6 },
          committedCounts: { Members: 4, Tasks: 6 },
          sourceHoursSum: 72,
          committedHoursSum: 72,
          sourceDailyScoreSum: 180,
          committedDailyScoreSum: 180,
          sourceWeek1GroupAverage: 75.0,
          committedWeek1GroupAverage: 75.0,
        },
      });

      importMocks.rollback.mockResolvedValue({
        id: 'imp-2026',
        orgId: 'org-1',
        status: 'ROLLED_BACK',
        rolledBackAt: '2026-12-16T08:05:00Z',
      });

      renderWithQuery(<AdminDataImportPage />);

      // Step 1: Click Run Dry Run
      const runDryRunBtn = screen.getByRole('button', { name: /run dry run/i });
      await user.click(runDryRunBtn);

      await waitFor(() => expect(importMocks.upload).toHaveBeenCalled());
      expect(await screen.findByText(/Dry run passed: 40 rows validated/i)).toBeInTheDocument();
      expect(screen.getByText(/Cohort 1 Week 1 Group Average =/i)).toBeInTheDocument();

      // Step 2: Click Commit Import
      const commitBtn = screen.getByRole('button', { name: /commit import/i });
      await user.click(commitBtn);

      await waitFor(() => expect(importMocks.commit).toHaveBeenCalledWith('imp-2026'));
      expect(await screen.findByText(/Cohort 1 delta import committed and reconciled/i)).toBeInTheDocument();
      expect(screen.getByText('RECONCILED ✓')).toBeInTheDocument();

      // Step 3: Rollback
      const rollbackBtn = screen.getByRole('button', { name: /rollback batch/i });
      await user.click(rollbackBtn);

      await waitFor(() => expect(importMocks.rollback).toHaveBeenCalledWith('imp-2026'));
    });

    it('loads an import batch report by ID via GET /imports/{id}', async () => {
      const user = userEvent.setup();
      importMocks.get.mockResolvedValue({
        id: 'imp-prev-9',
        orgId: 'org-1',
        sourceFilename: 'Cohort1_Previous.xlsx',
        status: 'COMMITTED',
        committedAt: '2026-12-10T09:00:00Z',
        reconciliationReport: {
          matched: true,
          sourceCounts: { Users: 5 },
          committedCounts: { Users: 5 },
          sourceHoursSum: 40,
          committedHoursSum: 40,
          sourceDailyScoreSum: 95,
          committedDailyScoreSum: 95,
          sourceWeek1GroupAverage: 78.5,
          committedWeek1GroupAverage: 78.5,
        },
      });

      renderWithQuery(<AdminDataImportPage />);

      await user.type(screen.getByLabelText(/import batch id/i), 'imp-prev-9');
      await user.click(screen.getByRole('button', { name: /load batch/i }));

      await waitFor(() => expect(importMocks.get).toHaveBeenCalledWith('imp-prev-9'));
      expect(await screen.findByText(/Cohort 1 delta import committed and reconciled \(Batch #imp-prev-9\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Cohort1_Previous\.xlsx · Batch imp-prev-9/i)).toBeInTheDocument();
    });
  });
});
