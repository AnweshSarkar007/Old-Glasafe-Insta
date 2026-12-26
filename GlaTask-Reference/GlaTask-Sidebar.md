/sta# GlaTask sliding sidebar — Codex CLI implementation brief

Implement the selected **Sliding sidebar** design in the existing GlaTask frontend. Read the entire brief before editing. Inspect the actual source, implement the change, run tests, correct regressions you introduce and report the result. Continue beyond a plan. This brief is self-contained. No screenshots or previous chat history are required.

## 1. Design goal

On desktop, the left sidebar slides between **246px expanded** and **72px collapsed**. Its icons remain fixed in place and usable. Labels fade while the right-hand workspace takes up the space released by the sidebar. The workspace gains exactly 174px at a constant viewport width and scrollbar state. The right edge stays anchored.

Use a light mint and blue surface with a single double-chevron toggle. Avoid desktop overlays, auto-expansion on hover, captions under collapsed icons and complete sidebar disappearance. Keep the mobile drawer separate.

## 2. Scope and protected behavior

- Change only GlaTask frontend navigation, the minimum supporting layout and focused frontend tests. Keep the single Express application, HTML, CSS and vanilla JavaScript.
- Preserve the global GlaSafe header, the five universal pages at the top, all other existing navigation links, their order, visibility rules and behavior. Leave every other portal visually and functionally unchanged.
- Leave Express routes, API endpoints, data contracts, database tables, Supabase configuration, authentication, authorization, sessions, roles and permissions untouched.
- Preserve task creation, editing, assignment, approvals, status workflows, submissions, timers, filters, validation, pagination, notifications, workload calculations and existing data fetching.
- Keep the current dependencies and build process. Do not introduce a framework, separate app, new backend service, remote icon dependency or unrelated refactor.
- Preserve existing user edits. Work in the current checkout. Do not deploy, push, commit or modify production data as part of this task.

## 3. Inspect the project and establish a baseline

Read applicable repository instructions and check the working tree. Start at `frontend/glatask.html` or the actual GlaTask entry point if it has moved. Trace the styles and scripts loaded by that page.

1. Locate the global header, secondary hamburger bar, workspace, sidebar, toggle, active-section state and mobile drawer.
2. Trace permission-based rendering, account identity, preference storage, click handlers and section initialization.
3. Inspect desktop and mobile CSS, sticky offsets, width constraints, media queries, scroll containers, resize callbacks and shared selectors.
4. Look for competing width declarations, `display: none`, zero widths, negative margins, transforms, mismatched grid tracks, recentering, repeated DOM reconstruction or transitions overridden by breakpoint rules.
5. Check whether toggling also invokes section selection, data loads, timers, table redraws or panel resets. Capture baseline behavior where possible.
6. Identify the actual cause of the abrupt transition from evidence. Replace obsolete GlaTask-specific behavior at its source. Avoid stacking conflicting overrides.

Treat selector names and example snippets below as implementation guidance. Reuse established IDs and hooks wherever possible. Proceed independently unless a genuine blocker requires user input.

## 4. Desktop workspace geometry

Use a two-column layout immediately below the existing global navigation. The left column owns the sidebar width. The right column contains the active workspace.

| Element | Target |
| --- | --- |
| Expanded width | 246px |
| Collapsed width | 72px |
| Icon center from sidebar left | 36px |
| Navigation icon | 20 × 20px |
| Toggle icon | 22 × 22px |
| Navigation row | 46px high with a 4px gap |
| Row margins | 12px on each side |
| Collapsed clickable row | Approximately 48 × 46px |
| Navigation corner radius | 11px |
| Toggle | 44 × 44px with a 12px radius |
| Initials avatar | 36 × 36px |
| Width transition | 220ms |

Use a single width source. Prefer compatible CSS Grid tracks or a flex layout with a single animated basis. For example, adapt the following pattern to the real markup and existing desktop breakpoint.

```css
@media (width > 900px) {
  #glatask-portal .gt-workspace {
    --gt-sidebar-width: var(--gt-sidebar-expanded-width);
    display: grid;
    grid-template-columns: var(--gt-sidebar-width) minmax(0, 1fr);
  }

  #glatask-portal .gt-workspace.is-collapsed {
    --gt-sidebar-width: var(--gt-sidebar-collapsed-width);
  }

  #glatask-portal .gt-workspace.is-ready {
    transition: grid-template-columns var(--gt-sidebar-duration) var(--gt-sidebar-easing);
  }

  #glatask-portal .gt-main {
    min-width: 0;
    box-sizing: border-box;
  }
}
```

