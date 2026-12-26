# Performance report

## Measurement status

No authenticated, isolated browser session was available for a safe full portal run. The repository includes Playwright and jsdom tests. `diagnostics/benchmark.js` measures a synthetic jsdom scenario with mocked API responses, 20 section switches, and 60 one-second timer callbacks. Browser paint time, network latency, and memory growth remain unverified. The standalone browser tool and repeatable local procedure are in `glatask-debug.js` and `07-Manual-Testing-Guide.md`.

## Before-and-after synthetic measurements

Baseline was captured before the application edit. The final run used the same 20 alternating Workload and Team Tasks switches followed by 60 timer callbacks while Team Tasks was visible. Timing uses Node `performance.now()` around each click and one event-loop settle. This is jsdom execution time, not browser navigation paint time.

| Measure | Before | After | Interpretation |
|---|---:|---:|---|
| Workload API reads in 20 switches | 10 | 10 | No reduction in this alternating sequence |
| Team Tasks API reads in 20 switches | 10 | 10 | No reduction in this alternating sequence |
| `renderWorkload` calls | 70 | 10 | 60 hidden idle redraws removed |
| Workload table `innerHTML` writes | 70 | 10 | 60 hidden idle reconstructions removed |
| `renderTeamTasks` calls / table writes | 10 / 10 | 10 / 10 | Unchanged |
| Mean section click and settle | 6.73 ms | 8.24 ms | No demonstrated speed improvement; run-to-run variance applies |
| 95th percentile section click and settle | 13.88 ms | 16.97 ms | No demonstrated speed improvement |
| Timers registered on startup | 1 | 1 | No new interval |
| Listener registrations on startup | 98 | 98 | Same synthetic initialization count |

The final benchmark also measured 60 visible timer ticks. It observed zero `renderWorkload` calls and zero table `innerHTML` writes during those ticks while running-time text continued to update. This visible-tick case was added after the baseline capture, so it has no measured before value. Focused tests verify 20 additional section switches register no new interval or listener.

## Modified files and functions

| File | Functions or content changed | Purpose |
|---|---|---|
| `frontend/glatask.html` | `updateVisibleWorkloadTimers`, `renderWorkload`, `loadWorkload`, `loadTeamTasks`, `loadMyTasks`, `loadAll`, `showSection`, page interval callback | Update visible time values, order responses, release request locks, and preserve mutation refreshes |
| `backend/test/glaTaskFrontend.test.js` | `deferredResponse` and delayed-response test | Verify response order, failure retry, mutation refresh, and stable registration counts |
| `diagnostics/benchmark.js` | `main` | Capture synthetic request, render, table-write, registration, and navigation counts |
| `diagnostics/01-Architecture-Audit.md`, `diagnostics/03-JavaScript-Execution-Audit.md` | Snapshot notes | Identify the original audit state |
| `diagnostics/04-Performance-Report.md` | Performance report | Record measured comparison and limits |
| `diagnostics/05-Root-Cause-Analysis.md`, `diagnostics/06-Recommended-Fixes.md` | Status notes | Distinguish implemented findings from open recommendations |
| `PROJECT_BRAIN.md` | GlaTask verified knowledge | Record implementation behavior |
| `docs/WORKLOG.md` | Dated entry | Record changes and verification |

No CSS, layout, authentication, permission, API route, or backend business-logic file was edited in this implementation.

## Baseline static performance evidence

- Before the implementation, the page's one-second interval called `renderWorkload()` whenever `workloadSummary.running_tasks > 0`, including while Team Workload was hidden. That function reconstructed cards, comparison bars, and rows. The current interval calls `updateVisibleWorkloadTimers()` instead.
- `showSection()` at `989-1002` starts reads whenever a section is selected. My Tasks and Team Tasks have no same-request guard. Workload, approvals, and Assigned by Me each keep one in-flight promise, but forced navigation still refetches after it settles.
- `loadAll()` at `857-876` refreshes context, tasks, notification cues, and any previously loaded secondary views after writes. It can add work proportional to the number of views visited in the session.
- The generic button animation at `1506-1521` reads geometry and forces reflow on every button click. The cost depends on DOM size and device speed.
- Team Tasks and My Tasks replace table body HTML on rendering. Workload rebuilds multiple containers. Actual paint cost remains unmeasured.

The focused offline frontend suite passed 16 of 16 tests using `node --test --test-isolation=none backend/test/glaTaskFrontend.test.js`. It covers delayed response order, failure retry, mutation refresh, and stable timer/listener counts. It does not measure browser paint performance. The default isolated runner failed to spawn a child process in this Windows sandbox.

## Measurement worksheet

Record the same fields at baseline, after the 20 navigation and panel cycles, after 60 seconds idle, and after returning to My Tasks. Repeat three runs with a fresh reload. Use DevTools Performance and Memory tools alongside `GlaTaskDebug.summary()`.

| Field | Baseline | After cycles | After idle | Return | Interpretation |
|---|---:|---:|---:|---:|---|
| Active listeners added since logger start | unmeasured | unmeasured | unmeasured | unmeasured | Growth suggests repeated registration |
| Active timers created since logger start | unmeasured | unmeasured | unmeasured | unmeasured | Growth suggests missing cleanup |
| Request count by path | unmeasured | unmeasured | unmeasured | unmeasured | Compare per identical interaction |
| Duplicate requests in flight | unmeasured | unmeasured | unmeasured | unmeasured | Detect overlapping reads |
| Section switch duration | unmeasured | unmeasured | unmeasured | unmeasured | Use Performance recording |
| Used JS heap after GC | unmeasured | unmeasured | unmeasured | unmeasured | Sustained multi-run growth matters |
| DOM mutations per idle minute | unmeasured | unmeasured | unmeasured | unmeasured | Shows hidden work |
| Long tasks | unmeasured | unmeasured | unmeasured | unmeasured | Points to blocking JavaScript |

Cache state, network latency, browser garbage collection, and logger overhead can change measurements. Compare three runs under the same conditions and confirm a trend in an uninstrumented Performance recording.
