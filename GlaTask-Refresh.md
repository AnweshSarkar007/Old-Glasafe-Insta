# Investigate and fix GlaTask refresh latency

Work in the current GlaSafe repository. Diagnose why GlaTask startup sometimes slows down across browser refreshes, fix the proven cause within GlaTask, and verify correctness and performance. Execute the work through testing and reporting. Do not stop at a plan. Preserve all existing functionality and business logic.

## Starting evidence

Three normal browser refresh screenshots showed the following Chrome Network durations in milliseconds. They were captured after refresh. They are neither a controlled before/after benchmark nor proof of cumulative degradation.

| Request shown | Run 1 | Run 2 | Run 3 |
|---|---:|---:|---:|
| glatask.html | 230 | 393 | 347 |
| context | 733 | 1070 | 1570 |
| my-tasks | 1050 | 951 | 1320 |
| notifications?limit=15&offset=0 | 654 | 740 | 743 |
| read | 415 | 461 | 436 |
| tab-cues | 631 | 704 | 661 |

Start with context, then my-tasks. Context increased by 837 ms. The other endpoints did not all slow down on every refresh. Verify the full URL, method and initiator for the ambiguous read entry. It could be a tab-cue operation. Do not assume it marks notifications read. The screenshots show five API rows per run. They cannot reveal internal query counts, request overlap, or time until usable UI. The original screenshots are optional.

## 1. Scope protections

- Read relevant AGENTS.md files, inspect git status and project scripts, and preserve uncommitted work. Find the actual frontend, Express routes, handlers, middleware, services, data access and tests. Follow the existing HTML, CSS, vanilla JavaScript and Express architecture.
- Limit edits to GlaTask-specific paths or clearly isolated GlaTask branches of mixed files, plus focused tests and diagnostics. Inspect shared code read-only where possible. No changes to other portals, global middleware, shared authentication behavior, global Supabase client settings, database schema, indexes, RLS, permissions, public API contracts, infrastructure or dependencies. No deployment.
- Preserve user identity, session checks, role and roster rules, task visibility and ordering, all permissions, notifications, unread counts, read acknowledgements, audit and write semantics. Keep the authenticated profile display and existing context-based permission gates. Never show restricted data while waiting for context.
- Preserve page layout, navigation, sidebar, responsive behavior, task timers, panel state, filters, pagination, lazy loading, refresh after mutations and error/retry behavior. No redesign, broad refactoring or unrelated optimizations.
- Use an approved local or isolated test environment and synthetic accounts. Verify the database target before running repeated refreshes. Localhost can point to live Supabase, and a refresh may update read state. Do not run automated refresh loops against production or real employee accounts. Do not share secrets, cookies, request bodies, personal data, task details, notification IDs, SQL values or a full HAR.

## 2. Trace the real startup path

Find frontend/glatask.html or its current equivalent. Search for loadAll, showSection, loadTabCues, markTabEventsSeen, loadNotifications, loadWorkload, apiFetch and apiJson. Follow the actual code even if names changed.

1. Map browser navigation through session validation, profile rendering, context, My Tasks, notifications, tab cues and any read acknowledgement. Include DOMContentLoaded, load, pageshow, focus, visibility, service worker and retry paths if present. Show who starts each request, what it waits for, and what blocks the page from becoming usable.
2. Check for duplicate startup calls, stale responses, unnecessary rerenders and hidden-section work. Distinguish normal reloads, same-document section changes and back/forward cache restores. A full document reload usually replaces its JS environment. Do not infer browser listener accumulation from slower timings alone.
3. Trace each server route from the earliest measurable boundary through auth, user lookup, roster, permission evaluation, database calls, retries, serialization, ETag/304 handling and response finish or premature close. Identify shared reads, sequential independent work, N+1 queries and repeated client setup. Determine what actually executes on a 304. Do not disable caching or remove revalidation to change the numbers.
4. Inspect existing performance flags and logs, including GLATASK_PERF and X-GlaTask-Trace if present. Verify which endpoints they cover. Reuse working instrumentation. Do not assume notification tracing covers context.

## 3. Measure before changing behavior

Use temporary GlaTask-only instrumentation, off by default, with a monotonic clock and isolated per-request trace IDs. Use identical measurement settings before and after. Do not modify normal response bodies or introduce global hooks. Correlate browser and server records using existing tracing or a local diagnostic-only mechanism. Avoid extra network calls or CORS preflights from tracing.

Collect a small sanitized record per navigation and request.

- Browser — navigation number, relative start, endpoint and method, initiator, status, queueing, connect time where available, wait for first byte, download, total duration, cache status, cancelled requests and overlapping calls. Record when the name appears, context is applied, My Tasks is rendered and authorized controls become usable. Use the same visible readiness criteria before and after. Do not use a loading spinner or HTTP completion alone as readiness.
- Server — trace ID, route, start offset, elapsed time, status, finish vs premature close, active GlaTask requests, pending downstream operations, and whether downstream work continued after a disconnect. Count outstanding work until it actually settles. Guard cleanup against double-counting finish and close events. A normal close alone does not establish a cancellation.
- Data access — label each actual awaited call, start/end offsets, attempt count, repeated equivalent operations and duration. Record retry/backoff, connection wait and query execution separately where observable. Time actual execution of Supabase builders. Distinguish remote round-trip time from SQL time. Inspect pool metrics only if a pool exists and is accessible. Do not assume a direct Postgres connection when using Supabase HTTP.
- Resources — sample process RSS, heap, event loop delay, CPU, and counts of relevant handlers, timers and pending requests before the run, during it and after idle recovery. Avoid expensive per-request profiling and unbounded diagnostic buffers. Compare settled measurements across repeated batches. A single heap increase is insufficient evidence of a leak.
- Report the critical path and unattributed time. Account for nested and concurrent work without summing overlapping durations. If shared middleware runs before the measured route, label the gap honestly.

