const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const pagePath = path.join(__dirname, "../../frontend/glatask.html");

test("GlaTask responsive layout keeps phone cards, scrollable workload and closed mobile dialogs", () => {
  const html = fs.readFileSync(pagePath, "utf8");
  const mojibake = [String.fromCharCode(0x00c2, 0x00b7), String.fromCharCode(0x00e2, 0x20ac, 0x00a6), String.fromCharCode(0x00e2, 0x20ac, 0x201d), String.fromCharCode(0x00e2, 0x20ac, 0x201c), String.fromCharCode(0x00e2, 0x2020, 0x2019), String.fromCharCode(0x00e2, 0x20ac, 0x2122)];
  assert.ok(mojibake.every(sequence => !html.includes(sequence)), "GlaTask source should not contain UTF-8 mojibake");
  assert.doesNotMatch(html, /\bwindow\.(?:prompt|alert|confirm)\s*\(/, "GlaTask uses in-app UI instead of native browser popups");
  assert.match(html, /id="taskActionDialog"/, "task actions use the reusable in-page dialog");
  assert.match(html, /\u00b7/, "notification separators use a single middle dot");
  assert.match(html, /@media \(max-width:767px\)\s*\{\s*\.tabs \{ flex-wrap:wrap; overflow:visible;/);
  assert.match(html, /#teamWorkloadView \.task-responsive-table \{ display:table; width:max-content; min-width:760px;/);
  assert.match(html, /#teamWorkloadView th:first-child, #teamWorkloadView td:first-child \{ position:sticky; left:0;/);
  assert.match(html, /#taskDetailDialog:not\(\[open\]\) \{\s*display:\s*none;\s*\}/);
  assert.match(html, /<details class="mobile-filter-panel" id="teamFiltersPanel" open>/);
});

test("task notification refresh reads badges without automatically acknowledging My Tasks", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.Date = frozenSunday("2026-12-22T05:00:00.000Z");
  window.matchMedia = () => ({ matches: false });
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  window.setInterval = () => 1;
  const calls = [];
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      calls.push({ url, method: options.method || "GET" });
      if (url === "/api/glatask/context") return { data: { user: { id: "worker", name: "Worker", role: "EMPLOYEE" }, categories: [], recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: {}, approvers: [] } };
      if (url === "/api/glatask/my-tasks") return { data: [] };
      if (url.startsWith("/api/glatask/notifications?")) return { data: [], has_more: false, unread_count: 0 };
      if (url === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: true } };
      if (url === "/api/glatask/task-badges") return { data: { my_tasks: 0, filters: {}, notification_ids: {} } };
      throw new Error(`Unexpected request: ${url}`);
    }
  };
  window.eval(inlineScript);
  await new Promise(resolve => window.setTimeout(resolve, 0));
  const cueCalls = calls.filter(call => call.url === "/api/glatask/tab-cues" || call.url === "/api/glatask/tab-cues/read");
  assert.deepEqual(cueCalls, [
    { url: "/api/glatask/tab-cues", method: "GET" }
  ]);
  assert.equal(window.document.querySelector('[data-section="to-approve"]').classList.contains("section-button--unseen"), true);
});

function deferredResponse() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function submitTaskAction(window, values) {
  const form = window.document.getElementById("taskActionForm");
  assert.equal(window.document.getElementById("taskActionDialog").open, true, "the action opens an in-page dialog");
  for (const [name, value] of Object.entries(values)) {
    const field = form.elements.namedItem(name);
    assert.ok(field, `dialog field ${name} exists`);
    field.value = value;
  }
  form.dispatchEvent(new window.Event("submit", { bubbles:true, cancelable:true }));
}

test("GlaTask shows the authenticated profile as soon as Context resolves", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  window.setInterval = () => 1;
  window.clearInterval = () => {};
  const pendingTasks = deferredResponse();
  let currentUserFetches = 0;
  const navUsers = [];
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => { currentUserFetches += 1; return null; }, applyNavAccess: user => navUsers.push(user), apiJson: async url => {
    if (url === "/api/glatask/context") return { data: { user: { id: "worker", name: "Anwesh Sarkar", role: "EMPLOYEE" }, portalUser: { id: "worker", userRole: "NON_ADMIN", uploadPortalAccess: true }, categories: [], recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: {}, approvers: [] } };
    if (url === "/api/glatask/my-tasks") return pendingTasks.promise;
    if (url.startsWith("/api/glatask/notifications?")) return { data: [], has_more: false, unread_count: 0 };
    if (url === "/api/glatask/tab-cues/read") return { data: { updated: 0 } };
    if (url === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: false } };
    throw new Error(`Unexpected API request: ${url}`);
  } };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript.replace("      loadAll().catch(error =>", "      window.__loadAllPromise = loadAll().catch(error =>"));
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("welcomeName").textContent, "Anwesh Sarkar", "the name appears while the My Tasks request remains pending");
  assert.equal(window.document.getElementById("profileAvatar").textContent, "AS");
  assert.equal(currentUserFetches, 0, "successful Context supplies the global navigation permissions without a duplicate /api/auth/me request");
  assert.equal(navUsers[0].uploadPortalAccess, true);
  pendingTasks.resolve({ data: [] });
  await window.__loadAllPromise;
});

test("GlaTask falls back to the shared current-user request if Context cannot provide navigation permissions", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  window.setInterval = () => 1;
  window.clearInterval = () => {};
  const navUsers = [];
  let currentUserFetches = 0;
  window.PremiumUX = {
    initLogout() {},
    fetchCurrentUser: async () => { currentUserFetches += 1; return { userRole: "NON_ADMIN", reportAccess: true }; },
    applyNavAccess: user => navUsers.push(user),
    apiJson: async url => {
      if (url === "/api/glatask/context") throw new Error("Context unavailable");
      if (url === "/api/glatask/my-tasks") return { data: [] };
      throw new Error(`Unexpected API request: ${url}`);
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript);
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(currentUserFetches, 1);
  assert.equal(navUsers[0].reportAccess, true, "the fallback retains existing shared navigation access handling");
});

test("Start, submission-form stop and Submit reconcile the authoritative task response without waiting for Context or My Tasks reloads", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => window.close());
  window.Date = frozenSunday("2026-12-22T05:00:00.000Z");
  window.matchMedia = () => ({ matches: false });
  const actionAlerts = [];
  window.alert = message => actionAlerts.push(String(message));
  window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new window.Event("close")); };
  window.requestAnimationFrame = callback => callback(window.performance.now());
  window.cancelAnimationFrame = () => {};
  window.setInterval = () => 1;
  window.clearInterval = () => {};
  const calls = [], actionVersions = [], delayedBackground = [];
  let delayBackground = false;
  const task = {
    id: "timer-task", task_name: "Synthetic timer task", task_giver_id: "worker", task_giver_name: "Worker", assigned_to: "worker", assigned_to_name: "Worker",
    approver_id: "manager", approver_name: "Manager", category: "Performance", status: "not_started", version: 1,
    created_at: "2026-12-22T04:00:00.000Z", submission_deadline: "2026-12-23T08:00:00.000Z", time_needed_minutes: 20,
    timer_visible: true, timer_running: false, actual_seconds: 0
  };
  const secondTask = { ...task, id: "queued-task", task_name: "Queued task", version: 1 };
  const serverTask = { ...task };
  let pendingStart = null;
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: async (url, options = {}) => {
    const method = options.method || "GET";
    calls.push({ url: String(url), method });
    if (url === "/api/glatask/context") return { data: { user: { id: "worker", name: "Worker", role: "EMPLOYEE" }, categories: ["Performance"], recipients: [], recipientCategories: {}, recipientRoles: {}, assignableCategories: {}, people: [], teamPeople: [], categoryPeople: {}, approvers: [] } };
    if (url === "/api/glatask/my-tasks") return { data: [{ ...task }, { ...secondTask }] };
    if (url.startsWith("/api/glatask/notifications?")) {
      if (delayBackground) { const pending = deferredResponse(); delayedBackground.push({ kind: "notifications", ...pending }); return pending.promise; }
      return { data: [], has_more: false, unread_count: 0 };
    }
    if (url === "/api/glatask/tab-cues/read") return { data: { updated: 0 } };
    if (url === "/api/glatask/tab-cues") {
      if (delayBackground) { const pending = deferredResponse(); delayedBackground.push({ kind: "cues", ...pending }); return pending.promise; }
      return { data: { my_tasks: false, to_approve: false } };
    }
    const actionMatch = /^\/api\/glatask\/tasks\/([^/]+)\/actions$/.exec(String(url));
    if (actionMatch) {
      const body = JSON.parse(options.body || "{}");
      actionVersions.push(`${body.action}:${body.version}`);
      if (body.version !== serverTask.version) throw Object.assign(new Error("Task changed elsewhere; reload and try again"), { status: 409 });
      serverTask.version += 1;
      serverTask.updated_at = "2026-12-22T06:00:00.000Z";
      if (body.action === "start") {
        serverTask.status = "in_progress";
        pendingStart = deferredResponse();
        return pendingStart.promise;
      }
      if (body.action === "stop_for_submission") serverTask.status = "in_progress";
      if (body.action === "submit") serverTask.status = "waiting_approval";
      return { data: { ...serverTask } };
    }
    throw new Error(`Unexpected request: ${url}`);
  } };
  window.eval(inlineScript);
  await new Promise(resolve => window.setTimeout(resolve, 0));
  const baselineContextReads = calls.filter(row => row.url === "/api/glatask/context").length;
  const baselineTaskReads = calls.filter(row => row.url === "/api/glatask/my-tasks").length;
  assert.equal(baselineContextReads, 1);
  assert.equal(baselineTaskReads, 1);
  const initialStart = window.document.querySelector('#taskRows [data-action="start"][data-task-id="timer-task"]');
  assert.ok(initialStart.classList.contains("execution-button--start"), "Start uses its dedicated green style");
  assert.equal(initialStart.disabled, false, "Start is available when there is no active task");
  assert.match(html, /\.execution-button\.execution-button--start \{[^}]*background:\s*linear-gradient\(#27aa69, #178653\)/);
  assert.match(html, /\.execution-button\.execution-button--start:disabled \{[^}]*background:\s*linear-gradient\(#fff, #f3f7f9\)/);
  delayBackground = true;

  window.document.querySelector('#taskRows [data-action="start"][data-task-id="timer-task"]').click();
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(window.document.querySelector('#taskRows [data-action="start"][data-task-id="queued-task"]').disabled, true, "other Start buttons disable while the first start is in flight");
  pendingStart.resolve({ data: { ...serverTask } });
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(window.document.querySelector('#taskRows [data-action="start"][data-task-id="queued-task"]').disabled, true, "other Start buttons stay disabled while a task is running");
  assert.equal(window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="timer-task"]')?.textContent, "Submit for approval");
  assert.match(window.document.getElementById("runningTaskIndicator").textContent, /Synthetic timer task/);

  window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="timer-task"]').click();
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("executionDialog").open, true);
  assert.equal(serverTask.version, 3, "the submit form uses the version returned by stop_for_submission");

  const proof = window.document.getElementById("proofTextInput");
  proof.value = "Synthetic proof";
  proof.dispatchEvent(new window.Event("input", { bubbles: true }));
  window.document.getElementById("executionForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("executionDialog").open, false);
  assert.deepEqual(actionAlerts, []);
  assert.equal(serverTask.status, "waiting_approval");
  assert.deepEqual(actionVersions, ["start:1", "stop_for_submission:2", "submit:3"]);
  const availableStart = window.document.querySelector('#taskRows [data-action="start"][data-task-id="queued-task"]');
  assert.equal(availableStart.disabled, false, "a new task can start after the active task is submitted");
  assert.equal(calls.filter(row => row.method === "POST" && row.url.endsWith("/actions")).length, 3);
  assert.equal(calls.filter(row => row.url === "/api/glatask/context").length, baselineContextReads, "timer actions do not reload unchanged identity or permissions");
  assert.equal(calls.filter(row => row.url === "/api/glatask/my-tasks").length, baselineTaskReads, "authoritative action responses update the visible list without a follow-up task-list read");
  assert.ok(delayedBackground.length >= 3, "notification and sidebar-cue refreshes continue independently in the background");
  for (const pending of delayedBackground) pending.resolve(pending.kind === "notifications"
    ? { data: [], has_more: false, unread_count: 0 }
    : { data: { my_tasks: false, to_approve: false } });
  await new Promise(resolve => window.setTimeout(resolve, 0));
});

test("timer-action refresh does not mark My Tasks unseen events while that section is hidden", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => window.close());
  window.matchMedia = () => ({ matches: false });
  window.alert = () => {};
  window.requestAnimationFrame = callback => callback(window.performance.now());
  window.cancelAnimationFrame = () => {};
  window.setInterval = () => 1;
  window.clearInterval = () => {};
  const calls = [];
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: async url => {
    calls.push(String(url));
    if (url === "/api/glatask/context") return { data: { user: { id: "worker", name: "Worker", role: "EMPLOYEE" }, categories: [], recipients: [], recipientCategories: {}, recipientRoles: {}, assignableCategories: {}, people: [], teamPeople: [], categoryPeople: {}, approvers: [] } };
    if (url === "/api/glatask/my-tasks") return { data: [] };
    if (url.startsWith("/api/glatask/notifications?")) return { data: [], has_more: false, unread_count: 0 };
    if (url === "/api/glatask/tab-cues") return { data: { my_tasks: true, to_approve: false } };
    if (url === "/api/glatask/task-badges") return { data: { my_tasks: 2, filters: { today: 1 }, notification_ids: {} } };
    throw new Error(`Unexpected API request: ${url}`);
  } };
  window.eval(inlineScript.replace("      loadAll().catch(error =>", "      window.__testRefreshTaskNotifications = refreshTaskNotificationsInBackground; loadAll().catch(error =>"));
  await new Promise(resolve => window.setTimeout(resolve, 0));
  const readsBefore = calls.filter(url => url === "/api/glatask/task-badges/read").length;
  window.document.getElementById("myTasksView").hidden = true;
  window.__testRefreshTaskNotifications();
  await new Promise(resolve => window.setTimeout(resolve, 0));
  assert.equal(calls.filter(url => url === "/api/glatask/task-badges/read").length, readsBefore, "opening or refreshing the portal does not acknowledge badges");
  assert.ok(calls.filter(url => url === "/api/glatask/task-badges").length >= 2, "badges refresh at startup and after a user task action");
});

