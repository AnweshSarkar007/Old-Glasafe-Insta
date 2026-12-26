# Root cause analysis

The running Workload redraw and Team Tasks/Workload response-ordering issues were addressed in the 2026-12-20 implementation. This document records the original diagnostic findings. Measured follow-up evidence is in `04-Performance-Report.md`.

## High — Workload redraw while hidden

`frontend/glatask.html:1488-1500` invokes `renderWorkload` each second whenever the summary reports running tasks. The timer does not check whether the view is visible. This can cause background DOM reconstruction in My Tasks, Assign Task, and the other sections. Reproduce locally with a running task, open another section, and observe DOM mutations each second. The smallest candidate fix is to update only the visible elapsed values or skip full redraw while hidden. Verify timer display remains accurate and hidden sections produce no workload DOM mutations.

## High — Navigation causes multiple independent side effects

`showSection` at `989-1002` toggles DOM visibility, requests section data, and marks cues seen. Repeated clicks or rapid switching can produce redundant network work. It also couples navigation with notification cue state. Reproduce with DevTools Network recording and 20 section switches. A possible fix is to distinguish a real section change from reselecting the current section and apply scoped freshness rules. Verify cue behavior, Sunday behavior, filters, and post-write refreshes.

## High — Request ordering gaps

`loadTeamTasks` at `1013-1030` has no request sequence check or cancellation. An earlier request can resolve after a later filter request and overwrite the current result. `loadWorkload` at `742` returns the current promise even if filter inputs change during that request. Reproduce with network throttling and quick filter changes. A candidate fix is request versioning keyed by filter state, with only the latest matching response allowed to render. Verify out-of-order responses and pagination.

## Medium — Broad post-action refresh

`loadAll` at `857-876` refreshes every previously loaded secondary section after a task write. This may make later actions more expensive as the session visits more views. Reproduce with Network recording before and after visiting each section, then perform the same safe action in a local fixture. A candidate fix is explicit invalidation of affected views. Verify all action types update summaries, queues, notifications, and timers.

## Medium — Button click layout work

The generic animation at `1506-1521` uses `getBoundingClientRect`, changes style/class, then reads `offsetWidth`. That read forces layout after a DOM write. It affects every enabled GlaTask button. Reproduce with DevTools Performance and click several buttons. A candidate fix is CSS-only active feedback or a compositor-friendly animation. Verify keyboard and reduced-motion behavior.

## Medium — Layout rule conflicts

Page CSS defines header heights, sidebar heights, sticky offsets, and drawer offsets across several rule groups at `113-115`, `213-230`, `231+`, and `279-280`. Shared `.app-nav` rules come from `frontend/css/workspace-theme.css:383`. Actual overlap or clipping requires browser geometry measurement. A candidate fix is a single measured header offset and consolidated responsive rules. Verify desktop, mobile, zoom, scrolling, and sidebar transitions.

## Low — Persistent page listeners and timer

The handlers registered at `416-444`, `1141-1485`, and `1506-1529` are page-lifetime handlers. Static code does not show repeated registration on section switching, so a listener leak is unconfirmed. The interval at `1488` is intentionally page lifetime. Reproduce by comparing listener counts across 20 switches. If counts grow, inspect the specific registration site before changing cleanup behavior.