## 4. Reproduce under controlled conditions

Use existing test tooling or browser automation if available. Hold the test user, role, permissions, data volume, server build, machine, network throttling and browser cache settings constant. Use ordinary reloads with DevTools Disable cache unchecked for the main experiment. Record changes in unread state or reset the isolated fixture between comparable batches. Separate cold and warm runs.

| Test | Procedure | What to observe |
|---|---|---|
| A. Baseline | Start the local test server once. Measure first navigation and one settled warm reload. | Startup overhead and warm baseline |
| B. Spaced | Run 10 normal reloads. Wait for startup work to settle, then allow 15 seconds before the next reload. | Drift without overlapping work |
| C. Rapid | Run 5 reloads at fixed 2-second start intervals without awaiting previous readiness. Let the final navigation complete. | Cancelled requests and outstanding server work |
| D. Recovery | Keep the same process alive, wait 60 seconds after traffic settles, then perform 3 spaced reloads. | Whether latency and resource counts recover |
| E. Controlled overlap | If 2 seconds caused no overlap, use a test-only delayed response or mocked dependency to force overlap. | Lifecycle and stale-result correctness only |

Record every run, including cancelled navigations. Never count cancelled loads as fast successes. Compare first and last settled runs, median, range, request counts, peak concurrency and idle counts. Repeat suspicious batches in a different order to check for network or warm-up effects. If useful, compare a fresh test-server process with a fresh browser session separately. Do not claim causation from restarting both together.

## 5. Fix only what evidence supports

Rank the measured bottlenecks and test one change at a time. Use the smallest change that removes the cause and preserves behavior.

- If the frontend triggers identical concurrent reads, deduplicate only equivalent requests within the same authenticated session, section, filters, page and data version. Clear pending state on success, rejection, abort and session change. Preserve intentional reloads, post-write reads, distinct cue updates and retry behavior.
- If stale work overlaps navigation, guard late rendering and cancel only safe obsolete reads where supported. Verify whether cancellation propagates to downstream work. Never abort a shared request still needed by another consumer. Never drop or replay acknowledgements, writes, audit events or notification actions.
- If server-side work grows, fix the exact lifetime or cleanup bug on success, failure and disconnect. Keep process-wide and request-scoped resources distinct. Do not hide a leak with process restarts, forced garbage collection or higher limits.
- If repeated database lookups dominate, reuse equivalent results only within the same authorized request and freshness boundary. Preserve necessary rechecks. Parallelize bounded independent reads only after authorization and prerequisites succeed, retaining error semantics, roster completeness, ordering and consistency. Measure the effect on peak load.
- If latency is external or shared, document the measured boundary and residual uncertainty. Do not add cross-user caches, bypass authorization, delay required work, change polling intervals, suppress errors or change shared systems to improve a benchmark. If a necessary fix lies outside GlaTask, describe it separately without applying it.
- If repeated reloads show no cumulative slowdown, say so. Distinguish normal variation from a repeatable slow operation. Fix a separately proven GlaTask bottleneck if available. Do not invent a root cause or force a code change.

## 6. Verify the fix and deliver evidence

Repeat A–D under comparable conditions. Run existing tests and add focused regression coverage for the demonstrated failure. Include delayed/out-of-order responses, rapid navigation, aborts, failed reads followed by retry, permission denial and logout or user switch. Verify no stale data reaches a different session.

Confirm identical role-specific visibility for representative employee, manager and admin fixtures, roster contents, filters, pagination, notifications, tab cues and read state. Verify profile and shell timing, My Tasks, Assigned by Me, Assign Task, To Approve, Team Tasks, Team Workload and other existing GlaTask sections. Keep approvals lazy and avoid new hidden-section requests. Confirm task actions still refresh affected data, running timers remain accurate and no new startup calls occur. Inspect the diff for cross-portal impact, run git diff --check and relevant smoke tests. Remove temporary probes unless a minimal opt-in diagnostic is needed for reproduction. Test again with tracing disabled.

Return a concise report with these items.

1. Verdict on progressive slowdown, with evidence for spaced, rapid and recovery runs. Explain what is proven and what remains uncertain.
2. Root cause with actual function names, file locations, execution sequence, measured contribution and why the fix works.
3. Before/after table by scenario and endpoint showing sample counts, median, range, request/query counts, cancelled work, time to usable UI and resource recovery. Keep historical screenshot figures separate.
4. Changed files, tests run and results, unverified behavior, remaining risks and how to revert only your changes.
5. Exact Windows PowerShell commands to reproduce using the repository's actual startup scripts. Include how to enable and disable diagnostics, where to find sanitized logs, and how to match a browser request with a server trace.

If live Supabase access is blocked by EACCES, authentication is unavailable or a safe test environment is missing, continue code inspection and deterministic local tests. Provide a runnable GlaTask-only diagnostic and precise local collection steps for the missing evidence. Clearly label simulated results. Do not request credentials or a full HAR. Report the smallest sanitized trace needed to finish the investigation. Do not claim a live speedup without live measurements.
