# GlaTask refresh latency investigation

Date: 2026-12-22

## Verdict

The evidence does **not** establish cumulative GlaTask slowdown across spaced full-page refreshes. The page performs one normal startup sequence per document. Repeated same-document listener or timer accumulation was not found, and the controlled 10-refresh synthetic batch had no upward trend. That synthetic result does not establish that live Supabase-backed requests have no degradation.

The exact cause of the slow live API rows is **not proven**. Historical browser captures show variable response times, but they are not controlled or correlated with a current server trace. The user-provided Context/My Tasks server records used older fields and paired HTTP 200 with `outcome: "error"`; they cannot support exact attribution. A later notification-read server record (439 ms total, 219 ms operation) was not matched to a HAR response by trace ID and is only one request. It proves that this one server operation took measurable time, not that server work caused most of the browser's roughly one-second wait. Network, pre-handler queueing, browser scheduling, and the remote Supabase round trips remain unattributed.

One separate frontend wait **was** proven in an earlier GlaTask trace: Context completed at about 1,032 ms, My Tasks at 1,247 ms, and the profile name waited for both, adding about 215 ms after Context had the user. That fix was already present before this investigation: `loadAll()` now paints the authenticated profile in the Context promise continuation while task rows and permission-gated controls retain their existing wait and authorization behavior. There is no controlled post-fix live sample, so no measured before/after speedup is claimed for that fix.

This investigation found no supported additional product change: the controlled browser run did not demonstrate an accumulating frontend workload, and the live server/database cause could not be isolated safely. I added only GlaTask-specific, opt-in server spans for startup notification/tab-cue operations and response-close tracking so a future disposable-database run can separate server stages. These additions are inert unless `GLATASK_PERF=1` is set. They are diagnostics, not a live performance improvement.

## Startup path inspected

`frontend/glatask.html` calls `loadAll()` once during page initialization. A full navigation creates a new document and replaces its JavaScript listeners and timer. No GlaTask `pageshow`, focus, visibility, service-worker, or automatic reload handler starts another startup sequence. The only interval is the existing one-second timer display/update loop.

On the default My Tasks startup path, Context and My Tasks start together. Context paints the profile as soon as it resolves, while task rows and role-gated controls wait for both responses. Once those resolve, the page starts Notifications and the My Tasks seen acknowledgement; the acknowledgement then loads tab cues. These calls do not delay the initial task rows, but they add normal startup requests and server work. This path therefore shows five API requests: Context, My Tasks, Notifications, tab-cues/read, and tab-cues. A different restored/active section can add its own lazy request.

The ambiguous Network row named `read` is `POST /api/glatask/tab-cues/read`, initiated by `markTabEventsSeen("my-tasks")` after Context and My Tasks resolve. It acknowledges sidebar tab events; it is not `POST /api/glatask/notifications/read`.

The earlier profile-ready delay was a dependency in `loadAll()`: the name was rendered only after `Promise.all([contextRequest, myTasksRequest])`. The current Context promise continuation calls `renderWelcomeUser()` and applies the existing navigation permission projection before `Promise.all` resolves. This preserves the existing task and permission gates while allowing the name to appear as soon as Context returns. This was an earlier change, not a new fix in this investigation.

Each request independently passes the GlaTask auth middleware: JWT verification, a fresh active-account lookup, and role validation. Fresh per-request authorization remains necessary. The route then performs its own Supabase reads or RPC. ETag/304 revalidation still runs the Express route and its auth/data work; it is not a database-query cache.

## Controlled synthetic browser measurements

The benchmark served only the GlaTask HTML and static assets on a temporary loopback port. Playwright intercepted every `/api/**` request and returned synthetic fixtures. No Express process, Supabase instance, employee account, task, notification, or read acknowledgement was contacted. Measurements are UI-ready time from navigation start and time until the synthetic browser API work drained. For full scenarios A-D, every API fixture used the same 150 ms delay; these results measure frontend lifecycle and request sequencing, not per-endpoint server latency.

