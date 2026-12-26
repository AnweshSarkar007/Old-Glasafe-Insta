const { test, expect } = require("@playwright/test");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../..");
const frontend = path.join(root, "frontend");
let server;
let baseURL;

const task = {
  id: "responsive-task", task_name: "Prepare the weekly performance report", task_giver_id: "admin",
  task_giver_name: "Responsive Admin", assigned_to: "admin", assigned_to_name: "Responsive Admin",
  category: "Performance", status: "in_progress", created_at: "2026-12-20T08:00:00.000Z",
  submission_deadline: "2026-12-24T08:00:00.000Z", time_needed_minutes: 45,
  task_link: "https://example.test/brief", timer_running: false, timer_visible: false,
  timer_base_seconds: 0, actual_seconds: 0, can_open_details: true, task_link_private: false,
  version: 1, approver_id: "reviewer", approver_name: "Reviewer"
};

const context = { data: {
  user: { id: "admin", name: "Responsive Admin", role: "ADMIN" },
  categories: ["Performance"], defaultCategory: "Performance",
  recipients: [
    { id: "admin", name: "Responsive Admin", self: true },
    { id: "worker", name: "Design Worker" }
  ],
  recipientCategories: { admin: ["Performance"], worker: ["Performance"] },
  recipientRoles: { admin: "ADMIN", worker: "EMPLOYEE" },
  people: [{ id: "admin", name: "Responsive Admin", designation: "PERFORMANCE HEAD" }, { id: "worker", name: "Design Worker", designation: "DESIGN" }],
  categoryPeople: { Performance: [{ id: "admin", name: "Responsive Admin" }, { id: "worker", name: "Design Worker" }] },
  approvers: [{ id: "reviewer", name: "Reviewer" }]
} };

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/glatask/")) {
      let result = { data: [] };
      if (url.pathname === "/api/glatask/context") result = context;
      else if (url.pathname === "/api/glatask/my-tasks" || url.pathname === "/api/glatask/assigned-by-me" || url.pathname === "/api/glatask/team-tasks") result = { data: [task] };
      else if (url.pathname === "/api/glatask/tasks/responsive-task") result = { data: { ...task, sessions: [], submissions: [], events: [] } };
      else if (url.pathname.startsWith("/api/glatask/notifications")) result = { data: [], has_more: false, unread_count: 0 };
      else if (url.pathname === "/api/glatask/tab-cues" || url.pathname === "/api/glatask/tab-cues/read") result = { data: {} };
      else if (url.pathname.startsWith("/api/glatask/workload")) result = { data: [task], summary: { pending_tasks: 1 }, total: 1, page: 1, pageSize: 25, totalPages: 1, filter_options: { employees: [], categories: [], givers: [] } };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }
    const requested = url.pathname === "/" ? "/glatask.html" : url.pathname;
    const file = path.resolve(frontend, `.${decodeURIComponent(requested)}`);
    if (!file.startsWith(frontend + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff": "font/woff" };
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  baseURL = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test("phone layout keeps populated task cards and form/filter state across orientation changes", async ({ page }) => {
  const pageApiRequests = [];
  page.on("request", request => { if (request.url().includes("/api/glatask/")) pageApiRequests.push(request.url()); });
  await page.addInitScript(() => {
    const NativeDate = Date;
    const fixedNow = new NativeDate("2026-12-21T08:00:00.000Z").getTime();
    class WeekdayDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [fixedNow])); }
      static now() { return fixedNow; }
    }
    window.Date = WeekdayDate;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseURL}/glatask.html`);
  await expect(page.locator("#welcomeName")).toHaveText("Responsive Admin");
  const universalNavigation = await page.locator(".app-nav__links").evaluate(node => ({ overflowX: getComputedStyle(node).overflowX, scrolls: node.scrollWidth > node.clientWidth }));
  expect(universalNavigation).toEqual({ overflowX: "auto", scrolls: true });
  await expect(page.locator("#taskRows tr")).toHaveCount(1);
  await expect(page.locator("#taskRows td[data-label='Task name']")).toContainText("Prepare the weekly performance report");
  await expect(page.locator("#taskRows td[data-label='Task link'] a")).toHaveText("Open link");
  await expect(page.locator("#taskRows td[data-label='Submission deadline']")).toBeVisible();
  await expect(page.locator("#taskRows td[data-label='Time needed for task']")).toHaveText("45 min");
  await expect(page.locator("#taskRows [data-action='resume']")).toBeVisible();
  await page.screenshot({ path: path.join(root, "artifacts/glatask-responsive/390-my-tasks-populated.png") });

  await page.locator("#taskMenuToggle").click();
  await expect(page.locator("#taskMenuToggle")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#taskSidebar")).toBeVisible();
  await page.locator(".section-button[data-section='team-tasks']").click();
  await expect(page.locator("#taskMenuToggle")).toHaveAttribute("aria-expanded", "false");
  await page.waitForTimeout(250);
  await expect(page.locator("#teamTaskRows tr")).toHaveCount(1);
  await expect(page.locator("#teamTaskRows td[data-label='Assigned to']")).toHaveText("Responsive Admin");
  await expect(page.locator("#teamTaskRows td[data-label='Status']")).toContainText("In progress");

  const filters = page.locator("#teamFiltersPanel");
  await expect(filters).toHaveAttribute("open", "");
  await page.locator("#teamPersonFilter").selectOption("worker");
  await page.locator("#teamStatusFilter").selectOption("completed");
  await page.locator("#teamDeadlineFrom").fill("2026-12-22");
  await filters.locator("summary").click();
  await expect(filters).not.toHaveAttribute("open", "");
  await page.screenshot({ path: path.join(root, "artifacts/glatask-responsive/390-team-tasks-populated.png") });
  await page.waitForLoadState("networkidle");
  const requestsBeforeRotation = pageApiRequests.length;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(150);
  await expect(page.locator("#teamPersonFilter")).toHaveValue("worker");
  await expect(page.locator("#teamStatusFilter")).toHaveValue("completed");
  await expect(page.locator("#teamDeadlineFrom")).toHaveValue("2026-12-22");
  await expect(filters).not.toHaveAttribute("open", "");
  expect(pageApiRequests).toHaveLength(requestsBeforeRotation);

  await page.locator("#taskMenuToggle").click();
  await page.locator(".section-button[data-section='assign-task']").click();
  await page.locator("#addTaskButton").click();
  await page.locator("#taskNameInput").fill("Unsaved task across rotation");
  await page.waitForLoadState("networkidle");
  const requestsBeforeFormRotation = pageApiRequests.length;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await expect(page.locator("#taskNameInput")).toHaveValue("Unsaved task across rotation");
  expect(pageApiRequests).toHaveLength(requestsBeforeFormRotation);

  await page.locator("#taskMenuToggle").click();
  await page.locator(".section-button[data-section='my-tasks']").click();
  await page.locator("#taskRows [data-detail='responsive-task']").click();
  const detail = page.locator("#taskDetailDialog");
  await expect(detail).toBeVisible();
  const detailBox = await detail.boundingBox();
  const visualWidth = await page.evaluate(() => innerWidth);
  const visualHeight = await page.evaluate(() => innerHeight);
  expect(detailBox.width).toBeGreaterThanOrEqual(visualWidth - 10);
  expect(detailBox.width).toBeLessThanOrEqual(visualWidth);
  expect(detailBox.height).toBeGreaterThanOrEqual(visualHeight - 20);
  expect(detailBox.height).toBeLessThanOrEqual(visualHeight);
});

test("Team Workload stays a horizontally scrollable table and desktop keeps table presentation", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeDate = Date;
    const fixedNow = new NativeDate("2026-12-21T08:00:00.000Z").getTime();
    class WeekdayDate extends NativeDate { constructor(...args) { super(...(args.length ? args : [fixedNow])); } static now() { return fixedNow; } }
    window.Date = WeekdayDate;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseURL}/glatask.html`);
  await page.locator("#taskMenuToggle").click();
  await page.locator(".section-button[data-section='team-workload']").click();
  await expect(page.locator("#workloadRows td").first()).toContainText(task.assigned_to_name);
  const mobileTable = await page.locator("#teamWorkloadView .table-wrap").evaluate(node => ({ overflow: node.scrollWidth > node.clientWidth, employeePosition: getComputedStyle(node.querySelector("tbody td:first-child")).position }));
  expect(mobileTable).toEqual({ overflow: true, employeePosition: "sticky" });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator(".section-button[data-section='my-tasks']").click();
  await expect(page.locator("#taskRows [data-detail='responsive-task']")).toBeVisible();
  const desktopTable = await page.locator("#taskRows tr").first().evaluate(node => getComputedStyle(node).display);
  expect(desktopTable).toBe("table-row");
  const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});