test("opening Needs changes refreshes and acknowledges a rework notice shared with Upcoming", async t => {
  const notificationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  let badgeCalls = 0, acknowledgedIds = [];
  const emptyBadges = { data: { my_tasks: 0, filters: {}, notification_ids: {} } };
  const pendingBadges = { data: {
    my_tasks: 1,
    filters: { upcoming: 1, needs_changes: 1 },
    notification_ids: { upcoming: [notificationId], needs_changes: [notificationId] }
  } };
  const { dom, window, calls } = await loadSundayPage("EMPLOYEE", "2026-12-21T08:00:00.000Z", {}, {
    "/api/glatask/task-badges": () => {
      badgeCalls += 1;
      if (badgeCalls === 1) return emptyBadges;
      return acknowledgedIds.length ? emptyBadges : pendingBadges;
    },
    "/api/glatask/task-badges/read": options => {
      acknowledgedIds = JSON.parse(options.body).notification_ids;
      return { data: { updated: acknowledgedIds.length } };
    }
  });
  t.after(() => dom.window.close());
  assert.equal(badgeCalls, 1, "startup badge data predates the incoming rework notice");
  window.document.querySelector('[data-my-filter="needs_changes"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(acknowledgedIds, [notificationId], "the tab click refreshes and acknowledges the new shared notification ID");
  assert.equal(window.document.querySelector('[data-task-badge="needs_changes"]').hidden, true);
  assert.equal(window.document.querySelector('[data-task-badge="upcoming"]').hidden, true, "the same rework notice clears from Upcoming too");
  assert.equal(calls.filter(url => url === "/api/glatask/task-badges").length, 3, "fresh IDs are loaded before acknowledgement and badges are refreshed after it");
});

test("Completed Tasks filters are visible to managers and admins, hidden from employees", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  const anshulId = "7c78167a-0f1d-493a-abdc-d103eacfbb2d";
  for (const { role, id, isAnshul } of [
    { role: "EMPLOYEE", id: "employee" }, { role: "MANAGER", id: "manager" },
    { role: "ADMIN", id: "admin" }, { role: "ADMIN", id: anshulId, isAnshul: true }
  ]) {
    let contextRole = role;
    const calls = [];
    const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
    const { window } = dom;
    window.matchMedia = () => ({ matches: false });
    window.alert = () => {};
    window.requestAnimationFrame = callback => callback(Date.now());
    window.cancelAnimationFrame = () => {};
    window.setInterval = () => 1;
    window.clearInterval = () => {};
    window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: async url => {
      calls.push(url);
      if (url === "/api/glatask/context") return { data: { user: { id, name: role, role: contextRole }, categories: [], defaultCategory: null, recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: {}, approvers: [] } };
      if (url === "/api/glatask/my-tasks") return { data: [] };
      if (url.startsWith("/api/glatask/notifications?")) return { data: [], has_more: false, unread_count: 0 };
      if (url === "/api/glatask/tab-cues" || url === "/api/glatask/tab-cues/read") return { data: {} };
      return { data: [], summary: {}, total: 0, page: 1, pageSize: 20, hasMore: false };
    } };
    t.after(() => window.close());
    window.eval(inlineScript.replace("      loadAll().catch(error =>", "      window.__testRefresh = loadAll; loadAll().catch(error =>"));
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(window.document.getElementById("completedFilters").hidden, role === "EMPLOYEE", `${role} filter visibility`);
    assert.equal(window.document.getElementById("completedTeamFilter").hidden, Boolean(isAnshul), `${isAnshul ? "Anshul" : role} team filter visibility`);
    if (isAnshul) {
      const team = window.document.getElementById("completedTeam");
      team.value = "content";
      window.document.querySelector('[data-section="completed-tasks"]').click();
      await new Promise(resolve => setTimeout(resolve, 0));
      const request = calls.find(url => url.startsWith("/api/glatask/completed-tasks?"));
      assert.ok(request, "Anshul's Completed Tasks still loads");
      assert.equal(new URLSearchParams(request.split("?")[1]).get("team"), "", "Anshul's hidden team selection never filters the request");
    }
    const viewIds = { "my-tasks": "myTasksView", "assigned-by-me": "assignedByMeView", "assign-task": "assignTaskView", "to-approve": "toApproveView", "completed-tasks": "completedTasksView", "team-tasks": "teamTasksView", "team-workload": "teamWorkloadView" };
    for (const button of window.document.querySelectorAll(".section-button[data-section]")) {
      if (button.hidden) continue;
      button.click();
      const slot = window.document.querySelector(`#${viewIds[button.dataset.section]} [data-notification-slot]`);
      assert.equal(window.document.getElementById("notificationPopover").parentElement, slot, `Notifications follows ${button.dataset.section} heading`);
    }
    if (role === "MANAGER") {
      contextRole = "EMPLOYEE";
      await window.__testRefresh();
      assert.equal(window.document.querySelector('[data-section="to-approve"]').hidden, true, "a refreshed Employee role hides To Approve");
      assert.equal(window.document.getElementById("toApproveView").hidden, true, "a refreshed Employee role closes the review view");
    }
  }
});

test("Completed Tasks loads on open, supports View more and refreshes only for its filters", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.alert = () => {};
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  const intervals = [];
  window.setInterval = callback => { intervals.push(callback); return intervals.length; };
  window.clearInterval = () => {};
  const calls = [];
  window.HTMLElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  window.HTMLElement.prototype.close = function () { this.removeAttribute("open"); };
  const row = (id, number) => ({ id, task_name: `Task ${number}`, task_giver_name: "Admin", assigned_to_name: "Worker", category: "Performance", created_at: "2026-12-20T01:00:00Z", submitted_at: "2026-12-20T02:00:00Z", original_time_needed_minutes: 30, actual_seconds: 1200, productivity_percent: 150 });
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: async url => {
    calls.push(url);
    if (url === "/api/glatask/context") return { data: { user: { id: "admin", name: "Admin", role: "ADMIN" }, categories: ["Performance"], defaultCategory: null, recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Performance: [] }, approvers: [] } };
    if (url === "/api/glatask/my-tasks") return { data: [] };
    if (url.startsWith("/api/glatask/notifications?")) return { data: [], has_more: false, unread_count: 0 };
    if (url === "/api/glatask/tab-cues" || url === "/api/glatask/tab-cues/read") return { data: {} };
    if (url.startsWith("/api/glatask/completed-tasks?")) {
      const params = new URLSearchParams(url.split("?")[1]), page = Number(params.get("page"));
      return { data: { rows: [row(`task-${page}`, page)], summary: { completed_count: 21, estimated_seconds: 1800, actual_seconds: 1200, productivity_percent: 150 }, people: [{ id: "worker", name: "Worker" }], teams: [{ value: "content", name: "Content" }, { value: "design", name: "Design" }], categories: ["Performance"], page, pageSize: 20, total: 21, hasMore: page === 1 } };
    }
    if (url === "/api/glatask/tasks/task-1") return { data: { id: "task-1", task_name: "Task 1", category: "Performance", task_giver_name: "Admin", assigned_to_name: "Worker", status: "completed", sessions: [], submissions: [], events: [] } };
    throw new Error(`Unexpected API request: ${url}`);
  } };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript.replace("      loadAll().catch(error =>", "      window.__testRefresh = loadAll; loadAll().catch(error =>"));
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  await settle();
  assert.equal(calls.some(url => url.startsWith("/api/glatask/completed-tasks?")), false, "startup makes no Completed Tasks request");
  let hiddenMutations = 0;
  const observer = new window.MutationObserver(records => { hiddenMutations += records.length; });
  observer.observe(window.document.getElementById("completedRows"), { childList: true, subtree: true, characterData: true });
  intervals.forEach(callback => { for (let index = 0; index < 60; index++) callback(); });
  await settle();
  observer.disconnect();
  assert.equal(hiddenMutations, 0, "hidden Completed Tasks remains untouched over 60 simulated timer ticks");
  window.document.querySelector('[data-section="completed-tasks"]').click();
  await settle();
  assert.equal(calls.filter(url => url.startsWith("/api/glatask/completed-tasks?")).length, 1);
  assert.match(window.document.getElementById("completedRows").textContent, /Task 1/, window.document.getElementById("completedStatus").textContent);
  const completedName = window.document.querySelector("#completedRows .completed-detail");
  assert.ok(completedName.classList.contains("task-name-button"), "completed task names reuse the text button styling hook");
  assert.equal(completedName.getAttribute("type"), "button");
  assert.equal(completedName.parentElement.querySelector(".my-task-category").textContent, "Performance", "category appears below the name in its own muted line");
  assert.match(html, /#completedRows \.task-name-button \{[^}]*border-radius:\s*999px;[^}]*background:\s*#f2faf8;/, "completed names use a rounded pill button");
  assert.match(html, /#completedRows \.task-name-button:focus-visible\s*\{/);
  assert.match(html, /#completedRows \.task-name-button \{[^}]*min-height:\s*44px;/, "the pill keeps a comfortable mobile target");
  completedName.click();
  await settle();
  assert.ok(calls.includes("/api/glatask/tasks/task-1"), "clicking the name fetches task details");
  assert.equal(window.document.getElementById("taskDetailDialog").open, true, "clicking the name opens task details");
  assert.doesNotMatch([...window.document.querySelectorAll("#completedHead th")].map(cell => cell.textContent).join(" "), /Task No/);
  assert.equal(window.document.getElementById("completedSearch").placeholder, "Task name or ID");
  window.document.getElementById("completedViewMore").click();
  await settle();
  assert.equal(calls.filter(url => url.startsWith("/api/glatask/completed-tasks?")).length, 2);
  assert.match(window.document.getElementById("completedRows").textContent, /Task 2/);
  assert.equal(window.document.querySelectorAll("#completedRows tr").length, 2);
  window.document.getElementById("completedCategory").value = "Performance";
  window.document.getElementById("completedCategory").dispatchEvent(new window.Event("change", { bubbles: true }));
  await settle();
  assert.equal(new URLSearchParams(calls.at(-1).split("?")[1]).get("page"), "1", "filter change resets the visible batch");
  assert.deepEqual([...window.document.getElementById("completedTeam").options].map(option => [option.value, option.textContent]), [["", "All teams"], ["content", "Content"], ["design", "Design"]]);
  window.document.getElementById("completedTeam").value = "content";
  window.document.getElementById("completedTeam").dispatchEvent(new window.Event("change", { bubbles: true }));
  await settle();
  assert.equal(new URLSearchParams(calls.at(-1).split("?")[1]).get("team"), "content");
});

test("latest Team Tasks and Workload filters win delayed responses and failed reads release locks", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.matchMedia = () => ({ matches: false });
  window.alert = () => {};
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  let intervalCount = 0, listenerCount = 0;
  window.setInterval = () => ++intervalCount;
  const nativeAdd = window.EventTarget.prototype.addEventListener;
  window.EventTarget.prototype.addEventListener = function (...args) { listenerCount++; return nativeAdd.apply(this, args); };
  const team = [], workload = [];
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async url => {
      if (url === "/api/glatask/context") return { data: { user: { id: "admin", name: "Admin", role: "ADMIN" }, categories: ["Performance"], defaultCategory: "Performance", recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Performance: [] }, approvers: [] } };
      if (url === "/api/glatask/my-tasks") return { data: [] };
      if (url.startsWith("/api/glatask/notifications?")) return { data: [], has_more: false, unread_count: 0 };
      if (url === "/api/glatask/tab-cues" || url === "/api/glatask/tab-cues/read") return { data: {} };
      if (url.startsWith("/api/glatask/team-tasks")) { const item = deferredResponse(); team.push(item); return item.promise; }
      if (url.startsWith("/api/glatask/workload?")) { const item = deferredResponse(); workload.push(item); return item.promise; }
      throw new Error(`Unexpected API request: ${url}`);
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript.replace('      loadAll().catch(error =>', '      window.__testRefresh = loadAll; loadAll().catch(error =>'));
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  await settle();
  const listenersAfterInit = listenerCount;
  window.document.querySelector('[data-section="team-tasks"]').click();
  window.document.getElementById("teamDeadlineFrom").value = "2026-12-22";
  window.document.getElementById("applyTeamFilters").click();
  assert.equal(team.length, 2);
  team[1].resolve({ data: [{ task_name: "New result", status: "pending" }] });
  await settle();
  team[0].resolve({ data: [{ task_name: "Old result", status: "pending" }] });
  await settle();
  assert.match(window.document.getElementById("teamTaskRows").textContent, /New result/);
  assert.doesNotMatch(window.document.getElementById("teamTaskRows").textContent, /Old result/);

  window.document.querySelector('[data-section="team-workload"]').click();
  window.document.getElementById("workloadDatePreset").value = "today";
  window.document.getElementById("workloadDatePreset").dispatchEvent(new window.Event("change"));
  assert.equal(workload.length, 2);
  workload[1].resolve({ data: [], summary: {}, total: 0, page: 1, pageSize: 25, totalPages: 1, filter_options: { employees: [{ id: "designer", name: "Designer One" }, { id: "designer-two", name: "Designer Two" }], categories: ["Performance"], givers: [] } });
  await settle();
  assert.deepEqual([...window.document.querySelectorAll("#workloadEmployeeFilter option")].map(option => option.textContent), ["All authorised employees", "Designer One", "Designer Two"], "roster options render even when the API returns no tasks");
  workload[0].reject(new Error("Old request failed"));
  await settle();
  assert.doesNotMatch(window.document.getElementById("workloadRows").textContent, /Old request failed/);
  window.document.getElementById("workloadDatePreset").value = "this_week";
  window.document.getElementById("workloadDatePreset").dispatchEvent(new window.Event("change"));
  assert.equal(workload.length, 3);
  workload[2].reject(new Error("Current request failed"));
  await settle();
  assert.match(window.document.getElementById("workloadRows").textContent, /Current request failed/);
  window.document.getElementById("workloadDatePreset").dispatchEvent(new window.Event("change"));
  assert.equal(workload.length, 4, "failure releases the matching request lock");
  workload[3].resolve({ data: [], summary: {}, total: 0, page: 1, pageSize: 25, totalPages: 1 });
  await settle();
  window.document.getElementById("workloadDatePreset").value = "today";
  window.document.getElementById("workloadDatePreset").dispatchEvent(new window.Event("change"));
  assert.equal(workload.length, 5);
  const refresh = window.__testRefresh();
  await settle();
  assert.equal(workload.length, 6, "post-mutation refresh starts a new request");
  workload[5].resolve({ data: [], summary: { pending_tasks: 7 }, total: 0, page: 1, pageSize: 25, totalPages: 1 });
  await refresh;
  workload[4].resolve({ data: [], summary: { pending_tasks: 1 }, total: 0, page: 1, pageSize: 25, totalPages: 1 });
  await settle();
  assert.match(window.document.getElementById("workloadSummaryCards").textContent, /Pending tasks7/);
  for (let index = 0; index < 20; index++) window.document.querySelector(`[data-section="${index % 2 ? "team-tasks" : "team-workload"}"]`).click();
  assert.equal(intervalCount, 1);
  assert.equal(listenerCount, listenersAfterInit);
  for (const item of team.slice(2)) item.resolve({ data: [] });
  for (const item of workload.slice(4)) item.resolve({ data: [], summary: {}, total: 0, page: 1, pageSize: 25, totalPages: 1 });
  await settle();
});

