// GlaTask-only browser refresh benchmark. Every /api request is fulfilled in
// Playwright with synthetic data; this harness never connects to Supabase.
// Run from backend/ with: node ../diagnostics/glatask-refresh-benchmark.js
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");

const root = path.resolve(__dirname, "..");
const frontend = path.join(root, "frontend");
const { chromium } = require(path.join(root, "backend", "node_modules", "@playwright", "test"));
const quick = process.argv.includes("--quick");
const spacingMs = quick ? 100 : 15_000;
const rapidIntervalMs = quick ? 100 : 2_000;
const apiDelayMs = quick ? 35 : 150;
const recoveryIdleMs = quick ? 250 : 60_000;
const overlapDelayMs = 2_500;
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

const context = { success: true, data: {
  user: { id: "synthetic-manager", name: "Synthetic Manager", role: "MANAGER", techDesignated: false },
  portalUser: { id: "synthetic-manager", name: "Synthetic Manager", userRole: "EMPLOYEE", uploadPortalAccess: false },
  categories: ["Performance"], defaultCategory: "Performance",
  recipients: [{ id: "synthetic-manager", name: "Synthetic Manager", self: true }, { id: "synthetic-worker", name: "Synthetic Worker" }],
  recipientCategories: { "synthetic-manager": ["Performance"], "synthetic-worker": ["Performance"] },
  recipientRoles: { "synthetic-manager": "MANAGER", "synthetic-worker": "EMPLOYEE" },
  people: [{ id: "synthetic-manager", name: "Synthetic Manager", designation: "PERFORMANCE HEAD" }, { id: "synthetic-worker", name: "Synthetic Worker", designation: "PERFORMANCE" }],
  categoryPeople: { Performance: [{ id: "synthetic-worker", name: "Synthetic Worker" }] },
  reviewerIdsByRecipientCategory: {},
  approvers: [{ id: "synthetic-manager", name: "Synthetic Manager" }],
  approverCategories: { "synthetic-manager": ["Performance"] },
  primaryReviewerAvailable: true
} };

function responseFor(url) {
  if (url.pathname === "/api/glatask/context") return context;
  if (["/api/glatask/my-tasks", "/api/glatask/assigned-by-me", "/api/glatask/approvals", "/api/glatask/team-tasks", "/api/glatask/workload"].includes(url.pathname)) {
    return { success: true, data: [], summary: {}, total: 0, page: 1, pageSize: 25, totalPages: 0, filter_options: { employees: [], categories: [], givers: [] } };
  }
  if (url.pathname === "/api/glatask/notifications") return { success: true, data: [], has_more: false, unread_count: 0 };
  if (url.pathname === "/api/glatask/tab-cues") return { success: true, data: { my_tasks: false, to_approve: false } };
  if (url.pathname === "/api/glatask/tab-cues/read") return { success: true, data: { updated: 0 } };
  if (url.pathname === "/api/auth/me") return { success: true, data: context.data.portalUser };
  return { success: false, error: "Unexpected synthetic endpoint" };
}