| Scenario | Samples | UI-ready median (range) | API drain median (range) | Requests / cancellations | Result |
|---|---:|---:|---:|---|---|
| A: first + warm | 2 | 2,256 ms (1,374–3,139) | 2,441 ms (1,557–3,324) | 5 per navigation; 0 cancelled | Large warm-up variance; not used as a steady-state comparison |
| B: spaced, 15 s apart | 10 | 248 ms (229–316) | 585 ms (548–634) | Each startup route ran 10 times; 0 cancelled/failed | First UI-ready 282 ms; last 250 ms; no upward drift |
| C: rapid, 2 s starts | 5 | 167 ms after final navigation | Not measured per cancelled navigation | Each startup route ran 5 times; 0 cancelled/failed | Mock responses settled before the next 2 s start |
| D: 60 s idle, then spaced recovery | 3 | 289 ms (263–791) | 600 ms (590–1,113) | Each startup route ran 3 times; 0 cancelled/failed | First 263 ms; last 289 ms; one isolated 791 ms sample |
| D repeat: fresh warm-up + 3 spaced reloads | 3 | 657 ms (264–825) | 865 ms (589–1,152) | Each startup route ran 3 times; 0 cancelled/failed | Jitter repeated, but the three values were not monotonic |
| E: forced overlap, 2 s starts / 2.5 s synthetic replies | 5 | 2,519 ms after final navigation | Not measured per cancelled navigation | 8 cancelled browser reads; 0 failed | Pending browser requests and mock responders both returned to zero |

For the settled B and D pages, each document registered 159 event listeners and one interval, and the DOM contained 500 nodes. The recheck recorded two browser long tasks, the largest 80 ms. Browser heap readings varied and are not treated as leak evidence because the browser was not forced through garbage collection. These are browser fixture observations, not production-server CPU/RSS measurements.

The rapid case did not overlap because the synthetic response delay was 150 ms, below the 2 s interval. Scenario E deliberately raised the response delay to 2.5 s; it verifies browser cancellation/cleanup behavior only. It cannot tell whether a real Supabase call continues after Express sees a disconnected browser.

There is no valid product before/after delta in this run: no behavior-changing fix was supported by the controlled evidence, and the old browser captures are not a comparable cohort to the API-stubbed browser run. A live A-D comparison remains unverified because the configured local environment points to remote Supabase and was not confirmed disposable. The table therefore reports measured synthetic scenarios and keeps the historical browser values below separate.

## Historical user-provided timings (not comparable to the synthetic run)

| Request | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| Context | 733 ms | 1,070 ms | 1,570 ms |
| My Tasks | 1,050 ms | 951 ms | 1,320 ms |
| Notifications | 654 ms | 740 ms | 743 ms |
| Read | 415 ms | 461 ms | 436 ms |
| Tab cues | 631 ms | 704 ms | 661 ms |

Context rose across three captures, but the other routes did not consistently rise. These are not an A/B or controlled cohort. The synthetic timings above use a different server (no backend) and cannot be subtracted from this table to claim a speedup. A valid live before/after server comparison is unavailable because the local environment pointed at remote Supabase and was not verified as disposable; no repeated refresh loop was sent to it.

The user also supplied older server records with fields `auth_ms`, `gla_task_user_ms`, and `route_ms`. They show that the server pipeline was a material part of those historical slow requests:

| Historical route (old server fields) | Total | Auth | Account read | Route work |
|---|---:|---:|---:|---:|
| Context | 1,331 ms | 323 ms | 221 ms | 787 ms |
| My Tasks | 1,103 ms | 327 ms | 232 ms | 544 ms |
| Notifications | 1,018 ms | 226 ms | 289 ms | 503 ms |
| Workload sample 1 | 1,370 ms | 216 ms | 202 ms | 952 ms |
| Workload sample 2 | 1,940 ms | 361 ms | 216 ms | 1,363 ms |

These records make backend/Supabase round trips the strongest lead for the high per-request wait, because authentication, account lookup, and route work together account for nearly all of each server-reported total. They are still not a proven current root cause: the server was emitting an older schema, every record said HTTP 200 with `outcome: "error"`, and the browser HAR did not contain a matching trace ID. The `route_ms` field also combines route work; it does not isolate remote request time from SQL execution or time spent in the application. The one newer notification-read record (439 ms total, 219 ms operation) is not correlated to the browser HAR either. So the evidence points to the server path as a material contributor, but does not prove it caused the apparent cross-refresh increase or most of the browser wait.

## Diagnostic changes and verification