test("Completed Tasks ignores an older delayed filter response", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.alert = () => {};
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  const pending = new Map();
  const data = name => ({ data: { rows: [{ id: name, task_name: name, category: "Performance", created_at: "2026-12-20T01:00:00Z", submitted_at: "2026-12-20T02:00:00Z", original_time_needed_minutes: 30, actual_seconds: 600, productivity_percent: 300 }], summary: { completed_count: 1, estimated_seconds: 1800, actual_seconds: 600, productivity_percent: 300 }, people: [], categories: ["Performance"], page: 1, pageSize: 20, total: 1, hasMore: false } });
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: url => {
    if (url === "/api/glatask/context") return Promise.resolve({ data: { user: { id: "admin", name: "Admin", role: "ADMIN" }, categories: ["Performance"], defaultCategory: null, recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Performance: [] }, approvers: [] } });
    if (url === "/api/glatask/my-tasks") return Promise.resolve({ data: [] });
    if (url.startsWith("/api/glatask/notifications?")) return Promise.resolve({ data: [], has_more: false, unread_count: 0 });
    if (url === "/api/glatask/tab-cues" || url === "/api/glatask/tab-cues/read") return Promise.resolve({ data: {} });
    if (url.startsWith("/api/glatask/completed-tasks?")) {
      const q = new URLSearchParams(url.split("?")[1]).get("q");
      if (!q) return Promise.resolve(data("initial"));
      const request = deferredResponse(); pending.set(q, request); return request.promise;
    }
    throw new Error(`Unexpected API request: ${url}`);
  } };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript.replace("      loadAll().catch(error =>", "      window.__testRefresh = loadAll; loadAll().catch(error =>"));
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  const debounce = () => new Promise(resolve => setTimeout(resolve, 330));
  await settle();
  window.document.querySelector('[data-section="completed-tasks"]').click();
  await settle();
  const search = window.document.getElementById("completedSearch");
  search.value = "older"; search.dispatchEvent(new window.Event("input", { bubbles: true }));
  await debounce();
  search.value = "newer"; search.dispatchEvent(new window.Event("input", { bubbles: true }));
  await debounce();
  assert.equal(pending.has("older"), true);
  assert.equal(pending.has("newer"), true);
  pending.get("newer").resolve(data("newer result"));
  await settle();
  pending.get("older").resolve(data("older result"));
  await settle();
  assert.match(window.document.getElementById("completedRows").textContent, /newer result/);
  assert.doesNotMatch(window.document.getElementById("completedRows").textContent, /older result/);
});

test("Completed Tasks discards a pending response when leaving and reopens with a fresh request", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.matchMedia = () => ({ matches: false });
  window.alert = () => {};
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  const pending = [];
  const completedData = name => ({ data: {
    rows: [{ id: name, task_name: name, task_giver_name: "Admin", assigned_to_name: "Worker", category: "Performance", created_at: "2026-12-20T01:00:00Z", submitted_at: "2026-12-20T02:00:00Z", original_time_needed_minutes: 30, actual_seconds: 600, productivity_percent: 300 }],
    summary: { completed_count: 1, estimated_seconds: 1800, actual_seconds: 600, productivity_percent: 300 },
    people: [{ id: "worker", name: "Worker" }], teams: [{ value: "content", name: "Content" }], categories: ["Performance"], page: 1, pageSize: 20, total: 1, hasMore: false
  } });
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: url => {
    if (url === "/api/glatask/context") return Promise.resolve({ data: { user: { id: "admin", name: "Admin", role: "ADMIN" }, categories: ["Performance"], defaultCategory: null, recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Performance: [] }, approvers: [] } });
    if (url === "/api/glatask/my-tasks") return Promise.resolve({ data: [] });
    if (url.startsWith("/api/glatask/notifications?")) return Promise.resolve({ data: [], has_more: false, unread_count: 0 });
    if (url === "/api/glatask/tab-cues" || url === "/api/glatask/tab-cues/read") return Promise.resolve({ data: {} });
    if (url.startsWith("/api/glatask/completed-tasks?")) { const request = deferredResponse(); pending.push(request); return request.promise; }
    throw new Error(`Unexpected API request: ${url}`);
  } };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript.replace("      loadAll().catch(error =>", "      window.__testRefresh = loadAll; loadAll().catch(error =>"));
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  await settle();
  window.document.querySelector('[data-section="completed-tasks"]').click();
  await settle();
  assert.equal(pending.length, 1);
  window.document.querySelector('[data-section="my-tasks"]').click();
  window.document.querySelector('[data-section="completed-tasks"]').click();
  await settle();
  assert.equal(pending.length, 2, "returning to the section starts a fresh request instead of reusing a hidden pending one");
  pending[1].resolve(completedData("fresh completed task"));
  await settle();
  pending[0].resolve(completedData("stale completed task"));
  await settle();
  assert.match(window.document.getElementById("completedRows").textContent, /fresh completed task/);
  assert.doesNotMatch(window.document.getElementById("completedRows").textContent, /stale completed task/);
  assert.equal(window.document.getElementById("completedStatus").textContent, "");
});

function frozenSunday(now) {
  const RealDate = now instanceof Date ? now : new Date(now);
  return class FrozenDate extends Date {
    constructor(...args) { super(...(args.length ? args : [RealDate.toISOString()])); }
    static now() { return RealDate.getTime(); }
  };
}