Animate the computed layout property. Let the sidebar fill its column. Avoid simultaneously animating the workspace width, margins and transforms. Keep the right-side padding stable. Remove any GlaTask-only centering constraint that causes the whole workspace to jump on toggle. Do not stretch individual forms unnecessarily.

## 5. Integrate the toggle

Move the existing desktop toggle to the top of the sidebar. Eliminate the empty GlaTask-only hamburger toolbar and its reserved height. Preserve any other functional controls in that row, including role-specific controls, by relocating them within GlaTask if necessary.

Keep a single visible primary toggle. On mobile, retain an accessible trigger outside the closed drawer. Never remove or relocate global website navigation.

## 6. Expanded appearance

Use this top-to-bottom order, subject to existing permission rules.

- **Top row** — about 66px high, with the collapse button on the left and “GlaTask” beside it.
- **Profile** — about 57px high, with a circular initials avatar, small “Welcome,” text and the authenticated user's name.
- **PERSONAL** — My Tasks, Assigned by Me, Assign Task, To Approve.
- **TEAM** — Team Tasks, Team Workload.

Keep additional existing entries and their intended ordering. Do not hardcode a six-item replacement menu. Maintain familiar typography, approximately 14px navigation labels and compact uppercase group headings. Use subtle spacing, a thin right border and no heavy shadows.

## 7. Collapsed appearance and interaction

- Preserve the left edge, icon column, row heights, avatar position and toggle position. A 48px icon slot starting 12px from the left centers each icon at 36px. Account for borders when measuring.
- Fade the title, welcome text, name, section headings and labels. Use short centered divider lines in the same group-heading space so the icons stay vertically aligned.
- Keep all permitted icons and the active highlight visible. Give the full row a clickable target. Never make the entire rail transparent, inert or hidden.
- Selecting a collapsed icon runs the existing section action once and updates the active selection. Keep the rail collapsed until the user explicitly expands it.
- Never use the visibility of label text to decide which items a user is allowed to access.

## 8. Navigation icon system

Reuse suitable existing SVGs or locally available Lucide-style outline icons. If necessary, use lightweight inline SVGs. No emoji or new external requests.

| Destination or action | Preferred icon |
| --- | --- |
| My Tasks | ClipboardCheck |
| Assigned by Me | Send |
| Assign Task | CirclePlus |
| To Approve | FileCheck2 |
| Team Tasks | Users |
| Team Workload | ChartColumn |
| Expand sidebar | ChevronsRight |
| Collapse sidebar | ChevronsLeft |

Use `currentColor`, approximately 1.8px strokes, rounded caps and joins, and a fixed icon slot with no shrinking. Match the style for any additional destinations. Mark decorative SVGs as hidden from assistive technology.

## 9. Light theme

Scope the following tokens to the actual GlaTask root. Preserve the existing workspace styling outside the sidebar.

```css
#glatask-portal {
  --gt-sidebar-expanded-width: 246px;
  --gt-sidebar-collapsed-width: 72px;
  --gt-sidebar-background-start: #EFFBF9;
  --gt-sidebar-background-end: #EFF8FF;
  --gt-sidebar-border: #D6E8EC;
  --gt-text-primary: #1B3856;
  --gt-text-secondary: #506984;
  --gt-nav-text: #365571;
  --gt-group-heading: #5D778D;
  --gt-accent: #007A72;
  --gt-active-background: #C7F4E9;
  --gt-active-border: #95E6D6;
  --gt-active-text: #00635E;
  --gt-active-indicator: #119D8E;
  --gt-hover-background: #E1F2F4;
  --gt-hover-text: #00665E;
  --gt-avatar-background: #D8F2EE;
  --gt-avatar-border: #B9E5DF;
  --gt-avatar-text: #146B69;
  --gt-toggle-background: #FFFFFF;
  --gt-toggle-border: #C9E6E4;
  --gt-toggle-hover: #DBF8F2;
  --gt-sidebar-duration: 220ms;
  --gt-sidebar-easing: cubic-bezier(0.22, 0.82, 0.28, 1);
}

#glatask-portal .gt-sidebar {
  background: linear-gradient(165deg,
    var(--gt-sidebar-background-start),
    var(--gt-sidebar-background-end));
  border-right: 1px solid var(--gt-sidebar-border);
}
```

Avoid dark navigation backgrounds, neon accents, glass effects and excessive decoration.

## 10. Active navigation and hover

