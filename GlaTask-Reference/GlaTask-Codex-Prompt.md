# Implement the approved GlaTask light theme in the existing application

Work in the current Glasafe repository. Implement the frontend changes now, verify them, and report the result. Cover all six existing GlaTask pages and their nested forms, drawers, dialogs, menus, tables, loading states and alerts. This is a visual redesign of a working application. Keep the existing data, permissions, actions, business rules and backend behaviour intact.

## 1. Use these references in order

Find the local GlaTask-Reference folder supplied with this prompt. Treat it as read-only design material and leave it out of builds, staging and commits.

- Open GlaTask-Light.html locally as an isolated visual demo if browser tools are available. Use the six sidebar entries. Inspect hover, press, release, keyboard focus and responsive behaviour. Toggle Sample data off to see empty and unavailable states. Treat all records, dates, counters and workflow logic in this demo as examples.
- Inspect screens/01-my-tasks.jpg through screens/06-to-approve.jpg. These show the approved desktop layouts at 2000 × 1388 pixels, captured at 1.25× scale from about 1600 × 1110 CSS pixels. Match CSS dimensions at normal zoom. Never render the screenshots themselves as the application.
- Read styles/light-reference.css for exact styles, gradients, states, shadows, spacing, typography and media queries. Read styles/press-reference.js for the interaction timing and styles/icons-reference.js for the SVG paths, brand mark and sidebar artwork. Local Inter fonts and their OFL licence are in styles/. Use the equivalent existing fonts if identical. Keep the licence with any copied fonts and retain glyph coverage for production content.
- Use the repository as the authority for functionality. Use the light reference as the authority for appearance. Preserve real controls and data even where the mockup omits them. If a visual detail conflicts with production functionality, preserve the functionality, implement the closest visual match and describe the difference.
- If any references are missing, use the precise specifications below and all available materials. State which comparisons were unavailable. Never claim a verified exact match without rendering and comparing the result.

## 2. Inspect the application before editing

Read applicable AGENTS.md files and repository instructions. Check the current working tree and preserve all existing user edits. Identify the actual framework, route registrations, page components, shared layout, CSS system, state management, forms, overlays, role checks and test commands. Follow the repository's conventions and package manager. Do not assume React, Tailwind or any particular backend.

Trace every GlaTask entry point and record a short baseline for each page covering the route, visible fields, actions, event handlers, filter semantics, role restrictions, requests, loading states and error states. Include actions hidden behind row menus, responsive navigation and permissions. Run the relevant existing checks before modifying code when feasible. Capture the current UI in a local development or test environment if available.

Summarise the intended file scope briefly, then proceed with implementation without waiting for routine approval. If the production source is missing, report that specifically. Do not build another demo in its place.

## 3. Behaviour that must remain unchanged

- Limit edits to GlaTask presentation components, scoped styles, local visual assets, necessary UI interaction helpers and relevant frontend tests. Avoid broad refactors and unrelated formatting. Preserve all routes, URLs, deep links, browser back/forward behaviour and persisted preferences.
- Leave backend files, APIs, database tables, SQL, migrations, Supabase configuration, RPCs, RLS policies, authentication, session handling, roles, access checks, server clocks, deployment settings, environment variables and dependencies unchanged. No production writes, publishing, Git commits or pushes.
- Preserve request methods, endpoints, payload keys and types, query parameters, ordering, pagination, server filters, subscriptions, cache invalidation, retries, refresh behaviour, timezone handling, date boundaries, time calculations, and error handling. A visual interaction must never add a network request, repeat a mutation or reset business state.
- Preserve all existing validation, required/optional fields, default values, eligibility rules, approval rules, disabled/loading behaviour, confirmations, task links, file handling, notifications, task history, reassignment, cancellation, submission, approval and timer semantics. Keep field names, form ownership, submitter values, IDs, test selectors, data attributes, delegated events and refs relied on by the application.
- Reuse existing handlers, queries, models, server results and data bindings. Do not copy demo data, mock identities, hard-coded counts, placeholder links, fake login/logout, sample-data controls, artificial delays, local persistence, timer simulation or demo event routing into the real app. Do not import or embed the reference HTML or its full script in production.
- Present restricted data only when the existing application permits it. Never fetch additional records to draw a dashboard, infer hidden values, insert restricted URLs into the DOM or expose data through tooltips, hidden elements, search, charts or mobile cards.
- Keep features that exist today. If search, board view, sorting, review history, summary counts, charts or an action shown in the prototype has no production equivalent, never invent a workflow or render a dead button. Use existing supported actions and fully authorised values only. For counts and charts, use existing totals or a complete, authorised set for the same scope and period. Never count one paginated page as the whole dataset. Omit unsupported elements gracefully and list them in the final report.
- Preserve the existing application shell outside GlaTask. Where global navigation is shared, use a scoped presentation variant or slot. Keep all eligible Glasafe destinations, account controls and logout reachable using their actual links and handlers. Do not duplicate the global header or restyle unrelated pages.