async function loadSundayPage(role = "EMPLOYEE", now = "2026-12-20T08:00:00.000Z", contextOverrides = {}, extraResponses = {}) {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  window.alert = () => {};
  window.requestAnimationFrame = callback => callback(Date.now());
  window.cancelAnimationFrame = () => {};
  const calls = [];
  window.Date = frozenSunday(now);
  window.setInterval = () => 1; // keep this test deterministic; the page timer only repaints local clocks
  const taskName = "Sunday task must stay hidden";
  const responses = {
    "/api/glatask/context": { data: {
      user: { id: "worker", name: "Worker", role },
      categories: ["Performance"], defaultCategory: "Performance",
      recipients: [{ id: "worker", name: "Worker", self: true }],
      recipientCategories: { worker: ["Performance"] },
      recipientRoles: { worker: "EMPLOYEE" },
      people: [{ id: "worker", name: "Worker" }],
      categoryPeople: { Performance: [{ id: "worker", name: "Worker" }] },
      approvers: [], ...contextOverrides
    } },
    "/api/glatask/my-tasks": { data: [{
      id: "sunday-task", task_name: taskName, task_giver_name: "Manager", assigned_to: "worker",
      task_giver_id: "manager", category: "Performance", status: "in_progress",
      submission_deadline: "2026-12-20T08:00:00.000Z", created_at: "2026-12-20T07:00:00.000Z",
      time_needed_minutes: 30, timer_running: true, timer_visible: true,
      timer_started_at: "2026-12-20T07:00:00.000Z", actual_seconds: 0
    }] },
    "/api/glatask/notifications?limit=15&offset=0": { data: [], has_more: false, unread_count: 0 },
    "/api/glatask/tab-cues": { data: { my_tasks: true, to_approve: true } },
    "/api/glatask/approvals": { data: [] },
    "/api/glatask/approvals/count": { data: { count: 0 } }
  };
  window.PremiumUX = {
    initLogout() {},
    fetchCurrentUser: async () => null,
    applyNavAccess() {},
    apiJson: async (url, options) => {
      calls.push(String(url));
      if (Object.hasOwn(extraResponses, String(url))) return typeof extraResponses[String(url)] === "function" ? extraResponses[String(url)](options) : extraResponses[String(url)];
      const response = responses[String(url)];
      if (!response) throw new Error(`Unexpected API request: ${url}`);
      return response;
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  assert.ok(inlineScript, "GlaTask inline app script exists");
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  return { dom, window, calls, taskName };
}

test("Assign Task dropdown limits selection to the permitted category roster", async t => {
  const categories = ["Socials", "Performance", "Operations"];
  const people = ["worker", "head", "shared", "other", "restricted"].map(id => ({ id, name: id }));
  const [self, head, shared, other, restricted] = people;
  for (const role of ["ADMIN", "MANAGER", "EMPLOYEE"]) {
    const { dom, window } = await loadSundayPage(role, "2026-12-21T08:00:00Z", {
      categories, defaultCategory: "Socials", recipients: role === "EMPLOYEE" ? [self] : people,
      recipientCategories: { worker: categories, head: role === "ADMIN" ? categories : [], shared: categories, other: categories, restricted: ["Performance"] },
      assignableCategories: { worker: categories, head: role === "ADMIN" ? categories : [], shared: role === "ADMIN" ? categories : ["Socials", "Performance"], other: role === "ADMIN" ? ["Performance"] : [], restricted: ["Performance"] },
      recipientRoles: { head: "MANAGER" }, approverCategories: { head: ["Socials"] },
      categoryPeople: { Socials: [shared, restricted], Performance: [shared, other] }
    });
    t.after(() => dom.window.close());
    const byId = id => window.document.getElementById(id);
    const list = byId("assignedToOptions");
    const options = () => [...list.querySelectorAll("[data-recipient-id]")].map(option => option.dataset.recipientId);
    const change = value => {
      byId("taskCategory").value = value;
      byId("taskCategory").dispatchEvent(new window.Event("change"));
    };
    assert.equal(byId("assignedToSearch"), null, "assignee control has no editable search field");
    assert.deepEqual(options(), { ADMIN: ["worker", "head", "shared"], MANAGER: ["worker", "shared"], EMPLOYEE: ["worker"] }[role]);
    if (role === "EMPLOYEE") assert.equal(byId("assignedTo").value, "worker", "eligible employees start with themselves selected");
    if (role !== "ADMIN") continue;
    byId("assignedToToggle").click();
    assert.equal(byId("assignedToToggle").getAttribute("aria-expanded"), "true");
    change("Performance");
    assert.deepEqual(options(), ["worker", "head", "other", "restricted", "shared"]);
    list.querySelector('[data-recipient-id="other"]').click();
    assert.equal(byId("assignedTo").value, "other");
    change("Socials");
    assert.equal(byId("assignedTo").value, "");
    assert.equal(byId("assignedToLabel").textContent, "Select a person");
    change("Operations");
    assert.deepEqual(options(), ["worker", "head", "shared"]);
    change("");
    assert.equal(list.textContent, "Choose a category first");
  }
});

test("Anshul's normal Assign Task picker follows the selected category roster", async t => {
  const anshulId = "7c78167a-0f1d-493a-abdc-d103eacfbb2d";
  const categoryPeople = {
    "E-Commerce": [{ id: "ecom-manager", name: "Ecom Manager" }, { id: "ecom-worker", name: "Ecom Worker" }],
    Performance: [{ id: "performance-worker", name: "Performance Worker" }]
  };
  const people = [{ id: anshulId, name: "Anshul Choukhany" }, ...Object.values(categoryPeople).flat()];
  const categories = ["E-Commerce", "Performance", "Socials"];
  const allCategories = Object.fromEntries(people.map(person => [person.id, categories]));
  const { dom, window } = await loadSundayPage("ADMIN", "2026-12-21T08:00:00Z", {
    user: { id: anshulId, name: "Anshul Choukhany", role: "ADMIN" },
    categories, recipients: people, recipientCategories: allCategories, assignableCategories: allCategories,
    categoryPeople
  });
  t.after(() => dom.window.close());
  const byId = id => window.document.getElementById(id);
  const options = () => [...byId("assignedToOptions").querySelectorAll("[data-recipient-id]")].map(option => option.dataset.recipientId);
  byId("addTaskButton").click();
  const selectCategory = category => {
    byId("taskCategory").value = category;
    byId("taskCategory").dispatchEvent(new window.Event("change"));
  };

  selectCategory("E-Commerce");
  assert.deepEqual(options(), ["ecom-manager", "ecom-worker"]);
  byId("assignedToToggle").click();
  byId("assignedToOptions").querySelector('[data-recipient-id="ecom-worker"]').click();
  selectCategory("Performance");
  assert.deepEqual(options(), ["performance-worker"]);
  assert.equal(byId("assignedTo").value, "", "a selection outside the newly selected category is cleared");
  selectCategory("Socials");
  assert.deepEqual(options(), []);
  assert.equal(byId("assignedToLabel").textContent, "No eligible people");
});

test("Anshul's explicit self-assignment shortcut remains available outside the category roster", async t => {
  const anshulId = "7c78167a-0f1d-493a-abdc-d103eacfbb2d";
  let createPayload = null;
  const { dom, window } = await loadSundayPage("ADMIN", "2026-12-21T08:00:00Z", {
    user: { id: anshulId, name: "Anshul Choukhany", role: "ADMIN" },
    categories: ["E-Commerce", "Performance"],
    recipients: [{ id: anshulId, name: "Anshul Choukhany" }, { id: "ecom-worker", name: "Ecom Worker" }],
    recipientCategories: { [anshulId]: ["E-Commerce", "Performance"], "ecom-worker": ["E-Commerce"] },
    assignableCategories: { [anshulId]: ["E-Commerce", "Performance"], "ecom-worker": ["E-Commerce"] },
    categoryPeople: { "E-Commerce": [{ id: "ecom-worker", name: "Ecom Worker" }] }
  }, {
    "/api/glatask/tasks": options => { createPayload = JSON.parse(options.body); return { data: { id: "self-created" } }; }
  });
  t.after(() => dom.window.close());
  const byId = id => window.document.getElementById(id);
  const options = () => [...byId("assignedToOptions").querySelectorAll("[data-recipient-id]")].map(option => option.dataset.recipientId);
  byId("addSelfTask").click();
  assert.equal(byId("assignedTo").value, anshulId);
  byId("taskCategory").value = "E-Commerce";
  byId("taskCategory").dispatchEvent(new window.Event("change"));
  assert.equal(byId("assignedTo").value, anshulId, "the explicit self shortcut retains its selection after choosing a category");
  byId("assignedToToggle").click();
  assert.deepEqual(options(), ["ecom-worker"], "self remains absent from the ordinary category picker");

  byId("taskNameInput").value = "Anshul category self assignment";
  byId("timeNeededInput").value = "10";
  byId("submissionDeadlineInput").value = "2026-12-23T17:13";
  byId("assignTaskForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(createPayload?.assigned_to, anshulId, "the explicit self shortcut passes form validation");
  assert.equal(createPayload?.category, "E-Commerce");
});

test("Assign Task keeps the self-assignment note without showing workload summary cards", async t => {
  const { dom, window, calls } = await loadSundayPage("MANAGER", "2026-12-21T08:00:00.000Z", {
    recipients: [{ id: "worker", name: "Worker", self: true }],
    recipientCategories: { worker: ["Performance"] },
    recipientRoles: { worker: "MANAGER" }
  });
  t.after(() => dom.window.close());
  window.document.querySelector('[data-section="assign-task"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("assignTaskFormPanel").hidden, false, "selecting Assign Task opens the form automatically");
  assert.equal(window.document.getElementById("addTaskButton").getAttribute("aria-expanded"), "true");
  assert.equal(window.document.getElementById("workloadSummary"), null, "the three workload summary cards are removed from Assign Task");
  assert.equal(calls.some(url => url.startsWith("/api/glatask/workload?")), false, "opening Assign Task does not fetch workload data");
  window.document.getElementById("assignedToToggle").click();
  window.document.querySelector('#assignedToOptions [data-recipient-id="worker"]').click();
  const note = window.document.getElementById("approverSummary");
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /No approver is needed/);
  assert.match(note.textContent, /completes it automatically/);
  window.document.getElementById("addTaskButton").click();
  assert.equal(window.document.getElementById("assignTaskFormPanel").hidden, true, "+ Add Task still closes the form");
  assert.equal(window.document.getElementById("addTaskButton").getAttribute("aria-expanded"), "false");
  window.document.querySelector('[data-section="my-tasks"]').click();
  window.document.querySelector('[data-section="assign-task"]').click();
  assert.equal(window.document.getElementById("assignTaskFormPanel").hidden, false, "selecting Assign Task again reopens a closed form");
  assert.equal(window.document.getElementById("addTaskButton").getAttribute("aria-expanded"), "true");
});

test("Assign Task restores the manager category and eligible people on first open and after saving", async t => {
  const people = [
    { id: "worker", name: "Subhadeep Chakraborty", self: true },
    { id: "member-a", name: "Team Member A" },
    { id: "member-b", name: "Team Member B" },
    { id: "outside", name: "Outside Category" }
  ];
  let createPayload = null;
  const { dom, window } = await loadSundayPage("MANAGER", "2026-12-21T08:00:00Z", {
    recipients: people,
    recipientCategories: { worker: ["Performance"], "member-a": ["Performance"], "member-b": ["Performance"], outside: ["Socials"] },
    assignableCategories: { worker: ["Performance"], "member-a": ["Performance"], "member-b": ["Performance"], outside: ["Socials"] },
    recipientRoles: { worker: "MANAGER", "member-a": "EMPLOYEE", "member-b": "EMPLOYEE", outside: "EMPLOYEE" }
  }, {
    "/api/glatask/tasks": options => { createPayload = JSON.parse(options.body); return { data: { id: "created-task" } }; }
  });
  t.after(() => dom.window.close());
  const byId = id => window.document.getElementById(id);
  const options = () => [...byId("assignedToOptions").querySelectorAll("[data-recipient-id]")].map(option => option.dataset.recipientId);
  byId("addTaskButton").click();
  assert.equal(byId("taskCategory").value, "Performance", "the visible fixed category is backed by the category used by the picker");
  assert.equal(byId("taskCategoryFixedValue").textContent, "Performance");
  assert.deepEqual(options(), ["worker", "member-a", "member-b"], "first open lists only eligible people under the manager for this category");

  byId("taskNameInput").value = "Reopen category test";
  byId("timeNeededInput").value = "10";
  byId("submissionDeadlineInput").value = "2026-12-23T17:13";
  byId("assignedToToggle").click();
  byId("assignedToOptions").querySelector('[data-recipient-id="member-a"]').click();
  byId("assignTaskForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(createPayload?.category, "Performance");
  assert.equal(createPayload?.assigned_to, "member-a");
  assert.equal(byId("taskCategory").value, "", "successful save reset the underlying form control");

  byId("addTaskFromAssignments").click();
  assert.equal(byId("taskCategory").value, "Performance", "reopening restores the manager category from Context");
  assert.equal(byId("taskCategoryFixedValue").textContent, byId("taskCategory").value, "display and submitted category stay synchronized");
  assert.deepEqual(options(), ["worker", "member-a", "member-b"], "reopening refreshes the eligible list and excludes unrelated people");
});

test("Sunday hides real task rows and avoids fetching hidden task lists for every role", async t => {
  for (const role of ["EMPLOYEE", "MANAGER", "ADMIN"]) {
    await t.test(role, async tRole => {
      const { dom, window, calls, taskName } = await loadSundayPage(role);
      tRole.after(() => dom.window.close());
      const expectedStartupCalls = [
        "/api/glatask/context", "/api/glatask/my-tasks",
        "/api/glatask/notifications?limit=15&offset=0", "/api/glatask/tab-cues", "/api/glatask/task-badges"
      ];
      assert.deepEqual(calls.slice().sort(), expectedStartupCalls.slice().sort());
      assert.equal(window.document.getElementById("assignedByMeButton").hidden, role === "EMPLOYEE");
      assert.match(window.document.getElementById("welcome").textContent, /Welcome Worker/);
      assert.equal(window.document.getElementById("welcomeName").textContent, "Worker");
      assert.equal(window.document.querySelector(".task-menu-bar strong, .task-brand, .task-workspace-label"), null);
      assert.ok(window.document.querySelector('.app-nav a[href="/glatask.html"]'), "the global GlaTask destination remains available");

      for (const section of ["assigned-by-me", "team-tasks", "team-workload", "to-approve", "assign-task", "my-tasks"]) {
        window.document.querySelector(`[data-section="${section}"]`).click();
      }

      for (const id of ["taskRows", "assignedByMeRows", "teamTaskRows", "workloadRows", "approvalRows"]) {
        assert.match(window.document.getElementById(id).textContent, /No work is shown on Sundays\./, id);
      }
      assert.equal(window.document.getElementById("workloadSummaryCards").textContent.trim(), "");
      assert.equal(window.document.getElementById("runningTaskIndicator").hidden, true);
      assert.equal(window.document.body.textContent.includes(taskName), false);
      assert.deepEqual(calls.slice().sort(), expectedStartupCalls.slice().sort(), "opening hidden task sections on Sunday performs no task-list reads");
    });
  }
});

test("mobile GlaTask navigation closes on Escape and scrim and returns focus", async t => {
  const { dom, window } = await loadSundayPage("ADMIN");
  t.after(() => dom.window.close());
  window.matchMedia = () => ({ matches: true });
  window.dispatchEvent(new window.Event("resize"));
  const layout = window.document.querySelector(".task-layout");
  const toggle = window.document.getElementById("taskMenuToggleMobile");
  const scrim = window.document.getElementById("taskNavScrim");
  assert.equal(toggle.nextElementSibling, layout, "the mobile menu button stays outside the drawer workspace");
  assert.equal(toggle.getAttribute("aria-expanded"), "false", "mobile navigation starts closed");
  toggle.click();
  assert.equal(layout.classList.contains("nav-open"), true);
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.equal(window.document.activeElement.dataset.section, "my-tasks");
  window.document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(layout.classList.contains("nav-open"), false);
  assert.equal(window.document.activeElement, toggle);
  toggle.click();
  scrim.click();
  assert.equal(layout.classList.contains("nav-open"), false);
  assert.equal(scrim.hidden, true);
  assert.equal(window.document.activeElement, toggle);
  toggle.click();
  window.document.querySelector('[data-section="team-tasks"]').click();
  assert.equal(layout.classList.contains("nav-open"), false, "selecting a section closes the drawer");
});

test("Assign Task preview follows current inputs without extra API requests", async t => {
  const { dom, window, calls } = await loadSundayPage("MANAGER");
  t.after(() => dom.window.close());
  window.document.querySelector('[data-section="assign-task"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const callCount = calls.length;
  window.document.getElementById("taskNameInput").value = "Preview task";
  window.document.getElementById("taskNameInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  window.document.getElementById("taskLinkInput").value = "https://example.test/brief";
  window.document.getElementById("taskLinkInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  window.document.getElementById("submissionDeadlineInput").value = "2026-12-22T15:30";
  window.document.getElementById("submissionDeadlineInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(window.document.getElementById("previewTaskName").textContent, "Preview task");
  assert.equal(window.document.getElementById("previewTaskLink").textContent, "https://example.test/brief");
  assert.equal(window.document.getElementById("previewTaskDeadline").textContent, "2026-12-22T15:30");
  assert.equal(calls.length, callCount);
});

test("successful assignment navigates to its owner list without opening task details", () => {
  const html = fs.readFileSync(pagePath, "utf8");
  const submitHandler = html.slice(html.indexOf('$("assignTaskForm").addEventListener("submit"'), html.indexOf('$("taskRows").addEventListener("click"'));
  assert.match(submitHandler, /const destination = payload\.assigned_to === context\.user\.id \? "my-tasks" : "assigned-by-me"/);
  assert.match(submitHandler, /showSection\(destination\)/);
  assert.doesNotMatch(submitHandler, /openDetail\(/);
});

test("task Activity history hides submission-prepared timer bookkeeping", async t => {
  const detail = {
    id: "sunday-task", task_name: "Task with submissions", task_giver_id: "manager", task_giver_name: "Manager",
    assigned_to: "worker", assigned_to_name: "Worker", approver_id: "manager", approver_name: "Manager",
    category: "Performance", status: "waiting_approval", created_at: "2026-12-23T07:00:00.000Z",
    submission_deadline: "2026-12-24T08:00:00.000Z", time_needed_minutes: 30, timer_visible: true,
    sessions: [
      { id: "session-1", worker_name: "Worker", started_at: "2026-12-23T18:25:00.000Z", ended_at: "2026-12-23T18:35:00.000Z", actual_seconds: 600, corrected_by: "admin", corrected_by_name: "Admin", correction_reason: "Clock correction" },
      { id: "session-2", worker_name: "Worker", started_at: "2026-12-24T08:00:00.000Z", ended_at: null, actual_seconds: 45 }
    ], submissions: [
      { version: 1, submitted_at: "2026-12-23T07:10:00.000Z", proof_text: "Earlier proof", proof_links: ["https://example.test/brief"], attachment_url: "https://example.test/proof.txt", attachment_name: "proof.txt", decision: "changes_requested", feedback: "Please add labels" },
      { version: 2, submitted_at: "2026-12-23T07:11:00.000Z", proof_text: "Latest proof", decision: null }
    ], events: [
      { event_type: "created", actor_name: "Manager", created_at: "2026-12-23T07:00:00.000Z" },
      { event_type: "submission_prepared", actor_name: "Worker", created_at: "2026-12-23T07:10:00.000Z" },
      { event_type: "submitted", actor_name: "Worker", created_at: "2026-12-23T07:11:00.000Z" },
      { event_type: "request_changes", actor_name: "Manager", created_at: "2026-12-23T07:12:00.000Z", reason: "Please add labels" }
    ]
  };
  const { dom, window } = await loadSundayPage("EMPLOYEE", "2026-12-23T08:00:00Z", {}, {
    "/api/glatask/tasks/sunday-task": { data: detail }
  });
  t.after(() => dom.window.close());
  window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  window.document.querySelector('#taskRows [data-detail="sunday-task"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const content = window.document.getElementById("taskDetailContent");
  const sessionRows = [...content.querySelectorAll(".detail-session-table tbody tr")];
  assert.equal(sessionRows.length, 2);
  assert.match(sessionRows[0].textContent, /23 Dec 2026.*24 Dec 2026/, "a session crossing midnight keeps both full dates");
  assert.match(sessionRows[0].textContent, /00:10:00/);
  assert.match(sessionRows[0].textContent, /Clock correction/);
  const submissionCards = [...content.querySelectorAll(".submission-card")];
  assert.equal(submissionCards.length, 2);
  assert.match(submissionCards[0].textContent, /Version 2.*Latest proof/);
  assert.match(submissionCards[1].textContent, /Version 1.*Changes requested.*Please add labels/);
  assert.ok(content.querySelector('a[href="https://example.test/brief"]'));
  assert.ok(content.querySelector('a[href="https://example.test/proof.txt"]'));
  const activityBlock = [...window.document.querySelectorAll("#taskDetailContent .detail-block")]
    .find(block => block.querySelector("h3")?.textContent === "Activity history").textContent;
  assert.match(activityBlock, /Task created/);
  assert.match(activityBlock, /Work submitted/);
  assert.match(activityBlock, /Changes requested/);
  assert.doesNotMatch(activityBlock, /submission prepared/);
  assert.equal(content.querySelectorAll(".activity-item").length, 3);
});

test("timer action refreshes open task detail without reloading Context and ignores a detail request closed by the user", async t => {
  const html = fs.readFileSync(pagePath, "utf8"), dom = new JSDOM(html, { url: "http://localhost/glatask.html?glataskPerf=1", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  window.alert = () => {};
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.setInterval = () => 1;
  window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new window.Event("close")); };
  const task = { id: "parallel-detail", task_name: "Parallel refresh", task_giver_id: "manager", task_giver_name: "Manager", assigned_to: "worker", assigned_to_name: "Worker", approver_id: "manager", approver_name: "Manager", category: "Performance", status: "not_started", version: 1, created_at: "2026-12-21T07:00:00Z", submission_deadline: "2026-12-22T10:00:00Z", time_needed_minutes: 20, timer_running: false, sessions: [], submissions: [], events: [] };
  let contextCalls = 0, detailCalls = 0, pendingContext, pendingDetail;
  const perfRecords = [];
  window.console.info = value => perfRecords.push(JSON.parse(value));
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: url => {
    if (url === "/api/glatask/context") {
      contextCalls += 1;
      if (contextCalls === 1) return Promise.resolve({ data: { user: { id: "worker", name: "Worker", role: "EMPLOYEE" }, categories: ["Performance"], defaultCategory: "Performance", recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: {}, approvers: [] } });
      pendingContext = deferredResponse(); return pendingContext.promise;
    }
    if (url === "/api/glatask/my-tasks") return Promise.resolve({ data: [task] });
    if (url.startsWith("/api/glatask/notifications?")) return Promise.resolve({ data: [], has_more: false, unread_count: 0 });
    if (url === "/api/glatask/tab-cues" || url === "/api/glatask/tab-cues/read") return Promise.resolve({ data: {} });
    if (url === `/api/glatask/tasks/${task.id}`) {
      detailCalls += 1;
      if (detailCalls === 1) return Promise.resolve({ data: task });
      pendingDetail = deferredResponse(); return pendingDetail.promise;
    }
    if (url === `/api/glatask/tasks/${task.id}/actions`) return Promise.resolve({ data: { ...task, status: "in_progress", version: 2, updated_at: "2026-12-21T08:01:00Z" } });
    throw new Error(`Unexpected API request: ${url}`);
  } };
  window.eval(inlineScript);
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  await settle();
  window.document.querySelector(`#taskRows [data-detail="${task.id}"]`).click();
  await settle();
  assert.equal(perfRecords[0].type, "glatask-detail-browser-perf");
  assert.equal(perfRecords[0].route, "task-detail");
  assert.ok(Number.isFinite(perfRecords[0].fetch_ms) && perfRecords[0].fetch_ms >= 0, JSON.stringify(perfRecords[0]));
  assert.ok(perfRecords[0].render_and_open_ms >= 0);
  window.document.querySelector('#taskDetailContent [data-detail-action="start"]').click();
  await settle();
  assert.ok(pendingDetail, `fresh task detail starts after the action; detailCalls=${detailCalls}, contextCalls=${contextCalls}, records=${JSON.stringify(perfRecords)}`);
  assert.equal(contextCalls, 1, "a timer action does not issue an unchanged Context request");
  window.document.getElementById("closeTaskDetail").click();
  pendingDetail.resolve({ data: { ...task, status: "in_progress", version: 2 } });
  await settle();
  assert.equal(window.document.getElementById("taskDetailDialog").open, false, "a late response does not reopen a dialog closed by the user");
});

test("GlaTask button feedback preserves native activation and keyboard release", async t => {
  const html = fs.readFileSync(pagePath, "utf8"), dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  window.matchMedia = () => ({ matches: false });
  window.requestAnimationFrame = callback => window.setTimeout(callback, 0);
  const feedbackScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const timers = new WeakMap()"));
  assert.ok(feedbackScript);
  window.eval(feedbackScript);
  const button = window.document.getElementById("taskMenuToggle");
  button.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 });
  let activations = 0;
  button.addEventListener("click", () => activations++);
  button.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 1, clientX: 8, clientY: 8 }));
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(activations, 1);
  assert.equal(button.classList.contains("pulse"), true);
  button.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  assert.equal(button.classList.contains("keypress"), true);
  button.dispatchEvent(new window.KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
  assert.equal(button.classList.contains("keypress"), false);
  const reducedDom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  t.after(() => reducedDom.window.close());
  reducedDom.window.matchMedia = () => ({ matches: true });
  const reducedScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const timers = new WeakMap()"));
  reducedDom.window.eval(reducedScript);
  const reducedButton = reducedDom.window.document.getElementById("taskMenuToggle");
  reducedButton.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 });
  reducedButton.click();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(reducedButton.classList.contains("pulse"), false);
});

test("notification bell loads fifteen items, counts unread across pages, and does not mark on open", async t => {
  const html = fs.readFileSync(pagePath, "utf8"), dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  assert.match(html, /No notifications in the last five days\./);
  const { window } = dom, calls = [];
  t.after(() => dom.window.close());
  window.alert = () => {};
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.setInterval = () => 1;
  let myTasksCueSeen = false;
  const notice = index => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    task_id: `task-${index}`, notification_type: "assignment", details: { message: `Assignment ${index + 1}`, recipient_roles: ["assignee"], can_open: true },
    created_at: `2026-12-19T10:${String(index).padStart(2, "0")}:00.000Z`, read_at: index === 0 ? "2026-12-19T10:00:00.000Z" : null
  });
  const firstPage = Array.from({ length: 15 }, (_, index) => notice(index));
  const secondPage = [notice(15), notice(16)];
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      calls.push({ url: String(url), method: options.method || "GET" });
      if (url === "/api/glatask/context") return { data: { user: { id: "worker", name: "Worker", role: "EMPLOYEE" }, categories: [], recipients: [], people: [], approvers: [] } };
      if (url === "/api/glatask/my-tasks") return { data: [] };
      if (url === "/api/glatask/tab-cues") return { data: { my_tasks: !myTasksCueSeen, to_approve: false } };
      if (url === "/api/glatask/task-badges") return { data: { my_tasks: 0, filters: {}, notification_ids: {} } };
      if (url === "/api/glatask/notifications?limit=15&offset=0") return { data: firstPage, has_more: true, unread_count: 17 };
      if (url === "/api/glatask/notifications?limit=15&offset=15") return { data: secondPage, has_more: false, unread_count: 17 };
      if (url === "/api/glatask/notifications/read" && options.method === "POST") {
        const ids = JSON.parse(options.body).notification_ids;
        for (const row of [...firstPage, ...secondPage]) if (ids.includes(row.id)) row.read_at = "2026-12-19T10:30:00.000Z";
        return { data: { updated: ids.length } };
      }
      throw new Error(`Unexpected request: ${url}`);
    }
  };
  const script = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(script);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(myTasksCueSeen, false, "opening the portal does not acknowledge task badge notifications");
  assert.equal(window.document.querySelectorAll("#notificationRows .notification-item").length, 15);
  assert.equal(window.document.getElementById("notificationCount").textContent, "17");
  assert.equal(window.document.querySelectorAll("#notificationRows .notification-item--unread").length, 14);
  window.document.getElementById("notificationToggle").click();
  assert.equal(window.document.getElementById("notificationPanel").hidden, false);
  assert.equal(calls.some(call => call.url === "/api/glatask/notifications/read"), false, "opening the bell does not mark notifications read");
  window.document.getElementById("loadMoreNotifications").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.some(call => call.url === "/api/glatask/notifications?limit=15&offset=15"));
  assert.equal(window.document.querySelectorAll("#notificationRows .notification-item").length, 17);
  assert.equal(window.document.getElementById("notificationCount").textContent, "17");
  assert.equal(window.document.getElementById("loadMoreNotifications").hidden, true);
  window.document.getElementById("markNotificationsRead").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.querySelectorAll("#notificationRows .notification-item").length, 17, "marking read keeps every loaded item in the panel");
  assert.equal(window.document.querySelectorAll("#notificationRows .notification-item--unread").length, 0);
  assert.equal(window.document.getElementById("notificationCount").hidden, true);
});