Use the existing selected section as the source of truth. Apply a pale mint fill, dark teal icon and text, slightly stronger label weight and a 1px inset mint border. Add a 3 × 19px rounded teal bar vertically centered on the left edge of the row. Keep it visible in both states. Inactive items should gain a soft blue-mint hover fill without moving.

Reflect the current destination with `aria-current="page"` where appropriate. Preserve the highlight when toggling, refreshing data, filtering, opening details and performing task actions. Allow genuine section changes to update it normally.

## 11. Toggle button

Place the control at a constant horizontal center of 36px. Use a white background, thin mint border, subtle shadow and teal double chevron. In the expanded state point left and use the accessible label “Collapse sidebar”. In the collapsed state point right and use “Expand sidebar”.

Use a subtle mint hover fill and press scale of 0.94. Rotate the icon through 180 degrees in sync with the layout. Keep press scaling and icon rotation on separate elements so they cannot overwrite one another. Keep the button's layout box fixed and its keyboard focus visible.

## 12. Animation choreography

| Transition | Timing |
| --- | --- |
| Sidebar and workspace | 220ms, cubic-bezier(0.22, 0.82, 0.28, 1) |
| Chevron rotation | Same 220ms curve |
| Text fade on collapse | 65–90ms, no delay |
| Text reveal on expansion | 120–140ms after about 80ms |
| Navigation hover | About 150ms |
| Button press and release | 100–120ms |

**Collapsing.** Start shrinking the sidebar, expanding the workspace and rotating the icon together. Finish fading labels by roughly 80ms. At 220ms the sidebar should occupy 72px.

**Expanding.** Start the reverse layout motion immediately. Allow space to open for about 80ms, then reveal labels and profile text. Finish at 246px with readable text by roughly 220ms.

Keep text on one line with `white-space: nowrap`. Clip the label region during motion without clipping tooltips or focus rings. An optional 4–5px horizontal label translation is sufficient. Preserve accessible names when text is hidden.

Use explicit CSS transition properties. Avoid `transition: all`, DOM replacement, abrupt display changes on animated labels, repeated JS timers, forced layout loops and scaling the workspace. A second click must smoothly reverse the current motion from the current rendered width. Never queue animations or block the toggle until an animation ends.

Honor `prefers-reduced-motion: reduce` by removing transitions and delays. Ensure correct state even if no transition event fires. Suppress startup and breakpoint-switch animation where needed to avoid flashing or sliding on first load.

## 13. Tooltips

When collapsed, show the full destination name to the right of the hovered or keyboard-focused item. Use a white or very light surface, readable dark text, a fine border, soft shadow, 8px radius, 12–13px text and an 8–12px horizontal gap. Align vertically with the row and keep the tooltip inside the viewport.

Use about 150–250ms hover delay and prompt keyboard feedback. Support Escape, pointer exit and focus loss. Keep a hovered tooltip available while the pointer moves onto it. Dismiss it on expansion, section changes or removal of the trigger. Avoid intercepting navigation clicks.

Reuse an existing accessible tooltip system or a single GlaTask-scoped tooltip outside the clipped sidebar. Reposition or dismiss it safely on scroll or resize. Avoid duplicate browser title popups and repeated listener installation. Every icon must be usable without a tooltip.

## 14. Profile behavior

Derive initials from the existing authenticated display name. For example, “Anwesh Sarkar” becomes “AS”. Use the first and last name when available. Handle single names, whitespace, Unicode and missing names gracefully. Use the existing profile fallback when available. Render user information safely as text.

Retain the avatar and existing profile actions. In compact mode expose the full name accessibly and via a tooltip where appropriate. Do not hardcode a user, add account features or fetch additional profile data.

## 15. Independent state and persistence

Keep these states independent.

1. Desktop expanded or collapsed preference.
2. Mobile drawer open or closed.
3. Existing active section and its filters.

Adapt existing state management. Initialize once. Use an existing compatible storage convention or a key such as `glatask.sidebar.collapsed.<userId>` with the existing stable user ID. Store only the preference. Never store tokens, credentials or personal profile details.

Default to expanded for a first-time desktop user. Restore the preference as early as safely possible after the user identity is known. Apply the initial state before enabling transitions. Handle unavailable storage, invalid values and missing IDs safely. Use an in-memory fallback when there is no stable ID. Avoid sharing preferences across accounts.

Write the preference only on an explicit desktop toggle. Changing sections, opening tasks, refreshing data, entering mobile mode or closing the mobile drawer must leave it untouched.

## 16. Responsive rules