With `GLATASK_PERF=1`, server records now include response lifecycle (`finished` or `client_closed`), active instrumented GlaTask request counts at start/end, and pending service operation names at response end. Context, My Tasks, Assigned by Me and Workload retain their existing service-read spans. Notifications, tab-cue reads and tab-cue acknowledgements now receive equivalent GlaTask-only spans. If a tracked read is still pending when the browser disconnects, the server logs a second trace-linked record when those reads drain. Trace output contains only safe operation/route labels and opaque trace IDs.

Verification completed:

- `node --check backend/server.js`, `node --check backend/services/glaTaskCore.js`, and `node --check diagnostics/glatask-refresh-benchmark.js` passed.
- Focused GlaTask API, core and frontend tests passed 105/105 on the final run. New API tests cover startup service spans, pending reads on disconnect, and post-close settling.
- The diagnostic `--quick` smoke run passed. The full synthetic A–E schedule and the recovery recheck completed with no failed fixture requests and zero pending synthetic responses at the end.
- No SQL, database data, production service, or shared/non-GlaTask portal was changed or exercised.

Not measured in this safe run: live Supabase HTTP/query time, database-side execution time, server CPU/RSS/event-loop delay, server pool metrics (the application uses the Supabase HTTP client), or downstream work from a real disconnected request. The browser heap samples do not replace those measurements. The representative employee/manager/admin end-to-end fixture matrix was not run against a database; existing focused tests passed, but that is not equivalent to the full live workflow matrix.

## Remaining evidence needed to attribute live latency

Use a disposable Supabase project with synthetic accounts and the updated local server. Confirm the server's active `.env` target is that disposable project before any repeated run. Start the server with `GLATASK_PERF=1`, keep Chrome's Disable cache unchecked, and record only the five startup requests' method, relative start, duration, wait time, status and cancellation. Match each response's `X-GlaTask-Trace` to the terminal JSON by its opaque `trace` value. Retain `total_ms`, `auth_ms`, `jwt_verify_ms`, `account_read_ms`, `gla_task_validation_ms`, `route_ms`, `spans`, `response_lifecycle`, active counts, and pending-operation labels. No request body, cookie, user/task details, IDs, or full HAR is needed.

The exact PowerShell commands are:

```powershell
# From the repository root; all API calls in this diagnostic are mocked locally.
$env:GLATASK_CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node .\diagnostics\glatask-refresh-benchmark.js
node .\diagnostics\glatask-refresh-benchmark.js --recheck
Remove-Item Env:\GLATASK_CHROME_PATH
```

For the real-server trace, first switch the local server to a **confirmed disposable** Supabase configuration. Then, in a separate PowerShell window:

```powershell
Set-Location 'C:\VSCODE\Glasafe-Glatask-Fixed-New-19122026-workspace-update-20261220\backend'
$env:PORT = '5001'
$env:GLATASK_PERF = '1'
npm start
```

Open `http://localhost:5001/glatask.html?glataskPerf=1` in Chrome. Stop with Ctrl+C. Start a normal server without tracing by removing `GLATASK_PERF` from the environment before launching it. Do not run the repeated server-backed schedule against the current unverified remote target.

To disable tracing in that PowerShell window after stopping the server:

```powershell
Remove-Item Env:\GLATASK_PERF -ErrorAction SilentlyContinue
Remove-Item Env:\PORT -ErrorAction SilentlyContinue
npm start
```

The synthetic command output is saved in `diagnostics/08-refresh-benchmark-run.txt`, `diagnostics/08-refresh-recheck-run.txt`, and `diagnostics/08-refresh-quick-after.txt`. A live run's sanitized server JSON records appear in the server terminal; Chrome's Network `Server-Timing` and `X-GlaTask-Trace` response headers provide request correlation.

## Rollback

The workspace has no `.git` directory, so no checkout/reset was used. To revert only this work, remove this report, the synthetic benchmark and its three `08-refresh-*-run.txt` outputs; remove the new API timing tests and test fake `gte` method; revert the `trackPendingRead` helper, its export, and the notification/tab-cue wrappers in `backend/services/glaTaskCore.js`; and remove the request counter/lifecycle fields, account-read tracker call, and three performance arguments from the GlaTask middleware/routes in `backend/server.js`. Remove the corresponding GlaTask diagnostic notes from `CLAUDE.md`, `PROJECT_BRAIN.md`, and this task's Worklog entry. No existing business logic needs rollback.
