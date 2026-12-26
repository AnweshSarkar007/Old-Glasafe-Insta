# Feature dependency matrix

Locations refer to `frontend/glatask.html` unless stated otherwise. Risk reflects how many other behaviors share the code, not a measured defect rate.

| Feature | File | Function | Called by | Shared with | Potential side effects | Risk |
|---|---|---|---|---|---|---|
| Sidebar and section navigation | glatask.html:401-444,989 | `updateMenuControls`, `closeTaskMenu`, `showSection` | Toggle, scrim, Escape, section buttons | All views | Layout state, focus, API refresh, tab-cue writes | High |
| Initial load and post-write refresh | glatask.html:857 | `loadAll` | Startup, create, actions | All views, notifications | Rebuilds options, refreshes loaded views | High |
| My Tasks | glatask.html:536,1004 | `renderMyTasks`, `loadMyTasks` | Startup, section click, action | Detail, timer, cues | DOM replacement, duplicate reads | High |
| Assigned by Me | glatask.html:571,785 | `renderAssignedByMe`, `loadAssignedByMe` | Section click, `loadAll` | Assignment shortcut, summary | Full table/summary redraw | Medium |
| Assign Task | glatask.html:471,878,915,1277 | `renderAssignmentPreview`, `populateForm`, `filterRecipients`, submit handler | Inputs, open form, `loadAll` | Context, workload, recipient picker | Form option refresh and workload request | High |
| Team Tasks | glatask.html:590,1013 | `renderTeamTasks`, `loadTeamTasks` | Section click, filters, `loadAll` | Detail, context | Filter race may overwrite newer result | High |
| Team Workload | glatask.html:597,742 | `renderWorkload`, `loadWorkload` | Section click, filters, one-second interval | Assign Task, summaries | Repeated DOM redraw while running | High |
| To Approve | glatask.html:672,699,769 | `renderApprovals`, `renderApprovalDetail`, `loadApprovals` | Section click, selection, actions | Detail, cues | Selection redraw and refresh | Medium |
| Detail and execution | glatask.html:1032,1072,1099 | `openDetail`, `performAction`, `openSubmissionDialog` | Task buttons and dialogs | My Tasks, Team Tasks, approvals | Writes and broad refresh through `loadAll` | High |
| Notifications and history | glatask.html:708,800,822,844 | `renderNotifications`, `loadNotifications`, `loadNotificationHistory`, `loadTabCues` | Startup, panel, pagination, `loadAll` | Sidebar cues, task detail | Paging reads and cue updates | Medium |
| Global header and auth | premium-ux.js:121,137,191; session-guard.js | `fetchCurrentUser`, `applyNavAccess`, `requireAuth` | Page startup, shared nav | All Glasafe pages | Shared link visibility and redirect behavior | High |
| Generic button feedback | glatask.html:1502 | click and key handlers | Every enabled task button | All controls | Layout reads and forced reflow | Medium |

Server dependencies are `backend/server.js:963-1210` and `backend/services/glaTaskCore.js`. Core tables are `employee_users`, `gla_tasks`, manager memberships, time sessions, submissions, events, and notifications. Browser reads and writes follow role checks and RPC boundaries described in `docs/GLATASK_CODE_MAP.md`.

```mermaid
flowchart TD
  Header[Shared Glasafe header and PremiumUX] --> Page[GlaTask page]
  Guard[session-guard.js] --> Page
  Page --> Nav[showSection]
  Nav --> Views[Six GlaTask views]
  Nav --> Cues[Tab cues]
  Views --> Loaders[View loaders and renderers]
  Loaders --> Api[PremiumUX.apiJson]
  Page --> All[loadAll]
  All --> Loaders
  All --> Notifications[Notifications]
  Actions[Task actions and submission] --> All
  Api --> Routes[Express GlaTask routes]
  Routes --> Core[glaTaskCore]
  Core --> DB[(Supabase GlaTask tables and RPCs)]
  Timer[One-second interval] --> Workload[renderWorkload]
  Workload --> Views
```
