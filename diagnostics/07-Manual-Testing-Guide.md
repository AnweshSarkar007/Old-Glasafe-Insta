# Safe manual performance test

Use a local Express server with synthetic or isolated test data and an account covering all six views. Avoid real task writes and production data. Open Chrome DevTools, enable Network Preserve log, and record a Performance trace. Capture a baseline Memory heap reading after garbage collection when available.

Paste `diagnostics/glatask-debug.js` into DevTools Sources as a Snippet and run it. Run `GlaTaskDebug.start()` after the page has loaded. Reload and start a fresh recording for initial load, since snippets cannot observe scripts or listeners that ran before injection. For a complete initial-load trace, use Chrome Performance recording from navigation; the logger only reports resource timing entries for scripts already loaded.

Run the following sequence on a local fixture, without submitting task actions.

1. Record initial load in DevTools Performance and Network.
2. Visit My Tasks, Assigned by Me, Assign Task, Team Tasks, Team Workload, and To Approve if the account permits them.
3. Switch among the available sections 20 times. Repeat the same pair of sections for comparable timing.
4. Open and close read-only panels and dialogs 20 times.
5. Expand and collapse the sidebar 20 times at desktop width and repeat the drawer interaction at mobile width.
6. Toggle nonpersistent filters and visual controls repeatedly, then restore their starting state.
7. Switch sections rapidly under network throttling and check whether old results overwrite current filters.
8. Leave the page idle for 60 seconds on a section other than Team Workload, with a synthetic running task if available.
9. Return to the original section and capture the final summary.

After each stage, run `GlaTaskDebug.summary()`. Run `GlaTaskDebug.stop()` and `GlaTaskDebug.export()` to download JSON, or `GlaTaskDebug.export('csv')`. Use `GlaTaskDebug.reset()` between comparable runs. Repeat three times after reload with the same cache and throttle settings. Compare request counts per identical interaction, duplicate requests, new listener and timer counts, mutation frequency during idle, long tasks, section timing, and heap after garbage collection. Use Chrome Performance and Memory panels to confirm trends without instrumentation overhead.

The logger records path templates only. It omits query strings, request bodies, responses, cookies, headers, and dynamic IDs. It wraps `fetch`, listener registration, and timers only after `start()`. It cannot count closure-local function calls or active timers/listeners created before installation. Resource timing records script downloads, not script evaluation or function execution. Use DevTools CPU profiles for function counts and duration. Browser heap reporting depends on Chrome support and garbage collection timing. `stop()` restores the patched browser APIs and disconnects observers; a page reload removes the tool completely.