test("Manager To Approve remains visible with an empty state when there are no pending reviews", async t => {
  const { dom, window, calls } = await loadSundayPage("MANAGER", "2026-12-21T08:00:00.000Z"); // Monday, 1:30 PM IST
  t.after(() => dom.window.close());
  assert.equal(window.document.querySelector('[data-section="to-approve"]').hidden, false);
  window.document.querySelector('[data-section="to-approve"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("toApproveView").hidden, false);
  assert.match(window.document.getElementById("approvalRows").textContent, /No submissions are waiting for your review\./);
  assert.ok(calls.includes("/api/glatask/approvals"));
});

test("To Approve shows submission descriptions in the selected review panel without changing task history", async t => {
  const description = "Updated bundle <script>alert(1)</script> & confirmed";
  const { dom, window } = await loadSundayPage("MANAGER", "2026-12-21T08:00:00.000Z", {}, {
    "/api/glatask/approvals": { data: [
      { id: "review-with-description", task_name: "Prepare product page", assigned_to_name: "Subhadeep", status: "waiting_approval", submission_deadline: "2026-12-22T07:00:00.000Z", latest_submission: { submitted_at: "2026-12-21T07:00:00.000Z", proof_text: description } },
      { id: "review-without-description", task_name: "Check image crop", assigned_to_name: "Worker", status: "waiting_approval", submission_deadline: "2026-12-22T07:00:00.000Z", latest_submission: { submitted_at: "2026-12-21T07:00:00.000Z", proof_text: "  " } }
    ] },
    "/api/glatask/tasks/review-with-description": { data: {
      id: "review-with-description", task_name: "Prepare product page", task_giver_id: "manager", task_giver_name: "Manager", assigned_to: "worker", assigned_to_name: "Subhadeep", approver_id: "manager", approver_name: "Manager", category: "Performance", status: "waiting_approval", created_at: "2026-12-20T07:00:00.000Z", submission_deadline: "2026-12-22T07:00:00.000Z", time_needed_minutes: 30, timer_visible: true, timer_running: false, actual_seconds: 0, sessions: [], submissions: [{ id: "proof", version: 1, proof_text: description, submitted_at: "2026-12-21T07:00:00.000Z", decision: null }], events: []
    } }
  });
  t.after(() => dom.window.close());
  const first = window.document.querySelector('#approvalRows [data-review-select="review-with-description"]');
  assert.equal(first.querySelector(".approval-queue-item__description"), null, "the compact queue item does not show the description");
  const detailDescription = window.document.querySelector("#approvalDetail .approval-detail-panel__description");
  assert.ok(detailDescription, "the selected full review panel shows a description block");
  assert.equal(detailDescription.querySelector("strong").textContent, "Description");
  assert.equal(detailDescription.querySelector("p").textContent, description);
  assert.equal(detailDescription.querySelector("script"), null, "the description is rendered as escaped text");

  window.document.querySelector('#approvalRows [data-review-select="review-without-description"]').click();
  assert.equal(window.document.querySelector("#approvalDetail .approval-detail-panel__description"), null, "blank descriptions add no empty block");
  first.click();

  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  window.document.querySelector('#approvalDetail [data-detail="review-with-description"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("taskDetailDialog").open, true, "View full task history still opens normally");
  assert.match(window.document.querySelector("#taskDetailContent .submission-card").textContent, /Updated bundle <script>alert\(1\)<\/script> & confirmed/, "full task history keeps the existing submission description");
});

test("Managers land on To Approve before My Tasks resolves while other roles keep My Tasks", async t => {
  const pendingTasks = deferredResponse();
  const { dom, window, calls } = await loadSundayPage("MANAGER", "2026-12-21T08:00:00.000Z", {}, {
    "/api/glatask/my-tasks": () => pendingTasks.promise,
    "/api/glatask/task-badges": { data: { my_tasks: 2, filters: {}, notification_ids: {} } }
  });
  t.after(() => dom.window.close());
  assert.equal(window.document.querySelector('[data-section="to-approve"]').getAttribute("aria-current"), "page");
  assert.equal(window.document.getElementById("toApproveView").hidden, false);
  assert.equal(window.document.getElementById("myTasksView").hidden, true);
  assert.ok(calls.includes("/api/glatask/approvals"), "the review queue starts before the My Tasks response");
  assert.equal(window.document.getElementById("myTasksBadge").textContent, "2", "My Tasks notifications load while that section is closed");
  pendingTasks.resolve({ data: [] });
  await new Promise(resolve => setTimeout(resolve, 0));

  for (const role of ["EMPLOYEE", "ADMIN"]) {
    const other = await loadSundayPage(role, "2026-12-21T08:00:00.000Z");
    t.after(() => other.dom.window.close());
    assert.equal(other.window.document.querySelector('[data-section="my-tasks"]').getAttribute("aria-current"), "page", `${role} retains My Tasks as the landing section`);
    assert.equal(other.window.document.getElementById("myTasksView").hidden, false);
    assert.equal(other.window.document.getElementById("toApproveView").hidden, true);
  }
});

test("Managers see a persistent red To Approve count that tracks the pending queue", async t => {
  let pendingRows = [
    { id: "review-1", task_name: "Review one", assigned_to_name: "Worker One", task_giver_name: "Manager", status: "waiting_approval", submitted_at: "2026-12-21T07:00:00Z", submission_deadline: "2026-12-22T07:00:00Z", latest_submission: { submitted_at: "2026-12-21T07:00:00Z" } },
    { id: "review-2", task_name: "Review two", assigned_to_name: "Worker Two", task_giver_name: "Manager", status: "waiting_approval", submitted_at: "2026-12-21T07:00:00Z", submission_deadline: "2026-12-22T07:00:00Z", latest_submission: { submitted_at: "2026-12-21T07:00:00Z" } },
    { id: "review-3", task_name: "Review three", assigned_to_name: "Worker Three", task_giver_name: "Manager", status: "waiting_approval", submitted_at: "2026-12-21T07:00:00Z", submission_deadline: "2026-12-22T07:00:00Z", latest_submission: { submitted_at: "2026-12-21T07:00:00Z" } }
  ];
  const { dom, window, calls } = await loadSundayPage("MANAGER", "2026-12-21T08:00:00.000Z", {}, {
    "/api/glatask/approvals/count": () => ({ data: { count: pendingRows.length } }),
    "/api/glatask/approvals": () => ({ data: pendingRows })
  });
  t.after(() => dom.window.close());
  const button = window.document.querySelector('[data-section="to-approve"]');
  const badge = window.document.getElementById("approvalNavCount");
  assert.equal(badge.classList.contains("task-notification-badge"), true);
  assert.equal(badge.textContent, "3", "the count appears before the manager opens To Approve");
  assert.equal(button.classList.contains("section-button--unseen"), true);
  assert.match(button.getAttribute("aria-label"), /3 pending reviews/);
  assert.ok(calls.includes("/api/glatask/approvals/count"));
  assert.equal(calls.includes("/api/glatask/approvals"), true, "the manager review queue loads before manual navigation");

  button.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("approvalQueueCount").textContent, "3");
  assert.equal(badge.hidden, false, "opening the review queue does not clear pending work");

  pendingRows = pendingRows.slice(1);
  button.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(badge.textContent, "2", "reopening refreshes the count from the current queue");
  pendingRows = [];
  button.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(badge.hidden, true, "the alert clears when no reviews remain");
});

test("Employee cannot see or open To Approve or trigger approval requests", async t => {
  const { dom, window, calls } = await loadSundayPage("EMPLOYEE", "2026-12-21T08:00:00.000Z");
  t.after(() => dom.window.close());
  const button = window.document.querySelector('[data-section="to-approve"]');
  assert.equal(button.hidden, true);
  assert.equal(window.document.getElementById("approvalNavCount").closest("button").hidden, true);
  assert.equal(window.document.getElementById("toApproveView").hidden, true);
  const approvalRequestCount = calls.filter(url => url === "/api/glatask/approvals").length;
  const cueReadCount = calls.filter(url => url === "/api/glatask/tab-cues/read").length;
  button.click(); // Even a scripted activation must be rejected by showSection.
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("toApproveView").hidden, true);
  assert.equal(window.document.querySelector('[data-section="my-tasks"]').getAttribute("aria-current"), "page");
  assert.equal(calls.filter(url => url === "/api/glatask/approvals").length, approvalRequestCount);
  assert.equal(calls.filter(url => url === "/api/glatask/tab-cues/read").length, cueReadCount);
  window.document.getElementById("taskMenuToggle").click();
  assert.equal(window.document.querySelector(".task-layout").classList.contains("nav-collapsed"), true);
  assert.equal(button.hidden, true, "the approval item stays absent in the collapsed icon rail");
  assert.equal(window.document.getElementById("approvalNavCount").hidden, true);
  assert.equal(window.document.getElementById("sidebarTooltip").hidden, true);
  window.matchMedia = () => ({ matches: true });
  window.document.getElementById("taskMenuToggleMobile").click();
  assert.equal(window.document.querySelector(".task-layout").classList.contains("nav-open"), true);
  assert.equal(button.hidden, true, "the approval item stays absent from the mobile drawer");
});

