import { expect, test } from '@playwright/test';

test('happy path: register -> verify -> login -> create task -> assign -> log work', async ({
  page,
}) => {
  let verified = false;
  let signedIn = false;
  const tasks: Array<Record<string, unknown>> = [];
  const workLogs: Array<Record<string, unknown>> = [];

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = req.method();

    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });

    if (path === '/auth/refresh' && method === 'POST') {
      if (!signedIn) return json(401, { code: 'UNAUTHORIZED', status: 401, title: 'Not signed in' });
      return json(200, {
        accessToken: 'e2e-token',
        user: {
          id: 'u-1',
          orgId: 'org-1',
          email: 'e2e@simbatech.et',
          fullName: 'E2E Tester',
          status: 'ACTIVE',
        },
      });
    }

    if (path === '/auth/register' && method === 'POST') {
      return json(201, { message: 'OTP sent to email' });
    }

    if (path === '/auth/verify-otp' && method === 'POST') {
      verified = true;
      return json(200, { message: 'Verified' });
    }

    if (path === '/auth/login' && method === 'POST') {
      if (!verified) return json(401, { code: 'UNVERIFIED', status: 401, title: 'Invalid' });
      signedIn = true;
      return json(200, {
        accessToken: 'e2e-token',
        user: {
          id: 'u-1',
          orgId: 'org-1',
          email: 'e2e@simbatech.et',
          fullName: 'E2E Tester',
          status: 'ACTIVE',
        },
      });
    }

    if (path === '/me' && method === 'GET') {
      if (!signedIn) return json(401, { code: 'UNAUTHORIZED', status: 401, title: 'Not signed in' });
      return json(200, {
        id: 'u-1',
        orgId: 'org-1',
        email: 'e2e@simbatech.et',
        fullName: 'E2E Tester',
        status: 'ACTIVE',
      });
    }

    if (path === '/me/permissions') {
      return json(200, {
        userId: 'u-1',
        orgId: 'org-1',
        roles: [{ roleName: 'MEMBER' }],
        permissions: [
          { resource: 'tasks', action: '*' },
          { resource: 'projects', action: 'read' },
          { resource: 'worklogs', action: '*' },
          { resource: 'users', action: 'read' },
        ],
      });
    }

    if (path === '/dashboards/me') {
      return json(200, {
        kpis: { assignedTasks: tasks.length, completedTasks: 0, blockedTasks: 0, overdueTasks: 0 },
        myTasks: tasks,
        dueSoonTasks: [],
        overdueTasks: [],
        missingLogDaysCount: 0,
        recentNotifications: [],
        unreadNotificationsCount: 0,
      });
    }

    if (path === '/me/notifications') {
      return json(200, { items: [], page: 1, pageSize: 20, total: 0, unreadCount: 0 });
    }

    if (path === '/me/work-logs') {
      return json(200, { items: workLogs, page: 1, pageSize: 100, total: workLogs.length });
    }

    if (path === '/projects') {
      return json(200, {
        items: [{ id: 'proj-1', key: 'ERP', name: 'ERP Rollout', status: 'ACTIVE' }],
        total: 1,
        page: 1,
        pageSize: 100,
      });
    }

    if (path === '/projects/proj-1') {
      return json(200, { id: 'proj-1', key: 'ERP', name: 'ERP Rollout', status: 'ACTIVE' });
    }

    if (path === '/projects/proj-1/milestones') {
      return json(200, { items: [], total: 0, page: 1, pageSize: 50 });
    }

    if (path === '/users') {
      return json(200, {
        items: [
          {
            id: 'u-1',
            fullName: 'E2E Tester',
            email: 'e2e@simbatech.et',
            jobTitle: 'Engineer',
            status: 'ACTIVE',
          },
        ],
        total: 1,
      });
    }

    if (path === '/teams' || path === '/groups' || path === '/programs' || path === '/roles') {
      return json(200, { items: [], total: 0 });
    }

    if (path === '/me/tasks') {
      return json(200, { items: tasks, total: tasks.length, page: 1, pageSize: 100 });
    }

    if (path === '/tasks' && method === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}');
      const created = {
        id: 'task-101',
        key: 'ERP-101',
        projectId: body.projectId,
        projectKey: 'ERP',
        title: body.title,
        description: body.description,
        priority: body.priority,
        status: body.status ?? 'TODO',
        progress: 0,
        version: 1,
        assignees: [
          {
            userId: 'u-1',
            fullName: 'E2E Tester',
            email: 'e2e@simbatech.et',
            status: 'NOT_STARTED',
            progress: 0,
            source: 'SELECTED',
          },
        ],
      };
      tasks.push(created);
      return json(201, created);
    }

    if (path === '/tasks') {
      return json(200, { items: tasks, total: tasks.length, page: 1, pageSize: 100 });
    }

    if (path === '/tasks/task-101') {
      return json(200, tasks[0]);
    }

    if (path === '/tasks/task-101/checklists') {
      return json(200, []);
    }

    if (path === '/tasks/task-101/comments' || path === '/tasks/task-101/activity' || path === '/tasks/task-101/history') {
      return json(200, { items: [], total: 0, page: 1, pageSize: 50 });
    }

    if (path === '/work-logs' && method === 'POST') {
      const body = JSON.parse(req.postData() ?? '{}');
      const created = {
        id: 'wl-1',
        taskId: body.taskId,
        taskKey: 'ERP-101',
        userId: 'u-1',
        userName: 'E2E Tester',
        logDate: body.logDate,
        hours: body.hours,
        status: body.status,
        activity: body.activity,
        version: 1,
      };
      workLogs.push(created);
      return json(201, created);
    }

    if (path === '/work-logs') {
      return json(200, { items: workLogs, total: workLogs.length, page: 1, pageSize: 20 });
    }

    return json(200, { items: [], total: 0 });
  });

  // 1. Register
  await page.goto('/register');
  await page.getByLabel('Full Name').fill('E2E Tester');
  await page.getByLabel('Work Email').fill('e2e@simbatech.et');
  await page.getByLabel('Password (min 8 chars)').fill('StrongPass123!');
  await page.getByRole('button', { name: /^register$/i }).click();

  // 2. Verify OTP
  await page.waitForURL('**/verify-otp**');
  await page.getByLabel('6-Digit OTP Code').fill('123456');
  await page.getByRole('button', { name: /^verify otp$/i }).click();

  // 3. Login
  await page.waitForURL('**/login**');
  await page.getByLabel('Work Email').fill('e2e@simbatech.et');
  await page.getByLabel('Password').fill('StrongPass123!');
  await page.getByRole('button', { name: /^sign in$/i }).click();

  await page.waitForURL('http://127.0.0.1:3100/');
  await expect(page.getByText('Good day, E2E')).toBeVisible();

  // 4. Create Task & Assign
  await page.goto('/tasks/new');
  await page.getByLabel('Task Title').fill('Verify end-to-end deployment');
  await page.getByLabel('Description').fill('Run full smoke checks before handoff.');
  await page.locator('#main-content').getByText('E2E Tester').click();
  await page.getByRole('button', { name: /create task/i }).click();

  await page.waitForURL('**/tasks/task-101');
  await expect(page.getByRole('heading', { name: 'Verify end-to-end deployment' })).toBeVisible();

  // 5. Log Work
  await page.getByRole('button', { name: /log work/i }).click();
  await page.getByLabel(/what did you work on/i).fill('Verified register, OTP, login, and task assignment flows.');
  await page.getByRole('button', { name: /save work log/i }).click();

  await expect(page.getByText(/Recorded Work Logs \(1\)/i)).toBeVisible();
});