**Above 900px** use the sliding two-column desktop layout. **At 900px and below** preserve the existing overlay drawer and its familiar interactions. A closed mobile drawer reserves zero width. Keep its external trigger accessible and preserve section selection, backdrop dismissal, Escape handling, focus restoration and scroll locking as applicable.

Crossing the breakpoint must clear stale backdrops, focus traps and scroll locks. Returning to desktop restores the remembered width. Preserve the active section, filters, pagination and pending form values. Do not trigger new reads on breakpoint changes.

Retain the existing 720px table-to-card breakpoint and all mobile table and task-card behavior. Do not add bottom navigation or a permanent mobile icon rail.

## 17. Header measurements, height and scrolling

Use the actual height of the visible global header and any remaining functional toolbar. Reuse existing measurements where correct. If needed, use one managed ResizeObserver and scoped CSS variables for header and toolbar heights. Update only when values change. Never double-count a header already accounted for by the layout.

Use the available viewport height below these elements, with `100vh` fallback and `100dvh` enhancement. Remove stale secondary bar offsets and conflicting fixed heights. Keep sticky elements aligned when the global header wraps or the browser zoom changes.

Allow long lists of permitted navigation items to scroll within the sidebar while keeping the toggle accessible. Prevent page-level horizontal overflow, double vertical scrollbars, obscured content and unnecessary blank strips. Do not mask layout problems with global overflow rules.

## 18. All GlaTask sections

Keep one persistent navigation component across My Tasks, Assigned by Me, Assign Task, To Approve, Team Tasks, Team Workload and any other existing permitted sections. Reuse original routes, action handlers and stable element identifiers.

Ensure summary cards, status tabs, category and designation filters, tables, pagination, task forms, approvals, workload data, dialogs, panels and notifications adapt to the available width. Keep horizontal scrolling local to dense tables and tab strips where necessary. Preserve all existing controls, columns and actions. Do not redesign these components or hide them merely to make the sidebar fit.

## 19. Performance and event isolation

Treat a width toggle as presentation only. It may update layout state, accessibility attributes, a tooltip and the user preference. It must never select or reload a section.

- No task, workload, permission, authentication or notification requests caused by toggling.
- No timer restarts, form resets, pagination changes, filter resets, scroll jumps or unexpected panel closures.
- No rebuilding the sidebar, task tables or hidden Workload section during toggles.
- No recurring polling, new intervals, continuous animation loops, repeated initialization or duplicate resize and click handlers.
- Preserve existing delayed-response handling, stale-response protection, request deduplication, task-detail timers, refreshes after actions and tab cues.
- Avoid resizing code that redraws data on every frame. If an existing widget genuinely needs a geometry update after the transition settles, perform only the necessary layout recalculation. Handle interrupted and reduced-motion transitions as well.

## 20. Accessibility

Use semantic navigation and native interactive elements. Provide meaningful accessible names for icon-only links and buttons. Use `aria-controls` referencing the actual controlled element and synchronize `aria-expanded` with the active desktop or mobile mode. Keep collapsed desktop links in the tab order. Keep closed mobile drawer controls out of it.

Preserve natural keyboard order, visible focus, native Enter and Space handling as appropriate, tooltip dismissal and mobile focus management. Use both shape and color for selection. Avoid focus loss when toggling. Verify that unauthorized destinations remain unavailable through navigation, focus, tooltips and markup. Reuse the application's existing permission decisions.

## 21. Code quality and isolation

Scope all new CSS, custom properties, events and state classes under the GlaTask root. Avoid global rules for body, buttons, navigation, generic active states and containers. Do not change shared header behavior. Avoid unnecessary `!important` declarations and duplicate state systems.

Preserve IDs and data attributes relied on by existing scripts. Remove superseded GlaTask-only rules and handlers after checking their callers. Add short comments only where state separation, initial rendering, transitions or measurements need explanation.

## 22. Test plan

Use existing frontend tooling and browser automation where available. Add focused regression tests consistent with the project. Use local fixtures or mocked responses for user roles and data-changing workflows. Never alter live production records. Record actual results and distinguish new failures from pre-existing ones.