test("Team Workload refreshes live recorded effort and running time every second", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  let now = Date.parse("2026-12-21T08:00:00.000Z");
  const RealDate = window.Date;
  window.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  const intervals = [];
  const workloadRequests = [];
  window.setInterval = (callback, ms) => { intervals.push({ callback, ms }); return intervals.length; };
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async url => {
      if (url === "/api/glatask/context") return { data: {
        user: { id: "admin", name: "Admin", role: "ADMIN" }, categories: ["Performance"], defaultCategory: "Performance",
        recipients: [], recipientCategories: {}, recipientRoles: {}, people: [{ id: "worker", name: "Worker" }],
        categoryPeople: { Performance: [] }, approvers: []
      } };
      if (url === "/api/glatask/my-tasks") return { data: [] };
      if (url === "/api/glatask/notifications?limit=15&offset=0") return { data: [], has_more: false, unread_count: 0 };
      if (url === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: false } };
      if (String(url).startsWith("/api/glatask/workload?")) {
        workloadRequests.push(String(url));
        const hasEmployeeFilter = new URL(String(url), "http://localhost").searchParams.has("employee");
        return { data: [{
        id: "running-task", assigned_to: "worker", assigned_to_name: "Worker", task_giver_id: "admin", task_giver_name: "Admin",
        task_name: "Running task", category: "Performance", status: "in_progress", version: 1,
        submission_deadline: "2026-12-22T08:00:00.000Z", time_needed_minutes: 30, timer_visible: true,
        timer_running: true, timer_started_at: "2026-12-21T07:59:00.000Z", timer_base_seconds: 0,
        actual_seconds: 60, effort_by_worker: [{ worker_id: "worker", worker_name: "Worker", actual_seconds: 60 }]
      }, {
        id: "self-assigned-task", assigned_to: "worker", assigned_to_name: "Worker", task_giver_id: "worker", task_giver_name: "Worker",
        task_name: "Self-assigned task", category: "Performance", status: "completed", version: 1,
        submission_deadline: "2026-12-22T08:00:00.000Z", time_needed_minutes: 10, timer_visible: true,
        timer_running: false, actual_seconds: 300, efficiency_percent: 200, effort_by_worker: [{ worker_id: "worker", worker_name: "Worker", actual_seconds: 300 }]
      }], summary: {
        pending_tasks: 1, pending_approvals: 0, overdue: 0, estimated_minutes: 30,
        ...(hasEmployeeFilter ? { overall_productivity_percent: 142.5 } : {}),
        recorded_seconds: 60, running_tasks: 1,
        running_timers: [{ actual_seconds: 60, base_seconds: 0, started_at: "2026-12-21T07:59:00.000Z" }]
      }, total: 2, page: 1, pageSize: 25, totalPages: 1, filter_options: { employees: [{ id: "worker", name: "Worker" }], categories: [], givers: [{ id: "admin", name: "Anshul Choukhany" }, { id: "worker", name: "Subhadeep Chakraborty" }] } };
      }
      throw new Error(`Unexpected API request: ${url}`);
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('[data-section="team-workload"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual([...window.document.querySelectorAll("#teamWorkloadView thead th")].map(cell => cell.textContent.trim()), ["Assigned to", "Assigned by", "Task", "Category", "Status", "Deadline", "Estimate", "Actual effort", "Efficiency"]);
  assert.equal(window.document.getElementById("workloadEffortComparison"), null, "the separate Effort comparison panel is removed");
  assert.doesNotMatch(window.document.getElementById("workloadSummaryCards").textContent, /Estimated time|Recorded effort/);
  assert.match(window.document.getElementById("workloadSummaryCards").textContent, /Currently running tasks1/);
  assert.doesNotMatch(window.document.getElementById("workloadSummaryCards").textContent, /Overall productivity/, "the aggregate is hidden when all employees are selected");
  const employeeFilter = window.document.getElementById("workloadEmployeeFilter");
  employeeFilter.value = "worker";
  employeeFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(window.document.getElementById("workloadSummaryCards").textContent, /Overall productivity142\.5%/);
  const giverFilter = window.document.getElementById("workloadGiverFilter");
  assert.deepEqual([...giverFilter.options].map(option => option.textContent), ["All task givers", "Anshul Choukhany", "Subhadeep Chakraborty"]);
  giverFilter.value = "admin";
  giverFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual([...giverFilter.options].map(option => option.textContent), ["All task givers", "Anshul Choukhany", "Subhadeep Chakraborty"], "other giver options remain after selecting Anshul");
  giverFilter.value = "worker";
  giverFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(new URL(workloadRequests.at(-1), "http://localhost").searchParams.get("giver"), "worker", "another giver can be selected directly without resetting to All");
  const queryDates = request => {
    const query = new URL(request, "http://localhost").searchParams;
    return [query.get("dateFrom"), query.get("dateTo")];
  };
  assert.deepEqual(queryDates(workloadRequests.at(-1)), ["2026-12-21", "2026-12-27"], "initial workload range is This week");
  const datePreset = window.document.getElementById("workloadDatePreset");
  datePreset.value = "today";
  window.document.getElementById("applyWorkloadFilters").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(queryDates(workloadRequests.at(-1)), ["2026-12-21", "2026-12-21"], "applied date filter changes the range");
  window.document.getElementById("clearWorkloadFilters").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(datePreset.value, "this_week");
  assert.deepEqual(queryDates(workloadRequests.at(-1)), ["2026-12-21", "2026-12-27"], "Clear filters restores the default This week range");
  const rows = window.document.getElementById("workloadRows");
  const row = rows.querySelector("tr");
  const summaryCards = window.document.getElementById("workloadSummaryCards").firstElementChild;
  assert.match(rows.textContent, /00:01:00/);
  assert.equal(row.cells.length, 9, "Assigned by is shown and the unused Timer column stays removed");
  assert.equal(row.cells[0].textContent, "Worker");
  assert.equal(row.cells[1].textContent, "Admin", "delegated work shows its task giver under Assigned by");
  assert.equal(row.cells[7].textContent, "00:01:00", "Actual effort shows and updates the total duration once");
  const selfAssignedRow = rows.querySelectorAll("tr")[1];
  assert.equal(selfAssignedRow.cells[0].textContent, "Worker");
  assert.equal(selfAssignedRow.cells[1].textContent, "Worker", "self-assigned work shows the same person in both columns");
  now += 1000;
  intervals.find(item => item.ms === 1000).callback();
  assert.match(rows.textContent, /00:01:01/);
  assert.doesNotMatch(window.document.getElementById("workloadSummaryCards").textContent, /00:01:01/, "removed effort totals do not reappear during live timer updates");
  assert.equal(rows.querySelector("tr"), row, "running time updates keep the existing table row");
  assert.equal(window.document.getElementById("workloadSummaryCards").firstElementChild, summaryCards, "running time updates keep summary cards");
});

test("Admin can review a pending task given by Anshul", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  window.alert = () => {};
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.setInterval = () => 1;
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  let task = {
    id: "admin-delegation", task_name: "Pending Anshul review", task_giver_id: "7c78167a-0f1d-493a-abdc-d103eacfbb2d", task_giver_name: "Anshul Choukhany",
    assigned_to: "worker-admin", assigned_to_name: "Worker Admin", approver_id: "7c78167a-0f1d-493a-abdc-d103eacfbb2d", approver_name: "Anshul Choukhany",
    category: "Operations", status: "waiting_approval", created_at: "2026-12-21T07:00:00.000Z",
    submission_deadline: "2026-12-22T10:00:00.000Z", time_needed_minutes: 30, timer_running: false,
    timer_visible: true, actual_seconds: 120, sessions: [], submissions: [{ version: 1, submitted_at: "2026-12-21T07:30:00.000Z", proof_text: "Ready" }], events: []
  };
  const calls = [];
  const actionRequests = [];
  window.prompt = () => "Please revise";
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      const pathName = String(url);
      calls.push(pathName);
      if (pathName === "/api/glatask/context") return { data: {
        user: { id: "delegating-admin", name: "Delegating Admin", role: "ADMIN" }, categories: ["Operations"], defaultCategory: "Operations",
        recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Operations: [] },
        approvers: [{ id: "reviewing-admin", name: "Reviewing Admin" }, { id: "eligible-manager", name: "Eligible Manager" }],
        approverCategories: { "reviewing-admin": ["Operations"], "eligible-manager": ["Operations"] }
      } };
      if (pathName === "/api/glatask/my-tasks") return { data: [task] };
      if (pathName === "/api/glatask/notifications?limit=15&offset=0") return { data: [], has_more: false, unread_count: 0 };
      if (pathName === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: false } };
      if (pathName === `/api/glatask/tasks/${task.id}`) return { data: task };
      if (pathName === `/api/glatask/tasks/${task.id}/actions`) {
        actionRequests.push(JSON.parse(options.body || "{}"));
        task = { ...task, status: "completed", version: 4 };
        return { data: task };
      }
      return { data: [] };
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  assert.ok(inlineScript, "GlaTask inline app script exists");
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('#taskRows [data-detail="admin-delegation"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const approveButton = window.document.querySelector('#taskDetailContent [data-detail-action="approve"]');
  assert.ok(approveButton, "Admin sees review actions for Anshul-given work");
  assert.equal(window.document.querySelector('#taskDetailContent [data-detail-action="delegate_approval"]'), null);
  approveButton.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(actionRequests.length, 1);
  assert.deepEqual(actionRequests[0], { action: "approve" });
});

test("a designated Admin reviewer can request changes", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  const alerts = [];
  window.alert = message => alerts.push(message);
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.setInterval = () => 1;
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  const task = {
    id: "admin-review", task_name: "Admin assigned review", task_giver_id: "delegating-admin", task_giver_name: "Admin",
    assigned_to: "worker", assigned_to_name: "Worker", approver_id: "delegating-admin", approver_name: "Admin",
    category: "Operations", status: "waiting_approval", created_at: "2026-12-21T07:00:00.000Z",
    submission_deadline: "2026-12-22T10:00:00.000Z", time_needed_minutes: 30, timer_running: false,
    timer_visible: false, actual_seconds: 0, sessions: [], submissions: [{ version: 1, submitted_at: "2026-12-21T07:30:00.000Z", proof_text: "Needs correction" }], events: []
  };
  const actionRequests = [];
  let failFirstAction = true;
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      const pathName = String(url);
      if (pathName === "/api/glatask/context") return { data: {
        user: { id: "delegating-admin", name: "Admin", role: "ADMIN" }, categories: ["Operations"], defaultCategory: "Operations",
        recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Operations: [] },
        approvers: [{ id: "delegating-admin", name: "Admin" }], approverCategories: { "delegating-admin": ["Operations"] }
      } };
      if (pathName === "/api/glatask/my-tasks") return { data: [task] };
      if (pathName === "/api/glatask/notifications?limit=15&offset=0") return { data: [], has_more: false, unread_count: 0 };
      if (pathName === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: false } };
      if (pathName === `/api/glatask/tasks/${task.id}`) return { data: task };
      if (pathName === `/api/glatask/tasks/${task.id}/actions`) {
        actionRequests.push(JSON.parse(options.body || "{}"));
        if (failFirstAction) { failFirstAction = false; throw Object.assign(new Error("Temporary database failure"), { status: 500 }); }
        task.status = "needs_changes"; task.version += 1;
        return { data: task };
      }
      return { data: [] };
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  assert.ok(inlineScript, "GlaTask inline app script exists");
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('#taskRows [data-detail="admin-review"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const changesButton = window.document.querySelector('#taskDetailContent [data-detail-action="request_changes"]');
  assert.ok(changesButton, "designated Admin reviewer sees Request changes");
  changesButton.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  submitTaskAction(window, { feedback:"Please fix the submitted labels" });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(window.document.getElementById("pageStatus").textContent, /Unable to save your changes/);
  changesButton.click();
  await new Promise(resolve => setTimeout(resolve, 0));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(actionRequests[0], { action: "request_changes", feedback: "Please fix the submitted labels" });
  assert.deepEqual(actionRequests[1], actionRequests[0], "retry reuses the retained feedback payload");
  assert.equal(window.document.getElementById("taskActionDialog").open, false, "retry uses the cached payload without reopening a popup");
  assert.equal(task.status, "needs_changes");
});

