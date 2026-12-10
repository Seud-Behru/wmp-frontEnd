# WMP Frontend–Backend Integration Plan

**Target Backend:** `https://wmp-1.onrender.com` (base path `/api/v1`)  
**Contract Source Checked:** `https://raw.githubusercontent.com/Seud-Behru/wmp/main/docs/openapi.yaml` (Swagger 2.0, 112 operations) and `docs/progress.md`  
**Live Probe Notes (10-Dec-2026):**
- `GET https://wmp-1.onrender.com/health` → `200 OK`
- `GET https://wmp-1.onrender.com/ready` → `503 Service Unavailable`
- `GET https://wmp-1.onrender.com/openapi.json`, `/api/v1/openapi.json`, `/api/v1/openapi.yaml`, `/swagger`, `/swagger/index.html` → `404 Not Found` on the live Render deployment (likely Swagger is disabled in production or behind a flag).

---

## Current Frontend Audit Summary

- **Framework & Router:** Next.js 15.1 (`App Router`, `output: 'standalone'`) + React 19 + TypeScript (`strict: true`).
- **Styling & UI:** Tailwind CSS v3 with Stitch tokens (`#5146D8` primary, `#F8F9FB` background, `Inter` + `JetBrains Mono`), Lucide React icons, Recharts for charts.
- **Forms & Validation:** `react-hook-form` + `zod` + `@hookform/resolvers`.
- **Data / State Layer:** `@tanstack/react-query` is installed and wrapped in `AppProviders.tsx`, and `src/lib/api/mockApi.ts` exposes 3 mock read helpers, **but almost all pages read/write directly to an in-memory Zustand store (`src/lib/store/wmpStore.ts`) seeded from `src/lib/mock/seed.ts`**.
- **Mock Data Locations:**
  - `src/lib/types/wmp.ts` — invented frontend TypeScript interfaces and enums.
  - `src/lib/mock/seed.ts` — hardcoded Simbatech & Cohort 1 sample records.
  - `src/lib/store/wmpStore.ts` — client-only mutations, fake auth (`signInAs`), fake AI chat, fake Telegram simulator, and hardcoded evaluation grids.
  - `src/lib/api/mockApi.ts` — simulated search/project/task fetchers.
  - `src/lib/utils/permissions.ts` — hardcoded role switch checks instead of `GET /me/permissions`.
  - `src/lib/utils/format.ts` — hardcoded `TODAY_ISO = '2026-11-30'` and `new Date(...)` calls that can cause timezone shifts.
- **Note on Existing Evaluation Screens:** `src/app/evaluation/*` was built against SRS §3.8 before the backend contract. Per your instruction (*"The back end has NO scoring/evaluation module yet. Do not build score screens."*), we will **not** connect `evaluation/*` and will ask whether to hide/disable those routes until Phase 4 penalty screens replace or supplement them.

---

## (a) Screen / Feature → Backend Routes Mapping

