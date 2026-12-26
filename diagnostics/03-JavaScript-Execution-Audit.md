# JavaScript execution audit

This audit records the code state before the 2026-12-20 implementation. See `04-Performance-Report.md` for the current behavior and measured comparison.

The following are static findings. Execution frequency and timing require runtime measurement.

| Finding | Source and function | Trigger | Impact | Evidence status |
|---|---|---|---|---|
| One-second workload redraw | `frontend/glatask.html:1488`, interval → `renderWorkload` | Any running task in workload summary, even when Workload is hidden | Rebuilds workload DOM and may cause unnecessary layout work | Confirmed from code |
| Section clicks refresh data | `glatask.html:989`, `showSection` | Every click on My Tasks or Team Tasks. Forced refresh for Workload, Assigned by Me, To Approve | Repeated requests and redraws during navigation | Confirmed from code |
| Additional cue write on section visit | `glatask.html:1000`, `markTabEventsSeen` | Every My Tasks or To Approve visit outside Sunday | POST then GET cue requests, including repeat visits | Confirmed from code |
| Initial My Tasks read can recur | `glatask.html:857`, `loadAll`; `1004`, `loadMyTasks` | Startup and rapid My Tasks section click | Concurrent same-endpoint reads are possible | Suspected concurrency issue |
| Team Tasks response race | `glatask.html:1013`, `loadTeamTasks` | Rapid filter changes or section visits | Older response can replace newer result | Confirmed absence of request ordering guard; reproduction pending |
| In-flight workload request shares one promise | `glatask.html:742`, `loadWorkload` | Change filter during a pending read | New filter state may wait for old request and not issue its own read | Confirmed from code path; browser reproduction pending |
| Broad refresh after actions | `glatask.html:857`, `loadAll` | Task creation or mutation | Rebuilds form and reloads multiple views | Confirmed from code |
| Forced layout read for button feedback | `glatask.html:1506-1521`, click animation IIFE | Any enabled GlaTask button click | `getBoundingClientRect`, then `offsetWidth` after class change forces layout | Confirmed from code |
| Persistent global listeners | `glatask.html:432,434,1209,1212,1268,1270-1271,1506-1529` | Page initialization | Listener count should stay stable during view switching; page lifetime listeners continue to run | Confirmed registration sites; growth unmeasured |
| Persistent timer | `glatask.html:1488` | Page initialization | Runs each second until page unload; no view cleanup | Confirmed from code |

The page imports each external script once and has two inline IIFEs. Listener registration happens once at page load, rather than inside `showSection`. `premium-ux.js` has one `DOMContentLoaded` registration. No application `MutationObserver`, `ResizeObserver`, or `requestAnimationFrame` loop was found. The generic animation uses a 400 ms timeout per clicked button and clears the prior timeout for that button.

The independent diagnostic logger can count requests, listeners added after instrumentation starts, timers created after instrumentation starts, DOM mutations, and long tasks. Application functions are closure-local. DevTools CPU profiling or temporary wrapper instrumentation inside an isolated local copy is required for exact per-function counts and duration.
