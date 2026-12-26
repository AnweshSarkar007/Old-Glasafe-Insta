// Synthetic, read-only GlaTask benchmark. Run from the project root with node diagnostics/benchmark.js.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { JSDOM } = require('../backend/node_modules/jsdom');

async function main() {
  const html = fs.readFileSync(path.join(__dirname, '../frontend/glatask.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://localhost/glatask.html', runScripts: 'outside-only' });
  const { window } = dom;
  const counts = { api: {}, renderWorkload: 0, renderTeamTasks: 0, showSection: 0, workloadRowsWrites: 0, teamRowsWrites: 0, intervals: 0, listeners: 0 };
  window.__benchmarkCounts = counts;
  window.alert = () => {};
  const Monday = window.Date;
  window.Date = class extends Monday {
    constructor(...args) { super(...(args.length ? args : ['2026-12-21T08:00:00.000Z'])); }
    static now() { return Monday.parse('2026-12-21T08:00:00.000Z'); }
  };
  window.matchMedia = () => ({ matches: false });
  const intervalCallbacks = [];
  window.setInterval = callback => { counts.intervals++; intervalCallbacks.push(callback); return intervalCallbacks.length; };
  const nativeAdd = window.EventTarget.prototype.addEventListener;
  window.EventTarget.prototype.addEventListener = function (...args) { counts.listeners++; return nativeAdd.apply(this, args); };
  const descriptor = Object.getOwnPropertyDescriptor(window.Element.prototype, 'innerHTML');
  Object.defineProperty(window.Element.prototype, 'innerHTML', {
    get: descriptor.get,
    set(value) {
      if (this.id === 'workloadRows') counts.workloadRowsWrites++;
      if (this.id === 'teamTaskRows') counts.teamRowsWrites++;
      return descriptor.set.call(this, value);
    }
  });
  const response = {
    context: { data: { user: { id: 'admin', name: 'Test', role: 'ADMIN' }, categories: ['Performance'], defaultCategory: 'Performance', recipients: [], recipientCategories: {}, recipientRoles: {}, people: [], categoryPeople: { Performance: [] }, approvers: [] } },
    workload: { data: [{ id: 'task', assigned_to: 'worker', assigned_to_name: 'Worker', task_giver_name: 'Admin', task_name: 'Running task', category: 'Performance', status: 'in_progress', submission_deadline: '2026-12-22T08:00:00Z', time_needed_minutes: 30, timer_visible: true, timer_running: true, timer_started_at: '2026-12-21T07:59:00Z', timer_base_seconds: 0, actual_seconds: 60, effort_by_worker: [] }], summary: { pending_tasks: 1, pending_approvals: 0, overdue: 0, estimated_minutes: 30, recorded_seconds: 60, running_tasks: 1, running_timers: [{ actual_seconds: 60, base_seconds: 0, started_at: '2026-12-21T07:59:00Z' }] }, total: 1, page: 1, pageSize: 25, totalPages: 1, filter_options: { employees: [], categories: [], givers: [] } }
  };
  window.PremiumUX = { initLogout() {}, fetchCurrentUser: async () => null, applyNavAccess() {}, apiJson: async url => {
    const pathname = new URL(url, 'http://localhost').pathname;
    counts.api[pathname] = (counts.api[pathname] || 0) + 1;
    if (pathname.endsWith('/context')) return response.context;
    if (pathname.endsWith('/my-tasks')) return { data: [] };
    if (pathname.endsWith('/workload')) return response.workload;
    if (pathname.endsWith('/team-tasks')) return { data: [] };
    if (pathname.endsWith('/notifications')) return { data: [], has_more: false, unread_count: 0 };
    if (pathname.endsWith('/tab-cues')) return { data: { my_tasks: false, to_approve: false } };
    if (pathname.endsWith('/tab-cues/read')) return { data: {} };
    if (pathname.endsWith('/approvals')) return { data: [] };
    if (pathname.endsWith('/assigned-by-me')) return { data: [] };
    throw new Error(`Unexpected synthetic endpoint ${pathname}`);
  } };
  let script = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match => match[1]).find(body => body.includes('const api = window.PremiumUX.apiJson'));
  for (const name of ['renderWorkload', 'renderTeamTasks', 'showSection']) script = script.replace(`function ${name}(`, `function ${name}(`).replace(new RegExp(`(function ${name}\\([^)]*\\) \\{)`), `$1 window.__benchmarkCounts.${name}++;`);
  window.eval(script);
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  await settle();
  const workloadButton = window.document.querySelector('[data-section="team-workload"]');
  const teamButton = window.document.querySelector('[data-section="team-tasks"]');
  const timings = [];
  for (let index = 0; index < 20; index++) {
    const started = performance.now();
    (index % 2 ? teamButton : workloadButton).click();
    await settle();
    timings.push(performance.now() - started);
  }
  const beforeIdle = { ...counts };
  for (let index = 0; index < 60; index++) intervalCallbacks.forEach(callback => callback());
  const afterIdle = { ...counts };
  workloadButton.click();
  await settle();
  const beforeVisibleTicks = { ...counts };
  for (let index = 0; index < 60; index++) intervalCallbacks.forEach(callback => callback());
  const afterVisibleTicks = { ...counts };
  console.log(JSON.stringify({ scenario: 'synthetic 20 switches, 60 hidden ticks, 60 visible ticks', counts, hiddenIdleDelta: { renderWorkload: afterIdle.renderWorkload - beforeIdle.renderWorkload, workloadRowsWrites: afterIdle.workloadRowsWrites - beforeIdle.workloadRowsWrites }, visibleTickDelta: { renderWorkload: afterVisibleTicks.renderWorkload - beforeVisibleTicks.renderWorkload, workloadRowsWrites: afterVisibleTicks.workloadRowsWrites - beforeVisibleTicks.workloadRowsWrites }, navigationMeanMs: timings.reduce((sum, ms) => sum + ms, 0) / timings.length, navigationP95Ms: timings.sort((a,b) => a-b)[18] }, null, 2));
  dom.window.close();
}
main().catch(error => { console.error(error); process.exitCode = 1; });