| Check | Required evidence |
| --- | --- |
| A. Expanded desktop | 246px width, complete authorized labels, name, avatar, correct active row and unchanged global header. |
| B. Collapsed desktop | 72px width, all permitted icons centered, initials, active indicator, accessible names, working tooltips and clicks. |
| C. Motion | Sample start, middle and end of a transition. Check smooth width interpolation, fixed icon centers, stable right edge, no text wrapping, jumps, clipping or page scrollbars. Check reduced motion separately. |
| D. Rapid toggling | Toggle at least 20 times, including reversals before 220ms. Verify the final width, preference, chevrons and accessibility state agree with the final action. Check odd and even counts. |
| E. Navigation | Select every permitted section while collapsed. Verify a single action per click, active highlight and unchanged rail width. Check keyboard navigation and restricted roles. |
| F. Persistence | Reload in both states, switch sections, cross the mobile breakpoint and test independent user fixtures. Simulate unavailable storage. |
| G. Responsive layout | Run the viewport matrix below. Check wrapping, zoom, long names, long navigation lists, drawers, focus, scrolling and sticky offsets. |
| H. Performance | Compare an idle baseline with toggle-only activity. Count relevant requests, listener invocations, timers and table mutations. Confirm zero extra task reads or data redraws caused by toggling. |
| I. Functional regression | Exercise task creation, editing, assignment, submission, approvals, details, notifications, timers, categories, designations, pagination, Team Tasks, Team Workload, dialogs and mobile navigation using safe fixtures. |
| J. Isolation | Review the final diff, including new files. Verify the global header and another GlaSafe portal where available. Check browser console and confirm no backend or permission changes. |

**Viewport matrix**

- Desktop sizes of 1920 × 1080, 1600 × 900, 1440 × 900, 1366 × 768 and 1024 × 768.
- Also test 1280 × 720 and widths of 901, 900, 899, 768, 721, 720, 390 and 360 CSS pixels.
- Test resizing an already-open page across the breakpoints in both directions.

**Specific GlaTask regression checks**

- Keep Workload hidden for 60 seconds while navigating elsewhere and toggling the sidebar. Verify there are no hidden Workload table reconstructions. Confirm normal refresh when returning.
- With delayed or out-of-order fixture responses, exercise Team Tasks and Workload filter changes, pagination and rapid section changes during a toggle. Verify the latest selection remains authoritative and pending identical reads are not duplicated.
- Toggle with a task detail panel open, an active timer, a partially completed form and an existing filter selection. Check each applicable state survives.
- Separate ordinary background traffic from toggle-induced requests. Do not suppress legitimate background refreshes to make a test pass.

## 23. Visual verification

When browser tooling is available, capture and inspect local screenshots using safe test data.

1. Expanded My Tasks.
2. Collapsed My Tasks.
3. Collapsed icon with its tooltip.
4. Collapsed active navigation item.
5. Expanded Team Tasks.
6. Collapsed Team Workload.
7. Mobile drawer open.
8. Mobile drawer closed.

If supported, record a short clip of collapse, expansion, rapid reversal and navigation while collapsed. Inspect alignment, spacing, text clipping, stationary icon positions, active state, header stability and overflow. Correct defects and rerun affected checks. Keep test artifacts out of production assets.

## 24. Acceptance checklist

- [ ] The sidebar slides between 246px and 72px in 220ms under normal motion settings.
- [ ] A stationary toggle, avatar and clickable icon column remain visible on desktop.
- [ ] Labels fade, divider spacing stays stable and the workspace resizes smoothly.
- [ ] Selected items, hover, keyboard focus, tooltips and press feedback work in both states.
- [ ] The redundant desktop toolbar and its empty space are gone.
- [ ] Global navigation, universal pages, other portals and existing permissions remain intact.
- [ ] Desktop preferences persist per user independently of the mobile drawer.
- [ ] The 900px and 720px breakpoints and all existing mobile workflows are preserved.
- [ ] Section changes preserve intended reads and actions. Toggling alone creates no extra reads, recurring timers, duplicate listeners or data-table reconstruction.
- [ ] Existing filters, panels, forms, task workflows, timers and performance protections still work.
- [ ] No new console errors, backend changes or unrelated frontend edits were introduced.

Mark only checks that the available evidence supports. Identify anything that remains unverified.

## 25. Final implementation report

Finish the implementation and review the final diff. Give the user a concise report covering the following.

1. Root cause of the original abrupt behavior, with supporting file references.
2. Modified files, obsolete rules or handlers removed and the purpose of each change.
3. Layout, animation, icon, tooltip, preference, accessibility and mobile behavior.
4. Commands and tests run, measured widths and performance observations, failures and fixes.
5. Paths to screenshots or recordings if created.
6. Any remaining limitations, missing environment access or unverified cases.
7. Final scope check covering backend files, global navigation, permissions and other portals.

If live access or browser automation is unavailable, complete all feasible local checks and describe the exact gap. Do not claim an unperformed test passed. The expected deliverable is a working GlaTask-only sidebar change with supporting verification.
