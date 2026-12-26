/* GlaTask diagnostic console tool. Paste this file into DevTools before testing. */
(() => {
  if (window.GlaTaskDebug) return;
  const original = {
    fetch: window.fetch,
    add: EventTarget.prototype.addEventListener,
    remove: EventTarget.prototype.removeEventListener,
    setInterval: window.setInterval,
    clearInterval: window.clearInterval,
    setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout
  };
  let active = false;
  let startedAt = 0;
  let observer;
  let longTasks;
  let sectionObserver;
  let records = [];
  let pending = new Map();
  let timers = new Map();
  let listeners = new Map();
  let sections = new Map();
  let lastSection = null;
  let lastSwitch = 0;
  let sequence = 0;
  let interaction = 0;

  const sectionName = () => document.querySelector('.section-button[aria-current="page"]')?.dataset.section || 'unknown';
  const record = (kind, detail) => records.push({ atMs: Math.round(performance.now() - startedAt), section: sectionName(), interaction, kind, ...detail });
  const safeUrl = value => {
    try { const url = new URL(String(value), location.href); return url.origin === location.origin ? url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id').replace(/\/\d+(?=\/|$)/g, '/:id') : '[external]'; }
    catch { return '[unavailable]'; }
  };
  const targetName = value => value === window ? 'window' : value === document ? 'document' : value?.id ? `#${value.id}` : value?.nodeName || 'other';
  const timerStats = () => ({ timeout: [...timers.values()].filter(t => t.kind === 'timeout').length, interval: [...timers.values()].filter(t => t.kind === 'interval').length });

  function watchSections() {
    sectionObserver = new MutationObserver(() => {
      const next = sectionName();
      if (next === lastSection) return;
      const now = performance.now();
      sections.set(next, (sections.get(next) || 0) + 1);
      record('section-switch', { from: lastSection, to: next, elapsedSincePreviousMs: Math.round(now - lastSwitch) });
      lastSection = next;
      lastSwitch = now;
    });
    sectionObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  }

  function onInteraction(event) {
    interaction++;
    record('interaction', { event: event.type, control: event.target.closest('button,a,input,select')?.tagName || 'other' });
  }

  function start() {
    if (active) return summary();
    active = true;
    startedAt = performance.now();
    lastSection = sectionName();
    lastSwitch = startedAt;
    sections.set(lastSection, (sections.get(lastSection) || 0) + 1);
    window.fetch = async function (...args) {
      const input = args[0];
      const method = args[1]?.method || input?.method || 'GET';
      const url = safeUrl(input?.url || input);
      const key = `${method} ${url}`;
      const count = pending.get(key) || 0;
      pending.set(key, count + 1);
      const begin = performance.now();
      try {
        const result = await original.fetch.apply(this, args);
        record('request', { method, url, durationMs: Math.round(performance.now() - begin), status: result.status, duplicateInFlight: count > 0 });
        return result;
      } catch (error) {
        record('request', { method, url, durationMs: Math.round(performance.now() - begin), failed: true, duplicateInFlight: count > 0 });
        throw error;
      } finally { pending.set(key, (pending.get(key) || 1) - 1); }
    };
    EventTarget.prototype.addEventListener = function (type, callback, options) {
      const id = ++sequence;
      listeners.set(id, { target: targetName(this), type, callback, owner: this });
      record('listener-add', { id, target: targetName(this), type });
      return original.add.call(this, type, callback, options);
    };
    EventTarget.prototype.removeEventListener = function (type, callback, options) {
      for (const [id, item] of listeners) if (item.owner === this && item.type === type && item.callback === callback) { listeners.delete(id); record('listener-remove', { id, target: targetName(this), type }); }
      return original.remove.call(this, type, callback, options);
    };
    window.setTimeout = function (callback, delay, ...args) {
      const id = original.setTimeout.call(this, (...values) => { timers.delete(id); callback(...values); }, delay, ...args);
      timers.set(id, { kind: 'timeout', delay });
      record('timer-add', { kind: 'timeout', delay });
      return id;
    };
    window.clearTimeout = function (id) { timers.delete(id); return original.clearTimeout.call(this, id); };
    window.setInterval = function (callback, delay, ...args) {
      const id = original.setInterval.call(this, callback, delay, ...args);
      timers.set(id, { kind: 'interval', delay });
      record('timer-add', { kind: 'interval', delay });
      return id;
    };
    window.clearInterval = function (id) { timers.delete(id); return original.clearInterval.call(this, id); };
    observer = new MutationObserver(changes => record('dom-mutation', { count: changes.length }));
    observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    watchSections();
    original.add.call(document, 'click', onInteraction, true);
    original.add.call(document, 'change', onInteraction, true);
    try {
      longTasks = new PerformanceObserver(list => { for (const task of list.getEntries()) record('long-task', { durationMs: Math.round(task.duration) }); });
      longTasks.observe({ entryTypes: ['longtask'] });
    } catch { longTasks = null; }
    record('start', { scripts: performance.getEntriesByType('resource').filter(entry => entry.initiatorType === 'script').map(entry => safeUrl(entry.name)), heapBytes: performance.memory?.usedJSHeapSize ?? null });
    return summary();
  }
  function stop() {
    if (!active) return summary();
    record('stop', { heapBytes: performance.memory?.usedJSHeapSize ?? null, timers: timerStats() });
    active = false;
    window.fetch = original.fetch;
    EventTarget.prototype.addEventListener = original.add;
    EventTarget.prototype.removeEventListener = original.remove;
    window.setInterval = original.setInterval;
    window.clearInterval = original.clearInterval;
    window.setTimeout = original.setTimeout;
    window.clearTimeout = original.clearTimeout;
    observer?.disconnect();
    sectionObserver?.disconnect();
    longTasks?.disconnect();
    original.remove.call(document, 'click', onInteraction, true);
    original.remove.call(document, 'change', onInteraction, true);
    return summary();
  }
  function summary() {
    const counts = Object.entries(Object.groupBy(records, row => row.kind)).map(([kind, rows]) => ({ kind, count: rows.length }));
    const requests = Object.entries(Object.groupBy(records.filter(row => row.kind === 'request'), row => `${row.method} ${row.url}`)).map(([request, rows]) => ({ request, count: rows.length, duplicateInFlight: rows.filter(row => row.duplicateInFlight).length, averageMs: Math.round(rows.reduce((sum, row) => sum + row.durationMs, 0) / rows.length) }));
    console.table(counts);
    console.table(requests);
    console.table([...sections].map(([section, visits]) => ({ section, visits })));
    return { active, durationMs: Math.round(performance.now() - startedAt), counts, requests, activeTimers: timerStats(), listenersAddedSinceStart: listeners.size, sections: Object.fromEntries(sections), heapBytes: performance.memory?.usedJSHeapSize ?? null };
  }
  function reset() { records = []; pending = new Map(); timers = new Map(); listeners = new Map(); sections = new Map(); startedAt = performance.now(); lastSection = sectionName(); lastSwitch = startedAt; }
  function exportReport(format = 'json') {
    const payload = { page: location.pathname, capturedAt: new Date().toISOString(), summary: summary(), records };
    const csv = ['atMs,section,kind,detail', ...records.map(row => [row.atMs, row.section, row.kind, JSON.stringify(row)].map(value => `"${String(value).replaceAll('"', '""')}"`).join(','))].join('\n');
    const blob = new Blob([format === 'csv' ? csv : JSON.stringify(payload, null, 2)], { type: format === 'csv' ? 'text/csv' : 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `glatask-diagnostic.${format === 'csv' ? 'csv' : 'json'}`;
    link.click();
    original.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return payload;
  }
  window.GlaTaskDebug = { start, stop, summary, reset, export: exportReport };
})();
