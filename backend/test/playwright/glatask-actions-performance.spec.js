const { test, expect } = require("@playwright/test");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../..");
const frontend = path.join(root, "frontend");
let server;
let baseURL;

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const requested = url.pathname === "/" ? "/glatask.html" : url.pathname;
    const file = path.resolve(frontend, `.${decodeURIComponent(requested)}`);
    if (!file.startsWith(frontend + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end(); return;
    }
    const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  baseURL = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

test("ten synthetic Start and Submit samples confirm state without waiting for unchanged list reads", async ({ page }) => {
  const sampleCount = 10;
  const taskRows = Array.from({ length: sampleCount }, (_, index) => ({
    id: `synthetic-task-${index}`, task_name: `Synthetic task ${index}`, task_giver_id: "synthetic-manager", task_giver_name: "Synthetic manager",
    assigned_to: "synthetic-worker", assigned_to_name: "Synthetic worker", approver_id: "synthetic-manager", approver_name: "Synthetic manager",
    category: "Performance", status: "not_started", version: 1, created_at: "2026-12-22T04:00:00.000Z",
    submission_deadline: "2026-12-24T08:00:00.000Z", time_needed_minutes: 20, timer_visible: true, timer_running: false, actual_seconds: 0
  }));
  const currentTasks = new Map(taskRows.map(row => [row.id, { ...row }]));
  const requestCounts = { context: 0, myTasks: 0, actions: 0, notifications: 0, notificationsCompleted: 0, tabReads: 0, tabReadsCompleted: 0, cues: 0 };
  const startSamples = [], submitSamples = [], startRequestSamples = [], submitRequestSamples = [], startResponseToStateSamples = [], submitResponseToStateSamples = [];
  page.on("console", message => {
    if (message.type() !== "info") return;
    try {
      const record = JSON.parse(message.text());
      if (record.type !== "glatask-action-browser-perf") return;
      if (record.action === "start") { startSamples.push(record.click_to_confirmed_state_ms); startRequestSamples.push(record.action_request_ms); startResponseToStateSamples.push(record.response_to_state_ms); }
      if (record.action === "submit") { submitSamples.push(record.click_to_confirmed_state_ms); submitRequestSamples.push(record.action_request_ms); submitResponseToStateSamples.push(record.response_to_state_ms); }
    } catch (_) {}
  });
  await page.route("**/api/glatask/**", async route => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname;
    let body = { success: true, data: [] };
    if (pathname === "/api/glatask/context") {
      requestCounts.context += 1;
      body.data = { user: { id: "synthetic-worker", name: "Synthetic worker", role: "EMPLOYEE" }, categories: ["Performance"], recipients: [], recipientCategories: {}, recipientRoles: {}, assignableCategories: {}, people: [], teamPeople: [], categoryPeople: {}, approvers: [{ id: "synthetic-manager", name: "Synthetic manager" }] };
    } else if (pathname === "/api/glatask/my-tasks") {
      requestCounts.myTasks += 1;
      body.data = [...currentTasks.values()].map(row => ({ ...row }));
    } else if (pathname === "/api/glatask/notifications") {
      requestCounts.notifications += 1;
      await new Promise(resolve => setTimeout(resolve, 150));
      requestCounts.notificationsCompleted += 1;
      body = { success: true, data: [], has_more: false, unread_count: 0 };
    } else if (pathname === "/api/glatask/tab-cues/read") {
      requestCounts.tabReads += 1;
      await new Promise(resolve => setTimeout(resolve, 150));
      requestCounts.tabReadsCompleted += 1;
      body = { success: true, data: { updated: 0 } };
    } else if (pathname === "/api/glatask/tab-cues") {
      requestCounts.cues += 1;
      body.data = { my_tasks: false, to_approve: false };
    } else if (/^\/api\/glatask\/tasks\/[^/]+\/actions$/.test(pathname)) {
      requestCounts.actions += 1;
      await new Promise(resolve => setTimeout(resolve, 25));
      const taskId = decodeURIComponent(pathname.split("/")[4]);
      const current = currentTasks.get(taskId);
      const payload = request.postDataJSON();
      if (!current || Number(payload.version) !== current.version) {
        body = { success: false, error: "Task changed elsewhere; reload and try again" };
        await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify(body) }); return;
      }
      const next = { ...current, version: current.version + 1, updated_at: "2026-12-23T06:00:00.000Z" };
      if (payload.action === "start") next.status = "in_progress";
      else if (payload.action === "stop_for_submission") next.status = "in_progress";
      else if (payload.action === "submit") next.status = "waiting_approval";
      currentTasks.set(taskId, next);
      body.data = { ...next };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });

  await page.goto(`${baseURL}/glatask.html?glataskPerf=1`);
  await expect(page.locator("#taskRows [data-action='start']")).toHaveCount(sampleCount);
  const statePaintTime = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))));
  const startTimings = [], submitTimings = [];
  let lastSubmitAt = 0;

  for (const task of taskRows) {
    const startButton = page.locator(`#taskRows [data-action='start'][data-task-id='${task.id}']`);
    const startAt = await page.evaluate(() => performance.now());
    await startButton.click();
    await expect(page.locator(`#taskRows [data-action='open-submit'][data-task-id='${task.id}']`)).toBeVisible();
    startTimings.push((await statePaintTime()) - startAt);

    await page.locator(`#taskRows [data-action='open-submit'][data-task-id='${task.id}']`).click();
    await expect(page.locator("#executionDialog[open]")).toBeVisible();
    await page.locator("#proofTextInput").fill("Synthetic proof");
    const submitAt = await page.evaluate(() => performance.now());
    lastSubmitAt = submitAt;
    await page.locator("#executionSubmitButton").click();
    try { await expect(page.locator("#executionDialog[open]")).toHaveCount(0, { timeout: 1500 }); }
    catch (error) { throw new Error(`Synthetic submission remained open: ${await page.locator("#executionError").textContent()}; actions=${requestCounts.actions}; details=${await page.locator("#executionDialog").innerText()}; ${error.message}`); }
    submitTimings.push((await statePaintTime()) - submitAt);
  }

  await expect.poll(() => requestCounts.cues).toBe(1 + sampleCount * 3);
  await expect.poll(() => requestCounts.notificationsCompleted).toBe(1 + sampleCount * 3);
  await expect.poll(() => requestCounts.tabReadsCompleted).toBe(1 + sampleCount * 3);
  await expect.poll(() => startSamples.length).toBe(sampleCount);
  await expect.poll(() => submitSamples.length).toBe(sampleCount);
  expect(requestCounts).toMatchObject({ context: 1, myTasks: 1, actions: sampleCount * 3, notifications: 1 + sampleCount * 3, tabReads: 1 + sampleCount * 3, cues: 1 + sampleCount * 3 });
  const median = values => { const sorted = [...values].sort((a, b) => a - b); return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2; };
  const span = values => `${Math.min(...values).toFixed(1)}–${Math.max(...values).toFixed(1)}`;
  const finalRefreshAt = await page.evaluate(() => performance.now());
  console.log(JSON.stringify({ environment: "local Chromium, synthetic intercepted APIs; action 25ms; notification and tab-read 150ms", samples_per_action: sampleCount, start_click_to_paint_median_ms: Number(median(startTimings).toFixed(1)), start_range_ms: span(startTimings), submit_click_to_paint_median_ms: Number(median(submitTimings).toFixed(1)), submit_range_ms: span(submitTimings), app_instrumentation_start_click_to_state_median_ms: Number(median(startSamples).toFixed(1)), app_instrumentation_submit_click_to_state_median_ms: Number(median(submitSamples).toFixed(1)), start_action_request_median_ms: Number(median(startRequestSamples).toFixed(1)), submit_action_request_median_ms: Number(median(submitRequestSamples).toFixed(1)), start_response_to_state_median_ms: Number(median(startResponseToStateSamples).toFixed(1)), submit_response_to_state_median_ms: Number(median(submitResponseToStateSamples).toFixed(1)), last_submit_to_all_background_refreshes_ms: Number((finalRefreshAt - lastSubmitAt).toFixed(1)), request_counts: requestCounts }));
});
