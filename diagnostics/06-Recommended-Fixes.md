# Recommended fixes for later approval

Items 2 and 3 were implemented on 2026-12-20. See `04-Performance-Report.md` for the measured comparison. Other items remain recommendations.

The audit made no application changes. Order the potential work by observed code risk and cross-feature reach.

1. Measure baseline behavior with the local fixture and the diagnostic logger. Capture network, DOM mutation, long task, and heap trends.
2. Guard the one-second workload renderer so hidden views do not rebuild DOM. Keep visible running effort and task-detail timers accurate.
3. Add request ordering for Team Tasks and filter-aware handling for Workload. Preserve current pagination and error messages.
4. Separate section selection from data freshness and cue writes. Keep the existing permissions and Sunday restrictions.
5. Narrow `loadAll` refreshes after mutations using explicit invalidation for affected views. Confirm notifications and counts after each action.
6. Consolidate GlaTask layout rules and measure header geometry at breakpoints and zoom levels.
7. Replace the generic forced-reflow button effect after a Performance trace confirms it is material on target devices.

For each fix, use the existing focused GlaTask frontend/API suites and a browser interaction trace. Assess changes against My Tasks, Assigned by Me, Assign Task drafts, Team Tasks filters, Workload, approvals, notifications, task detail, and mobile navigation. SQL, auth, and live data are outside this diagnostic task.