## 4. Implement the shared light design

Use one scoped theme root such as .glatask-root, a CSS module or the project's equivalent. Include GlaTask-owned overlays that render through portals. Namespace variables, keyframes and helpers. Translate reference selectors into scoped equivalents instead of pasting global body, button, table, input, aside, dialog, .active or .selected rules. Preserve the surrounding app's CSS, focus handling, theme and scroll behaviour after leaving GlaTask.

Use reusable presentation components where appropriate for the shell, page header, action buttons, summary cards, tabs, status badges, filters, data tables, pagination, responsive cards, form fields and empty states. Retain stable component identity and DOM keys so a visual interaction never clears drafts, moves the caret, restarts a timer or resets the current page.

### Colour and typography

- Use an airy white, mint and pale-blue palette throughout. Keep dark slate text for legibility. Avoid large dark surfaces, heavy shadows, glass effects and unrelated decorative graphics.
- Match the canvas #F6F9FD, surface #FFFFFF, primary text #23384E, secondary text #566B7E, border #DFE8EF, teal accent #006E66, selected tab underline #20AE9A and table header #F1F7FB.
- Use Inter, Arial, sans-serif. Base 16px with line height 1.45. Desktop H1 31px bold, line height 1.23 and letter spacing -1.25px. H2 18px bold with -0.5px spacing. H3 16px. Regular controls and data 14px, secondary metadata 12–13px. Use the reference weight mapping and support browser zoom.
- White panels have a 1px border, 13px radius and shadow 0 2px 4px #162C4204, 0 1px 2px #162C4203. Use restrained shadows and the exact 8–13px corner radii in the reference.
- Use compact outlined SVG icons, normally 18–20px with rounded strokes, 36px pastel category tiles, 30px initials or existing avatars, and a 37px account avatar. Preserve real branding and identity. Decorative icons must be hidden from assistive technology.

### Navigation and layout