test("captures all six sections at the approved viewport sizes and checks page overflow", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeDate = Date;
    const fixedNow = new NativeDate("2026-12-20T08:00:00.000Z").getTime();
    class SundayDate extends NativeDate { constructor(...args) { super(...(args.length ? args : [fixedNow])); } static now() { return fixedNow; } }
    window.Date = SundayDate;
  });
  const viewports = [[360, 800], [390, 844], [430, 932], [768, 1024], [1440, 1000]];
  const sections = [
    ["my-tasks", "myTasksView"], ["assigned-by-me", "assignedByMeView"],
    ["assign-task", "assignTaskView"], ["team-tasks", "teamTasksView"],
    ["team-workload", "teamWorkloadView"], ["to-approve", "toApproveView"]
  ];
  const measurements = [];
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto(`${baseURL}/glatask.html`);
    await expect(page.locator("#welcomeName")).toHaveText("Responsive Admin");
    for (const [section, viewId] of sections) {
      if (width <= 900 && await page.locator("#taskMenuToggle").getAttribute("aria-expanded") !== "true") {
        await page.locator("#taskMenuToggle").click();
        await expect(page.locator("#taskMenuToggle")).toHaveAttribute("aria-expanded", "true");
      }
      await page.locator(`.section-button[data-section='${section}']`).click();
      await expect(page.locator(`#${viewId}`)).toBeVisible();
      if (width <= 900) await expect(page.locator("#taskMenuToggle")).toHaveAttribute("aria-expanded", "false");
      await page.waitForTimeout(width <= 900 ? 240 : 0);
      const sizes = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
      measurements.push({ width, section, ...sizes });
      await page.screenshot({ path: path.join(root, `artifacts/glatask-responsive/${width}-${section}.png`) });
    }
  }
  fs.writeFileSync(path.join(root, "artifacts/glatask-responsive/viewport-checks.json"), JSON.stringify(measurements, null, 2));
  expect(measurements).toHaveLength(30);
  expect(measurements.every(item => item.document <= item.width && item.body <= item.width)).toBe(true);
});