test("planning edit requires a reason and shows old and new deadline and estimate in history", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  const alerts = [];
  window.alert = message => alerts.push(message);
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.setInterval = () => 1;
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  const oldDeadline = "2026-12-22T10:00:00.000Z";
  const newDeadline = "2026-12-24T10:00:00+05:30";
  let task = {
    id: "planning-change", task_name: "Planning change", task_giver_id: "manager", task_giver_name: "Manager",
    assigned_to: "worker", assigned_to_name: "Worker", approver_id: "manager", approver_name: "Manager",
    category: "Performance", status: "not_started", created_at: "2026-12-21T07:00:00.000Z", version: 1,
    submission_deadline: oldDeadline, original_deadline_at: oldDeadline, time_needed_minutes: 30, original_time_needed_minutes: 30,
    task_link: "https://example.test/reference", timer_running: false, timer_visible: false, sessions: [], submissions: [], events: []
  };
  const actionRequests = [];
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      const pathName = String(url);
      if (pathName === "/api/glatask/context") return { data: {
        user: { id: "manager", name: "Manager", role: "MANAGER" }, categories: ["Performance"], defaultCategory: "Performance",
        recipients: [{ id: "worker", name: "Worker" }], recipientCategories: { worker: ["Performance"] }, recipientRoles: { worker: "EMPLOYEE" },
        people: [{ id: "manager", name: "Manager" }, { id: "worker", name: "Worker" }], categoryPeople: { Performance: [{ id: "worker", name: "Worker" }] }, approvers: []
      } };
      if (pathName === "/api/glatask/my-tasks") return { data: [] };
      if (pathName === "/api/glatask/assigned-by-me") return { data: [task] };
      if (pathName === "/api/glatask/notifications?limit=15&offset=0") return { data: [], has_more: false, unread_count: 0 };
      if (pathName === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: false } };
      if (pathName === `/api/glatask/tasks/${task.id}`) return { data: task };
      if (pathName === `/api/glatask/tasks/${task.id}/actions`) {
        const payload = JSON.parse(options.body || "{}");
        actionRequests.push(payload);
        task = {
          ...task, ...payload, version: 2,
          events: [{ event_type: "planning_changed", actor_name: "Manager", reason: payload.reason, created_at: "2026-12-21T08:00:00.000Z", details: {
            before: { task_name: "Planning change", task_link: task.task_link, submission_deadline: oldDeadline, time_needed_minutes: 30, category: "Performance" },
            after: { task_name: "Planning change", task_link: task.task_link, submission_deadline: new Date(payload.submission_deadline).toISOString(), time_needed_minutes: payload.time_needed_minutes, category: "Performance" }
          } }]
        };
        return { data: task };
      }
      return { data: [] };
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  assert.ok(inlineScript, "GlaTask inline app script exists");
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('[data-section="assigned-by-me"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('#assignedByMeRows [data-detail="planning-change"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('#taskDetailContent [data-detail-action="edit_planning"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  submitTaskAction(window, { task_name:"Planning change", task_link:"https://example.test/reference", deadline:"2026-12-24T10:00", estimate:"45", reason:"" });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(actionRequests, [], "no RPC call is made when the reason prompt is blank");
  assert.equal(task.submission_deadline, oldDeadline);
  assert.equal(task.time_needed_minutes, 30);
  assert.match(window.document.querySelector('[data-field-error="reason"]').textContent, /reason is required/i);
  window.document.querySelector('#taskActionForm [name="reason"]').value = "Adjust commitment";
  window.document.getElementById("taskActionForm").dispatchEvent(new window.Event("submit", { bubbles:true, cancelable:true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(actionRequests[0], {
    action: "update_planning", version: 1, submission_deadline: new Date(newDeadline).toISOString(), time_needed_minutes: 45, reason: "Adjust commitment"
  });
  const history = window.document.getElementById("taskDetailContent").textContent;
  assert.match(history, /Deadline:.*→.*; Estimate: 30 min → 45 min/);
  assert.match(history, /22 Dec 2026/);
  assert.match(history, /24 Dec 2026/);
});

test("Employee cannot edit deadline or estimate on manager-assigned work", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  t.after(() => dom.window.close());
  window.alert = () => {};
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z");
  window.setInterval = () => 1;
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  const task = {
    id: "employee-planning", task_name: "Manager-assigned task", task_giver_id: "manager", task_giver_name: "Manager",
    assigned_to: "employee", assigned_to_name: "Employee", approver_id: "manager", approver_name: "Manager",
    category: "Performance", status: "not_started", created_at: "2026-12-21T07:00:00.000Z", version: 1,
    submission_deadline: "2026-12-24T10:00:00.000Z", original_deadline_at: "2026-12-24T10:00:00.000Z",
    time_needed_minutes: 30, original_time_needed_minutes: 30, task_link: "https://example.test/brief",
    timer_running: false, timer_visible: false, actual_seconds: 0, sessions: [], submissions: [], events: []
  };
  const actionRequests = [];
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      const pathName = String(url);
      if (pathName === "/api/glatask/context") return { data: {
        user: { id: "employee", name: "Employee", role: "EMPLOYEE" }, categories: ["Performance"], defaultCategory: "Performance",
        recipients: [{ id: "employee", name: "Employee", self: true }], recipientCategories: { employee: ["Performance"] }, recipientRoles: { employee: "EMPLOYEE" },
        people: [{ id: "manager", name: "Manager" }, { id: "employee", name: "Employee" }], categoryPeople: { Performance: [] }, approvers: []
      } };
      if (pathName === "/api/glatask/my-tasks") return { data: [task] };
      if (pathName === "/api/glatask/notifications?limit=15&offset=0") return { data: [], has_more: false, unread_count: 0 };
      if (pathName === "/api/glatask/tab-cues") return { data: { my_tasks: false, to_approve: false } };
      if (pathName === `/api/glatask/tasks/${task.id}`) return { data: task };
      if (pathName === `/api/glatask/tasks/${task.id}/actions`) {
        actionRequests.push(JSON.parse(options.body || "{}"));
        return { data: task };
      }
      return { data: [] };
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  assert.ok(inlineScript, "GlaTask inline app script exists");
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('#taskRows [data-detail="employee-planning"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.querySelector('#taskDetailContent [data-detail-action="edit_planning"]'), null);
  assert.equal(window.document.querySelector('#taskDetailContent [data-detail-action="request_change"]'), null);
  assert.equal(window.document.querySelector('#taskDetailContent [data-detail-action="request_cancel"]'), null);
  assert.notEqual(window.document.querySelector('#taskDetailContent [data-detail-action="comment"]'), null);
  assert.equal(window.document.querySelector('#taskDetailContent [data-detail-action="start"]') !== null, true);
  window.document.querySelector('#taskDetailContent [data-detail-action="comment"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  submitTaskAction(window, { comment:"Please clarify the task details" });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(actionRequests[0], { action: "comment", version: 1, comment: "Please clarify the task details" });
});

test("My Tasks and Assigned by Me render status tabs and hide reassignment after work starts", async t => {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/glatask.html", runScripts: "outside-only" });
  const { window } = dom;
  window.alert = () => {};
  const calls = [];
  window.Date = frozenSunday("2026-12-21T08:00:00.000Z"); // Monday, 1:30 PM IST
  window.setInterval = () => 1;
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
  const deadline = (day, hour = 16) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+05:30`).toISOString();
  const ownTask = (id, status, due, worker = "manager") => ({
    id, task_name: id, task_giver_id: "giver", task_giver_name: "Giver", assigned_to: worker,
    assigned_to_name: worker === "manager" ? "Manager" : "Worker", category: "Performance", status,
    created_at: "2026-12-20T08:00:00.000Z", task_link: "https://example.test/task", submission_deadline: due,
    time_needed_minutes: 30, timer_running: false, actual_seconds: 600, approver_name: "Reviewer"
  });
  const myTasks = [
    ownTask("not-started", "not_started", deadline("2026-12-21")),
    ownTask("in-progress", "in_progress", deadline("2026-12-21")),
    ownTask("due-noon", "in_progress", deadline("2026-12-21", 12)),
    ownTask("waiting", "waiting_approval", deadline("2026-12-21")),
    ownTask("changes", "needs_changes", deadline("2026-12-21")),
    ownTask("upcoming", "not_started", deadline("2026-12-22")),
    ownTask("overdue", "in_progress", deadline("2026-12-20")),
    ownTask("completed", "completed", deadline("2026-12-21")),
    ownTask("cancelled", "cancelled", deadline("2026-12-21"))
  ];
  Object.assign(myTasks.find(task => task.id === "changes"), { rework_feedback: "Please update <b>labels</b> & check the link." });
  Object.assign(myTasks.find(task => task.id === "in-progress"), { timer_running: true, timer_started_at: "2026-12-21T07:00:00.000Z" });
  const assigned = [
    { ...ownTask("given-active", "in_progress", deadline("2026-12-21"), "worker"), task_giver_id: "manager", task_giver_name: "Manager" },
    ownTask("given-complete", "completed", deadline("2026-12-21"), "worker"),
    ownTask("given-cancelled", "cancelled", deadline("2026-12-21"), "worker")
  ];
  let failTeamTasks = false;
  const teamTask = { id: "team-match", task_name: "team-match", task_giver_id: "giver", assigned_to: "worker", task_giver_name: "Giver", assigned_to_name: "Worker", category: "Performance", status: "completed", created_at: "2026-12-20T08:00:00Z", submission_deadline: deadline("2026-12-21"), time_needed_minutes: 30, task_link_private: true, can_open_details: false };
  const givenActiveEvents = [];
  const responses = {
    "/api/glatask/context": { data: {
      user: { id: "manager", name: "Manager", role: "MANAGER" }, categories: ["Performance"], defaultCategory: "Performance",
      recipients: [{ id: "manager", name: "Manager", self: true }, { id: "worker", name: "Worker" }],
      recipientCategories: { manager: ["Performance"], worker: ["Performance"] }, recipientRoles: { manager: "MANAGER", worker: "EMPLOYEE" },
      assignableCategories: { manager: ["Performance"], worker: ["Performance"] },
      people: [
        { id: "manager", name: "Manager", designation: "OPS", teamKeys: ["operations"] },
        { id: "worker", name: "Worker", designation: "Designer", teamKeys: ["design"] },
        { id: "second", name: "Second", designation: "Desighner", teamKeys: ["design"] },
        { id: "editor", name: "Editor", designation: "Video Editor", teamKeys: ["design"] },
        { id: "other", name: "Other", designation: "Design", teamKeys: [] },
        { id: "giver", name: "Giver", designation: "Social", teamKeys: ["content"] },
        { id: "influencer", name: "Influencer", designation: "Social", teamKeys: ["influencer_ugc"] },
        { id: "tech", name: "Techie", designation: "Manager", teamKeys: ["tech"] },
        { id: "performance-head", name: "Performance Head", designation: "Performance   Head" }, { id: "ecom-head", name: "Ecom Head", designation: "Ecom Head" },
        { id: "socials-head", name: "Socials Head", designation: "Socials Head" }, { id: "7477e25a-9724-4fa0-9498-891204d2e064", name: "Sweta Thapa", role: "MANAGER", categories: ["Founders Office"], designation: "Admin" }
      ],
      categoryPeople: { Performance: [{ id: "worker", name: "Worker" }] }, teamPeople: [
        { id: "manager", name: "Manager", role: "MANAGER", categories: ["Performance"], designation: "OPS", teamKeys: ["operations"] },
        { id: "worker", name: "Worker", role: "EMPLOYEE", categories: ["Performance"], designation: "Designer", teamKeys: ["design"] },
        { id: "second", name: "Second", role: "EMPLOYEE", categories: ["Performance"], designation: "Desighner", teamKeys: ["design"] },
        { id: "editor", name: "Editor", role: "EMPLOYEE", categories: ["Performance"], designation: "Video Editor", teamKeys: ["design"] },
        { id: "other", name: "Other", role: "EMPLOYEE", categories: ["Performance"], designation: "Design", teamKeys: [] },
        { id: "giver", name: "Giver", role: "EMPLOYEE", categories: ["Performance"], designation: "Social", teamKeys: ["content"] },
        { id: "influencer", name: "Influencer", role: "EMPLOYEE", categories: ["Performance"], designation: "Social", teamKeys: ["influencer_ugc"] },
        { id: "social-member", name: "Social member", role: "EMPLOYEE", categories: ["Socials"], designation: "Social", teamKeys: ["socials"] },
        { id: "tech", name: "Techie", role: "EMPLOYEE", categories: ["Performance"], designation: "Manager", teamKeys: ["tech"] },
        { id: "496c29e7-5879-4da1-bc32-be3eea772ff6", name: "Context Performance Name", role: "MANAGER", categories: ["Performance"], designation: "COD", teamKeys: [] },
        { id: "38149885-07f6-445e-a2bc-9f8dac5749f8", name: "Context Ecom Name", role: "MANAGER", categories: ["E-Commerce"], designation: "E-Commerce", teamKeys: [] },
        { id: "d3a503f3-d258-40a7-bd10-a2317fd540c1", name: "Context Socials Name", role: "MANAGER", categories: ["Socials"], designation: "Social", teamKeys: [] },
        { id: "7477e25a-9724-4fa0-9498-891204d2e064", name: "Context Founders Name", role: "MANAGER", categories: ["Founders Office"], designation: "Admin", teamKeys: [] }
      ], approvers: []
    } },
    "/api/glatask/my-tasks": { data: myTasks },
    "/api/glatask/assigned-by-me": { data: assigned },
    "/api/glatask/team-tasks": { data: [teamTask,
      { ...teamTask, id: "content-task", task_name: "content-task", assigned_to: "giver", assigned_to_name: "Giver" }
    ] },
    "/api/glatask/team-tasks?category=Performance": { data: [teamTask] },
    "/api/glatask/team-tasks?person=worker&giver=giver&status=completed": { data: [teamTask] },
    "/api/glatask/team-tasks?person=worker&giver=giver&status=cancelled": { data: [] },
    "/api/glatask/tasks/in-progress": { data: {
      ...ownTask("in-progress", "waiting_approval", deadline("2026-12-21")), assigned_to: "manager", assigned_to_name: "Manager",
      approver_id: "reviewer", approver_name: "Reviewer", task_link: "https://example.test/brief", timer_visible: false, timer_running: false,
      sessions: [], submissions: [
        { id: "old-proof", version: 1, proof_text: "old proof", submitted_by: "manager", submitted_at: "2026-12-21T09:00:00.000Z", decision: "changes_requested", feedback: "Please add labels" },
        { id: "pending-proof", version: 2, proof_text: "proof text", submitted_by: "manager", submitted_at: "2026-12-21T11:00:00.000Z", decision: null, feedback: null }
      ], events: []
    } },
    "/api/glatask/tasks/given-active": { data: {
      ...assigned[0], approver_id: "reviewer", approver_name: "Reviewer", timer_visible: true, timer_running: false,
      sessions: [{ id: "ended-session", worker_id: "worker", worker_name: "Worker", started_at: "2026-12-21T07:00:00Z", ended_at: "2026-12-21T07:10:00Z", actual_seconds: 600 }],
      submissions: [], events: givenActiveEvents
    } },
    "/api/glatask/notifications?limit=15&offset=0": { data: [], has_more: false, unread_count: 0 },
    "/api/glatask/tab-cues": { data: { my_tasks: false, to_approve: false } },
    "/api/glatask/approvals": { data: [{
      id: "delegated-review", task_name: "Delegated review task", assigned_to_name: "Worker",
      submitted_at: "2026-12-21T11:00:00.000Z", submission_deadline: deadline("2026-12-21"),
      latest_submission: { submitted_at: "2026-12-21T11:00:00.000Z", execution_link: "https://proof.example/review" }
    }] }
  };
  const taskActionRequests = [];
  let failFirstSubmission = true;
  window.PremiumUX = {
    initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {},
    apiJson: async (url, options = {}) => {
      calls.push(String(url));
      if (String(url).startsWith("/api/glatask/team-tasks") && failTeamTasks) throw new Error("Team load failed");
      const actionMatch = /^\/api\/glatask\/tasks\/([^/]+)\/actions$/.exec(String(url));
      if (actionMatch) {
        const body = JSON.parse(options.body || "{}");
        const taskId = decodeURIComponent(actionMatch[1]);
        taskActionRequests.push({ id: taskId, ...body });
        if (body.action === "stop_for_submission") {
          const stoppedTask = myTasks.find(task => task.id === taskId);
          if (stoppedTask) { stoppedTask.timer_running = false; stoppedTask.version = (stoppedTask.version || 1) + 1; }
        }
        if (body.action === "submit") {
          if (failFirstSubmission) { failFirstSubmission = false; throw new Error("Temporary submission failure"); }
          const submittedTask = myTasks.find(task => task.id === taskId);
          submittedTask.status = "waiting_approval"; submittedTask.version += 1; submittedTask.timer_running = false;
        }
        return { data: {} };
      }
      if (!(String(url) in responses)) throw new Error(`Unexpected API request: ${url}`);
      return responses[String(url)];
    }
  };
  const inlineScript = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1]).find(body => body.includes("const api = window.PremiumUX.apiJson"));
  assert.ok(inlineScript);
  window.eval(inlineScript);
  await new Promise(resolve => setTimeout(resolve, 0));
  t.after(() => dom.window.close());

  assert.deepEqual([...window.document.querySelectorAll("#myTaskSummaryCards .task-summary-card")].map(card => [card.lastElementChild.querySelector("span").textContent, card.querySelector("strong").textContent]), [
    ["Active tasks", "7"], ["Due today", "5"], ["Overdue", "2"], ["Completed", "1"]
  ]);

  const requiredTabs = ["active", "today", "upcoming", "overdue", "waiting_approval", "needs_changes", "completed", "cancelled"];
  assert.deepEqual([...window.document.querySelectorAll("[data-my-filter]")].map(button => button.dataset.myFilter), requiredTabs);
  assert.deepEqual([...window.document.querySelectorAll("[data-owner-filter]")].map(button => button.dataset.ownerFilter), requiredTabs);
  const myNames = () => [...window.document.querySelectorAll("#taskRows .task-name-button")].map(button => button.textContent);
  assert.equal(window.document.querySelector("#taskRows tr td").dataset.label, "Date & time");
  assert.equal(window.document.querySelector("#taskRows tr td:nth-child(3)").dataset.label, "Task name");
  const reworkNote = window.document.querySelector('#taskRows [data-detail="changes"]')?.closest(".my-task-summary")?.querySelector(".my-task-rework-feedback");
  assert.ok(reworkNote, "My Tasks shows reviewer feedback under a task that needs changes");
  assert.equal(reworkNote.textContent, "Reviewer feedbackPlease update <b>labels</b> & check the link.");
  assert.equal(reworkNote.querySelector("b"), null, "reviewer feedback is rendered as escaped text");
  assert.equal(window.document.querySelector('#taskRows [data-detail="waiting"]')?.closest(".my-task-summary")?.querySelector(".my-task-rework-feedback"), null, "feedback is not shown for a task awaiting approval");
  const menuToggle = window.document.getElementById("taskMenuToggle");
  assert.equal(window.document.querySelectorAll("#taskMenuToggle").length, 1, "there is one persistent menu control");
  assert.notEqual(menuToggle.closest(".sidebar-top"), null, "the desktop collapse control stays in the sidebar");
  assert.equal(window.document.querySelector(".app-nav #taskMenuToggle"), null, "the global navigation no longer contains the GlaTask menu toggle");
  menuToggle.click();
  assert.equal(window.document.querySelector(".task-layout").classList.contains("nav-collapsed"), true, "desktop navigation toggle collapses the task sidebar");
  menuToggle.click();
  assert.equal(window.document.querySelector(".task-layout").classList.contains("nav-collapsed"), false, "the same button restores the desktop sidebar");
  assert.deepEqual(myNames().sort(), ["not-started", "in-progress", "due-noon", "waiting", "changes", "upcoming", "overdue"].sort());
  assert.equal(window.document.getElementById("runningTaskIndicator").hidden, false);
  assert.match(window.document.getElementById("runningTaskIndicator").textContent, /in-progress/);
  assert.equal(window.document.querySelector('#taskRows [data-action="pause"], #taskRows [data-action="resume"]'), null);
  assert.equal(window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="in-progress"]').textContent, "Submit for approval");
  window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="in-progress"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission"]);
  assert.equal(window.document.getElementById("executionDialog").open, true);
  assert.equal(myTasks.find(task => task.id === "in-progress").timer_running, false);
  window.document.getElementById("cancelExecutionSubmit").click();
  assert.equal(window.document.getElementById("executionDialog").open, false);
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission"], "cancelling proof entry does not restart the stopped timer");
  window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="in-progress"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission", "stop_for_submission"], "reopening proof entry repeats the idempotent stop check without restarting work");
  const proofSubmit = window.document.getElementById("executionSubmitButton");
  assert.equal(proofSubmit.disabled, true, "blank proof keeps Submit disabled");
  window.document.getElementById("proofTextInput").value = "x".repeat(80);
  window.document.getElementById("proofTextInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(proofSubmit.disabled, false, "80-character proof text enables Submit");
  window.document.getElementById("proofTextInput").value = "x".repeat(81);
  window.document.getElementById("proofTextInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(proofSubmit.disabled, true, "proof text over 80 characters disables Submit");
  window.document.getElementById("proofTextInput").value = "";
  window.document.getElementById("proofTextInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  window.document.getElementById("proofLinksInput").value = "javascript:alert(1)";
  window.document.getElementById("proofLinksInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(proofSubmit.disabled, true, "invalid link keeps Submit disabled");
  const maxLinkPrefix = "https://files.example/";
  window.document.getElementById("proofLinksInput").value = `${maxLinkPrefix}${"x".repeat(2048 - maxLinkPrefix.length)}`;
  window.document.getElementById("proofLinksInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(proofSubmit.disabled, false, "valid URL at the 2,048-character limit enables Submit");
  window.document.getElementById("proofLinksInput").value += "x";
  window.document.getElementById("proofLinksInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(proofSubmit.disabled, true, "URL over 2,048 characters disables Submit");
  window.document.getElementById("proofLinksInput").value = "javascript:alert(1)";
  window.document.getElementById("executionForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(window.document.getElementById("executionError").textContent, /Choose one proof format/);
  assert.equal(window.document.getElementById("executionDialog").open, true);
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission", "stop_for_submission"], "invalid proof does not undo the timer stop performed on form open");
  assert.equal(myTasks.find(task => task.id === "in-progress").timer_running, false);
  window.document.getElementById("proofLinksInput").value = "";
  window.document.getElementById("proofTextInput").value = "draft kept after cancel";
  window.document.getElementById("proofTextInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  const cancelledDraftRequestId = window.document.getElementById("executionDialog").dataset.requestId;
  window.document.getElementById("cancelExecutionSubmit").click();
  assert.equal(window.document.getElementById("proofTextInput").value, "draft kept after cancel");
  assert.equal(myTasks.find(task => task.id === "in-progress").timer_running, false, "cancelling leaves the timer stopped");
  window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="in-progress"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("proofTextInput").value, "draft kept after cancel", "reopening the same task restores its cancelled draft");
  assert.equal(window.document.getElementById("executionDialog").dataset.requestId, cancelledDraftRequestId, "reopening keeps the draft request ID");
  window.document.getElementById("cancelExecutionSubmit").click();
  window.document.querySelector('[data-my-filter="today"]').click();
  assert.deepEqual(myNames().sort(), ["not-started", "in-progress", "due-noon", "waiting", "changes"].sort());
  window.document.querySelector('[data-my-filter="overdue"]').click();
  assert.deepEqual(myNames().sort(), ["overdue", "due-noon"].sort());
  window.document.querySelector('[data-my-filter="completed"]').click();
  assert.deepEqual(myNames(), ["completed"]);
  window.document.querySelector('[data-my-filter="cancelled"]').click();
  assert.deepEqual(myNames(), ["cancelled"]);

  window.document.querySelector('[data-section="assigned-by-me"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.includes("/api/glatask/assigned-by-me"));
  assert.deepEqual([...window.document.querySelectorAll("#assignedByMeRows tr")].map(row => row.textContent.includes("given-active")), [true]);
  assert.deepEqual([...window.document.querySelectorAll("#assignedByMeView th")].map(cell => cell.textContent.trim()), ["Assigned", "Assigned to", "Category", "Task name", "Brief", "Deadline", "Estimate", "Actual time", "Status", "Approver"]);
  assert.deepEqual([...window.document.querySelectorAll("#assignedByMeSummaryCards .task-summary-card")].map(card => [card.lastElementChild.querySelector("span").textContent, card.querySelector("strong").textContent]), [
    ["Active tasks", "1"], ["Due today", "1"], ["Overdue", "0"], ["Completed", "1"]
  ]);
  window.document.getElementById("taskNameInput").value = "Preserved assignment draft";
  window.document.getElementById("addTaskFromAssignments").click();
  assert.equal(window.document.getElementById("assignTaskFormPanel").hidden, false);
  assert.equal(window.document.getElementById("taskNameInput").value, "Preserved assignment draft", "Assigned by Me shortcut preserves an existing draft");
  assert.equal(window.document.getElementById("addTaskButton").getAttribute("aria-expanded"), "true");
  window.document.querySelector('[data-section="assigned-by-me"]').click();
  window.document.querySelector('[data-owner-filter="completed"]').click();
  assert.match(window.document.getElementById("assignedByMeRows").textContent, /given-complete/);
  window.document.querySelector('[data-owner-filter="cancelled"]').click();
  assert.match(window.document.getElementById("assignedByMeRows").textContent, /given-cancelled/);
  window.document.querySelector('[data-owner-filter="active"]').click();
  window.document.querySelector('#assignedByMeRows [data-detail="given-active"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const detailActions = [...window.document.querySelectorAll("#taskDetailContent [data-detail-action]")].map(button => button.dataset.detailAction);
  for (const action of ["cancel", "edit_planning", "reassign", "correct_session"]) assert.ok(detailActions.includes(action), `${action}; visible actions: ${detailActions.join(", ")}; detail: ${window.document.getElementById("taskDetailContent").textContent}; calls: ${calls.join(", ")}`);
  assert.equal(detailActions.includes("approve"), false, "a giver who is not the reviewer cannot decide the submission");
  givenActiveEvents.push({ event_type: "work_started", actor_name: "Worker", created_at: "2026-12-21T07:00:00Z" });
  responses["/api/glatask/tasks/given-active"].data.status = "waiting_approval";
  window.document.getElementById("closeTaskDetail").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('#assignedByMeRows [data-detail="given-active"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.querySelector('#taskDetailContent [data-detail-action="reassign"]'), null, "Reassign is hidden after started work is submitted for approval");
  const assignedCells = [...window.document.querySelectorAll("#assignedByMeRows tr")].find(row => row.textContent.includes("given-active")).querySelectorAll("td");
  assert.equal(assignedCells.length, 10);
  assert.match(assignedCells[0].textContent, /20 Dec 2026/);
  assert.equal(assignedCells[1].textContent, "Worker");
  assert.equal(assignedCells[2].textContent, "Performance");
  assert.equal(assignedCells[7].textContent, "00:10:00");
  assert.equal(assignedCells[9].textContent, "Reviewer");

  window.document.querySelector('[data-section="team-tasks"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual([...window.document.querySelectorAll("#teamCategoryFilters [data-tab-kind]")].map(button => button.textContent), ["All categories", "DESIGN", "CONTENT", "INFLUENCER", "OPERATIONS", "TECH", "SOCIALS", "PERFORMANCE HEAD", "ECOM HEAD", "SOCIALS HEAD", "FOUNDERS OFFICE"]);
  assert.equal(window.document.querySelector('#teamCategoryFilters [data-designation="DESIGN"]').getAttribute("aria-selected"), "false");
  window.document.querySelector('#teamCategoryFilters [data-designation="DESIGN"]').click();
  assert.deepEqual([...window.document.querySelectorAll("#teamPersonFilter option")].slice(1).map(option => option.textContent), ["Worker", "Second", "Editor"]);
  assert.equal(window.document.querySelector("#teamPersonFilter option").textContent, "All design people");
  await new Promise(resolve => setTimeout(resolve, 0));
  const teamNames = () => [...window.document.querySelectorAll("#teamTaskRows .task-name")].map(row => row.textContent);
  assert.deepEqual(teamNames(), ["team-match"]);
  window.document.getElementById("teamPersonFilter").value = "worker";
  window.document.querySelector('#teamCategoryFilters [data-designation="CONTENT"]').click();
  assert.equal(window.document.getElementById("teamPersonFilter").value, "");
  assert.deepEqual([...window.document.querySelectorAll("#teamPersonFilter option")].slice(1).map(option => option.textContent), ["Giver"]);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(teamNames(), ["content-task"]);
  window.document.querySelector('#teamCategoryFilters [data-designation="INFLUENCER"]').click();
  assert.deepEqual([...window.document.querySelectorAll("#teamPersonFilter option")].slice(1).map(option => option.textContent), ["Influencer"]);
  window.document.querySelector('#teamCategoryFilters [data-designation="SOCIALS"]').click();
  assert.deepEqual([...window.document.querySelectorAll("#teamPersonFilter option")].slice(1).map(option => option.textContent), ["Social member"]);
  for (const [designation, expected] of [["OPERATIONS", "Manager"], ["TECH", "Techie"]]) {
    window.document.querySelector(`[data-designation="${designation}"]`).click();
    assert.deepEqual([...window.document.querySelectorAll("#teamPersonFilter option")].slice(1).map(option => option.textContent), expected.split(","), `${designation} dropdown`);
    assert.equal(window.document.getElementById("teamPersonFilter").hidden, false);
    assert.equal(window.document.getElementById("teamPersonFixed").hidden, true);
  }
  for (const [designation, expected, personId] of [
    ["PERFORMANCE HEAD", "Subhadeep Chakraborty", "496c29e7-5879-4da1-bc32-be3eea772ff6"],
    ["ECOM HEAD", "Abhishek Bania", "38149885-07f6-445e-a2bc-9f8dac5749f8"],
    ["SOCIALS HEAD", "Trishita Nandi", "d3a503f3-d258-40a7-bd10-a2317fd540c1"],
    ["FOUNDERS OFFICE", "Sweta Thapa", "7477e25a-9724-4fa0-9498-891204d2e064"]
  ]) {
    window.document.querySelector(`[data-designation="${designation}"]`).click();
    assert.equal(window.document.getElementById("teamPersonFilter").hidden, true, `${designation} has no Person dropdown`);
    assert.equal(window.document.getElementById("teamPersonFilter").options.length, 0, `${designation} has no dropdown options`);
    assert.equal(window.document.getElementById("teamPersonFixed").hidden, false);
    assert.equal(window.document.getElementById("teamPersonFixed").textContent, expected);
    assert.ok(calls.includes(`/api/glatask/team-tasks?person=${personId}`), `${designation} requests only its manager's tasks`);
  }
  window.document.querySelector('#teamCategoryFilters [data-designation="DESIGN"]').click();
  assert.equal(window.document.getElementById("teamPersonFilter").hidden, false, "regular designation tabs restore the Person dropdown");
  assert.equal(window.document.getElementById("teamPersonFixed").hidden, true);
  assert.equal(window.document.querySelector('#teamCategoryFilters [data-tab-kind="all"]').getAttribute("aria-selected"), "false", "designation tab remains selected while category scope is all");
  window.document.getElementById("teamPersonFilter").value = "worker";
  window.document.getElementById("teamGiverFilter").value = "giver";
  window.document.getElementById("teamStatusFilter").value = "completed";
  window.document.getElementById("applyTeamFilters").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.includes("/api/glatask/team-tasks?person=worker&giver=giver&status=completed"), "designation selection uses all categories and preserves lower filters");
  assert.match(window.document.getElementById("teamTaskRows").textContent, /team-match/);
  window.document.getElementById("teamStatusFilter").value = "cancelled";
  window.document.getElementById("applyTeamFilters").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(window.document.getElementById("teamTaskRows").querySelector(".empty").textContent, /No .* tasks match these filters/);
  window.document.getElementById("clearTeamFilters").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.includes("/api/glatask/team-tasks"));
  assert.equal(window.document.getElementById("teamStatusFilter").value, "");
  assert.equal(window.document.getElementById("teamPersonFilter").value, "");
  assert.equal(window.document.getElementById("teamGiverFilter").value, "");
  assert.equal(window.document.querySelector('#teamCategoryFilters [data-tab-kind="all"]').getAttribute("aria-selected"), "true");
  assert.deepEqual(teamNames(), ["team-match", "content-task"]);
  failTeamTasks = true;
  window.document.getElementById("applyTeamFilters").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(window.document.getElementById("teamTaskRows").querySelector(".error").textContent, "Team load failed");
  failTeamTasks = false;
  window.document.querySelector('[data-section="my-tasks"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.querySelector('[data-my-filter="active"]').click();
  window.document.querySelector('#taskRows [data-action="open-submit"][data-task-id="in-progress"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  window.document.getElementById("proofTextInput").value = "proof text";
  window.document.getElementById("proofTextInput").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(window.document.getElementById("executionSubmitButton").disabled, false);
  window.document.getElementById("executionSubmitButton").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission", "stop_for_submission", "stop_for_submission", "stop_for_submission", "submit"]);
  assert.equal(window.document.getElementById("executionDialog").open, true, "failed submission keeps the proof dialog open");
  assert.equal(window.document.getElementById("proofTextInput").value, "proof text", "failed submission preserves entered proof");
  assert.equal(myTasks.find(task => task.id === "in-progress").timer_running, false, "failed proof save does not restart the timer");
  const failedSubmissionRequest = taskActionRequests[0];
  window.document.getElementById("executionSubmitButton").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission", "stop_for_submission", "stop_for_submission", "stop_for_submission", "submit", "submit"]);
  assert.equal(taskActionRequests[1].request_id, failedSubmissionRequest.request_id, "submission retry reuses its request ID");
  assert.equal(taskActionRequests[1].proof_text, failedSubmissionRequest.proof_text, "submission retry reuses the preserved proof");
  assert.equal(window.document.getElementById("pageStatus").textContent, "Task submitted successfully. Waiting for approval from Reviewer.");
  assert.equal(window.document.getElementById("executionDialog").open, false);
  window.document.querySelector('[data-my-filter="waiting_approval"]').click();
  assert.match(window.document.getElementById("taskRows").textContent, /in-progress/);
  window.document.querySelector('#taskRows [data-detail="in-progress"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const waitingDetail = window.document.getElementById("taskDetailContent").textContent;
  assert.match(waitingDetail, /Reviewer/);
  assert.match(waitingDetail, /proof text/);
  assert.match(waitingDetail, /Pending review/);
  assert.match(waitingDetail, /old proof/);
  assert.match(waitingDetail, /Please add labels/);
  assert.match(waitingDetail, /Version 1/);
  assert.match(waitingDetail, /Version 2/);
  assert.match(waitingDetail, /21 Dec 2026/);
  assert.ok(window.document.querySelector('#taskDetailContent a[href="https://example.test/brief"]'));
  assert.ok(window.document.querySelector('#taskDetailContent [data-detail-action="comment"]'));
  window.document.querySelector('#taskDetailContent [data-detail-action="comment"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  submitTaskAction(window, { comment:"Please review the attached proof" });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(taskActionRequests.map(row => row.action), ["stop_for_submission", "stop_for_submission", "stop_for_submission", "stop_for_submission", "submit", "submit", "comment"]);
  assert.equal(taskActionRequests.at(-1).comment, "Please review the attached proof");

  window.document.querySelector('[data-section="to-approve"]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.includes("/api/glatask/approvals"));
  assert.match(window.document.getElementById("approvalRows").textContent, /Delegated review task/);
  assert.ok(window.document.querySelector('#approvalDetail [data-action="approve"][data-task-id="delegated-review"]'));
  assert.ok(window.document.querySelector('#approvalRows [data-review-select="delegated-review"][aria-pressed="true"]'));
  const approvalReadCount = calls.length;
  window.document.querySelector('#approvalRows [data-review-select="delegated-review"]').click();
  assert.equal(calls.length, approvalReadCount, "selecting a review changes only the local presentation");
});