- At desktop widths above 1440px use a 246px fixed left sidebar with 16px horizontal padding, a subtle right border and linear-gradient(165deg, #EDFBFA 0%, #F1F9FF 55%, #E6F8F6 100%). Use the reference mint and blue check mark, GlaTask wordmark, white Glasafe switcher, Personal and Team groups, and fine mint wave artwork near the bottom. Keep navigation scrollable on short screens. Exclude the demo switch.
- Group My Tasks, Assigned by Me, Assign Task and To Approve under Personal. Group Team Tasks and Team Workload under Team. Preserve production ordering wherever it has functional significance. Only display permitted entries. Use a real pending count when available.
- Active navigation uses #C3F3E8, #005F57 text, an inset 1px #9EE7D6 outline and 8px radius. Use readable labels and aria-current on the active destination.
- Use a 74px white top bar with a navigation toggle, breadcrumbs, supported search, notifications and profile controls. Keep the real application destinations and actions. Do not introduce a new global keyboard shortcut. Align the main column using max-width 1760px, auto margins and padding 32px clamp(24px, 2.65vw, 52px) 44px.
- Keep the page heading and context on the left and the available primary action on the right. Use an 18px gap between summary cards. Use restrained, horizontally scrollable tabs with an active underline and a compact count when valid.
- Match the four summary card palettes below. Each row lists the surface, border, icon tile and value colour. Fill each card with linear-gradient(115deg, surface 42%, #FFFFFF 150%). Use 49px icon tiles, 29px values and 14px labels at wide desktop sizes. Only make a card interactive when it operates an existing equivalent filter.

| Meaning | Surface | Border | Tile | Value |
| --- | --- | --- | --- | --- |
| Active tasks | #E6F9F5 | #C5ECE4 | #C5F2E7 | #08685D |
| Due today | #EDF4FF | #D5E4FF | #D9E8FF | #2756A9 |
| Overdue | #FFF1F2 | #F9DCE1 | #FFDDE1 | #B4364A |
| Completed | #EDF9F0 | #D3ECDB | #D4F2DF | #216C47 |

- Use white table panels, pale headers, 14px body cells, 13px headers, thin dividers and #F2FBFB row hover. Keep native table semantics and column associations. Use category icons, readable text badges and subtle avatars. Map existing statuses to the correct colours without renaming statuses or changing their definitions. Distinguish overdue from task progress. A task can have a progress status and an overdue indicator simultaneously.
- Follow the reference for forms, focused inputs, helper text, menus and dialogs. Use 42px-high inputs, 7px radius and visible labels. Keep the existing locale and date/time controls. Preserve multi-line content, long links and long names without hiding essential information.

## 5. Reproduce the exact button feedback

Use the shared button styles and a small, scoped presentation-only utility adapted to the actual framework. Read the reference CSS from the light workspace section through the reduced-motion block, plus the base .btn and .primary declarations. Match mouse, touch and keyboard behaviour for existing interactive elements on all six pages, including nested dialogs, filters, tab strips, sidebar entries, toolbar switches, pagination, task actions, icon buttons and review controls.

### Resting, hover and down states

- Standard buttons use 39px height, 15px horizontal padding, 8px radius and an 8px icon gap. Compact buttons use 34px height. Desktop header primary buttons use 44px height, 19px horizontal padding and 15px semibold text.
- Primary buttons use linear-gradient(180deg, #A2F4E2, #70E4CB), text #064E49, a 1px #56CFB9 border and shadow 0 3px 0 #44BBA6, 0 6px 11px #2EAC9629, inset 0 1px #FFFFFFAA.
- For hover-capable pointers, lift the primary button by 2px, use linear-gradient(#9BF3DF, #5EDEC3), border #40BFAB and shadow 0 4px 0 #42B5A2, 0 8px 14px #2FAF962B, inset 0 1px #FFF9. Avoid sticky hover on touch.
- On primary press, immediately apply translateY(2px) scale(.975), fill #5ED9C0 and shadow inset 0 3px 5px #007E6C38, 0 1px 0 #36A28F. The raised bottom edge should visibly compress without moving adjacent content.
- Secondary buttons use linear-gradient(#FFF, #F6FAFF), text #304E66, border #CFDFE9 and shadow 0 2px 0 #DFEAF1, 0 3px 5px #2C5B8410. Lift by 2px on hover. Press with translateY(2px) scale(.975), fill #E1F5F5 and shadow inset 0 2px 4px #006B781E, 0 1px #B7DDDA.
- Use pale amber for existing Request changes actions and pale rose for destructive actions. Keep their semantic meaning and confirmation behaviour. Use the exact reference variants.
- Other enabled buttons press with translateY(1px) scale(.97) and a subtle inset shadow. Summary and review cards press with scale(.987). Sidebar items shift 2px right on hover. Icon and ghost controls receive a soft #E3F7F6 hover surface. Keep disabled and busy controls visually distinct and inert.
- Use instant press feedback. On release transition transform over 180ms with cubic-bezier(.2,.75,.35,1.3), and shadows, backgrounds, borders and text colours over 160ms. Avoid layout shifts. If an existing component already transforms for layout or positioning, apply feedback on an inner visual layer.

### Ripple, accessibility and lifecycle

- On a valid activation, animate a circular ripple from the actual pointer coordinates relative to the control. Use its centre for keyboard activation. Expand to the farthest corner over 380ms ease-out. Use the reference translucent white ripple for primary controls and translucent teal for the rest. Start at opacity 1, reach .84 at 68% and fade to 0. Clear transient effects after about 390ms. Rapid clicks should restart the animation cleanly.
- Confine the ripple to the button's rounded surface using a pointer-transparent, aria-hidden visual layer or a free pseudo-element. Keep focus rings, labels, badges and popovers visible. Do not override an existing pseudo-element, transform or positioning rule required by production.
- Preserve the native event path, link targets, modifier clicks, form submissions and keyboard activation. Never dispatch an artificial click, change a button type inadvertently, wrap controls in other clickable controls, intercept actions, delay navigation, stop propagation or call preventDefault solely to show an effect. A single activation must fire the original action exactly once.
- Keep the effect visible through a redraw only if the same logical control still exists. Use stable keys or refs. Do not focus or animate an unrelated replacement. Release pressed states on pointer up, cancel, key up, blur and unmount. Clean up listeners, timers and animation frames. Avoid adding global listeners or stacking listeners on each render.
- Support Enter and Space where the original control supports them. Retain focus management and provide a 3px #138C8D focus-visible outline with a 3px offset. Give icon-only buttons accessible names. Use real disabled and busy semantics. Do not trigger motion on disabled controls, scrims, static cards or text inputs.
- Respect prefers-reduced-motion by removing transforms, transitions and expanding ripples. Use an immediate colour or inset-shadow response instead. Never rely on colour alone for status or selection.

## 6. Required page-by-page implementation

### My Tasks

Match screens/01-my-tasks.jpg. Keep the real date and Add Task entry point. Present supported summary cards and all eight current views in their existing order — Active, Due today, Upcoming, Overdue, Waiting for approval, Needs changes, Completed and Cancelled. Retain task name, category where available, date and time, task giver, task link, deadline, time needed and status. Keep all current timer, detail, submission, edit and other available actions reachable. A different presentation must not change how tasks qualify for a view.

### Assigned by Me

Match screens/02-assigned-by-me.jpg. Keep all eight views, the actual current assignee after reassignment, original assignment time, category, task name, brief, deadline, estimate, recorded time, status and approver. Preserve history, reassignment, cancellation and every other action or restriction that currently exists. Do not conflate estimates with actual time.

### Assign Task

Match screens/03-assign-task.jpg. Group existing fields into Task details and People & schedule. Where compatible, use a 1.85fr / 1fr layout with a read-only preview derived solely from current form values. Keep all real fields, hidden values, file inputs, autocomplete, validation, draft handling, self-assignment, authorised teammates and approval options. If Add Task currently opens a modal, drawer or another route, retain that flow and style its contents. Never auto-open, auto-save, auto-submit or add new required fields to match the mockup. Preview updates must cause no API calls.

### Team Tasks

Match screens/04-team-tasks.jpg. Keep the existing authorised category list, including All categories, E-Commerce, Performance, Socials, Operations and Technology when available. Retain person, task giver, status, deadline-from and deadline-to filters plus Apply filters and Clear filters. Preserve date/time, task giver, assignee, task name, permitted link, submission deadline, status and time needed. Keep participant-only details restricted. Preserve the database-update-required state as an accurate inline message when returned. Never replace an unavailable state with fabricated rows or attempt a migration.

### Team Workload

Match screens/05-team-workload.jpg. Retain the authorised employee, category, task giver, status, date range, custom From and To dates, row count, Apply, Clear, Previous and Next controls. Retain the six actual metrics — pending tasks, pending approvals, overdue, estimated time, recorded effort and currently running tasks. Keep the planning disclaimer and server-recorded session semantics. Display estimated versus recorded effort bars only with existing complete, authorised values and consistent units. Retain the detailed table with assignee, task, category, status, deadline, estimate, efficiency, actual effort and timer. Preserve the production efficiency formula and time formatting. Never calculate a replacement timer locally or open extra subscriptions.

### To Approve

Match screens/06-to-approve.jpg. Where compatible, show the existing queue on the left and the selected review detail on the right using 1fr / 1.85fr. Highlight selection with #E5FAF6 and an inset 4px #33C3AE accent. Keep submission date/time, task name, assignee, deadline, execution link and every existing review action. Preserve the original review flow if it uses a modal or separate route. Keep comment requirements, validation, confirmations, approval permissions and duplicate-submit protection. Selecting an item must never submit a decision. Keep the no-pending-reviews state.

## 7. Responsive and state coverage

- At widths up to 1440px use a 225px sidebar and 68px top bar. At 1220px and below use a 206px sidebar, tighter gaps and three workload metrics per row.
- At 900px and below switch to a 242px dismissible navigation drawer, remove the desktop margin and stack assignment and review panels. Support Escape, focus return and existing overlay behaviour. Keep the review queue reachable.
- At 720px and below use a 60px top bar, 15px side gutters, 25px page titles, two summary cards per row, wrapping filters, single-column form sections and compact labelled task cards. Keep every original value and action accessible, including all links and pagination. Do not duplicate live forms, timers or IDs between desktop and mobile. Allow intentional horizontal scrolling within tabs or tables when necessary, never the whole page.
- At 420px and below preserve accessible names for compact controls. Check narrow phones, long names, long task titles, large counts, localisation, zoom and non-ASCII content.
- Style loading, empty, no-match, offline, permission-denied, API error, unavailable, validation, success and in-progress states wherever they exist. Keep messages truthful and preserve retry and recovery actions.

## 8. Verify before finishing

1. Run the project's appropriate type checks, lint, tests and build. Use the existing local or test setup. Separate baseline failures from new failures. Fix regressions caused by this work. Never run destructive operations or perform real approvals, assignments or writes against production.
2. Render all six pages with existing test fixtures or an authorised non-production session. Compare against the supplied screens at about 1600 × 1110 CSS pixels. Check 1440, 1280, 1024, 768, 390 and 360px widths. Inspect top bar alignment, sidebar, selected states, card spacing, table density, buttons, dialogs, sticky areas and clipping. Correct visible mismatches. Capture sanitised comparison screenshots where tooling permits.
3. Test hover, pointer down, release, touch, key activation, focus, rapid repeat, disabled/loading, reduced motion, rerenders and route changes. Verify one action per activation and no stuck press state, doubled submissions, duplicate listeners, console errors or unexpected focus jumps.
4. Compare workflows against the baseline. Verify every status tab, categories, filter application and clearing, pagination, deep links, form validation, eligible assignees, details, links, permissions, timer continuity, submission and review using safe tests. Check that request counts, methods, payloads, server state transitions and response handling remain unchanged for the same actions. Preserve existing access differences between roles. Do not log private values or credentials.
5. Check at least one unrelated Glasafe module for CSS or navigation regressions. Review the final diff and working tree, including new files. Confirm there are no backend, database, authentication, environment, dependency, unrelated module or demo-data changes. Do not stage the reference folder or overwrite existing work.
6. If a browser, test account, network service or environment is unavailable, complete all independent checks. Report exactly what remains unverified. Do not bypass access restrictions or alter backend logic to make a visual test pass.

Finish with a concise summary, changed files, a six-row page verification table, test results, screenshot locations if available, any omitted prototype-only controls and the reason for each omission. Clearly distinguish verified behaviour from checks that could not run. Deliver the implemented changes in the current working tree.