test.describe("touch drawer", () => {
  test.use({ hasTouch: true });
  test("outside taps dismiss the drawer without moving a scrolled task list", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-21T08:00:00Z"));
    await page.route("**/api/glatask/my-tasks", route => route.fulfill({
      json: { data: Array.from({ length: 12 }, (_, id) => ({ ...task, id: String(id) })) }
    }));
    for (const [width, height] of [[360, 800], [844, 390], [768, 1024]]) {
      await page.setViewportSize({ width, height });
      await page.goto(baseURL + "/glatask.html");
      await expect(page.locator("#taskRows tr")).toHaveCount(12);
      await page.evaluate(() => window.scrollTo(0, 520));
      const geometry = () => page.evaluate(() => [
        scrollY, document.documentElement.scrollHeight, document.querySelector("main").getBoundingClientRect().top
      ]);
      const before = await geometry();
      await page.locator("#taskMenuToggle").tap();
      await expect(page.locator("#taskSidebar")).toBeInViewport();
      expect(await geometry()).toEqual(before);
      await page.touchscreen.tap(width - 12, height - 40);
      await expect(page.locator("#taskMenuToggle")).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("#taskSidebar")).not.toBeInViewport();
      expect(await geometry()).toEqual(before);
      await expect(page.locator("dialog[open]")).toHaveCount(0);
    }
  });
});
