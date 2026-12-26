# GlaTask code map

Use this page to trace a GlaTask change through the code. The workflow and product rules remain documented in [CLAUDE.md](../CLAUDE.md) and [PROJECT_BRAIN.md](../PROJECT_BRAIN.md); manual SQL rollout and recovery remain in [GLATASK_ROLLOUT.md](GLATASK_ROLLOUT.md).

## Request paths

The UI is `frontend/glatask.html`; its authenticated JSON routes are registered in `backend/server.js`. Most read and shaping logic is in `backend/services/glaTaskCore.js`. Reads use the service-role Supabase client directly; writes use restricted database RPCs.

`GET /api/glatask/context` returns the current request's authenticated `safeUser` projection as `portalUser` for the shared navigation visibility filter. The GlaTask page uses that projection rather than making a duplicate `/api/auth/me` request; it retains the shared endpoint as a fallback if Context fails.

| UI area | API | Service / persistence |
|---|---|---|
| Page setup and Assign Task context | `GET /api/glatask/context` | `getContext` → `employee_users`, `gla_task_manager_memberships` |
| My Tasks | `GET /api/glatask/my-tasks` | `myTasks` reads `gla_tasks`, `employee_users`, and open `gla_task_time_sessions` |
| Assigned by Me | `GET /api/glatask/assigned-by-me` | `assignedByMe` reads giver-owned tasks, submissions, sessions and employee names |
| Assign Task | `POST /api/glatask/tasks` | `write` calls `gla_task_write`; task, membership, audit and notification records |
| Team Tasks and task detail | `GET /api/glatask/team-tasks`, `GET /api/glatask/tasks/:id` | `teamOverview`, `taskDetail` → `gla_tasks`, `employee_users`, `gla_task_time_sessions`, `gla_task_submissions`, `gla_task_events` |
| Task actions (timer, submit, review, edit, reassign, close, comments, admin corrections) | `POST /api/glatask/tasks/:id/actions` | `write` → `gla_task_write`; affected task, session, submission, event, and notification records |
| Team Workload | `GET /api/glatask/workload` | `workload` authorises task rows and separately returns the viewer's authorized active employee/category roster; the route returns full filtered summaries and paginated rows |
| To Approve | `GET /api/glatask/approvals` | `approvals` → `gla_tasks`, `gla_task_submissions`, `employee_users` |
| Notification panel and history | `GET /api/glatask/notifications`, `GET /api/glatask/notifications/history`, `POST /api/glatask/notifications/read` | `notifications`, `notificationHistory`, `markNotificationsRead` use recipient-scoped `gla_task_notifications` |
| Unseen sidebar cues | `GET /api/glatask/tab-cues`, `POST /api/glatask/tab-cues/read` | `tabCues`, `markTabEventsSeen` → `gla_task_notifications`, related `gla_tasks`; marking seen uses `gla_task_mark_tab_events_seen` |
| GlaTask role and membership administration | `POST /api/glatask/admin/config` | Route calls `gla_task_admin_config` directly → `employee_users`, `gla_task_manager_memberships`, `gla_task_events` |
| Due and overdue reminders | No page request; independent server timer runs every minute | `emitDueReminders` calls `gla_task_emit_due_reminders` to write deduplicated notifications |

## Refresh and SQL locations

GlaTask does not use Socket.IO, polling, or event-driven refresh. Opening a section reloads its current data; task actions refresh the signed-in user's already loaded views. Durable task state and notifications are stored in Postgres.

- `backend/sql/create_gla_tasks.sql` defines the six workflow tables and protected employee role columns. Legacy installs use `backend/sql/migrations/20261207_gla_task_workflow.sql` instead.
- `backend/sql/gla_task_write_rpc.sql` defines task transitions, notification/read-state helpers, and reminder generation.
- `backend/sql/gla_task_admin_config_rpc.sql` defines role and membership administration.

All SQL changes are manually applied. See [GLATASK_ROLLOUT.md](GLATASK_ROLLOUT.md) before any schema or RPC rollout.

The request-local `projectRoster` helper supplies Context, Team Tasks, Team Workload and assignment eligibility from one membership snapshot. Context keeps the resulting projections separate: `teamPeople` classifies functional subgroup membership and manager head categories, `recipients` is the role-scoped assignment candidate list, and `assignableCategories` exposes only categories granted by active `can_assign_tasks` permissions. Team Workload options come from the same authorized active roster even when no task rows exist, and the selected category narrows those options. Missing `can_assign_tasks` fails with an actionable 503 instead of silently granting access. Assignment writes remain checked by `gla_task_write`; the response projection only controls the choices shown in the page.