| Frontend Screen / Feature | Current Route(s) | Backend Route(s) Needed (`/api/v1/...`) | Status |
|---|---|---|---|
| **Sign In / Forgot / Reset Password** | `/login` | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password` | **Field / flow mismatch** (backend uses 6-digit OTP reset, not link; no SSO/Google/Microsoft routes yet; demo persona quick-login must be removed for real auth) |
| **Register & Email OTP Verification** | *None* (`/invite/[token]` only) | `POST /auth/register`, `POST /auth/verify-otp`, `POST /auth/resend-otp` | **No screen yet** (required in Phase 1) |
| **Accept Invitation Onboarding** | `/invite/[token]` | *Not in `openapi.yaml`* (registration uses `/auth/register` + `/auth/verify-otp`) | **Missing in back end** |
| **Personal Dashboard** | `/` | `GET /dashboards/me`, `GET /me/missing-logs`, `GET /me/notifications` | **Field mismatch** (`PersonalDashboard` has `kpis`, `myTasks`, `dueSoonTasks`, `overdueTasks`, `missingLogDaysCount`, `unreadNotificationsCount`, `recentNotifications`) |
| **My Work (Today / Week / Overdue)** | `/my-work` | `GET /me/tasks?view=today|week|overdue`, `GET /me/missing-logs`, `GET /me/notifications` | **Field mismatch** (`view` query param + `MissingLogsResponse`) |
| **My Tasks (Unified List + Bulk)** | `/my-tasks` | `GET /me/tasks`, `GET /tasks`, `PATCH /tasks/bulk` | **Field mismatch** (`TasksPage` pagination, `bulk` input shape) |
| **Create Task** | `/tasks/new` | `POST /tasks`, `GET /projects`, `GET /users`, `GET /teams`, `GET /groups`, `GET /programs`, `GET /roles` | **Field mismatch** (`CreateTaskInput` nests `assign: AssignTaskInput` and omits `labels`, `skillTags`, `checklist`, `watcherIds`) |
| **Task Details** | `/tasks/[id]` | `GET /tasks/{id}`, `PATCH /tasks/{id}`, `PATCH /tasks/{id}/assignees/{userId}`, `GET/POST/PATCH/DELETE /tasks/{id}/checklists*`, `GET/POST /tasks/{id}/comments`, `GET /tasks/{id}/activity`, `GET /tasks/{id}/history` | **Field mismatch** (`version` required on `PATCH /tasks/{id}`; checklist uses `title`/`isDone` instead of `text`/`done`; attachments & dependencies endpoints missing in back end) |
| **Edit Task & Assignee Picker** | `/tasks/[id]/edit` | `PATCH /tasks/{id}`, `PUT /tasks/{id}/assignees`, `DELETE /tasks/{id}/assignees/{userId}` | **Field mismatch** (`AssignTaskInput` uses `mode` in `{ONE, SELECTED, TEAM, GROUP, PROGRAM, ROLE, PROJECT}` + `targetId`/`userId`/`userIds`) |
| **Subtasks Management** | `/tasks/[id]/subtasks` | `GET /tasks?projectId=...` (filter by `parentId`), `POST /tasks` (with `parentId`) | **Ready to connect** (minor field alignment: `depth`, `progress`) |
| **Projects List & Archive** | `/projects` | `GET /projects`, `DELETE /projects/{id}`, `GET /project-categories` | **Field mismatch** (`Project` uses `categoryId`, `teamId` singular, `percentComplete`, `taskCount`, `completedTaskCount`, `version`) |
| **Create Project** | `/projects/new` | `POST /projects`, `GET /project-categories`, `GET /teams` | **Field / feature mismatch** (no templates or `noExternalAi` in back end; uses `categoryId` & `teamId`) |
| **Project Overview** | `/projects/[id]` | `GET /projects/{id}`, `GET /dashboards/projects/{id}`, `GET /projects/{id}/milestones`, `GET /projects/{id}/members` | **Field mismatch** (`ProjectKPIs` provides real KPIs; `healthOverride` & `healthNote` not in back end) |
| **Project Members & Settings** | `/projects/[id]/settings` | `GET/POST /projects/{id}/members`, `PATCH/DELETE /projects/{id}/members/{userId}`, `PATCH /projects/{id}`, `DELETE /projects/{id}` | **Field mismatch** (uses `roleId`/`roleName` instead of `projectRole`; `PATCH /projects/{id}` requires `version`) |
| **Project Board / List / Calendar / Timeline / Matrix** | `/projects/[id]/board`, `/list`, `/calendar`, `/timeline`, `/matrix` | `GET /tasks?projectId=...`, `PATCH /tasks/{id}`, `GET /projects/{id}/milestones`, `GET /projects/{id}/members` | **Field mismatch** (custom workflows / WIP limits do not exist in back end; status enum is fixed; calendar/timeline/matrix can derive from `tasks` + `milestones`) |
| **Work Logs & Time Entries** | `/work-logs` | `GET /work-logs`, `GET /me/work-logs`, `POST /work-logs`, `PATCH /work-logs/{id}`, `GET /me/missing-logs`, `GET/POST/PATCH /time-entries*`, `GET/POST/PATCH /work-periods*` | **Field mismatch** (backend uses `status` instead of `statusUpdate`, requires `version` on `PATCH`, and uses `/work-periods` for locking) |
| **Notifications & Preferences** | `/notifications` | `GET /me/notifications`, `PATCH /me/notifications/{id}/read`, `POST /me/notifications/read-all`, `GET/PUT /me/notification-prefs` | **Partial** (`DELIVERY` queue and `TEMPLATES` tabs have no backend routes) |
| **Reports & Project KPIs** | `/reports` | `GET /dashboards/projects/{id}`, `GET /dashboards/me` | **Partial** (no org-wide trends, custom report builder, or CSV/PDF export endpoints in back end) |
| **Organization Structure** | `/admin/organization` | `GET/POST/PATCH /departments*`, `GET/POST/PATCH /teams*`, `GET/POST/PATCH /groups*`, `GET/POST/PATCH /programs*` (+ `/{id}/members`) | **Field mismatch** (backend `Program` has no `code` or `tracks`; uses `members` endpoints instead of embedded `memberIds`) |
| **Users Management** | `/admin/users` | `GET /users`, `GET/PATCH /users/{id}`, `POST /users/{id}/deactivate`, `GET/PUT/DELETE /users/{id}/roles*` | **Partial / mismatch** (no admin `POST /users` invite endpoint in `openapi.yaml`; users self-register via `/auth/register`) |
| **Roles & Permissions** | `/admin/roles` | `GET/POST /roles`, `GET/PATCH /roles/{id}`, `GET /me/permissions` | **Field mismatch** (`RolePermission` uses `{resource, action, scope}`, roles have UUID `id`, `isSystem`) |
| **Data Import (Cohort 1)** | `/admin/import` | `POST /imports`, `GET /imports/{id}`, `POST /imports/{id}/commit`, `POST /imports/{id}/rollback` | **Field mismatch** (`POST /imports` is `multipart/form-data` with `file` + optional `mapping` JSON string; `ImportBatch` uses `validationReport` & `reconciliationReport`) |
| **Audit Log** | `/admin/audit` | `GET /audit` | **Field mismatch** (`AuditLogRecord.id` is `integer`, adds `orgId` and `requestId`) |
| **Activity Feed** | `/activity` | `GET /tasks/{id}/activity` (task-level only) | **Missing org-wide endpoint** (no `/activity` feed endpoint; only `/tasks/{id}/activity` and `/audit`) |
| **Profile & Preferences** | `/profile` | `GET /me`, `GET /users/{id}`, `PATCH /users/{id}` | **Partial** (`calendarMode`, dark mode, `aiOptOut` are frontend-only; `locale`, `phone`, `jobTitle`, `fullName` exist on `UpdateUserInput`) |
| **Team Workload / Teams Directory** | `/workload`, `/teams` | `GET /teams`, `GET /users`, `GET /projects`, `GET /tasks` | **Partial** (`weeklyCapacityHours`, `assignedHoursThisWeek`, `skills` are not returned by backend `UserRecord`) |
| **Milestones** | `/milestones` | `GET/POST /projects/{id}/milestones`, `PATCH /projects/{id}/milestones/{milestoneId}` | **Field mismatch** (backend uses `name` + `description`, not `title`; no project templates endpoint) |
| **Late-Submission Penalties (Phase 4)** | *None yet* | `GET /me/penalties`, `GET /penalties`, `POST /penalties/{id}/apply`, `POST /penalties/{id}/waive`, `GET/POST/PATCH /penalty-policies*` | **No screen yet** (required in Phase 4) |
| **Evaluation & Scoring** | `/evaluation`, `/evaluation/*` | *None (per instructions: backend has no scoring module yet)* | **Missing in back end** — do NOT build/connect score screens |
| **Portfolios, Docs/Wiki, Workflows/Rules, Approvals, Telegram, AI, Integrations/Settings, Developer Portal, Search/Semantic, Favorites, Privacy, Security/Sessions** | `/portfolios`, `/docs`, `/workflows*`, `/automation`, `/approvals`, `/telegram`, `/ai`, `/admin/integrations`, `/admin/settings`, `/developer`, `/search*`, `/favorites`, `/privacy`, `/security` | *None in `docs/openapi.yaml`* (except `GET /tasks?q=`, `GET /users?q=`, `GET /projects?q=` for search) | **Missing in back end** (later milestones in SRS; keep UI untouched or clearly scoped, never invent API routes) |

---

## (b) Every Field-Name or Enum Mismatch (Mock vs. API)

### 1. Errors & Pagination
- **Error shape:** Backend returns `helpers.ProblemDetail` `{ code, status, title }` (already matches our `ApiProblemError`, though frontend sometimes ignores `detail`).
- **Pagination:** Backend returns `{ items: T[], page: number, pageSize: number, total: number }` (plus `unreadCount` on `/me/notifications` and `visibility` on `/me/penalties`). Query params use `page`, `pageSize`, `sort`, `dir` (`asc` | `desc`), and `q` for search. Frontend currently reads flat arrays from Zustand.

### 2. Auth & User
| Area | Mock (`src/lib/types/wmp.ts`) | Backend (`docs/openapi.yaml`) |
|---|---|---|
| **Login Response** | None (mock `signInAs`) | `auth.AuthTokensResponse`: `{ accessToken, expiresIn, tokenType, user: UserProfile }` + httpOnly refresh cookie |
| **UserProfile / UserRecord** | `role: RoleCode`, `initials`, `teamIds`, `groupIds`, `programIds`, `skills`, `telegramLinked`, `weeklyCapacityHours`, `assignedHoursThisWeek`, `calendarMode` | `auth.UserProfile` `{ id, orgId, email, fullName, status, emailVerifiedAt }`; `org.UserRecord` `{ id, orgId, email, fullName, jobTitle, phone, locale, managerId, status, emailVerifiedAt, createdAt, deactivatedAt }`. **No `role` field on `User`!** Roles come from `GET /me/permissions` or `GET /users/{id}/roles`. |
| **Password Reset** | Token link flow | OTP flow (`email`, `code`, `newPassword` via `/auth/forgot-password` + `/auth/reset-password`) |

### 3. RBAC (`/me/permissions`, `/roles`, `/users/{id}/roles`)
| Area | Mock | Backend |
|---|---|---|
| **Role Codes** | `'OWNER' \| 'ADMIN' \| 'MANAGER' \| 'TEAM_LEAD' \| 'MEMBER' \| 'GUEST' \| 'VIEWER'` | `rbac.Role` objects with `{ id, orgId, name, description, isSystem, permissions: RolePermission[] }` |
| **Permissions** | Hardcoded TypeScript functions (`canManageProjects`, etc.) | `GET /me/permissions` returns `rbac.EffectivePermissions`: `{ userId, orgId, roles: UserRoleAssignment[], permissions: [{ resource, action, scope }] }` |

### 4. Organization (`/departments`, `/teams`, `/groups`, `/programs`)
| Entity | Mock | Backend |
|---|---|---|
| **All Org Entities** | Embedded `memberIds: string[]`, no `archivedAt` | No `memberIds` array on list/detail! Members are fetched/mutated via `GET/POST/DELETE /{entity}/{id}/members`; includes `memberCount`, `createdAt`, `updatedAt`, `archivedAt`; update uses `archive: boolean`. |
| **Team** | `crossDepartment?: boolean` | `org.Team` `{ id, orgId, departmentId, name, description, leadId, memberCount, createdAt, updatedAt, archivedAt }` |
| **Program** | `code`, `tracks: string[]`, `projectIds`, `leadId` | `org.Program` `{ id, orgId, name, description, startDate, endDate, status, memberCount, createdAt, updatedAt, archivedAt }` (`startDate`/`endDate` are `YYYY-MM-DD`). |

### 5. Projects & Milestones (`/projects`, `/project-categories`)
| Entity | Mock | Backend |
|---|---|---|
| **Project** | `category: string`, `teamIds: string[]`, `members: ProjectMember[]`, `workflowId`, `healthOverride`, `healthNote`, `estimatedHours`, `tags`, `noExternalAi`, `programId`, no `version` | `projects.Project` `{ id, orgId, key, name, description, categoryId, ownerId, teamId, departmentId, completionRule, visibility, status, startDate, endDate, taskCount, completedTaskCount, percentComplete, version, createdAt, updatedAt, archivedAt }` |
| **ProjectMember** | `{ userId, projectRole }` | `{ userId, orgId, projectId, fullName, email, roleId, roleName, addedAt }` |
| **Milestone** | `title`, `linkedTaskIds`, `ownerId`, status `'PLANNED' \| 'IN_PROGRESS' \| 'COMPLETED' \| 'AT_RISK'` | `projects.Milestone` `{ id, orgId, projectId, name, description, dueDate, status, taskCount, completedTaskCount, percentComplete, createdAt, updatedAt }` |

### 6. Tasks & Collaboration (`/tasks`)
| Entity | Mock | Backend |
|---|---|---|
| **Task Status** | `statusId`, `statusName`, `statusCategory` (`'TO_DO' \| 'IN_PROGRESS' \| 'IN_REVIEW' \| 'BLOCKED' \| 'DONE'`) | `status: string` (`TODO`, `IN_PROGRESS`, `BLOCKED`, `DONE` — note `TODO` vs `TO_DO`, and `IN_REVIEW` is not listed in `/tasks` filter description) |
| **Task Fields** | `labels`, `skillTags`, `blockedByIds`, `blocksIds`, `attachments`, `links`, `accountableOwnerId`, `assignedGroupRef`, `watcherIds` | `tasks.Task` `{ id, orgId, projectId, projectKey, seq, key, parentId, depth, title, description, priority, status, milestoneId, startDate, dueDate, estimateHours, assignMode, sourceRefId, includeLateJoiners, progress, isOverdue, version, createdBy, createdAt, updatedAt, archivedAt, assignees }` |
| **AssignMode** | `'ONE' \| 'SELECTED' \| 'GROUP'` + `assignedGroupRef` | `mode` in `ONE \| SELECTED \| TEAM \| GROUP \| PROGRAM \| ROLE \| PROJECT`, `targetId`, `userId`, `userIds`, `includeLateJoiners` |
| **TaskAssignee** | `{ taskId, userId, status, progress, source, withdrawnAt }` | Adds `orgId`, `fullName`, `email`, **`completedAt`**, `createdAt`, `updatedAt` (crucial for Phase 4 "Completed late" badges!) |
| **ChecklistItem** | `{ id, text, done }` | `{ id, orgId, taskId, title, isDone, position, createdAt, updatedAt }` |
| **Comment** | `{ id, taskId, authorId, body, createdAt, reactions }` | `{ id, orgId, taskId, userId, authorName, parentId, body, mentions, createdAt, updatedAt }` |

### 7. Work Logs, Time Entries & Periods (`/work-logs`, `/time-entries`, `/work-periods`)
| Entity | Mock | Backend |
|---|---|---|
| **WorkLog** | `statusUpdate`, `channel`, `periodLocked`, `billable` | `worklogs.WorkLog` `{ id, orgId, taskId, taskKey, taskTitle, userId, userName, logDate, activity, hours, status, blockers, links, version, createdAt, updatedAt }` (`PATCH` requires `version`) |
| **TimeEntry** | Local React timer state only | `worklogs.TimeEntry` `{ id, orgId, taskId, taskKey, userId, startedAt, endedAt, durationMinutes, billable, note, version, createdAt, updatedAt }` |
| **WorkPeriod** | Single store enum `evaluationPeriodStatus` | `worklogs.WorkPeriod` `{ id, orgId, name, startDate, endDate, status, lockedAt, lockedBy, reopenReason, version, createdAt, updatedAt }` |

### 8. Notifications & Audit
| Entity | Mock | Backend |
|---|---|---|
| **NotificationItem** | `type`, `read: boolean`, `taskId`, `taskKey`, `channel` | `notifications.NotificationItem` `{ id, orgId, userId, kind, eventType, channel, title, body, entityType, entityId, isSecurity, metadata, readAt, createdAt }` (`readAt` timestamp instead of `read` boolean) |
| **AuditLogEntry** | `id: string` (`EVT-90412`) | `audit.AuditLogRecord` (`id: integer`, includes `orgId` and `requestId`) |

---

## (c) Backend Routes That Have No Frontend Screen Yet

1. **Auth**
   - `POST /auth/register` — Self-registration form
   - `POST /auth/verify-otp` & `POST /auth/resend-otp` — 6-digit email OTP verification screen with 60s resend cooldown timer
2. **Work Periods & Time Entries (Dedicated Management)**
   - `GET /work-periods`, `POST /work-periods`, `PATCH /work-periods/{id}` — Admin/Manager UI to create, finalize, or reopen work-log periods (currently locking was coupled to `/evaluation`)
   - `GET /time-entries`, `POST /time-entries`, `PATCH /time-entries/{id}` — Real persisted start/stop timer linked to `/work-logs`
3. **Project Categories**
   - `GET /project-categories`, `POST /project-categories`, `PATCH /project-categories/{id}` — Admin/Manager UI to manage project categories/tracks (currently hardcoded strings in `<select>`)
4. **Penalties (Phase 4)**
   - `GET /me/penalties` — Member "My penalties" screen
   - `GET /penalties`, `POST /penalties/{id}/apply`, `POST /penalties/{id}/waive` — Evaluator penalties review & action screen
   - `GET /penalty-policies`, `POST /penalty-policies`, `PATCH /penalty-policies/{id}` — Admin penalty policy management screen

---

## (d) Late-Submission Penalty Feature Gap (Phase 4 Analysis)

The current frontend has **zero** penalty support. Comparing the existing codebase against `docs/openapi.yaml` (`penalties.*`):

1. **Missing Member View ("My penalties"):** Needs a dedicated view backed by `GET /me/penalties` (`MyPenaltiesPage`: `items: MyPenalty[]`, `visibility`, `page`, `pageSize`, `total`). `MyPenalty` provides `taskKey`, `taskTitle`, `daysLate`, `amount`, `status` (`PROPOSED`, `APPLIED`, `WAIVED`), `kind`, `isProvisional`, `exemptionReason`, `waiveReason`. Must explain calculation in plain language and handle `403` or empty list neutrally based on `visibility`.
2. **Missing Task Overdue / Completed-Late Badges:** `Task` now returns `dueDate`, `isOverdue`, and `assignees[].completedAt` + `assignees[].status`. Current UI only shows a plain `Overdue` text label using a hardcoded `TODAY_ISO = '2026-11-30'` and parses dates with `new Date("YYYY-MM-DD")`. Must replace with timezone-safe `Africa/Addis_Ababa` calendar-date comparisons (no `new Date("YYYY-MM-DD")` shifts) and icon+text badges for **Overdue** and **Completed late** (and due-soon warnings before deadline).
3. **Missing Evaluator View:** Needs a permission-gated screen backed by `GET /penalties` (filters: `projectId`, `userId`, `status`, `sort`, `dir`, `page`, `pageSize`), `POST /penalties/{id}/apply`, and `POST /penalties/{id}/waive` (`WaivePenaltyInput: { reason }`). Waive must require a written reason before enabling submit, confirm before applying/waiving, refresh rows after action, and handle `403/404/409/422` cleanly.
4. **Missing Admin Policy View:** Needs `GET /penalty-policies`, `POST /penalty-policies`, `PATCH /penalty-policies/{id}` (`PenaltyPolicy` has `name`, `mode`, `amount`, `graceHours`, `maxPenalty`, `appliesToType`, `appliesToId`, `active`, `isDefault`, `version`). `PATCH` requires `version` (409 handling). Must clearly warn admins that a policy only takes effect once `active` is enabled.
5. **Confidentiality & Notifications:** Penalty notifications arrive via `GET /me/notifications` (`kind` / `entityType`). Must **never** log penalty amounts, pass them in URL query params, or display confidential totals in toast messages.

---

## (e) Proposed API Layer & Proxy Structure

Because auth refresh cookies are `httpOnly`, `Secure`, and `SameSite=Lax`, browser requests to `https://wmp-1.onrender.com` from `http://localhost:3000` (or another frontend domain) will **not** send cookies cross-site. We will use Next.js's built-in **same-origin proxy** via `rewrites()` in `next.config.ts` (forwarding `/api/v1/:path*` → `${API_PROXY_TARGET}/api/v1/:path*`) so all browser requests go to relative `/api/v1/...` with `credentials: 'same-origin'`.

```text
wmp-frontEnd/
├── next.config.ts                 # Same-origin rewrite: /api/v1/:path* -> ${API_ORIGIN}/api/v1/:path*
├── .env.example                   # API_ORIGIN=https://wmp-1.onrender.com (no secrets)
├── docs/
│   ├── frontend-integration-plan.md
│   └── openapi.yaml               # Local snapshot from backend for openapi-typescript codegen
└── src/
    ├── lib/
    │   ├── api/
    │   │   ├── generated/
    │   │   │   └── schema.ts      # Auto-generated via openapi-typescript
    │   │   ├── client.ts          # Fetch wrapper: Bearer token (memory), single-flight /auth/refresh,
    │   │   │                      # 60s timeout, 3s cold-start banner callback, GET-only retry,
    │   │   │                      # X-Request-Id, ProblemDetail {code,status,title} normalization
    │   │   ├── auth.ts            # /auth/* & /me/* endpoints
    │   │   ├── org.ts             # /departments, /teams, /groups, /programs, /users
    │   │   ├── projects.ts        # /projects, /project-categories, /milestones
    │   │   ├── tasks.ts           # /tasks, /assignees, /checklists, /comments, /history
    │   │   ├── workLogs.ts        # /work-logs, /time-entries, /work-periods, /me/missing-logs
    │   │   ├── notifications.ts   # /me/notifications, /me/notification-prefs
    │   │   ├── dashboards.ts      # /dashboards/me, /dashboards/projects/{id}
    │   │   ├── penalties.ts       # /me/penalties, /penalties*, /penalty-policies*
    │   │   ├── admin.ts           # /roles, /audit, /imports
    │   │   └── queryKeys.ts       # Centralized TanStack Query keys
    │   ├── auth/
    │   │   ├── tokenStore.ts      # In-memory only access token + session bootstrap state
    │   │   └── permissions.ts     # Evaluates GET /me/permissions (resource/action/scope)
    │   └── utils/
    │       └── dates.ts           # Pure string/Intl Africa/Addis_Ababa helpers (no TZ off-by-one)
    └── components/
        └── feedback/
            ├── ColdStartNotice.tsx # "Waking up the server..." after 3s
            ├── ToastHost.tsx       # Accessible notifications without confidential data
            └── ErrorBoundary.tsx
```

---

## Back-End Requests (Read-Only — Do Not Modify Back End Yourself)

1. **`GET /ready` returned `503 Service Unavailable`** on `https://wmp-1.onrender.com/ready` while `/health` returned `200 OK`. Please verify PostgreSQL connectivity / migrations on Render before Phase 1 testing.
2. **Swagger / OpenAPI endpoints return `404`** on `https://wmp-1.onrender.com` (`/openapi.json`, `/api/v1/openapi.json`, `/api/v1/openapi.yaml`, `/swagger/index.html`). Either enable the Swagger route in Render or confirm that `docs/openapi.yaml` on `main` is always kept in sync for type generation.
3. **Admin user invitation endpoint (`POST /users` or `POST /auth/invite`)**: Currently only self-signup (`POST /auth/register` + OTP) exists in `openapi.yaml`, so admins cannot invite a user with a pre-assigned role from `/admin/users`.
4. **Enum documentation in `openapi.yaml`**: Fields like `PenaltyPolicy.mode`, `PenaltyPolicy.appliesToType`, `MyPenalty.visibility`, `MyPenalty.kind`, `MyPenalty.status`, `Task.status`, `Project.visibility`, and `Project.completionRule` are typed as plain `string` without formal `enum:` lists in `openapi.yaml`. Adding explicit `enum` values will make generated TypeScript types exact.

---

## (f) Questions for You (Please Answer Before Phase 1)

1. **Swagger/OpenAPI URL on Render & `/ready` 503:** Since `/openapi.json` and `/swagger` currently return `404` on `https://wmp-1.onrender.com` (and `/ready` returns `503`), should I generate TypeScript types from the backend repo's `docs/openapi.yaml` for Phase 1 while you check Render's `ENABLE_SWAGGER` / DB readiness?
2. **Self-Registration vs. Admin Invite:** Because `openapi.yaml` only has `POST /auth/register` -> `POST /auth/verify-otp` (and no admin invite endpoint), should `/invite/[token]` redirect to `/register` (or be hidden), and should the "Invite User" button on `/admin/users` be hidden until an invite endpoint exists?
3. **Existing Placeholder Screens Without Backend Routes:** For screens whose backend modules do not exist yet (`evaluation/*`, `ai/*`, `telegram/*`, `portfolios`, `docs`, `workflows`, `automation`, `approvals`, `developer`), should I hide them from the sidebar navigation for now (leaving files intact in the repo) so users only see live backend-connected features?
4. **Penalty Policy Exact Enums:** From `docs/openapi.yaml`, `CreatePolicyInput` accepts `mode` and `appliesToType` as `string`, and `MyPenalty.status` / `kind` / `visibility` are `string`. What are the exact allowed enum values for `PenaltyPolicy.mode` (e.g., `FIXED`, `PER_DAY`, `PERCENT`?) and `appliesToType` (e.g., `ORG`, `PROGRAM`, `PROJECT`, `TEAM`?) so our forms match backend validation 100%?
5. **Frontend Hosting Target:** Where will you host the frontend in production (Vercel, Render Web Service, or Docker behind Caddy/Nginx)? This determines whether `next.config.ts` `rewrites()` alone handles the `/api/v1/*` proxy or if we should also add `vercel.json` / Caddy rewrite rules.