function createStaticServer() {
  return http.createServer((request, response) => {
    const pathname = new URL(request.url, "http://127.0.0.1").pathname;
    const requested = pathname === "/" ? "/glatask.html" : pathname;
    const file = path.resolve(frontend, `.${decodeURIComponent(requested)}`);
    if (!file.startsWith(frontend + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(pathname === "/favicon.ico" ? 204 : 404);
      response.end();
      return;
    }
    const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff": "font/woff" };
    const isDocument = path.extname(file).toLowerCase() === ".html";
    response.writeHead(200, {
      "content-type": types[path.extname(file)] || "application/octet-stream",
      "cache-control": isDocument ? "no-cache" : "public, max-age=3600"
    });
    fs.createReadStream(file).pipe(response);
  });
}

function statsFor(id) {
  return { id, started: 0, completed: 0, cancelled: 0, failed: 0, active: 0, peakActive: 0, byPath: {}, lastStartAt: 0 };
}

function median(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

function summarize(samples) {
  const range = values => values.length ? [Math.min(...values), Math.max(...values)] : [];
  const ready = samples.map(row => row.tasksReadyMs).filter(Number.isFinite);
  const drained = samples.map(row => row.apiDrainMs).filter(Number.isFinite);
  const loadedPages = samples.filter(row => row.page?.profileNameVisible && row.page?.roleControlsReady);
  const paths = {};
  for (const sample of samples) for (const [name, count] of Object.entries(sample.requests.byPath)) paths[name] = (paths[name] || 0) + count;
  return {
    sampleCount: samples.length,
    taskReadyMedianMs: median(ready), taskReadyRangeMs: range(ready),
    apiDrainMedianMs: median(drained), apiDrainRangeMs: range(drained),
    apiRequestCounts: paths,
    canceled: samples.reduce((sum, row) => sum + row.requests.cancelled, 0),
    failed: samples.reduce((sum, row) => sum + row.requests.failed, 0),
    maxApiOverlap: Math.max(0, ...samples.map(row => row.requests.peakActive)),
    listenerRegistrations: [...new Set(loadedPages.map(row => row.page.listenerRegistrations))],
    intervalRegistrations: [...new Set(loadedPages.map(row => row.page.intervalRegistrations))],
    domNodes: [...new Set(loadedPages.map(row => row.page.domNodes))],
    longTaskCount: loadedPages.reduce((sum, row) => sum + (row.page.longTasks || 0), 0),
    maxLongTaskMs: Math.max(0, ...loadedPages.map(row => row.page.maxLongTaskMs || 0)),
    heapBytesRange: range(loadedPages.map(row => row.page.heapBytes).filter(Number.isFinite))
  };
}

async function main() {
  const server = createStaticServer();
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const baseURL = `http://127.0.0.1:${server.address().port}`;
  let browser;
  let page;
  try {
    const launchOptions = { headless: true };
    if (process.env.GLATASK_CHROME_PATH) launchOptions.executablePath = process.env.GLATASK_CHROME_PATH;
    browser = await chromium.launch(launchOptions);
    page = await browser.newPage();
  } catch (error) {
    await browser?.close().catch(() => {});
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    throw error;
  }
  const phases = new Map();
  const requestPhases = new WeakMap();
  const activeRequests = new Map();
  const settledRequests = new WeakSet();
  const mockPendingRequests = new WeakSet();
  let totalApiActive = 0;
  let totalApiPeak = 0;
  let pendingMockResponses = 0;
  let pendingMockPeak = 0;
  let canceledWhileMockPending = 0;
  let activePhase = "";

  await page.addInitScript(() => {
    const NativeDate = Date;
    const fixedTime = NativeDate.parse("2026-12-21T08:00:00.000Z");
    window.Date = class FixedWeekdayDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [fixedTime])); }
      static now() { return fixedTime; }
    };
    const probe = { listenerRegistrations: 0, intervalRegistrations: 0, longTasks: 0, maxLongTaskMs: 0 };
    const originalAdd = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (...args) { probe.listenerRegistrations += 1; return originalAdd.apply(this, args); };
    const originalInterval = window.setInterval;
    window.setInterval = function (...args) { probe.intervalRegistrations += 1; return originalInterval.apply(this, args); };
    try {
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) { probe.longTasks += 1; probe.maxLongTaskMs = Math.max(probe.maxLongTaskMs, entry.duration); }
      });
      observer.observe({ entryTypes: ["longtask"] });
    } catch (_) {}
    window.__glaRefreshProbe = probe;
  });

  page.on("request", request => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return;
    const phase = activePhase;
    if (!phase || !phases.has(phase)) return;
    const stats = phases.get(phase);
    stats.started += 1;
    stats.active += 1;
    stats.peakActive = Math.max(stats.peakActive, stats.active);
    totalApiActive += 1;
    totalApiPeak = Math.max(totalApiPeak, totalApiActive);
    stats.lastStartAt = performance.now();
    const name = url.pathname.replace(/^\/api\//, "");
    stats.byPath[name] = (stats.byPath[name] || 0) + 1;
    requestPhases.set(request, phase);
    activeRequests.set(request, { phase, path: url.pathname, startedAt: performance.now() });
  });
  const settleRequest = (request, outcome) => {
    if (settledRequests.has(request)) return;
    settledRequests.add(request);
    const phase = requestPhases.get(request);
    const stats = phase && phases.get(phase);
    if (!stats) return;
    stats.active = Math.max(0, stats.active - 1);
    stats[outcome] += 1;
    totalApiActive = Math.max(0, totalApiActive - 1);
    activeRequests.delete(request);
    if (outcome === "cancelled" && mockPendingRequests.has(request)) canceledWhileMockPending += 1;
  };
  page.on("requestfinished", request => settleRequest(request, "completed"));
  page.on("requestfailed", request => settleRequest(request, /cancel|abort/i.test(request.failure()?.errorText || "") ? "cancelled" : "failed"));

  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    const phase = requestPhases.get(route.request()) || activePhase;
    const delay = phase?.startsWith("E-controlled-overlap-") ? overlapDelayMs : apiDelayMs;
    pendingMockResponses += 1;
    pendingMockPeak = Math.max(pendingMockPeak, pendingMockResponses);
    mockPendingRequests.add(route.request());
    try {
      await sleep(delay);
      await route.fulfill({ status: 200, contentType: "application/json; charset=utf-8", headers: { "cache-control": "no-store" }, body: JSON.stringify(responseFor(url)) });
    } catch (_) {
      // A browser navigation may cancel a pending mock response in scenario E.
    } finally {
      pendingMockResponses = Math.max(0, pendingMockResponses - 1);
    }
  });

  async function readPageState() {
    return page.evaluate(() => ({
      listenerRegistrations: window.__glaRefreshProbe?.listenerRegistrations ?? null,
      intervalRegistrations: window.__glaRefreshProbe?.intervalRegistrations ?? null,
      longTasks: window.__glaRefreshProbe?.longTasks ?? null,
      maxLongTaskMs: window.__glaRefreshProbe?.maxLongTaskMs ?? null,
      domNodes: document.querySelectorAll("*").length,
      heapBytes: performance.memory?.usedJSHeapSize ?? null,
      timeOrigin: performance.timeOrigin,
      profileNameVisible: document.getElementById("welcomeName")?.textContent?.trim() === "Synthetic Manager",
      roleControlsReady: document.getElementById("assignedByMeButton")?.hidden === false
    })).catch(() => ({}));
  }

  const measurements = [];
  async function runNavigation(id, { waitForReady = true, waitForDrain = true, waitUntil = "load" } = {}) {
    const stats = statsFor(id);
    phases.set(id, stats);
    activePhase = id;
    const started = performance.now();
    if (id === "A-first") await page.goto(`${baseURL}/glatask.html?glataskPerf=1`, { waitUntil });
    else await page.reload({ waitUntil });
    if (waitForReady) {
      await page.waitForFunction(() => {
        const name = document.getElementById("welcomeName")?.textContent?.trim();
        const taskState = document.querySelector("#taskRows .empty")?.textContent?.trim() || document.querySelector("#taskRows tr")?.textContent?.trim();
        const ownerNavReady = document.getElementById("assignedByMeButton")?.hidden === false;
        return name === "Synthetic Manager" && taskState !== "Loading tasks…" && ownerNavReady;
      }, { timeout: 10_000 });
    }
    const tasksReadyMs = waitForReady ? performance.now() - started : null;
    if (waitForDrain) {
      const deadline = performance.now() + 15_000;
      while (performance.now() < deadline) {
        if (stats.started > 0 && stats.active === 0 && performance.now() - stats.lastStartAt >= 75) break;
        await sleep(10);
      }
    }
    const pageState = await readPageState();
    const sample = { id, tasksReadyMs, apiDrainMs: waitForDrain ? performance.now() - started : null, requests: { ...stats, byPath: { ...stats.byPath } }, page: pageState };
    measurements.push(sample);
    console.log(JSON.stringify({ type: "gla-refresh-sample", scenario: id, tasksReadyMs, apiDrainMs: sample.apiDrainMs, requests: stats.started, canceled: stats.cancelled, failed: stats.failed, peakApiOverlap: stats.peakActive }));
    return sample;
  }

  async function waitForQuiescence(timeoutMs = 15_000) {
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
      if (totalApiActive === 0 && pendingMockResponses === 0) return;
      await sleep(10);
    }
    const remaining = [...activeRequests.values()].map(request => ({ phase: request.phase, path: request.path, ageMs: Math.round(performance.now() - request.startedAt) }));
    throw new Error(`Synthetic requests did not settle: browser=${totalApiActive}, mock=${pendingMockResponses}, remaining=${JSON.stringify(remaining)}`);
  }

  async function runUnawaitedSequence(prefix, count, intervalMs, controlledOverlap = false) {
    const samples = [];
    const startOffsetsMs = [];
    const sequenceStarted = performance.now();
    for (let index = 1; index <= count; index += 1) {
      const plannedStart = sequenceStarted + (index - 1) * intervalMs;
      await sleep(Math.max(0, plannedStart - performance.now()));
      startOffsetsMs.push(Math.round(performance.now() - sequenceStarted));
      const sample = await runNavigation(`${prefix}-${index}`, {
        waitForReady: false,
        waitForDrain: false,
        waitUntil: "commit"
      });
      await page.waitForFunction(() => document.readyState !== "loading", { timeout: 10_000 });
      samples.push(sample);
    }
    const finalReadyStarted = performance.now();
    await page.waitForFunction(() => {
      const name = document.getElementById("welcomeName")?.textContent?.trim();
      const taskState = document.querySelector("#taskRows .empty")?.textContent?.trim() || document.querySelector("#taskRows tr")?.textContent?.trim();
      const ownerNavReady = document.getElementById("assignedByMeButton")?.hidden === false;
      return name === "Synthetic Manager" && taskState && !/^Loading tasks/i.test(taskState) && ownerNavReady;
    }, { timeout: 15_000 });
    const finalReadyMs = Math.round(performance.now() - finalReadyStarted);
    await waitForQuiescence(controlledOverlap ? overlapDelayMs + 5_000 : 15_000);
    samples.at(-1).tasksReadyMs = finalReadyMs;
    samples.at(-1).page = await readPageState();
    for (const sample of samples) {
      const stats = phases.get(sample.id);
      sample.requests = { ...stats, byPath: { ...stats.byPath } };
    }
    return { samples, startOffsetsMs, finalReadyMs };
  }

  try {
    await runNavigation("A-first");
    if (process.argv.includes("--recheck")) {
      const rechecks = [];
      for (let index = 1; index <= 3; index += 1) {
        await sleep(15_000);
        rechecks.push(await runNavigation(`recheck-spaced-${index}`));
      }
      console.log(JSON.stringify({
        type: "gla-refresh-recheck-report",
        mode: "three synthetic settled reloads, 15 seconds apart, after warm-up",
        scenario: summarize(rechecks),
        firstAndLastTaskReadyMs: [rechecks[0]?.tasksReadyMs, rechecks.at(-1)?.tasksReadyMs],
        disclaimer: "Synthetic frontend lifecycle and request-count evidence only. API responses are mocked locally; no live server, Supabase, user account, task, notification, or read acknowledgement is contacted."
      }, null, 2));
      return;
    }
    await runNavigation("A-warm");

    const spaced = [];
    for (let index = 1; index <= 10; index += 1) {
      await sleep(spacingMs);
      spaced.push(await runNavigation(`B-spaced-${index}`));
    }

    const rapidResult = await runUnawaitedSequence("C-rapid", 5, rapidIntervalMs);
    const rapid = rapidResult.samples;

    console.log(JSON.stringify({ type: "gla-refresh-idle-wait", seconds: recoveryIdleMs / 1000, synthetic: true }));
    await sleep(recoveryIdleMs);
    const recovery = [];
    for (let index = 1; index <= 3; index += 1) {
      if (index > 1) await sleep(spacingMs);
      recovery.push(await runNavigation(`D-recovery-${index}`));
    }

    const overlapResult = await runUnawaitedSequence("E-controlled-overlap", 5, 2_000, true);
    const overlap = overlapResult.samples;

    console.log(JSON.stringify({
      type: "gla-refresh-report",
      mode: quick ? "quick synthetic smoke (not full spacing protocol)" : "full synthetic browser protocol",
      apiResponseDelayMs: apiDelayMs,
      controlledOverlapDelayMs: overlapDelayMs,
      scenarios: {
        A: summarize(measurements.filter(row => row.id.startsWith("A-"))),
        B: summarize(spaced), C: summarize(rapid), D: summarize(recovery), E: summarize(overlap)
      },
      actualStartOffsetsMs: { C: rapidResult.startOffsetsMs, E: overlapResult.startOffsetsMs },
      finalRapidAndOverlapReadinessMs: { C: rapidResult.finalReadyMs, E: overlapResult.finalReadyMs },
      global: { peakBrowserApiRequests: totalApiPeak, peakPendingSyntheticResponses: pendingMockPeak, cancelledWhileSyntheticResponsePending: canceledWhileMockPending, finalBrowserApiRequests: totalApiActive, finalPendingSyntheticResponses: pendingMockResponses },
      firstAndLastSpacedTaskReadyMs: [spaced[0]?.tasksReadyMs, spaced.at(-1)?.tasksReadyMs],
      firstAndLastRecoveryTaskReadyMs: [recovery[0]?.tasksReadyMs, recovery.at(-1)?.tasksReadyMs],
      firstAndLastPageTimeOrigins: [measurements[0]?.page.timeOrigin, measurements.at(-1)?.page.timeOrigin],
      disclaimer: "Synthetic frontend lifecycle and request-count evidence only. API responses are mocked locally; no live server, Supabase, user account, task, notification, or read acknowledgement is contacted."
    }, null, 2));
  } finally {
    await page.close().catch(() => {});
    await browser.close();
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
