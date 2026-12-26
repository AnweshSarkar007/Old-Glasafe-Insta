# GlaTask architecture audit

This architecture snapshot predates the 2026-12-20 workload and request-ordering changes. See `04-Performance-Report.md` for the implementation record.

## Scope and entry points

Static audit of the checked-out source on 2026-12-20. `frontend/glatask.html` is served by `backend/server.js:1316` after page authentication and `glaTaskCore.getUser`. Two external scripts load: `session-guard.js` in the head and `premium-ux.js` before the inline application script. The page has two inline IIFEs, at lines 391 and 1502. CSS loads `premium-ux.css`, `workspace-theme.css`, and page-local rules in that order. No dynamic script import or duplicate import was found in the page.

The six GlaTask views are My Tasks, Assigned by Me, Assign Task, Team Tasks, Team Workload, and To Approve. The header links to other Glasafe workspaces. Notifications, history, task detail, execution/proof submission, task assignment, and sidebar navigation are shared controls rather than independent views. The shared header exposes the GlaTask link across portals through `premium-ux.js:137-162`; direct page access is checked separately by `glaTaskCore.getUser`.

## Data path and shared state

`glatask.html` calls `PremiumUX.apiJson`, which calls the authenticated Express `/api/glatask/*` routes. `glaTaskCore.js` reads Supabase tables and invokes restricted RPCs for writes. The browser's `context`, task arrays, summaries, filters, pagination, selection, loaded flags, and in-flight promises live in one inline closure. All views therefore share one runtime and one task cache. `loadAll` refreshes context and My Tasks, then conditionally refreshes other loaded views.

The menu is a persistent control. Six `.section-button` elements switch views without reloading. The app also uses the global `PremiumUX` namespace for navigation permissions, authentication helper calls, logout, and JSON requests. The GlaTask page uses common `.app-nav` CSS from `workspace-theme.css` and page overrides for its height. This is the main coupling to other portals.

## Cross-feature and CSS dependencies

- `showSection` changes view visibility, navigation state, data requests, and tab-cue read state (`glatask.html:989-1002`).
- `loadAll` rebuilds form options and My Tasks, refreshes notifications and cues, and refreshes previously loaded views (`857-876`). Task creation and actions call it.
- The global one-second interval may rerender Team Workload while another section is visible (`1488-1500`).
- Sidebar layout and sticky positions are declared several times in page CSS. Rules at `114-115`, `213-230`, `231+`, and `279-280` interact. The global `.app-nav` is sticky at `workspace-theme.css:383` while `.task-menu-bar` is sticky at `glatask.html:216`.
- The generic click animation script at `1502-1530` handles all enabled GlaTask buttons, including task actions and navigation.

No JavaScript module import cycle was found. Runtime data cycles exist because successful actions call `loadAll`, which can trigger view loaders and redraw previously loaded sections. The code uses repeated CSS definitions and shared closure state, so changing a broad selector or common loader can affect several views.

## DOM and listener inventory

Source inspection found no duplicate *literal* HTML IDs. The repeated `id="${escape(task.id)}"` matches occur inside template strings and generate distinct task IDs if source data is unique. Listener registration is concentrated at `glatask.html:416-444`, `1141-1485`, and `1506-1529`, with one shared `DOMContentLoaded` listener in `premium-ux.js:252`. The page IIFEs execute once per page load. No `MutationObserver`, `ResizeObserver`, or recurring animation frame loop exists in the application source. A one-second interval is registered at `1488` and persists for the page lifetime.
