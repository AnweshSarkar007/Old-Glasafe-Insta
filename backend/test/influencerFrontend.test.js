const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { JSDOM } = require("jsdom");

const pagePath = path.join(__dirname, "../../frontend/influencer-followup.html");
const serverSource = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");

async function openPage({ saveFails = false, profileLoadFails = false, legacyProfileIds = {}, initialHash = "", initialCreators = [], creatorDetails = {}, creatorPages = null, followups = [], followupPages = null, splitProfiles = [], workDirectory = [], workDirectoryGate = null, workHistoryGates = {}, workDetails = {}, workPayables = {}, workContent = {}, workOfferHistory = {}, workOfferPendingApprovals = {}, payableLifecycle = null, rightsPurchaseLifecycle = null, creatorApprovalRequests = [], canSaveCreators = true, creatorViewAccess = null, creatorEditAccess = null, creatorDecisionAccess = null, creatorApproachAccess = null, creatorNegotiationAccess = null, creatorExecutionAccess = null, creatorPaymentAccess = null, founderDashboardAccess = false, userRole = "ADMIN", paymentSaveResults = [], executionSaveResults = [], executionConfirmResults = [], dispatchProducts = [{ component_name: "Sample Product", db_price: "50.00" }, { component_name: "Travel Kit", db_price: "75.00" }], creatorListInitiallyOpen = false, draftStore = null } = {}) {
  const html = fs.readFileSync(pagePath, "utf8");
  const dom = new JSDOM(html, { url: `http://localhost:5000/influencer-followup.html${initialHash}`, runScripts: "outside-only" });
  const { window } = dom;
  window.requestAnimationFrame = callback => window.setTimeout(() => callback(window.performance.now()), 0);
  const calls = [];
  const pendingCreatorApprovalRequests = creatorApprovalRequests.map(request => ({ ...request }));
  const stored = [...initialCreators];
  const drafts = draftStore || {};
  const executionDrafts = drafts.executionDrafts || (drafts.executionDrafts = new Map());
  const confirmedExecutions = new Map();
    let currentDispatchProducts = dispatchProducts;
  const approachDrafts = drafts.approachDrafts || (drafts.approachDrafts = new Map());
  const creatorWorkFollowups = new Map();
  let nextCreatorWorkFollowupId = 1;
  window.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url === "/api/auth/me") return { ok: true, json: async () => ({ success: true, user: { id: "self", employeeName: "Alex", userRole, instagramCreatorAccess: canSaveCreators, instagramCreatorViewAccess: creatorViewAccess === null ? canSaveCreators : creatorViewAccess, instagramCreatorEditAccess: creatorEditAccess === null ? canSaveCreators : creatorEditAccess, instagramCreatorDecisionAccess: creatorDecisionAccess === null ? canSaveCreators : creatorDecisionAccess, instagramCreatorApproachAccess: creatorApproachAccess === null ? canSaveCreators : creatorApproachAccess, instagramCreatorNegotiationAccess: creatorNegotiationAccess === null ? canSaveCreators : creatorNegotiationAccess, instagramCreatorExecutionAccess: creatorExecutionAccess === null ? canSaveCreators : creatorExecutionAccess, instagramCreatorPaymentAccess: creatorPaymentAccess === null ? canSaveCreators : creatorPaymentAccess, founderDashboardAccess } }) };
    if (url.startsWith("/api/creator-profiles?")) {
      const query = new URL(url, "http://localhost").searchParams;
      const offset = Number(query.get("offset") || 0);
      const limit = Number(query.get("limit") || 50);
      const search = (query.get("search") || "").toLowerCase();
      const visibleProfiles = splitProfiles.filter(profile => !profile.merged_into_creator_profile_id
        && (!search || `${profile.name || ""} ${profile.instagram_username || ""}`.toLowerCase().includes(search)));
      return { ok: true, text: async () => JSON.stringify({ success: true, data: visibleProfiles.slice(offset, offset + limit), total: visibleProfiles.length, hasMore: offset + limit < visibleProfiles.length }) };
    }
    const profileMergeMatch = url.match(/^\/api\/creator-profiles\/([^/]+)\/merge$/);
    if (profileMergeMatch && options?.method === "POST") {
      const sourceId = decodeURIComponent(profileMergeMatch[1]);
      const body = typeof options.body === "string" ? JSON.parse(options.body) : options.body;
      const source = splitProfiles.find(profile => String(profile.id) === sourceId);
      const target = splitProfiles.find(profile => String(profile.id) === String(body.target_creator_profile_id));
      if (source) {
        if (target) target.works = [...(target.works || []), ...(source.works || []).map(work => ({ ...work, creator_profile_id: target.id }))];
        splitProfiles.splice(splitProfiles.indexOf(source), 1);
      }
      return { ok: true, text: async () => JSON.stringify({ success: true, data: { source_creator_profile_id: sourceId, target_creator_profile_id: body.target_creator_profile_id } }) };
    }
    if (url === "/api/creator-works" && options?.method === "POST") {
      const body = JSON.parse(options.body || "{}");
      const work = { id: "brief-first-work", ...body, work_status: "not_started", creator_profile_id: null, creator_account_id: null, creator_team: null, created_at: "2026-12-17T10:00:00.000Z" };
      workDirectory.unshift(work);
      return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: work }) };
    }
    const creatorAssignmentMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/creator$/);
    if (creatorAssignmentMatch && options?.method === "PATCH") {
      const workId = decodeURIComponent(creatorAssignmentMatch[1]);
      const assignment = JSON.parse(options.body || "{}");
      const work = workDirectory.find(item => String(item.id) === workId);
      if (work) Object.assign(work, assignment, { creator: splitProfiles.find(profile => String(profile.id) === assignment.creator_profile_id) || null });
      return { ok: true, text: async () => JSON.stringify({ success: true, data: work || null }) };
    }
    if (url === "/api/creator-profiles" && options?.method === "POST") {
      if (saveFails) return { ok: false, status: 503, text: async () => JSON.stringify({ success: false, error: "Creator storage is not ready" }) };
      const profile = { id: "00000000-0000-4000-8000-000000000002", ...JSON.parse(options.body) };
      splitProfiles.unshift(profile);
      return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: profile }) };
    }
    if (/^\/api\/creator-profiles\/[^/]+\/accounts$/.test(url) && options?.method === "POST") {
      const profileId = url.split("/")[3];
      const profile = splitProfiles.find(item => String(item.id) === String(profileId));
      const account = { id: `account-${JSON.parse(options.body).instagram_username}`, creator_profile_id: profileId, instagram_username: JSON.parse(options.body).instagram_username, is_primary: false };
      if (profile) profile.instagram_accounts = [...(profile.instagram_accounts || []), account];
      return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: account }) };
    }
    const legacyProfileMatch = url.match(/^\/api\/creator-profiles\/by-legacy-influencer\/([^/?]+)$/);
    if (legacyProfileMatch && !options?.method) {
      const profileId = legacyProfileIds[decodeURIComponent(legacyProfileMatch[1])];
      return profileId
        ? { ok: true, text: async () => JSON.stringify({ success: true, data: { id: profileId } }) }
        : { ok: false, status: 404, text: async () => JSON.stringify({ success: false, error: "Creator work mapping not found" }) };
    }
    if (/^\/api\/creator-profiles\/[^/]+$/.test(url) && !options?.method) {
      if (profileLoadFails) return { ok: false, status: 404, text: async () => JSON.stringify({ success: false, error: "Creator profile not found" }) };
      const id = url.split("/").at(-1);
      const profile = splitProfiles.find(item => String(item.id) === String(id));
      return profile
        ? { ok: true, text: async () => JSON.stringify({ success: true, data: profile }) }
        : { ok: false, status: 404, text: async () => JSON.stringify({ success: false, error: "Creator profile not found" }) };
    }
    if (/^\/api\/creator-profiles\/[^/]+$/.test(url) && options?.method === "PATCH") {
      const id = url.split("/").at(-1);
      const body = JSON.parse(options.body);
      const profile = splitProfiles.find(item => String(item.id) === String(id));
      if (profile) Object.assign(profile, body);
      return { ok: true, text: async () => JSON.stringify({ success: true, data: profile || { id, ...body } }) };
    }
    if (url.startsWith("/api/creator-works?")) {
      if (workDirectoryGate) await workDirectoryGate;
      const query = new URL(url, "http://localhost").searchParams;
      const offset = Number(query.get("offset") || 0);
      const limit = Number(query.get("limit") || 50);
      const page = workDirectory.slice(offset, offset + limit).map(work => ({
        ...work,
        ...(query.get("includeDetails") === "1" ? { work_data: work.work_data || {} } : {}),
        creator: work.creator || splitProfiles.find(profile => profile.id === work.creator_profile_id) || null
      }));
      return { ok: true, text: async () => JSON.stringify({ success: true, data: page, total: workDirectory.length, hasMore: offset + page.length < workDirectory.length }) };
    }
    if (/^\/api\/creator-profiles\/[^/]+\/works$/.test(url)) {
      const id = url.split("/")[3];
      const profile = splitProfiles.find(item => String(item.id) === String(id));
      return { ok: true, text: async () => JSON.stringify({ success: true, data: profile?.works || [] }) };
    }
    if (/^\/api\/creator-profiles\/[^/]+\/followups(?:\?|$)/.test(url)) {
      const offset = Number(new URL(url, "http://localhost").searchParams.get("offset") || 0);
      const page = followupPages?.[offset];
      if (page) return { ok: true, text: async () => JSON.stringify({ success: true, ...page }) };
      return { ok: true, text: async () => JSON.stringify({ success: true, data: followups, total: followups.length, hasMore: false }) };
    }
    const executionConfirmMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/execution\/confirm$/);
    if (executionConfirmMatch && options?.method === "POST") {
      const workId = executionConfirmMatch[1];
      const confirmationIndex = executionConfirmResults.findIndex(result => !result.workId || result.workId === workId);
      const confirmationResult = confirmationIndex >= 0 ? executionConfirmResults.splice(confirmationIndex, 1)[0] : null;
      if (confirmationResult) {
        if (confirmationResult.catalog) currentDispatchProducts = confirmationResult.catalog;
        return { ok: false, status: confirmationResult.status || 409, text: async () => JSON.stringify({ success: false, error: confirmationResult.error || "Catalog prices changed", code: confirmationResult.code || "EXECUTION_CATALOG_PRICE_CHANGED" }) };
      }
      const body = JSON.parse(options.body || "{}");
      const draft = executionDrafts.get(workId) || { revision: 0, no_product: false, products: [] };
      const confirmed = {
        ...draft,
        state: "confirmed",
        dispatch_snapshot: {
          no_product: draft.no_product === true,
          execution_date: draft.execution_date || null,
          products: draft.no_product ? [] : draft.products || [],
          dispatch_address: draft.no_product ? null : draft.dispatch_address || null,
          dispatch_date: draft.no_product ? null : draft.dispatch_date || null,
          courier_name: draft.no_product ? null : draft.courier_name || null,
          awb: draft.no_product ? null : draft.awb || null
        }
      };
      confirmedExecutions.set(workId, confirmed);
      const work = workDetails[workId] || workDirectory.find(item => item.id === workId);
      if (work) work.work_status = "execution_complete";
      return { ok: true, text: async () => JSON.stringify({ success: true, data: { creator_work_id: workId, revision: body.expected_revision, state: "confirmed" } }) };
    }
    if (/^\/api\/creator-works\/[^/?]+\/updates\/read$/.test(url) && options?.method === "POST") {
      return { ok: true, text: async () => JSON.stringify({ success: true, data: { updated: JSON.parse(options.body || "{}").notification_ids?.length || 0 } }) };
    }
    if (/^\/api\/creator-works\/[^/]+\/history$/.test(url)) {
      const id = url.split("/")[3];
      if (workHistoryGates[id]) await workHistoryGates[id];
      const selected = workDetails[id] || workDirectory.find(item => item.id === id);
      const profile = selected?.creator || splitProfiles.find(item => String(item.id) === String(selected?.creator_profile_id)) || null;
      const works = [...(profile?.works || []), ...workDirectory.filter(item => String(item.creator_profile_id) === String(selected?.creator_profile_id))]
        .reduce((unique, item) => { if (!unique.some(existing => String(existing.id) === String(item.id))) unique.push(item); return unique; }, []);
      return { ok: true, text: async () => JSON.stringify({ success: true, data: { selected_work_id: id, creator: profile, works } }) };
    }
    if (/^\/api\/creator-works\/[^/]+\/audit$/.test(url) && !options?.method) {
      const id = url.split("/")[3];
      const audit = workDetails[id] || workDirectory.find(item => item.id === id) || {};
      return { ok: true, text: async () => JSON.stringify({ success: true, data: audit }) };
    }
    if (url.includes("/payment-summary") && !options?.method) {
      const id = url.split("/")[3];
      const payable = payableLifecycle
        ? { data: payableLifecycle.payables, balance: payableLifecycle.balance, work: payableLifecycle.work }
        : { ...(workPayables[id] || {}), data: workPayables[id]?.data || [], balance: workPayables[id]?.balance || {} };
      return { ok: true, text: async () => JSON.stringify({ success: true, ...payable,
        work: payable.work || payable, rights_purchases: rightsPurchaseLifecycle?.purchases || [] }) };
    }
    const approachMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/approach(?:-draft)?$/);
    if (approachMatch) {
      const workId = approachMatch[1];
      if (!options?.method) return { ok: true, text: async () => JSON.stringify({ success: true, data: approachDrafts.get(workId) || { status: "draft", revision: 0, approach_payload: { approached_via: [], quote: { videos: [{ video_cost: "" }], ad_rights: [] } }, communication_files: [] } }) };
      if (options.method === "PUT" && url.endsWith("/approach-draft")) {
        const body = options.body;
        const previous = approachDrafts.get(workId) || { status: "draft" };
        const payload = { concept_idea: body.get("concept_idea"), concept_link: body.get("concept_link"), script_link: body.get("script_link"), remarks: body.get("remarks"), approach_date: body.get("approach_date"), approached_via: body.getAll("approached_via"), quote: JSON.parse(body.get("quote") || "{}") };
        const saved = { ...previous, revision: (previous.revision || 0) + 1, saved_at: "2026-12-17T10:00:00.000Z", approach_payload: payload, communication_files: previous.communication_files || [] };
        approachDrafts.set(workId, saved);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
    }
    const creatorWorkMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/(offers|execution|execution-draft|content|payables|rights-purchases|followups)$/);
    const executionContractsMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/execution-contracts$/);
    if (executionContractsMatch && options?.method === "POST") {
      const files = options.body?.getAll?.("contracts") || [];
      return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: files.map((file, index) => ({ id: `execution-contract-${index + 1}`, file_name: file.name, file_size_bytes: file.size })) }) };
    }
    if (creatorWorkMatch) {
      const [, workId, resource] = creatorWorkMatch;
      if (resource === "offers" && !options?.method) return { ok: true, text: async () => JSON.stringify({ success: true, data: workOfferHistory[workId] || [], pending_work_approval: workOfferPendingApprovals[workId] || null }) };
      if (resource === "followups") {
        const items = creatorWorkFollowups.get(workId) || [];
        if (!options?.method) return { ok: true, text: async () => JSON.stringify({ success: true, data: items }) };
        const body = JSON.parse(options.body || "{}");
        if (options.method === "POST") {
          const item = { id: `work-followup-${nextCreatorWorkFollowupId++}`, creator_work_id: workId, ...body, state: "open", original_due_date: body.item_kind === "scheduled" ? body.next_due_date : null, created_by: "self", created_by_name: "Alex", events: [{ event_kind: "created", actor_id: "self", actor_name: "Alex", occurred_at: "2026-12-17T10:00:00.000Z" }] };
          items.unshift(item);
          creatorWorkFollowups.set(workId, items);
          return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: item }) };
        }
      }
      if (resource === "execution" && !options?.method) return { ok: true, text: async () => JSON.stringify({ success: true, data: confirmedExecutions.get(workId) || workDetails[workId]?.execution || executionDrafts.get(workId) || { state: "draft", revision: 0, no_product: false, products: [] } }) };
      if (resource === "execution-draft" && options?.method === "PUT") {
        const body = JSON.parse(options.body);
        const saved = { state: "draft", ...body, revision: (executionDrafts.get(workId)?.revision || 0) + 1 };
        executionDrafts.set(workId, saved);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
      if (resource === "content" && !options?.method) return { ok: true, text: async () => JSON.stringify({ success: true, data: workContent[workId] || { work: workDetails[workId] || workDirectory.find(item => item.id === workId) || null, status: {}, units: [] } }) };
      if (resource === "rights-purchases" && rightsPurchaseLifecycle) {
        const work = rightsPurchaseLifecycle.work;
        if (!options?.method) return { ok: true, text: async () => JSON.stringify({ success: true, data: rightsPurchaseLifecycle.purchases.map(item => ({ ...item, invoice_files: [...(item.invoice_files || [])] })), work }) };
        if (options.method === "POST") {
          const body = JSON.parse(options.body);
          const purchase = { id: `rights-purchase-${rightsPurchaseLifecycle.purchases.length + 1}`, creator_work_id: workId, monthly_rate: body.monthly_rate, whole_months: Number(body.whole_months), total_amount: (Number(body.monthly_rate) * Number(body.whole_months)).toFixed(2), execution_link: body.execution_link, status: "draft", invoice_files: [] };
          rightsPurchaseLifecycle.purchases.push(purchase);
          return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: purchase }) };
        }
      }
      if (resource === "payables" && !options?.method) {
        if (payableLifecycle) {
          const work = { ...payableLifecycle.work };
          return { ok: true, text: async () => JSON.stringify({ success: true, data: payableLifecycle.payables.map(item => ({ ...item, invoice_files: [...(item.invoice_files || [])] })), balance: { ...payableLifecycle.balance }, work }) };
        }
        const payableResult = workPayables[workId] || {};
        return { ok: true, text: async () => JSON.stringify({ success: true,
          data: payableResult.data || [], balance: payableResult.balance || {}, work: payableResult.work || payableResult }) };
      }
      if (resource === "payables" && options?.method === "POST" && payableLifecycle) {
        const body = JSON.parse(options.body);
        const id = `installment-${payableLifecycle.payables.length + 1}`;
        const amount = Number(body.amount ?? Number(body.creator_amount || 0) + Number(body.ad_rights_amount || 0)).toFixed(2);
        const payable = { id, amount, creator_amount: body.creator_amount || amount, ad_rights_amount: body.ad_rights_amount || "0", handler_date: body.handler_date, status: "approved", invoice_files: [] };
        payableLifecycle.payables.push(payable);
        return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: payable }) };
      }
      return { ok: true, text: async () => JSON.stringify({ success: true, data: [] }) };
    }
    const payableInvoiceMatch = url.match(/^\/api\/creator-payables\/([^/?]+)\/invoices(?:\/([^/?]+))?$/);
    if (payableInvoiceMatch && payableLifecycle) {
      const payable = payableLifecycle.payables.find(item => item.id === decodeURIComponent(payableInvoiceMatch[1]));
      if (options?.method === "POST" && payable) {
        const files = options.body?.getAll?.("invoices") || [];
        const added = files.map(file => ({ id: `payable-invoice-${payable.invoice_files.length + 1}`, file_name: file.name || "invoice.pdf", file_size_bytes: file.size, deleted_at: null }));
        payable.invoice_files.push(...added);
        return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: added }) };
      }
      if (options?.method === "DELETE" && payable) {
        const invoice = payable.invoice_files.find(item => item.id === decodeURIComponent(payableInvoiceMatch[2]));
        if (invoice) invoice.deleted_at = "2026-12-17T10:00:00.000Z";
        return { ok: Boolean(invoice), status: invoice ? 200 : 404, text: async () => JSON.stringify({ success: Boolean(invoice), data: invoice || null }) };
      }
    }
    const payablePaidMatch = url.match(/^\/api\/creator-payables\/([^/]+)\/paid$/);
    if (payablePaidMatch && options?.method === "POST" && payableLifecycle) {
      const payable = payableLifecycle.payables.find(item => item.id === payablePaidMatch[1]);
      payable.status = "paid";
      const paidCents = payableLifecycle.payables.filter(item => item.status === "paid").reduce((sum, item) => sum + Math.round(Number(item.creator_amount || 0) * 100) + Math.round(Number(item.ad_rights_amount || 0) * 100), 0);
      const acceptedCents = Math.round(Number(payableLifecycle.balance.accepted_total) * 100);
      const outstandingCents = Math.max(0, acceptedCents - paidCents);
      payableLifecycle.balance.paid_total = (paidCents / 100).toFixed(2);
      payableLifecycle.balance.outstanding_balance = (outstandingCents / 100).toFixed(2);
      payableLifecycle.balance.settlement_status = outstandingCents === 0 ? "fully_paid" : "partially_paid";
      payableLifecycle.work.creator_settlement_status = payableLifecycle.balance.settlement_status;
      return { ok: true, text: async () => JSON.stringify({ success: true, data: { payable_id: payable.id, settlement_status: payableLifecycle.balance.settlement_status } }) };
    }
    const contentEventMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/content-units\/([^/?]+)\/events$/);
    if (contentEventMatch && options?.method === "POST") {
      const [, workId, unitId] = contentEventMatch;
      const body = JSON.parse(options.body);
      const content = workContent[workId];
      const unit = content?.units?.find(item => String(item.content_unit_id) === String(unitId));
      if (unit) {
        const savedEvent = { id: `content-event-${unit.events.length + 1}`, content_unit_id: unitId, event_kind: body.event_kind, event_date: body.event_date, note: body.note, created_by: "self", actor_name: "Alex" };
        unit.events.push(savedEvent);
        if (body.event_kind === "DELIVERED") { unit.delivered_on = body.event_date; unit.delivery_history_unknown = false; }
        content.status.delivered_units = content.units.filter(item => Boolean(item.delivered_on) && !item.revision_outstanding).length;
        content.status.content_status = content.status.delivered_units >= content.status.required_units ? "content_complete" : "content_pending";
        for (const work of [workDetails[workId], ...workDirectory.filter(item => item.id === workId)]) if (work) work.work_status = content.status.content_status;
        return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: savedEvent }) };
      }
      return { ok: false, status: 404, text: async () => JSON.stringify({ success: false, error: "Content unit not found" }) };
    }
    const holdMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/hold$/);
    if (holdMatch && options?.method === "POST") {
      const workId = decodeURIComponent(holdMatch[1]);
      const action = JSON.parse(options.body || "{}").action;
      const work = workDetails[workId] || workDirectory.find(item => item.id === workId);
      if (work) {
        work.is_on_hold = action === "hold";
        work.hold_set_at = action === "hold" ? "2026-12-18T05:00:00.000Z" : work.hold_set_at;
        work.hold_set_by = action === "hold" ? "self" : work.hold_set_by;
        work.hold_released_at = action === "release" ? "2026-12-18T05:10:00.000Z" : null;
        work.hold_released_by = action === "release" ? "self" : null;
      }
      return { ok: true, text: async () => JSON.stringify({ success: true, data: work || null }) };
    }
    const creatorWorkFollowupItemMatch = url.match(/^\/api\/creator-works\/([^/?]+)\/followups\/([^/?]+)$/);
    if (creatorWorkFollowupItemMatch && ["PATCH", "DELETE"].includes(options?.method)) {
      const [, workId, followupId] = creatorWorkFollowupItemMatch;
      const items = creatorWorkFollowups.get(workId) || [];
      const item = items.find(candidate => candidate.id === followupId);
      const body = JSON.parse(options.body || "{}");
      const action = options.method === "DELETE" ? "remove" : body.action;
      if (item) {
        if (action === "edit") Object.assign(item, { remark: body.remark, contact: body.contact, channel: body.channel });
        if (action === "reschedule") item.next_due_date = body.next_due_date;
        if (action === "complete") { item.state = "completed"; item.completed_by = "self"; item.completed_by_name = "Alex"; }
        if (action === "reopen") { item.state = "open"; item.completed_by = null; item.completed_by_name = null; }
        if (action === "remove") { item.state = "removed"; item.removed_by = "self"; }
        item.events.push({ event_kind: action, actor_id: "self", actor_name: "Alex", occurred_at: `2026-12-17T10:0${item.events.length}:00.000Z` });
      }
      return { ok: true, text: async () => JSON.stringify({ success: true, data: item || null }) };
    }
    const rightsSubmitMatch = url.match(/^\/api\/creator-rights-purchases\/([^/]+)\/submit$/);
    if (rightsSubmitMatch && options?.method === "POST" && rightsPurchaseLifecycle) {
      const purchase = rightsPurchaseLifecycle.purchases.find(item => item.id === rightsSubmitMatch[1]);
      purchase.status = "pending";
      purchase.approval_request = { id: `rights-approval-${purchase.id}`, status: "pending" };
      pendingCreatorApprovalRequests.push({ id: purchase.approval_request.id, request_kind: "AD_RIGHTS", target_kind: "RIGHTS_PURCHASE", target_id: purchase.id, status: "pending" });
      return { ok: true, text: async () => JSON.stringify({ success: true, data: purchase }) };
    }
    const rightsInvoiceUploadMatch = url.match(/^\/api\/creator-rights-purchases\/([^/]+)\/invoices$/);
    if (rightsInvoiceUploadMatch && options?.method === "POST" && rightsPurchaseLifecycle) {
      const purchase = rightsPurchaseLifecycle.purchases.find(item => item.id === rightsInvoiceUploadMatch[1]);
      if (purchase.invoice_files.some(invoice => !invoice.deleted_at)) {
        const response = { success: false, error: "The AD Rights invoice set already exists" };
        return { ok: false, status: 400, json: async () => response, text: async () => JSON.stringify(response) };
      }
      const files = options.body?.getAll?.("invoices") || [];
      for (const file of files) purchase.invoice_files.push({ id: `rights-invoice-${purchase.invoice_files.length + 1}`, file_name: file.name || "invoice.pdf" });
      const response = { success: true, data: purchase.invoice_files };
      return { ok: true, status: 201, json: async () => response, text: async () => JSON.stringify(response) };
    }
    const rightsInvoiceDeleteMatch = url.match(/^\/api\/creator-rights-purchases\/([^/]+)\/invoices\/([^/]+)$/);
    if (rightsInvoiceDeleteMatch && options?.method === "DELETE" && rightsPurchaseLifecycle) {
      const purchase = rightsPurchaseLifecycle.purchases.find(item => item.id === rightsInvoiceDeleteMatch[1]);
      const invoice = purchase?.invoice_files.find(item => item.id === rightsInvoiceDeleteMatch[2]);
      if (!invoice || purchase.status === "approved") return { ok: false, status: 400, text: async () => JSON.stringify({ success: false, error: "Invoice cannot be deleted" }) };
      invoice.deleted_at = "2026-12-17T10:00:00.000Z";
      return { ok: true, text: async () => JSON.stringify({ success: true, data: { storage_deleted: true } }) };
    }
    if (url.startsWith("/api/creator-approval-requests")) {
      if (url === "/api/creator-approval-requests/pending-count") {
        const count = pendingCreatorApprovalRequests.filter(request => request.status === "pending" && ["PRICE", "AD_RIGHTS", "PAYMENT"].includes(request.request_kind)).length;
        return { ok: true, text: async () => JSON.stringify({ success: true, count }) };
      }
      const decisionMatch = url.match(/^\/api\/creator-approval-requests\/([^/?]+)\/decision$/);
      if (decisionMatch && options?.method === "PATCH") {
        const request = pendingCreatorApprovalRequests.find(item => String(item.id) === decodeURIComponent(decisionMatch[1]));
        if (request) request.status = JSON.parse(options.body || "{}").action;
        if (request && rightsPurchaseLifecycle && request.request_kind === "AD_RIGHTS" && request.target_kind === "RIGHTS_PURCHASE") {
          const purchase = rightsPurchaseLifecycle.purchases.find(item => String(item.id) === String(request.target_id));
          if (purchase) purchase.status = request.status;
        }
        return { ok: true, text: async () => JSON.stringify({ success: true, data: request || {} }) };
      }
      if (!options?.method) {
        const pending = pendingCreatorApprovalRequests.filter(request => request.status === "pending");
        return { ok: true, text: async () => JSON.stringify({ success: true, data: pending, total: pending.length, hasMore: false }) };
      }
      return { ok: true, text: async () => JSON.stringify(options?.method
        ? { success: true, data: {} }
        : { success: true, data: [], total: 0, hasMore: false }) };
    }
    if (/^\/api\/creator-works\/[^/?]+$/.test(url) && !options?.method) {
      const id = url.split("/").at(-1);
      const work = workDetails[id] || workDirectory.find(item => item.id === id);
      return { ok: true, text: async () => JSON.stringify({ success: true, data: work || null }) };
    }
    if (url === "/api/creator-team-members") return { ok: true, text: async () => JSON.stringify({ success: true, data: [
      { id: "teammate", employee_name: "Sam", designation: "Social" },
      { id: "anjali", employee_name: "Anjali Dash", designation: "Influencer Marketing" },
      { id: "utsav", employee_name: "Utsav", designation: "Influencer Marketing" }
    ] }) };
    if (url === "/api/influencers/founder-price/availability") return { ok: true, text: async () => JSON.stringify({ success: true, ready: false }) };
    if (url === "/api/influencers/products") return { ok: true, text: async () => JSON.stringify({ success: true, data: currentDispatchProducts }) };
    if (url.includes("/team-response") && options?.method === "PATCH") return { ok: true, text: async () => JSON.stringify({ success: true, data: {} }) };
    if (url.startsWith("/api/influencers")) {
      if (url.includes("/ad-rights-invoices/") || url.includes("/payment-documents/") || url.endsWith("/execution-contract")) return { ok: true, text: async () => JSON.stringify({ success: true, data: { url: "https://storage.example.com/signed-payment-document" } }) };
      if (creatorPages && !options?.method && new URL(`http://localhost${url}`).pathname === "/api/influencers") {
        const offset = Number(new URL(`http://localhost${url}`).searchParams.get("offset") || 0);
        const page = creatorPages[offset];
        if (page) return { ok: true, text: async () => JSON.stringify({ success: true, ...page }) };
      }
      if (url.startsWith("/api/influencers/lookup")) {
        const username = new URL(`http://localhost${url}`).searchParams.get("instagram_username");
        const creator = stored.find(item => String(item.instagram_username || "").toLowerCase() === String(username || "").toLowerCase()) || null;
        return { ok: true, text: async () => JSON.stringify({ success: true, data: creator }) };
      }
      if (url.startsWith("/api/influencers/history")) {
        const username = new URL(`http://localhost${url}`).searchParams.get("instagram_username");
        const records = stored.filter(item => String(item.instagram_username || "").toLowerCase() === String(username || "").toLowerCase()).map(item => item.source_kind === "normalized" ? ({
          ...item,
          paid: Number(item.paid_creator_spend || 0) > 0,
          paid_total_amount: item.paid_creator_spend ?? "0.00"
        }) : ({
          ...item,
          paid: Boolean(item.payment_invoice_path),
          paid_video_count: item.payment_invoice_path ? (Array.isArray(item.first_quote?.videos) ? item.first_quote.videos.length : 0) : 0,
          paid_video_amount: item.payment_invoice_path ? String(item.accepted_quotation_price ?? item.quotation ?? "0") : "0.00",
          paid_ad_rights_amount: "0.00",
          paid_total_amount: item.payment_invoice_path ? String(item.total_amount_spent ?? item.accepted_quotation_price ?? item.quotation ?? "0") : "0.00"
        }));
        const paid = records.filter(item => item.paid);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: {
          instagram_username: username, total_records: records.length, paid_records: paid.length,
          total_paid_video_count: paid.reduce((sum, item) => sum + item.paid_video_count, 0),
          total_paid_video_amount: paid.reduce((sum, item) => sum + Number(item.paid_video_amount), 0).toFixed(2),
          total_invoiced_creator_amount: records.reduce((sum, item) => sum + Number(item.invoiced_creator_spend || 0), 0).toFixed(2),
          total_paid_creator_amount: records.reduce((sum, item) => sum + Number(item.paid_creator_spend || item.paid_total_amount || 0), 0).toFixed(2),
          total_paid_ad_rights_amount: records.reduce((sum, item) => sum + Number(item.paid_ad_rights_amount || 0), 0).toFixed(2),
          total_invoiced_ad_rights_amount: records.reduce((sum, item) => sum + Number(item.invoiced_ad_rights_amount || 0), 0).toFixed(2),
          total_product_cost: records.reduce((sum, item) => sum + Number(item.execution_product_cost || 0), 0).toFixed(2),
          total_delivery_cost: records.reduce((sum, item) => sum + Number(item.execution_delivery_cost || 0), 0).toFixed(2),
          total_paid_ad_rights_amount: "0.00",
          total_paid_amount: paid.reduce((sum, item) => sum + Number(item.paid_total_amount), 0).toFixed(2), records
        } }) };
      }
      if (/^\/api\/influencers\/[^/]+$/.test(url) && !options?.method) {
        const id = url.split("/").at(-1);
        const creator = creatorDetails[id] || stored.find(item => url.endsWith(`/${item.id}`)) || stored[0] || null;
        return { ok: true, text: async () => JSON.stringify({ success: true, data: creator ? { payment_ad_rights_invoices: [], ...creator } : null }) };
      }
      if (options?.method === "POST") {
        if (saveFails) return { ok: false, status: 503, text: async () => JSON.stringify({ success: false, error: "Creator storage is not ready" }) };
        const body = JSON.parse(options.body);
        if (url === "/api/influencers") {
          const profile = { id: "00000000-0000-4000-8000-000000000002", ...body.profile };
          stored.unshift(profile);
          return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: { profile, followup: body.followup } }) };
        }
        return { ok: true, status: 201, text: async () => JSON.stringify({ success: true, data: { id: "followup-id", ...body } }) };
      }
      if (options?.method === "PATCH" && url.endsWith("/approach")) {
        const body = options.body && typeof options.body.get === "function"
          ? {
              concept_idea: options.body.get("concept_idea"),
              concept_link: options.body.get("concept_link"),
              script_link: options.body.get("script_link"),
              remarks: options.body.get("remarks"),
              approach_date: options.body.get("approach_date"),
              approached_via: options.body.get("approached_via"),
              quote: JSON.parse(String(options.body.get("quote") || "{}")),
              communication_files: [...options.body.getAll("communication_files")].map((file, index) => ({
                id: `communication-${index + 1}`,
                path: `creator-approach-communication/communication-${index + 1}-${file.name}`,
                file_name: file.name,
                content_type: file.type || "application/octet-stream",
                size: file.size
              }))
            }
          : JSON.parse(options.body);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: {
          approach_concept_idea: body.concept_idea,
          approach_concept_link: body.concept_link,
          approach_script_link: body.script_link,
          approach_remarks: body.remarks,
          approach_date: body.approach_date,
          approached_via: body.approached_via === "whatsapp" ? "Whatsapp" : body.approached_via,
          approach_saved_at: "2026-10-28T12:00:00.000Z",
          approach_completed: true,
          first_quote: body.quote,
          quotation: body.quote.quotation,
          approach_communication_files: body.communication_files
        } }) };
      }
      if (options?.method === "PATCH" && url.endsWith("/negotiation")) {
        const body = JSON.parse(options.body);
        const saved = {
          negotiated_rate: body.negotiated_rate,
          negotiation_decision: body.negotiation_decision,
          negotiation_next_action: body.negotiation_next_action,
          negotiation_rounds: body.negotiation_rounds,
          accepted_quotation_number: body.accepted_quotation_number,
          accepted_quotation_price: body.accepted_quotation_price,
          negotiation_completed: body.negotiation_completed,
          negotiation_saved_at: "2026-10-28T13:00:00.000Z",
          payment_available: body.payment_available
        };
        stored.forEach(creator => Object.assign(creator, saved));
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
      if (options?.method === "PATCH" && url.endsWith("/negotiation/founder-confirmation")) {
        const creator = stored.find(item => url.includes(item.id));
        const saved = {
          negotiation_decision: "founder_confirmed",
          negotiation_next_action: "execution",
          negotiation_completed: true,
          negotiation_saved_at: "2026-10-28T14:00:00.000Z",
          payment_available: false
        };
        if (creator) Object.assign(creator, saved);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
      if (options?.method === "PATCH" && url.endsWith("/quotation-status")) {
        const creator = stored.find(item => url.includes(item.id));
        const body = JSON.parse(options.body);
        const saved = { quotation_status: body.quotation_status, quotation_status_updated_at: "2026-10-30T12:00:00.000Z" };
        if (creator) Object.assign(creator, saved);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
      if (options?.method === "PATCH" && url.endsWith("/execution")) {
        const saved = {
          execution_saved_at: "2026-10-29T15:00:00.000Z",
          execution_contract_path: "creator-execution-contracts/11111111-1111-4111-8111-111111111111-signed-contract.pdf",
          execution_contract_file_name: "signed-contract.pdf",
          execution_products: [{ component_name: "Sample Product", quantity: 3 }],
          ...executionSaveResults.shift()
        };
        const creator = stored.find(item => url.includes(item.id));
        if (creator) Object.assign(creator, saved);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
      if (options?.method === "PATCH" && url.endsWith("/payment")) {
        const creator = stored.find(item => url.includes(item.id));
        const entries = JSON.parse(options.body.get("ad_rights_entries") || "[]");
        const metadata = entries.map(entry => {
          const previous = creator?.payment_ad_rights_invoices?.find(item => item.entry_id === entry.entry_id);
          const file = options.body.get(`ad_rights_invoice_${entry.entry_id}`);
          return { entry_id: entry.entry_id, rate: entry.rate, months: entry.months,
            invoice_path: file ? `ad-rights/${entry.entry_id}/${file.name}` : previous?.invoice_path ?? null,
            file_name: file?.name || previous?.file_name || null,
            content_type: file?.type || previous?.content_type || null };
        });
        const saved = {
          id: creator.id,
          execution_contract_path: "creator-execution-contracts/11111111-1111-4111-8111-111111111111-signed-contract.pdf",
          payment_contract_date: "2026-10-29",
          payment_terms: options.body.get("payment_terms"),
          payment_unpaid_date: "2026-11-01",
          payment_invoice_path: "creator-payment-invoices/invoice.pdf",
          payment_ad_rights: entries.length ? entries.map(entry => `${entry.rate}*${entry.months}=${Number(entry.rate) * Number(entry.months)}`).join(";") : null,
          payment_ad_rights_invoices: metadata,
          ...paymentSaveResults.shift()
        };
        if (creator) Object.assign(creator, saved);
        return { ok: true, text: async () => JSON.stringify({ success: true, data: saved }) };
      }
      if (url.includes("/followups")) {
        const offset = Number(new URL(`http://localhost${url}`).searchParams.get("offset") || 0);
        const page = followupPages?.[offset];
        if (page) return { ok: true, text: async () => JSON.stringify({ success: true, ...page }) };
        return { ok: true, text: async () => JSON.stringify({ success: true, data: followups, total: followups.length, hasMore: false }) };
      }
      return { ok: true, text: async () => JSON.stringify({ success: true, data: stored, total: stored.length, hasMore: false }) };
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  for (const dialog of [...window.document.querySelectorAll("dialog")].filter(Boolean)) {
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = returnValue => {
      dialog.returnValue = returnValue || "";
      dialog.open = false;
      dialog.dispatchEvent(new window.Event("close"));
    };
  }
  const historyBody = window.document.getElementById("creatorHistoryDialogBody");
  const eagerTestSections = new window.MutationObserver(() => {
    for (const section of historyBody.querySelectorAll("details[data-lazy-work-section]")) {
      if (section.open) continue;
      section.open = true;
      section.dispatchEvent(new window.Event("toggle"));
    }
  });
  eagerTestSections.observe(historyBody, { childList: true, subtree: true });
  const scripts = [...window.document.querySelectorAll("script:not([src])")];
  window.eval(fs.readFileSync(path.join(__dirname, "../../frontend/js/premium-ux.js"), "utf8"));
  for (const script of scripts) window.eval(script.textContent);
  window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
  await new Promise(resolve => setImmediate(resolve));
  const directoryTab = window.document.getElementById("creatorDirectoryTab");
  if (creatorListInitiallyOpen && directoryTab.getAttribute("aria-expanded") !== "true") {
    directoryTab.click();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
  } else if (!creatorListInitiallyOpen && directoryTab.getAttribute("aria-expanded") === "true") {
    directoryTab.click();
    await new Promise(resolve => setImmediate(resolve));
  }
  return { window, calls, close: () => { eagerTestSections.disconnect(); window.close(); } };
}

async function assertModernWorkListReplacesLegacyWorkflowUI() {
  const creator = { id: "profile-retired-ui", name: "Modern Workflow Creator", instagram_username: "modern_workflow" };
  const work = {
    id: "work-retired-ui", creator_profile_id: creator.id, creator, title: "Modern workflow work",
    work_status: "negotiation_complete", founder_decision: "approved", team_response_status: "pending"
  };
  const { window, close } = await openPage({ splitProfiles: [creator], workDirectory: [work] });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 50 && ![...doc.querySelectorAll("#creatorWorkListBody .creator-work-assignee-select option")].some(option => option.textContent === "Sam"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 3; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.getElementById("createWorkPanel").hidden, false, "the active Work List replaces the old stage workflow panels");
    const row = [...doc.querySelectorAll("#creatorWorkListBody tr")].find(item => item.textContent.includes(work.title));
    assert.ok(row, doc.getElementById("creatorWorkListStatus").textContent);
    const assignees = [...row.querySelectorAll(".creator-work-assignee-select option")].map(option => option.textContent);
    assert.ok(assignees.includes("Anjali Dash"), "Influencer Marketing employees can be assigned to work");
    assert.ok(assignees.includes("Utsav"), "active Utsav account can be assigned to work");
    assert.deepEqual([...row.querySelectorAll("button")].map(button => button.textContent), ["View details", "Creator accepted", "Enter counter-offer"]);
    for (const id of ["negotiationDialog", "paymentDialog", "creatorPaymentDialog", "creatorAdRightsDialog"]) {
      assert.equal(doc.getElementById(id)?.open, false, `${id} is not part of the active Work List workflow`);
    }
    assert.equal(doc.getElementById("teamNegotiations").hidden, true, "legacy team negotiation dashboard is not a Work List surface");
    assert.equal(doc.getElementById("creatorPartnershipView").hidden, true, "legacy Founder dashboard is not a Work List surface");
    assert.equal(doc.getElementById("followupDialog"), null, "legacy profile-level follow-up form is removed");
    assert.equal(row.querySelectorAll('input[type="file"]').length, 0, "legacy invoice-upload controls are absent from the active list");
  } finally { close(); }
}

test("Creator List opens by default on the direct creator workspace URL and remains toggleable", async () => {
  const { window, close } = await openPage({ creatorListInitiallyOpen: true });
  try {
    const doc = window.document;
    const tab = doc.getElementById("creatorDirectoryTab");
    const panel = doc.getElementById("creatorListPanel");
    assert.equal(tab.getAttribute("aria-expanded"), "true");
    assert.equal(panel.hidden, false);
    tab.click();
    assert.equal(tab.getAttribute("aria-expanded"), "false");
    assert.equal(panel.hidden, true);
    tab.click();
    assert.equal(tab.getAttribute("aria-expanded"), "true");
    assert.equal(panel.hidden, false);
  } finally { close(); }
});

test("Work List remains the landing tab when opened with the retired Founder dashboard hash", async () => {
  const { window, calls, close } = await openPage({ initialHash: "#partnership-dashboard" });
  try {
    const doc = window.document;
    const workTab = doc.getElementById("createWorkTabBtn");
    const workPanel = doc.getElementById("createWorkPanel");
    assert.equal(workTab.getAttribute("aria-selected"), "true");
    assert.equal(workPanel.hidden, false);
    assert.equal(doc.getElementById("heroAddCreatorBtn").getAttribute("aria-selected"), "false");
    assert.equal(doc.getElementById("creatorProfilesListPanel").hidden, true);
    assert.equal(doc.getElementById("newCreatorDashboardBtn").getAttribute("aria-selected"), "false");
    assert.equal(doc.getElementById("newCreatorDashboardPanel").hidden, true);
    assert.equal(doc.getElementById("partnershipDashboardTab").hidden, true);
    doc.getElementById("partnershipDashboardTab").dispatchEvent(new window.Event("click", { bubbles: true }));
    doc.querySelectorAll("[data-team-dashboard-tab], [data-team-partnership-tab], [data-partnership-tab], #teamNegotiationsRefreshBtn, #partnershipRefreshBtn").forEach(control => {
      control.dispatchEvent(new window.Event("click", { bubbles: true }));
    });
    assert.equal(doc.getElementById("creatorPartnershipView").hidden, true, "retired tab activation stays fail-closed");
    assert.equal(doc.getElementById("creatorInformationView").hidden, false, "normalized Creator workspace remains active");
    assert.equal(calls.some(call => call.url.includes("/api/influencers/team-negotiations") || call.url.includes("/api/influencers/metrics")), false);
  } finally { close(); }
});

test("Work List opens by default with neutral pending counts and no exception queue", async () => {
  const profile = { id: "profile-pending", name: "Pending Creator", instagram_username: "pending_creator" };
  const work = {
    id: "work-pending", creator_profile_id: profile.id, creator: profile, title: "Pending launch work",
    work_number: 1, work_status: "not_started", founder_decision: "pending", creator_settlement_status: "unpaid",
    created_at: "2026-12-17T10:00:00.000Z"
  };
  const { window, close } = await openPage({ workDirectory: [work] });
  try {
    const doc = window.document;
    const tab = doc.getElementById("createWorkTabBtn");
    const panel = doc.getElementById("createWorkPanel");
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Pending launch work"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(tab.getAttribute("aria-selected"), "true");
    assert.equal(panel.hidden, false);
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Pending launch work.*Awaiting Founder/s);
    const row = doc.querySelector("#creatorWorkListBody tr");
    assert.equal(row.cells[2].textContent, "#1 Pending launch work", "work number is separated with whitespace only");
    assert.equal(doc.getElementById("creatorWorkCostMin").closest("label").textContent.trim(), "Accepted total min");
    assert.equal(doc.getElementById("creatorWorkCostMax").closest("label").textContent.trim(), "Max");
    assert.doesNotMatch(row.textContent, /[ÂâÃ]/, "work labels contain no mojibake punctuation");
    assert.match(doc.getElementById("creatorWorkListStatus").textContent, /Pending 1/);
    assert.match(doc.getElementById("creatorWorkListStatus").textContent, /Active 1/);
    assert.doesNotMatch(doc.getElementById("creatorWorkListStatus").textContent, /exception|error|urgent/i);
    assert.equal([...doc.querySelectorAll("h1, h2, h3, h4")].some(heading => /exception queue/i.test(heading.textContent)), false);
    assert.equal(doc.querySelector("[data-exception-queue], #exceptionQueue, #creatorExceptionQueue"), null);
  } finally { close(); }
});

test("visible Creator workspace uses readable symbols and announces Work List loading", async () => {
  let releaseWorkList;
  const workListGate = new Promise(resolve => { releaseWorkList = resolve; });
  const { window, close } = await openPage({ workDirectoryGate: workListGate });
  try {
    const doc = window.document;
    const status = doc.getElementById("creatorWorkListStatus");
    assert.equal(status.textContent, "Loading work list…");
    releaseWorkList();
    for (let attempt = 0; attempt < 30 && status.textContent.startsWith("Loading"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(status.textContent, /^Loaded rows — Pending \d+ · Active \d+ · Payment pending \d+/);

    doc.getElementById("heroAddCreatorBtn").click();
    assert.equal(doc.getElementById("creatorProfilesListPanel").hidden, false);
    assert.equal(doc.getElementById("creatorProfilesRateFilter").placeholder, "Max negotiated rate (INR)");
    doc.getElementById("addCreatorFromListBtn").click();
    assert.match(doc.querySelector('label[for="quotedPrice"]').textContent, /Quoted price \(₹\)/);
  } finally {
    releaseWorkList();
    close();
  }
});

test("creator relationship cache keeps paid work active until content is confirmed complete", () => {
  const source = fs.readFileSync(pagePath, "utf8");
  assert.match(source, /const activeWorks = orderedWorks\.filter\(item => !creatorWorkIsComplete\(item\)\)/);
  assert.doesNotMatch(source, /const isOpen = status => !\["payment_complete", "rejected", "cancelled"\]/);
});

test("Work List first-use controls have accessible names and announce list status", async () => {
  const creator = { id: "profile-worklist-a11y", name: "Accessible Work Creator", instagram_username: "accessible_work_creator" };
  const work = {
    id: "work-worklist-a11y", creator_profile_id: creator.id, creator, title: "Accessible launch",
    work_status: "not_started", founder_decision: "pending", creator_settlement_status: "unpaid",
    created_at: "2026-12-17T10:00:00.000Z"
  };
  const { window, calls, close } = await openPage({ splitProfiles: [creator], workDirectory: [work] });
  try {
    const doc = window.document;
    const tablist = doc.getElementById("creatorHeroActions");
    const workTab = doc.getElementById("createWorkTabBtn");
    const panel = doc.getElementById("createWorkPanel");
    const status = doc.getElementById("creatorWorkListStatus");
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    assert.equal(tablist.getAttribute("role"), "tablist");
    assert.equal(tablist.getAttribute("aria-label"), "Creator workspace");
    assert.equal(workTab.getAttribute("aria-selected"), "true");
    assert.equal(panel.getAttribute("role"), "tabpanel");
    assert.equal(panel.getAttribute("aria-labelledby"), workTab.id);
    assert.equal(panel.hidden, false);
    assert.equal(status.getAttribute("role"), "status");
    assert.equal(status.getAttribute("aria-live"), "polite");

    const visibleControls = [...panel.querySelectorAll("input, select, textarea, button")]
      .filter(control => !control.closest("[hidden]") && control.getAttribute("aria-hidden") !== "true");
    const accessibleName = control => {
      const ariaLabel = control.getAttribute("aria-label")?.trim();
      if (ariaLabel) return ariaLabel;
      const labelledBy = control.getAttribute("aria-labelledby")?.trim();
      if (labelledBy && labelledBy.split(/\s+/).some(id => doc.getElementById(id)?.textContent.trim())) return labelledBy;
      if (control.labels?.length) return [...control.labels].map(label => label.textContent.trim()).join(" ").trim();
      if (control.closest("label")?.textContent.trim()) return control.closest("label").textContent.trim();
      if (["button", "submit", "reset"].includes(control.type) || control.tagName === "BUTTON") return control.textContent.trim() || control.value.trim();
      return "";
    };
    const unnamed = visibleControls.filter(control => !accessibleName(control)).map(control => `${control.tagName.toLowerCase()}${control.id ? `#${control.id}` : ""}`);
    assert.ok(visibleControls.length >= 10, "first-use panel exposes search, filters, refresh, export and row actions");
    assert.deepEqual(unnamed, [], `unnamed visible Work List controls: ${unnamed.join(", ")}`);
    assert.ok(doc.getElementById("creatorWorkListBody").textContent.includes(work.title));
    assert.match(status.textContent, /Pending 1/);

    const statusFilter = doc.getElementById("creatorWorkStatusFilter");
    statusFilter.value = "founder_pending";
    statusFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 50));
    const directoryReads = calls.filter(call => call.url.startsWith("/api/creator-works?offset=")).length;
    doc.getElementById("refreshCreatorWorkListBtn").click();
    for (let attempt = 0; attempt < 30 && calls.filter(call => call.url.startsWith("/api/creator-works?offset=")).length <= directoryReads; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.ok(calls.filter(call => call.url.startsWith("/api/creator-works?offset=")).length > directoryReads, "Refresh reloads the Work List directory");
    assert.equal(statusFilter.value, "founder_pending", "Refresh preserves the selected status filter");
    assert.equal(doc.getElementById("creatorWorkListBody").textContent.includes(work.title), true, "the refreshed directory remains filtered");
    await new Promise(resolve => setTimeout(resolve, 150));
  } finally { close(); }
});

test("Work List saves a brief before creator assignment and keeps the creator fixed afterward", async () => {
  const creator = {
    id: "brief-first-creator", name: "Selected Creator", instagram_username: "selected_creator", creator_team: "SOCIAL",
    instagram_accounts: [{ id: "selected-account", instagram_username: "selected_creator", is_primary: true }]
  };
  const { window, calls, close } = await openPage({ splitProfiles: [creator] });
  try {
    const doc = window.document;
    const title = doc.getElementById("createWorkName");
    const brief = doc.getElementById("createWorkBrief");
    title.value = "Brief before assignment";
    brief.value = "Create a three-video launch campaign.";
    doc.getElementById("createWorkForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    let workRow;
    for (let attempt = 0; attempt < 40; attempt++) {
      workRow = [...doc.querySelectorAll("#creatorWorkListBody tr")].find(row => row.textContent.includes("Brief before assignment"));
      if (workRow) break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.ok(workRow);
    await new Promise(resolve => setTimeout(resolve, 100));
    const createCall = calls.find(call => call.url === "/api/creator-works" && call.options?.method === "POST");
    assert.ok(createCall);
    assert.deepEqual(JSON.parse(createCall.options.body), { title: "Brief before assignment", brief: "Create a three-video launch campaign.", deadline_date: "" });
    assert.match(workRow.cells[1].textContent, /^Unassigned/);
    assert.ok([...workRow.querySelectorAll("button")].some(button => button.textContent === "Assign creator"));

    workRow.cells[2].click();
    let creatorSelect;
    for (let attempt = 0; attempt < 40; attempt++) {
      creatorSelect = doc.querySelector('select[aria-label="Creator for Brief before assignment"]');
      if (creatorSelect) break;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.ok(creatorSelect);
    creatorSelect.value = creator.id;
    creatorSelect.dispatchEvent(new window.Event("change", { bubbles: true }));
    const accountSelect = doc.querySelector('select[aria-label="Instagram account for Brief before assignment"]');
    assert.equal(accountSelect.value, "selected-account");
    const teamSelect = doc.querySelector('select[aria-label="Team for Brief before assignment"]');
    teamSelect.value = "SOCIAL";
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "Save assignment").click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === `/api/creator-works/brief-first-work/creator` && call.options?.method === "PATCH"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    await new Promise(resolve => setTimeout(resolve, 100));
    const assignmentCalls = calls.filter(call => call.url === `/api/creator-works/brief-first-work/creator` && call.options?.method === "PATCH");
    assert.equal(assignmentCalls.length, 1);
    assert.deepEqual(JSON.parse(assignmentCalls[0].options.body), { creator_profile_id: creator.id, creator_account_id: "selected-account", creator_team: "SOCIAL" });
    const assignedRow = [...doc.querySelectorAll("#creatorWorkListBody tr")].find(row => row.textContent.includes("Brief before assignment"));
    assert.match(assignedRow.cells[1].textContent, /Selected Creator/);
    assert.equal([...assignedRow.querySelectorAll("button")].some(button => button.textContent === "Assign creator"), false, "a linked work has no creator replacement control");
  } finally { close(); }
});

test("Work List update cue clears only after the selected work opens successfully", async () => {
  const creator = { id: "profile-unread-work", name: "Unread Creator", instagram_username: "unread_creator" };
  const work = {
    id: "work-unread-update", creator_profile_id: creator.id, creator, title: "Unread update",
    work_status: "approach_complete", assigned_team_member_id: "self", created_at: "2026-12-21T10:00:00Z",
    has_unread_work_update: true, unread_work_update_ids: ["notification-one", "notification-two"]
  };
  creator.works = [{ ...work, creator: undefined }];
  const { window, calls, close } = await openPage({ splitProfiles: [creator], workDirectory: [work] });
  try {
    const doc = window.document;
    const row = doc.querySelector("#creatorWorkListBody tr");
    assert.ok(row.querySelector('[aria-label="New work update"]'));
    row.querySelector(".creator-work-assign-inline")?.click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('select[aria-label="Creator for Assign any creator"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 40 && doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-unread-update"]'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === "/api/creator-works/work-unread-update/updates/read"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const ack = calls.find(call => call.url === "/api/creator-works/work-unread-update/updates/read");
    assert.ok(ack);
    assert.deepEqual(JSON.parse(ack.options.body).notification_ids, ["notification-one", "notification-two"]);
    assert.equal(row.querySelector('[aria-label="New work update"]'), null);
  } finally { close(); }
});

test("assignment selectors load a first page and search the full creator directory on demand", async () => {
  const profiles = Array.from({ length: 57 }, (_, index) => ({ id: `profile-${index + 1}`, name: `Creator ${index + 1}`, instagram_username: `creator_${index + 1}` }));
  const work = { id: "work-assign-all", title: "Assign any creator", work_status: "not_started", created_at: "2026-12-21T10:00:00Z" };
  const { window, calls, close } = await openPage({ splitProfiles: profiles, workDirectory: [work] });
  try {
    const doc = window.document;
    assert.equal(calls.some(call => call.url.includes("assignmentOptions=1")), false, "assignment options are not fetched during startup");
    doc.getElementById("createWorkTabBtn").click();
    const row = doc.querySelector("#creatorWorkListBody tr");
    row.querySelector(".creator-work-assign-inline")?.click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('select[aria-label="Creator for Assign any creator"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url.includes("assignmentOptions=1")); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const creatorSelect = doc.querySelector('select[aria-label="Creator for Assign any creator"]');
    assert.ok(creatorSelect);
    const search = doc.querySelector('input[aria-label="Search creator assignment options"]');
    search.value = "Creator 57";
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    for (let attempt = 0; attempt < 60 && ![...creatorSelect.options].some(option => option.value === "profile-57"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok([...creatorSelect.options].some(option => option.value === "profile-57"));
    assert.equal([...doc.querySelectorAll("button")].some(button => button.textContent.includes("Load 50 more creators")), false);
  } finally { close(); }
});

test("Unassigned work brief does not autosave and creates only on explicit save", async () => {
  const { window, calls, close } = await openPage({ splitProfiles: [] });
  try {
    const doc = window.document;
    doc.getElementById("openCreateWorkBtn").click();
    const title = doc.getElementById("createWorkName");
    const brief = doc.getElementById("createWorkBrief");
    const deadline = doc.getElementById("createWorkDeadline");
    title.value = "Autosaved launch brief";
    title.dispatchEvent(new window.Event("input", { bubbles: true }));
    brief.value = "A short creator campaign brief.";
    brief.dispatchEvent(new window.Event("input", { bubbles: true }));
    deadline.value = "2027-01-15";
    deadline.dispatchEvent(new window.Event("change", { bubbles: true }));

    const draft = { title: "Autosaved launch brief", brief: "A short creator campaign brief.", deadline_date: "2027-01-15" };
    assert.equal(window.sessionStorage.getItem("creator-work-brief-draft:self"), null, "typing does not persist a browser draft");
    assert.doesNotMatch(doc.getElementById("createWorkDraftStatus").textContent, /autosav/i);
    assert.equal(calls.some(call => call.url === "/api/creator-works" && call.options?.method === "POST"), false, "typing does not create shared work");

    doc.getElementById("heroAddCreatorBtn").click();
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(doc.getElementById("createWorkPanel").hidden, true);
    doc.getElementById("createWorkTabBtn").click();
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(doc.getElementById("createWorkPanel").hidden, false);
    doc.getElementById("openCreateWorkBtn").click();
    assert.equal(doc.getElementById("createWorkFormPanel").hidden, false);
    assert.equal(title.value, draft.title);
    assert.equal(brief.value, draft.brief);
    assert.equal(deadline.value, draft.deadline_date);

    doc.getElementById("createWorkForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === "/api/creator-works" && call.options?.method === "POST"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const createCall = calls.find(call => call.url === "/api/creator-works" && call.options?.method === "POST");
    assert.ok(createCall, "creating shared work requires the explicit Save action");
    assert.deepEqual(JSON.parse(createCall.options.body), { title: draft.title, brief: draft.brief, deadline_date: draft.deadline_date });
    assert.equal(window.sessionStorage.getItem("creator-work-brief-draft:self"), null);
  } finally { close(); }
});

test("Creator List searches the complete profile directory by creator name", async () => {
  const profiles = Array.from({ length: 20 }, (_, index) => ({
    id: `profile-${index}`,
    name: index === 19 ? "Shwetha Rao" : `Creator ${index}`,
    instagram_username: index === 19 ? "shwetharao" : `creator_${index}`,
    creator_team: "SOCIAL"
  }));
  const { window, close } = await openPage({ creatorListInitiallyOpen: true, splitProfiles: profiles });
  try {
    const doc = window.document;
    const search = doc.getElementById("creatorProfilesSearch");
    search.value = "Shwetha";
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorProfilesListBody").textContent.includes("Shwetha Rao"); attempt++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.match(doc.getElementById("creatorProfilesListBody").textContent, /Shwetha Rao/);
    assert.match(doc.getElementById("creatorProfilesListStatus").textContent, /1-1 of 1 creators/);
  } finally { close(); }
});

test("normalized Creator List View-only access shows profiles and history without edit or save actions", async () => {
  const profile = {
    id: "profile-view-only",
    name: "View Only Creator",
    instagram_username: "view_only_creator",
    creator_team: "SOCIAL",
    relationship_status: "previously_worked",
    _worksLoaded: true,
    works: []
  };
  const { window, calls, close } = await openPage({
    canSaveCreators: false,
    creatorViewAccess: true,
    creatorEditAccess: false,
    splitProfiles: [profile]
  });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorProfilesListBody").textContent.includes("View Only Creator"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    assert.match(doc.getElementById("creatorProfilesListBody").textContent, /View Only Creator/);
    assert.equal(doc.getElementById("creatorProfilesReadOnlyNotice").hidden, false);
    assert.equal(doc.getElementById("addCreatorFromListBtn").hidden, true);
    assert.equal(doc.querySelector('#creatorProfilesListBody [title="Edit creator profile"]'), null);
    assert.ok(doc.querySelector("#creatorProfilesListBody tr[data-creator-profile-row][tabindex='0']"), "the complete profile row is keyboard accessible");
    assert.equal([...doc.querySelectorAll("#creatorProfilesListBody button")].some(button => button.textContent === "Archive creator"), false);
    assert.equal(doc.querySelector("#creatorProfilesListBody .creator-merge-controls button")?.disabled, true, "view-only roles can see the merge action, disabled without a matching duplicate");
    const detailsButton = doc.querySelector('#creatorProfilesListBody button[aria-label="View work history for View Only Creator"]');
    assert.ok(detailsButton, "View-only users can still open work history");
    detailsButton.click();
    assert.equal(doc.getElementById("creatorHistoryDialog").open, true);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /No work has been created/);
    assert.equal(calls.some(call => call.options?.method && ["POST", "PATCH", "DELETE"].includes(call.options.method)), false);
  } finally { close(); }
});

test("any authenticated role can merge matching handles into the selected profile and reassign work", async () => {
  const source = {
    id: "profile-duplicate", name: "Duplicate Profile", instagram_username: "@same_handle", creator_team: "SOCIAL",
    works: [{ id: "source-work", creator_work_id: "source-work", creator_profile_id: "profile-duplicate", title: "Old campaign", work_status: "completed" }], _worksLoaded: true
  };
  const target = { id: "profile-canonical", name: "Canonical Profile", instagram_username: "same_handle", creator_team: "SOCIAL", works: [], _worksLoaded: true };
  const { window, calls, close } = await openPage({ creatorListInitiallyOpen: true, splitProfiles: [source, target], userRole: "NON_ADMIN", canSaveCreators: false, creatorViewAccess: true, creatorEditAccess: false });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    const body = doc.getElementById("creatorProfilesListBody");
    for (let attempt = 0; attempt < 40 && !body.textContent.includes("Duplicate Profile"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const sourceRow = [...body.querySelectorAll("tr")].find(row => row.cells[0]?.textContent.includes("Duplicate Profile"));
    assert.ok(sourceRow, doc.getElementById("creatorProfilesListStatus").textContent || body.innerHTML);
    const select = sourceRow.querySelector("select");
    assert.ok(select);
    select.value = target.id;
    select.dispatchEvent(new window.Event("change", { bubbles: true }));
    const mergeButton = [...sourceRow.querySelectorAll("button")].find(button => button.textContent === "Merge");
    assert.equal(select.value, target.id, select.outerHTML);
    assert.ok(mergeButton);
    mergeButton.click();
    for (let attempt = 0; attempt < 40 && [...body.querySelectorAll("tr")].some(row => row.cells[0]?.textContent.includes("Duplicate Profile")); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const mergeCall = calls.find(call => call.url === "/api/creator-profiles/profile-duplicate/merge");
    assert.ok(mergeCall);
    assert.equal(mergeCall.options.method, "POST");
    const mergeBody = JSON.parse(JSON.stringify(mergeCall.options.body));
    assert.deepEqual(mergeBody, { target_creator_profile_id: "profile-canonical" });
    assert.ok([...body.querySelectorAll("tr")].some(row => row.cells[0]?.textContent.includes("Canonical Profile")), "canonical profile remains visible after the merge refresh");
    assert.match(body.textContent, /Canonical Profile/);
    assert.equal(target.works[0].creator_profile_id, "profile-canonical", "historical work is reassigned to the selected profile");
    assert.equal([...body.querySelectorAll("tr")].some(row => row.cells[0]?.textContent.includes("Duplicate Profile")), false, "redundant source profile is removed");
    assert.equal(calls.some(call => call.url === "/api/creator-profiles?summary=1&offset=0&limit=50&includeArchived=1"), true, "directory refresh ran after merge");
    await new Promise(resolve => setTimeout(resolve, 100));
  } finally { close(); }
});

test("profile-only Creator edits do not use the legacy username lookup", async () => {
  const profile = {
    id: "profile-only-lookup",
    name: "Lookup Guard Creator",
    instagram_username: "lookup_guard",
    instagram_profile_url: "https://www.instagram.com/lookup_guard/",
    creator_team: "SOCIAL",
    relationship_status: "not_worked_yet"
  };
  const { window, calls, close } = await openPage({ splitProfiles: [profile] });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.querySelector("#creatorProfilesListBody tr[data-creator-profile-row]"); attempt++) await new Promise(resolve => setImmediate(resolve));
    doc.querySelector("#creatorProfilesListBody tr[data-creator-profile-row]").cells[1].click();
    for (let attempt = 0; attempt < 30 && doc.getElementById("creatorForm").hidden; attempt++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    const username = doc.getElementById("instagramUsername");
    username.value = "renamed_profile";
    username.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 550));
    assert.equal(calls.some(call => call.url.startsWith("/api/influencers/lookup")), false);
    assert.equal(calls.some(call => /^\/api\/influencers\/[^/?]+$/.test(call.url)), false);
  } finally { close(); }
});

test("Creator edit deep links open the normalized profile without loading the hidden legacy dashboard", async () => {
  const { window, calls, close } = await openPage({
    initialHash: "?edit=profile-query-edit",
    splitProfiles: [{
      id: "profile-query-edit", name: "Deep Link Creator", instagram_username: "deep_link_creator",
      instagram_accounts: [{ id: "account-query-edit", instagram_username: "deep_link_creator", is_primary: true }],
      works: [], content_categories: [], archived_at: null, merged_into_creator_profile_id: null
    }]
  });
  try {
    const doc = window.document;
    for (let attempt = 0; attempt < 40 && doc.getElementById("creatorDialog").hidden; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(doc.getElementById("creatorDialog").hidden, false);
    assert.equal(doc.getElementById("name").value, "Deep Link Creator");
    assert.ok(calls.some(call => call.url === "/api/creator-profiles/profile-query-edit"));
    assert.equal(calls.some(call => call.url === "/api/influencers" || call.url.startsWith("/api/influencers?")), false,
      "a supported edit deep link must not initialize the hidden legacy Team Dashboard");
  } finally { close(); }
});

test("profile-only Creator edit does not fall back after a normalized profile 404", async () => {
  const profile = { id: "profile-only-404", name: "Missing Profile", instagram_username: "missing_profile", creator_team: "SOCIAL", relationship_status: "not_worked_yet" };
  const { window, calls, close } = await openPage({ splitProfiles: [profile], profileLoadFails: true });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.querySelector("#creatorProfilesListBody tr[data-creator-profile-row]"); attempt++) await new Promise(resolve => setImmediate(resolve));
    doc.querySelector("#creatorProfilesListBody tr[data-creator-profile-row]").cells[1].click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorError").textContent; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.ok(calls.some(call => call.url === "/api/creator-profiles/profile-only-404"));
    assert.equal(calls.some(call => /^\/api\/influencers\/[^/?]+$/.test(call.url)), false);
    assert.equal(calls.some(call => call.url.startsWith("/api/influencers/lookup")), false);
    assert.match(doc.getElementById("creatorError").textContent, /not found/i);
  } finally { close(); }
});

test("work history cards use each work's execution date", async () => {
  const profile = {
    id: "profile-anubhav",
    name: "Anubhav",
    instagram_username: "anubhavnandaofficial",
    relationship_status: "previously_worked",
    _worksLoaded: true,
    works: [
      {
        id: "work-july",
        title: "Anubhav - 04 Nov 2026",
        created_at: "2026-11-04T12:00:00.000Z",
        work_status: "not_started",
        work_data: { execution_date: "2026-07-12" }
      },
      {
        id: "work-may",
        title: "Anubhav - 04 Nov 2026",
        created_at: "2026-11-04T12:00:00.000Z",
        work_status: "not_started",
        work_data: { execution_date: "2026-05-20" }
      }
    ]
  };
  const { window, close } = await openPage({ splitProfiles: [profile] });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.querySelector('[aria-label="View work history for Anubhav"]'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    doc.querySelector('[aria-label="View work history for Anubhav"]').click();
    await new Promise(resolve => setImmediate(resolve));
    const cards = [...doc.querySelectorAll(".creator-work-history-card")];
    assert.equal(cards.length, 2);
    assert.match(cards[0].querySelector("h3").textContent, /Anubhav - 12 Jul 2026/);
    assert.match(cards[0].querySelector(".creator-work-history-card__date").textContent, /Execution 12 Jul 2026/);
    assert.match(cards[1].querySelector("h3").textContent, /Anubhav - 20 May 2026/);
    assert.match(cards[1].querySelector(".creator-work-history-card__date").textContent, /Execution 20 May 2026/);
  } finally { close(); }
});

test("Creator List keeps stage status on each work and filters normalized profiles by team, category and rate", async () => {
  const profile = {
    id: "profile-stage-status", name: "Stage Status Creator", instagram_username: "stage_status",
    creator_team: "SOCIAL", content_categories: ["Fashion"],
    works: [
      { id: "stage-approach", creator_profile_id: "profile-stage-status", creator_team: "SOCIAL", title: "Approach work", work_status: "approach_complete", negotiated_rate: "1500" },
      { id: "stage-payment", creator_profile_id: "profile-stage-status", creator_team: "SOCIAL", title: "Payment work", work_status: "payment_complete", negotiated_rate: "2500" }
    ], _worksLoaded: true
  };
  const otherProfile = { id: "profile-other-stage", name: "Other Creator", instagram_username: "other_stage", creator_team: "MARKETING", content_categories: ["Travel"], works: [{ id: "other-work", creator_team: "MARKETING", title: "Other work", work_status: "execution_complete", negotiated_rate: "3000" }], _worksLoaded: true };
  const { window, close } = await openPage({
    creatorListInitiallyOpen: true,
    splitProfiles: [profile, otherProfile],
    workDirectory: [...profile.works.map(work => ({ ...work, creator: profile })), ...otherProfile.works.map(work => ({ ...work, creator_profile_id: otherProfile.id, creator: otherProfile }))]
  });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    const panel = doc.getElementById("creatorProfilesListPanel");
    const profileRows = () => [...panel.querySelectorAll("#creatorProfilesListBody tr")];
    assert.equal(profileRows().length, 2, "one profile row per creator, regardless of work count");
    assert.equal(panel.querySelector("#creatorWorkflowFilter"), null, "stage filters are not part of the normalized profile directory");
    assert.equal(panel.querySelector("#creatorStatusFilter"), null, "legacy relationship status filtering is not part of the normalized profile directory");
    assert.equal(doc.getElementById("creatorProfilesListStatus").textContent, "1-2 of 2 creators");

    const team = doc.getElementById("creatorProfilesTeamFilter");
    team.value = "SOCIAL";
    team.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(profileRows().length, 1);
    assert.match(profileRows()[0].textContent, /Stage Status Creator/);
    team.value = "all";
    team.dispatchEvent(new window.Event("change", { bubbles: true }));
    const category = doc.getElementById("creatorProfilesCategoryFilter");
    category.value = "Fashion";
    category.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(profileRows().length, 1);
    assert.match(profileRows()[0].textContent, /Stage Status Creator/);
    category.value = "all";
    category.dispatchEvent(new window.Event("change", { bubbles: true }));
    const rate = doc.getElementById("creatorProfilesRateFilter");
    rate.value = "1600";
    rate.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 230));
    assert.equal(profileRows().length, 1);
    assert.match(profileRows()[0].textContent, /Stage Status Creator/);

    let exported = null;
    window.URL.createObjectURL = blob => { exported = blob; return "blob:normalized-creator-list"; };
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = function () {};
    doc.getElementById("exportCreatorProfilesCsvBtn").click();
    const csv = await exported.text();
    assert.match(csv, /Stage Status Creator/);
    assert.equal((csv.match(/Stage Status Creator/g) || []).length, 1, "CSV exports one profile row despite multiple work records");
    assert.doesNotMatch(csv, /Other Creator/);

    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Approach work"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 30 && ![...doc.querySelectorAll("#creatorWorkListBody .creator-work-assignee-select option")].some(option => option.textContent === "Sam"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const statusFilter = doc.getElementById("creatorWorkStatusFilter");
    statusFilter.value = "payment_complete";
    statusFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListStatus").textContent.includes("1 matching"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Payment work/);
    assert.doesNotMatch(doc.getElementById("creatorWorkListBody").textContent, /Approach work/);
  } finally { close(); }
});

test("Creator List finished count requires delivered and fully paid work and excludes rejected or cancelled work", async () => {
  const profile = {
    id: "profile-finished-count", name: "Finished Count Creator", instagram_username: "finished_count",
    works: [
      { id: "finished-count-complete", work_status: "content_complete", content_status: { content_status: "content_complete" }, creator_settlement_status: "fully_paid" },
      { id: "finished-count-unpaid", work_status: "content_complete", content_status: { content_status: "content_complete" }, creator_settlement_status: "partially_paid" },
      { id: "finished-count-rejected", work_status: "rejected", content_status: null, creator_settlement_status: "unpaid" },
      { id: "finished-count-cancelled", work_status: "cancelled", content_status: null, creator_settlement_status: "unpaid" }
    ], _worksLoaded: true
  };
  const { window, close } = await openPage({ creatorListInitiallyOpen: true, splitProfiles: [profile] });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.querySelector("#creatorProfilesListBody tr"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const row = doc.querySelector("#creatorProfilesListBody tr");
    assert.ok(row, "creator profile row should render");
    const cells = [...row.querySelectorAll("td")];
    assert.equal(cells[7].textContent, "1", "only content-complete and fully paid work is finished");
    assert.equal(cells[8].textContent, "1", "rejected work stays in the separate Rejected count");
  } finally { close(); }
});

test("Creator List history keeps all works instead of filtering campaign history by stage", async () => {
  const profile = {
    id: "profile-history-stage", name: "Malavikaa", instagram_username: "malavikaa_chitoor",
    works: [
      { id: "malavikaa-new", creator_profile_id: "profile-history-stage", title: "Current work", work_status: "approach_complete", created_at: "2026-11-28T10:00:00.000Z" },
      { id: "malavikaa-paid", creator_profile_id: "profile-history-stage", title: "Earlier work", work_status: "payment_complete", created_at: "2026-11-04T10:00:00.000Z" }
    ], _worksLoaded: true
  };
  const { window, close } = await openPage({ creatorListInitiallyOpen: true, splitProfiles: [profile] });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    const rows = doc.querySelectorAll("#creatorProfilesListBody tr");
    assert.equal(rows.length, 1, "history does not duplicate a normalized creator profile");
    assert.equal(doc.getElementById("creatorProfilesListPanel").querySelector("#creatorWorkflowFilter"), null);
    rows[0].querySelector('[aria-label="View work history for Malavikaa"]').click();
    await new Promise(resolve => setImmediate(resolve));
    const history = doc.getElementById("creatorHistoryDialogBody");
    assert.match(history.textContent, /Current work/);
    assert.match(history.textContent, /Earlier work/);
    assert.match(history.textContent, /approach complete/i);
    assert.match(history.textContent, /Payment complete/);
  } finally { close(); }
});

test("Creator List exports the filtered creator profiles as escaped CSV", async () => {
  const { window, close } = await openPage({ creatorListInitiallyOpen: true, initialCreators: [
    {
      id: "csv-match", name: 'Aanya, "Prime"', instagram_username: "aanya_prime", instagram_profile_url: "https://instagram.com/aanya_prime",
      contact_number: "+91 98765 43210", email: "aanya@example.com", city: "Bengaluru", content_categories: ["Food", "Family & Parenting"],
      content_language: "English", previously_worked: true, assigned_team_member_name: "Sam", creator_team: "MARKETING",
      followers_count: "1500", audience_location: "India\nSouth", approach_completed: true
    },
    { id: "csv-match-repeat", name: 'Aanya, "Prime"', instagram_username: "aanya_prime", email: "updated@example.com", audience_location: "India\nSouth", creator_team: "MARKETING", created_at: "2026-11-04T10:00:00Z" },
    { id: "csv-hidden", name: "Hidden creator", instagram_username: "hidden_creator", creator_team: "SOCIAL", approach_completed: true, negotiation_completed: true }
  ] });
  try {
    const doc = window.document;
    let downloaded = null;
    window.URL.createObjectURL = blob => { downloaded = blob; return "blob:creator-export"; };
    window.URL.revokeObjectURL = () => {};
    const filter = doc.getElementById("creatorTeamFilter");
    filter.value = "marketing";
    filter.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise(resolve => setImmediate(resolve));
    const button = doc.getElementById("exportCreatorsCsvBtn");
    assert.equal(button.disabled, false);
    button.click();
    assert.ok(downloaded instanceof window.Blob);
    const csv = await downloaded.text();
    assert.match(csv, /Name,Instagram Username/);
    assert.match(csv, /"Aanya, ""Prime""",@aanya_prime/);
    assert.match(csv, /updated@example\.com/);
    assert.equal((csv.match(/@aanya_prime/g) || []).length, 1);
    assert.match(csv, /"India\nSouth"/);
    assert.doesNotMatch(csv, /Hidden creator/);
  } finally { close(); }
});

function fillRequiredCreatorFields(doc, username = "jules") {
  doc.getElementById("foundByEmployeeId").value = "self";
  doc.getElementById("instagramUsername").value = username;
  doc.getElementById("contactNumber").value = "+91 98765 43210";
  doc.getElementById("email").value = "creator@example.com";
  doc.getElementById("contentCategories").value = "Lifestyle";
  doc.getElementById("contentLanguage").value = "English";
  doc.getElementById("contentLanguage").dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
}

function openAddCreatorProfileDialog(doc) {
  doc.getElementById("heroAddCreatorBtn").click();
  doc.getElementById("addCreatorFromListBtn").click();
}

function savedExecutionCreator(overrides = {}) {
  return {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Aanya", instagram_username: "aanya", followers_count: "1500",
    approach_completed: true, quotation: "3000.00", video_total: "2500.00", ad_rights_total: "500.00",
    first_quote: { videos: [{ video_cost: "2500.00" }], ad_rights: [{ months: "2", amount: "250.00" }] },
    negotiation_completed: true, negotiation_decision: "founder_confirmed", negotiation_next_action: "execution",
    accepted_quotation_price: "1000.00", founder_confirmed_at: "2026-10-29T14:00:00.000Z",
    execution_saved_at: "2026-10-29T15:00:00.000Z",
    execution_contract_path: "creator-execution-contracts/signed-contract.pdf", execution_contract_file_name: "signed-contract.pdf",
    execution_products: [{ component_name: "Sample Product", quantity: 3 }],
    execution_tracking_link: "https://tracking.example.com/order/123", execution_dispatch_date: "2026-10-29",
    execution_date: "2026-11-01", execution_product_cost: "50.00", execution_delivery_cost: "25.00",
    execution_advance: "100.00", execution_remaining: "900.00", execution_total_cost: "1075.00",
    payment_contract_date: "2026-10-29", payment_unpaid_date: "2026-11-01", payment_invoice_path: "creator-payment-invoices/invoice.pdf",
    ...overrides
  };
}

test("creator page exposes the agreed profile and initial follow-up fields in an Add Creator dialog", async () => {
    assert.match(serverSource, /app\.get\("\/influencer-followup\.html",\s*requirePageAuth,\s*requirePagePermission\("instagramCreatorPageAccess"\)/);
    assert.match(serverSource, /function hasInstagramCreatorPageAccess\(user\)/);
    assert.ok(serverSource.indexOf('app.get("/api/influencers/history"') < serverSource.indexOf('app.get("/api/influencers/:id"'), "history route must be registered before the single-creator route");
  const { window, close } = await openPage();
  try {
    const doc = window.document;
    assert.match(fs.readFileSync(pagePath, "utf8").split("</head>")[0], /session-guard\.js/, "the protected page includes the session-guard script in its source head");
    assert.equal(doc.querySelector('.app-nav__influencer-tab[aria-current="page"]') !== null, true);
    assert.equal(doc.getElementById("creatorDirectoryTab").textContent, "Creator List");
    assert.equal(doc.getElementById("heroAddCreatorBtn").textContent, "Creator List");
    assert.equal(doc.querySelector('#creatorProfilesTeamFilter option[value="MARKETING"]').textContent, "Performance");
    doc.getElementById("heroAddCreatorBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    doc.getElementById("addCreatorFromListBtn").click();
    assert.equal(doc.getElementById("creatorDialog").hidden, false);
    for (const id of [
      "name", "instagramProfileUrl", "contactNumber", "email", "city",
      "contentCategories", "contentLanguage", "previouslyWorked", "foundByEmployeeId",
      "followersCount", "highestReelViews", "audienceLocation",
      "topicDiscussed", "quotedPrice", "discussionNotes", "contactedAt", "nextFollowupAt", "followupStatus"
    ]) assert.ok(doc.getElementById(id), `Missing ${id}`);
    assert.ok(doc.getElementById("instagramUsername"));
    assert.equal(doc.getElementById("name").required, false, "the reusable creator display name is optional");
    assert.ok(doc.getElementById("additionalInstagramUsernames"), "additional Instagram accounts can be linked to the same creator");
    assert.equal(doc.querySelectorAll("#creatorDialog [data-creator-team]").length, 0, "team is selected per work, not on the reusable creator profile");
    assert.equal(doc.getElementById("highestReelViews").closest(".creator-field").hidden, true);
    assert.equal(doc.getElementById("audienceLocation").closest(".creator-field").hidden, true);
    assert.equal(doc.getElementById("creatorFollowupSection").hidden, true);
    assert.ok(doc.getElementById("saveCreatorBtn"));
    assert.match(doc.body.textContent, /save/i);
    assert.match(doc.body.textContent, /Instagram Metrics/);
    const categories = doc.getElementById("contentCategories");
    assert.ok(categories.querySelector('option[value="custom"]'));
    categories.value = "custom";
    categories.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(doc.getElementById("customContentCategory").hidden, false);
    assert.equal(doc.getElementById("customContentCategory").required, true);
  } finally { close(); }
});

test("Add Creator detects a prior campaign and loads its profile into a new campaign form", async () => {
  const { window, calls, close } = await openPage({ initialCreators: [{
    id: "00000000-0000-4000-8000-000000000002",
    name: "Aanya Kapoor",
    instagram_username: "aanya_style",
    instagram_profile_url: "https://www.instagram.com/aanya_style/",
    contact_number: "+91 98765 43210",
    email: "aanya@example.com",
    content_categories: ["Lifestyle"],
    content_language: "English",
    previously_worked: true,
    followers_count: "1500"
  }] });
  try {
    const doc = window.document;
    doc.getElementById("addCreatorFromListBtn").click();
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/aanya_style/";
    doc.getElementById("instagramProfileUrl").dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 550));
    assert.equal(doc.getElementById("creatorDialogTitle").textContent, "Add Creator");
    assert.equal(doc.getElementById("creatorPreview").hidden, true);
    assert.equal(doc.getElementById("name").value, "");
    assert.equal(doc.getElementById("email").value, "");
    assert.equal(doc.getElementById("previouslyWorked").value, "");
    assert.equal(doc.getElementById("creatorExistingMatch").hidden, true);
    assert.equal(doc.getElementById("loadExistingCreatorBtn").hidden, true);
    assert.equal(calls.some(call => call.url.startsWith("/api/influencers/lookup")), false);
  } finally { close(); }
});

test("Creator List name history button opens the repeat-campaign popup", async () => {
  const { window, calls, close } = await openPage({
    creatorListInitiallyOpen: true,
    initialCreators: [
      { id: "campaign-2", name: "Aanya", instagram_username: "aanya_style", created_at: "2026-11-01T10:00:00.000Z", payment_invoice_path: "invoice.pdf", first_quote: { videos: [{ video_cost: "1000" }] }, quotation: "1500.00", video_total: "1000.00", negotiated_rate: "900.00", accepted_quotation_price: "900.00", execution_date: "2026-10-28", ad_rights_total: "250.00", payment_ad_rights: "400*15=6000;500*3=1500;100*100=10000" },
      { id: "campaign-1", name: "Aanya", instagram_username: "aanya_style", created_at: "2026-10-01T10:00:00.000Z", previously_worked: false, quotation: "800.00", video_total: "800.00", negotiated_rate: "700.00", execution_date: "2026-09-20", ad_rights_total: "150.00" }
    ]
  });
  try {
    const doc = window.document;
    const historyButton = doc.querySelector("#creatorListSummaryBody .creator-history-toggle");
    assert.ok(historyButton);
    historyButton.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.getElementById("creatorHistoryDialog").open, true);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Prior campaign records/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Paid videos/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Original quotation/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /₹1,500/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /₹900/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /28 Oct 2026/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Quoted AD Rights/);
    assert.doesNotMatch(doc.getElementById("creatorHistoryDialogBody").textContent, /400\*15=6000;\s+500\*3=1500;\s+100\*100=10000/);
    assert.ok(calls.some(call => call.url.startsWith("/api/influencers/history")));
  } finally { close(); }
});

test("Creator History table renders native work rows with separate paid and cost values", async () => {
  const { window, close } = await openPage({
    creatorListInitiallyOpen: true,
    initialCreators: [{
      id: "native-history-work", creator_work_id: "native-history-work", source_kind: "normalized",
      name: "Native Creator", instagram_username: "native_creator", creator_team: "PERFORMANCE",
      created_at: "2026-12-02T10:00:00Z", quotation_status: "accepted", previously_worked: false,
      quotation: "15000.00", accepted_quotation_price: "15000.00", video_total: "10000.00",
      negotiated_rate: "15000.00", execution_date: "2026-12-03", paid_video_count: 0,
      paid_video_amount: "4000.00", ad_rights_total: "5000.00", invoiced_ad_rights_amount: "500.00",
      paid_ad_rights_amount: "1000.00", execution_product_cost: "1500.00", execution_delivery_cost: null,
      invoiced_creator_amount: "2000.00", invoiced_creator_spend: "2500.00", paid_creator_spend: "5000.00", paid_total_amount: "5000.00",
      paid: false
    }]
  });
  try {
    const doc = window.document;
    const historyButton = doc.querySelector("#creatorListSummaryBody .creator-history-toggle");
    assert.ok(historyButton);
    historyButton.click();
    await new Promise(resolve => setImmediate(resolve));
    const rows = [...doc.querySelectorAll("#creatorHistoryDialogBody .creator-history-table tbody tr")];
    assert.equal(rows.length, 1);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Invoiced Creator \+ AD Rights/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Paid Creator Spend/);
    const cells = [...rows[0].cells].map(cell => cell.textContent);
    assert.match(cells[3], /15,000/);
    assert.match(cells[8], /4,000/);
    assert.match(cells[11], /1,000/);
    assert.match(cells[12], /1,500/);
    assert.equal(cells[13], "—", "unknown native delivery cost stays visibly unknown");
    assert.match(cells[14], /2,500/);
    assert.match(cells[15], /5,000/);
    let exported = null;
    window.URL.createObjectURL = blob => { exported = blob; return "blob:creator-spend"; };
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = function () {};
    const exportButton = doc.getElementById("exportCreatorHistoryCsvBtn");
    assert.equal(exportButton.disabled, false);
    exportButton.click();
    const csv = await exported.text();
    assert.match(csv, /Paid Work Quotation,Paid AD Rights,Creator Spend,Product Cost \(separate\),Delivery Cost \(separate\)/);
    assert.match(csv, /@native_creator,native-history-work/);
    assert.match(csv, /4000\.00,1000\.00,5000\.00,1500\.00,/,
      "Creator Spend is work quotation plus paid AD Rights; product cost stays in its own export column");
    assert.match(csv, /TOTAL,{10}2000\.00,500\.00,2500\.00,4000\.00,1000\.00,5000\.00,1500\.00,0\.00/,
      "the export totals invoiced spend, paid Creator Spend and separate expense categories");
  } finally { close(); }
});

test("creator-level decisions route into normalized Work Details instead of accepting or rejecting a profile", async () => {
  const { window, calls, close } = await openPage({
    creatorListInitiallyOpen: true,
    initialCreators: [{ id: "repeat-campaign", name: "Aanya", instagram_username: "aanya_style", previously_worked: true, approach_completed: true }]
  });
  try {
    const decisionCell = window.document.querySelector("#creatorListSummaryBody tr .creator-decision-status-cell");
    assert.match(decisionCell.textContent, /Open Work Details/);
    assert.doesNotMatch(decisionCell.textContent, /Accept|Reject/);
    assert.equal(decisionCell.querySelectorAll(".creator-table-action").length, 1);
    decisionCell.querySelector("button").click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.some(call => call.url.includes("/quotation-status") && call.options?.method === "PATCH"), false);
  } finally { close(); }
});

test("staff with view-only access see normalized creator profiles and history without write actions", async () => {
  const profile = {
    id: "profile-view-only-staff", name: "Aanya", instagram_username: "aanya", creator_team: "SOCIAL",
    works: [{ id: "work-view-only-staff", creator_profile_id: "profile-view-only-staff", title: "Aanya launch", work_status: "approach_complete" }],
    _worksLoaded: true
  };
  const { window, calls, close } = await openPage({
    canSaveCreators: false, creatorViewAccess: true, creatorEditAccess: false, splitProfiles: [profile]
  });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorProfilesListBody").textContent.includes("Aanya"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(doc.getElementById("creatorProfilesListBody").textContent, /Aanya/);
    assert.equal(doc.getElementById("creatorProfilesReadOnlyNotice").hidden, false);
    assert.equal(doc.getElementById("addCreatorFromListBtn").hidden, true);
    assert.equal(doc.querySelector('#creatorProfilesListBody [title="Edit creator profile"]'), null);
    const historyButton = doc.querySelector('#creatorProfilesListBody button[aria-label="View work history for Aanya"]');
    assert.ok(historyButton);
    historyButton.click();
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Aanya launch/);
    assert.equal(calls.some(call => call.options?.method && ["POST", "PATCH", "DELETE"].includes(call.options.method)), false);
  } finally { close(); }
});

test("Creator View Access searches normalized profiles and allows only matching-handle merges", async () => {
  const profiles = [
    { id: "profile-view-a", name: "Aanya", instagram_username: "aanya", creator_team: "SOCIAL", works: [], _worksLoaded: true },
    { id: "profile-view-b", name: "Bhumi", instagram_username: "bhumi", creator_team: "MARKETING", works: [], _worksLoaded: true },
    { id: "profile-view-archived", name: "Archived Creator", instagram_username: "archived_creator", creator_team: "SOCIAL", archived_at: "2026-12-01T10:00:00Z", works: [], _worksLoaded: true }
  ];
  const { window, close } = await openPage({
    canSaveCreators: false,
    creatorViewAccess: true,
    creatorEditAccess: false,
    creatorListInitiallyOpen: true,
    splitProfiles: profiles
  });
  try {
    const doc = window.document;
    doc.getElementById("heroAddCreatorBtn").click();
    const search = doc.getElementById("creatorProfilesSearch");
    search.value = "aanya";
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorProfilesListBody").textContent.includes("Aanya"); attempt++) await new Promise(resolve => setImmediate(resolve));
    const body = doc.getElementById("creatorProfilesListBody");
    assert.match(body.textContent, /Aanya/);
    assert.doesNotMatch(body.textContent, /Bhumi/);
    assert.equal(body.querySelector("td button[title='Edit creator profile']"), null);
    const aanyaRow = [...body.querySelectorAll("tr")].find(row => row.cells[0]?.textContent.includes("Aanya"));
    assert.equal(aanyaRow.cells[2].textContent, "Not provided", "missing city text stays readable");
    assert.equal(doc.getElementById("closeCreatorBtn").textContent, "×", "profile close control renders a clear X");
    assert.equal([...body.querySelectorAll("button")].some(button => button.textContent === "Archive creator"), false);
    const mergeButton = [...body.querySelectorAll("button")].find(button => button.textContent === "Merge");
    assert.ok(mergeButton, "all authenticated view roles may access merge when a matching duplicate exists");
    assert.equal(mergeButton.disabled, true, "the control stays disabled when no matching duplicate is in the directory");
    assert.ok(body.querySelector('[aria-label="View work history for Aanya"]'));
    assert.equal(doc.getElementById("creatorProfilesIncludeArchived"), null, "creator archival is not exposed as a list option");
    search.value = "";
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    for (let attempt = 0; attempt < 40 && !body.textContent.includes("Archived Creator"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(body.textContent, /Archived Creator/, "previously archived profiles remain visible without an archive toggle");
  } finally { close(); }
});

test("granular Creator workflow access locks only the assigned stages", async () => {
  const { window, close } = await openPage({
    creatorViewAccess: true,
    creatorEditAccess: true,
    creatorDecisionAccess: false,
    creatorApproachAccess: true,
    creatorNegotiationAccess: false,
    creatorExecutionAccess: true,
    creatorPaymentAccess: false,
    creatorListInitiallyOpen: true,
    initialCreators: [{ id: "granular-access", name: "Aanya", instagram_username: "aanya", followers_count: "1500" }]
  });
  try {
    const doc = window.document;
    const row = doc.querySelector("#creatorListSummaryBody tr");
    assert.equal(row.querySelector(".creator-decision-status-cell .creator-decision-status-cell button"), null);
    assert.match(row.querySelector(".creator-decision-status-cell").textContent, /Decision locked/);
    const stages = [...row.querySelectorAll(".creator-workflow-status")];
    assert.equal(stages.every(stage => stage.querySelector("svg[aria-hidden='true']")), true);
    assert.equal(stages[0].getAttribute("aria-label"), "Approach not completed");
    assert.equal(stages[0].disabled, false, "Approach is independently controlled by Approach Access");
    assert.equal(stages[1].disabled, true, "Negotiation access is denied");
    assert.equal(stages[2].disabled, true, "Execution waits for the earlier stages");
    assert.equal(stages[3].disabled, true, "Payment access is denied");
  } finally { close(); }
});

test("Creator Information searches saved creators by name and Instagram username", async () => {
  const { window, close } = await openPage({
    initialCreators: [
      { id: "00000000-0000-4000-8000-000000000002", name: "Aanya Kapoor", instagram_username: "aanya_style", followers_count: "1500" },
      { id: "00000000-0000-4000-8000-000000000003", name: "Rohit Sharma", instagram_username: "rohit_creates", followers_count: "2200" }
    ]
  });
  try {
    const doc = window.document;
    const search = doc.getElementById("creatorSearch");
    search.value = "ROHIT_CREATES";
    doc.getElementById("creatorSearchForm").requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 260));
    const cards = [...doc.querySelectorAll(".creator-card")];
    assert.equal(cards.length, 2);
    assert.equal(cards[0].hidden, true);
    assert.equal(cards[1].hidden, false);
    assert.equal(doc.getElementById("creatorCount").textContent, "1 matching creator");
  } finally { close(); }
});

test("Creator search submits partial names, handles and profile links across pages and counts unique creators", async () => {
  const first = { id: "abhra-1", name: "Abhra", instagram_username: "abhra_one", creator_team: "SOCIAL" };
  const second = { id: "abhra-2", name: "Abhra", instagram_username: "abhra_two", creator_team: "MARKETING" };
  const repeat = { ...first, id: "abhra-repeat", name: "Abhra latest", instagram_username: "ABHRA_ONE", created_at: "2026-11-04T10:00:00Z" };
  const unrelated = { id: "other", name: "Rohit", instagram_username: "rohit" };
  const { window, calls, close } = await openPage({ creatorListInitiallyOpen: true, creatorPages: {
    0: { data: [first, unrelated], total: 4, hasMore: true },
    2: { data: [second, repeat], total: 4, hasMore: false }
  } });
  try {
    const doc = window.document;
    const input = doc.getElementById("creatorSearch");
    const form = doc.getElementById("creatorSearchForm");
    const names = () => [...doc.querySelectorAll("#creatorListSummaryBody .creator-list-summary-name")].map(node => node.textContent).sort();
    const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };
    assert.ok(doc.getElementById("creatorListPanel").contains(form));
    input.value = "ab";
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.deepEqual(names(), ["Abhra", "Abhra latest", "Rohit"], "Typing alone does not apply the query");
    for (const query of ["ab", "ABH", " abhr "]) {
      input.value = query;
      form.querySelector("button").click();
      await settle();
      assert.deepEqual(names(), ["Abhra", "Abhra latest"]);
      assert.equal(doc.getElementById("creatorListSummaryCount").textContent, "2 matching creators");
      assert.equal(doc.getElementById("creatorListSummaryMore").hidden, true);
    }
    assert.ok(calls.some(call => call.url.includes("offset=2")), "Fetches matching creators beyond the first page");
    const team = doc.getElementById("creatorTeamFilter");
    team.value = "marketing";
    team.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 260));
    await settle();
    assert.equal(doc.getElementById("creatorListSummaryCount").textContent, "1 matching creator");
    team.value = "all";
    team.dispatchEvent(new window.Event("change", { bubbles: true }));
    for (const query of ["@ABHRA_TWO", "https://www.instagram.com/abhra_two/?igsh=example", "instagram.com/abhra_two/"]) {
      input.value = query;
      form.requestSubmit();
      await settle();
      assert.deepEqual(names(), ["Abhra"]);
      assert.equal(doc.getElementById("creatorListSummaryCount").textContent, "1 matching creator");
    }
    input.value = "missing-name";
    form.requestSubmit();
    await settle();
    assert.deepEqual(names(), []);
    assert.equal(doc.getElementById("creatorListSummaryEmpty").hidden, false);
    input.value = "";
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    await settle();
    assert.deepEqual(names(), ["Abhra", "Abhra latest", "Rohit"]);
    assert.equal(doc.getElementById("creatorListSummaryMore").hidden, true);
  } finally { close(); }
});

test("Creator List always loads creators from both teams", async () => {
  const { window, calls, close } = await openPage({ initialCreators: [
    { id: "00000000-0000-4000-8000-000000000002", name: "Social creator", instagram_username: "social_creator", followers_count: "1500", creator_team: "SOCIAL" },
    { id: "00000000-0000-4000-8000-000000000003", name: "Performance creator", instagram_username: "marketing_creator", followers_count: "1800", creator_team: "MARKETING" }
  ] });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    assert.match(doc.getElementById("creatorListSummaryBody").textContent, /Social creator/);
    assert.match(doc.getElementById("creatorListSummaryBody").textContent, /Performance creator/);
    const allCreatorsCall = calls.find(call => call.url.includes("/api/influencers?") && call.url.includes("team=all"));
    assert.ok(allCreatorsCall);
    assert.match(allCreatorsCall.url, /limit=10/);
  } finally { close(); }
});

test("Creator List previews only the selected creator's forms in workflow order", async () => {
  const creator = {
    id: "00000000-0000-4000-8000-000000000002", creator_profile_id: "00000000-0000-4000-8000-000000000102", name: "Aanya <script>alert(1)</script>", instagram_username: "aanya",
    contact_number: "+91 98765 43210", email: "aanya@example.com", creator_team: "SOCIAL", approach_completed: true,
    approach_concept_idea: "Summer launch", approach_concept_link: "https://example.com/concept", approach_script_link: "https://example.com/script",
    approach_date: "2026-10-01", approached_via: "Email", approach_remarks: "Approved", approach_saved_at: "2026-10-01T10:00:00Z",
    first_quote: { videos: [{ video_cost: "1000", ad_rights_months: "2", ad_rights_amount: "50" }, { video_cost: "2000" }], ad_rights: [{ months: "3", amount: "100" }] },
    quotation: "3450", video_total: "3000", ad_rights_total: "450", negotiation_completed: true, negotiation_decision: "founder_confirmed",
    negotiation_saved_at: "2026-10-02T10:00:00Z", negotiated_rate: "3000", accepted_quotation_number: 2, accepted_quotation_price: "3000",
    negotiation_rounds: [{ quotation_number: 1, quoted_price: "3200", decision: "counter", next_action: "revise", saved_at: "2026-10-02T09:00:00Z" }],
    execution_saved_at: "2026-10-03T10:00:00Z", founder_confirmed_at: "2026-10-02T16:00:00Z", execution_date: "2026-10-03", execution_product_reached_date: "2026-10-04", execution_link: "https://example.com/ad",
    execution_product_cost: "8765.43", execution_delivery_cost: "7654.32", execution_total_cost: "16419.75",
    execution_products: [{ component_name: "Sample Product", quantity: 2, unit_price: "6543.21" }], execution_contract_file_name: "signed.pdf",
    execution_advance: "1000", execution_remaining: "2000", payment_contract_date: "2026-10-05", payment_terms: "10% Advance Given",
    payment_unpaid_date: "2026-10-20", payment_invoice_file_name: "invoice.pdf", payment_invoice_path: "invoices/invoice.pdf",
    execution_contract_path: "contracts/signed.pdf", payment_ad_rights: "100*12=1200",
    payment_ad_rights_invoices: [{ entry_id: "rights-invoice-entry", rate: "999", months: "1", amount: "9876.54", file_name: "rights-invoice-private.pdf", invoice_path: "rights/invoice.pdf" }]
  };
  const otherCreator = { id: "00000000-0000-4000-8000-000000000003", name: "Other creator", instagram_username: "other" };
  const { window, close } = await openPage({ initialCreators: [creator, otherCreator], followups: [{ topic_discussed: "Launch", contacted_at: "2026-10-01", next_followup_at: "2026-10-02", status: "completed", quoted_price: "3000", notes: "Ready" }] });
  const printDom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:5000/creator-forms.html" });
  let printed = false;
  const printWindow = printDom.window;
  printWindow.focus = () => {};
  printWindow.print = () => { printed = true; };
  window.open = () => printWindow;
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    await new Promise(resolve => setImmediate(resolve));
    const row = [...doc.querySelectorAll("#creatorListSummaryBody tr")].find(item => item.textContent.includes("Aanya"));
    assert.ok(row);
    row.lastElementChild.querySelector(".creator-table-action:last-child").click();
    await new Promise(resolve => setTimeout(resolve, 150));
    const report = printDom.window.document;
    const text = report.body.textContent;
    assert.match(text, /Summer launch/);
    assert.match(text, /Video 2/);
    assert.match(text, /AD Rights 1/);
    assert.match(text, /Sample Product/);
    assert.match(text, /Date of negotiation close\s*2026-10-03/);
    assert.doesNotMatch(text, /Date of negotiation close\s*2026-10-02/);
    assert.match(text, /100/);
    assert.match(text, /300/);
    assert.doesNotMatch(text, /8765\.43|7654\.32|16419\.75|6543\.21|9876\.54|rights-invoice-private\.pdf|rights\/invoice\.pdf|999/);
    assert.match(text, /signed\.pdf/);
    assert.match(text, /invoice\.pdf/);
    assert.match(text, /Launch/);
    assert.doesNotMatch(text, /Other creator/);
    assert.equal(report.querySelectorAll("script").length, 0);
    assert.equal(report.querySelector("[data-print-action=print]").textContent, "Print / Save as PDF");
    assert.match(report.querySelector("style").textContent, /@media print/);
    const sectionOrder = ["Creator Information", "Approach", "Negotiation", "Execution", "Payment", "Follow-up History"].map(title => text.indexOf(title));
    assert.deepEqual(sectionOrder, [...sectionOrder].sort((a, b) => a - b));
    report.querySelector("[data-print-action=print]").click();
    assert.equal(printed, true);
  } finally { close(); printDom.window.close(); }
});

test("Creator Forms preview keeps incomplete workflow sections and follows all follow-up pages", async () => {
  const creator = { id: "00000000-0000-4000-8000-000000000002", creator_profile_id: "00000000-0000-4000-8000-000000000102", name: "Incomplete creator", instagram_username: "incomplete" };
  const { window, calls, close } = await openPage({ initialCreators: [creator], followupPages: {
    0: { data: [{ topic_discussed: "First page" }], total: 2, hasMore: true },
    1: { data: [{ topic_discussed: "Second page" }], total: 2, hasMore: false }
  } });
  const printDom = new JSDOM("<!doctype html><html><body></body></html>");
  const printWindow = printDom.window;
  printWindow.focus = () => {};
  printWindow.print = () => {};
  window.open = () => printWindow;
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    await new Promise(resolve => setImmediate(resolve));
    doc.querySelector("#creatorListSummaryBody tr").lastElementChild.querySelector(".creator-table-action:last-child").click();
    await new Promise(resolve => setTimeout(resolve, 150));
    const text = printDom.window.document.body.textContent;
    assert.equal((text.match(/Not completed/g) || []).length, 4);
    assert.match(text, /First page/);
    assert.match(text, /Second page/);
    const historyCalls = calls.filter(call => call.url.includes("/followups?"));
    assert.deepEqual(historyCalls.map(call => call.url), [
      `/api/creator-profiles/${creator.creator_profile_id}/followups?offset=0&limit=50`,
      `/api/creator-profiles/${creator.creator_profile_id}/followups?offset=1&limit=50`
    ]);
    assert.equal(historyCalls.some(call => call.url.startsWith("/api/influencers/")), false);
  } finally { close(); printDom.window.close(); }
});

test("Creator Forms preview fails visibly when follow-up history has no normalized profile mapping", async () => {
  const creator = { id: "00000000-0000-4000-8000-000000000002", name: "Unmapped creator", instagram_username: "unmapped" };
  const { window, calls, close } = await openPage({ initialCreators: [creator] });
  const printDom = new JSDOM("<!doctype html><html><body></body></html>");
  printDom.window.focus = () => {};
  printDom.window.print = () => {};
  window.open = () => printDom.window;
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    await new Promise(resolve => setImmediate(resolve));
    doc.querySelector("#creatorListSummaryBody tr").lastElementChild.querySelector(".creator-table-action:last-child").click();
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.match(printDom.window.document.body.textContent, /Creator profile is unavailable for follow-up history/);
    assert.equal(calls.some(call => /\/api\/influencers\/[^/]+\/followups(?:\?|$)/.test(call.url)), false);
  } finally { close(); printDom.window.close(); }
});

test("Creator decision status does not gate Approach and profile-only actions do not write legacy status", async () => {
  const { window, calls, close } = await openPage({ initialCreators: [
    { id: "00000000-0000-4000-8000-000000000002", name: "Pending creator", instagram_username: "pending_creator", followers_count: "1500" },
    { id: "00000000-0000-4000-8000-000000000003", name: "Already accepted", instagram_username: "already_accepted", followers_count: "1800", quotation_status: "accepted" },
    { id: "00000000-0000-4000-8000-000000000004", name: "Already rejected", instagram_username: "already_rejected", followers_count: "1700", quotation_status: "declined" }
  ] });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    await new Promise(resolve => setImmediate(resolve));
    const pendingRow = [...doc.querySelectorAll("#creatorListSummaryBody tr")].find(row => row.textContent.includes("Pending creator"));
    const acceptedRow = [...doc.querySelectorAll("#creatorListSummaryBody tr")].find(row => row.textContent.includes("Already accepted"));
    assert.ok(pendingRow);
    assert.ok(acceptedRow);
    const rows = [...doc.querySelectorAll("#creatorListSummaryBody tr")];
    assert.equal(rows.at(-1).textContent.includes("Already rejected"), true);
    assert.equal(rows.at(-1).classList.contains("creator-list-row--rejected"), true);
    assert.equal(rows.at(-1).querySelector(".creator-decision-status-cell").textContent.trim(), "Rejected");
    assert.deepEqual([...pendingRow.querySelectorAll(".creator-decision-status-cell .creator-table-action")].map(button => button.textContent), ["Open Work Details"]);
    assert.equal(pendingRow.querySelector(".creator-workflow-status").disabled, false);
    assert.notEqual(pendingRow.querySelector(".creator-workflow-status").title, "Accept this creator in Decision Status before opening Approach");
    assert.equal(acceptedRow.querySelector(".creator-workflow-status").disabled, false);

    pendingRow.querySelector(".creator-table-action").click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.some(call => call.url.endsWith("/quotation-status") && call.options?.method === "PATCH"), false);
    assert.equal(calls.some(call => /\/api\/influencers\/[^/]+\/quotation-status/.test(call.url)), false);
    const acceptedPendingRow = [...doc.querySelectorAll("#creatorListSummaryBody tr")].find(row => row.textContent.includes("Pending creator"));
    assert.equal(acceptedPendingRow.querySelector(".creator-workflow-status").disabled, false);
    const filter = doc.getElementById("creatorStatusFilter");
    filter.value = "rejected";
    filter.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 260));
    assert.equal(doc.querySelectorAll("#creatorListSummaryBody tr").length, 1);
    assert.match(doc.getElementById("creatorListSummaryBody").textContent, /Already rejected/);
  } finally { close(); }
});

test("status filters are work-scoped; profile search does not hide paid, ongoing or rejected creators", async () => {
  const profiles = [
    { id: "paid-profile", name: "Paid creator", instagram_username: "paid_creator", creator_team: "SOCIAL", works: [{ id: "paid-work", title: "Paid work", work_status: "payment_complete" }], _worksLoaded: true },
    { id: "ongoing-profile", name: "Ongoing creator", instagram_username: "ongoing_creator", creator_team: "SOCIAL", works: [{ id: "ongoing-work", title: "Ongoing work", work_status: "approach_complete" }], _worksLoaded: true },
    { id: "rejected-profile", name: "Rejected creator", instagram_username: "rejected_creator", creator_team: "MARKETING", works: [{ id: "rejected-work", title: "Rejected work", work_status: "rejected" }], _worksLoaded: true }
  ];
  const workDirectory = profiles.flatMap(profile => profile.works.map(work => ({ ...work, creator_profile_id: profile.id, creator: profile })));
  const { window, close } = await openPage({ creatorListInitiallyOpen: true, splitProfiles: profiles, workDirectory });
  try {
    const doc = window.document;
    const profileTab = doc.getElementById("heroAddCreatorBtn");
    profileTab.click();
    const profileBody = doc.getElementById("creatorProfilesListBody");
    assert.equal(profileBody.querySelectorAll("tr").length, 3);
    const profilePanel = doc.getElementById("creatorProfilesListPanel");
    assert.equal(profilePanel.querySelector("#creatorStatusFilter"), null);
    assert.equal(profilePanel.querySelector("#creatorWorkflowFilter"), null);
    const displayedCreators = [...profileBody.querySelectorAll("tr")].map(row => row.cells[0].textContent.trim());
    assert.deepEqual(new Set(displayedCreators), new Set(["Paid creator", "Ongoing creator", "Rejected creator"]));

    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Rejected work"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const statusFilter = doc.getElementById("creatorWorkStatusFilter");
    statusFilter.value = "rejected";
    statusFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && doc.getElementById("creatorWorkListBody").textContent.includes("Paid work"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Rejected work/);
    assert.doesNotMatch(doc.getElementById("creatorWorkListBody").textContent, /Paid work|Ongoing work/);
  } finally { close(); }
});

test("Creator List filters by content category and removes the Payment Made filter", async () => {
  const { window, close } = await openPage({
    initialCreators: [
      { id: "00000000-0000-4000-8000-000000000012", name: "Fashion creator", instagram_username: "fashion_creator", followers_count: "1500", content_categories: ["Fashion & Beauty"] },
      { id: "00000000-0000-4000-8000-000000000013", name: "Travel creator", instagram_username: "travel_creator", followers_count: "1600", content_categories: ["Travel"] }
    ]
  });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    assert.equal([...doc.getElementById("creatorStatusFilter").options].some(option => option.value === "payment_made"), false);
    const categoryFilter = doc.getElementById("creatorCategoryFilter");
    assert.ok([...categoryFilter.options].some(option => option.value === "Fashion & Beauty"));
    categoryFilter.value = "Fashion & Beauty";
    categoryFilter.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 260));
    assert.equal(doc.querySelectorAll("#creatorListSummaryBody tr").length, 1);
    assert.match(doc.getElementById("creatorListSummaryBody").textContent, /Fashion creator/);
    assert.equal(doc.getElementById("creatorListSummaryBody").textContent.includes("Travel creator"), false);
  } finally { close(); }
});

test("Creator category filter deduplicates case variants", async () => {
  const { window, close } = await openPage({
    initialCreators: [{
      id: "00000000-0000-4000-8000-000000000014", name: "Lifestyle creator", instagram_username: "lifestyle_creator",
      followers_count: "1500", content_categories: ["Lifestyle", "lifestyle"]
    }]
  });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    const lifestyleOptions = [...doc.getElementById("creatorCategoryFilter").options]
      .filter(option => option.value.toLowerCase() === "lifestyle");
    assert.equal(lifestyleOptions.length, 1);
  } finally { close(); }
});

test("Creator List pagination exposes Previous page after moving forward", async () => {
  const firstPage = Array.from({ length: 10 }, (_, index) => ({
    id: `page-one-${index}`,
    name: `Page one ${index}`,
    instagram_username: `page_one_${index}`,
    followers_count: "100"
  }));
  const { window, close } = await openPage({
    creatorPages: {
      0: { data: firstPage, total: 11, hasMore: true },
      10: { data: [{ id: "page-two", name: "Page two", instagram_username: "page_two", followers_count: "200" }], total: 11, hasMore: false }
    }
  });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    await new Promise(resolve => setImmediate(resolve));
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorListSummaryCount").textContent.includes("11"); attempt++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    const next = doc.getElementById("creatorListSummaryMore");
    const previous = doc.getElementById("creatorListSummaryPrevious");
    assert.equal(next.hidden, false);
    assert.equal(previous.hidden, true);
    next.click();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(previous.hidden, false);
    assert.equal(next.hidden, true);
    assert.match(doc.getElementById("creatorListSummaryBody").textContent, /Page two/);
    previous.click();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(previous.hidden, true);
    assert.equal(next.hidden, false);
    assert.match(doc.getElementById("creatorListSummaryBody").textContent, /Page one 0/);
  } finally { close(); }
});

test("Founder Decision Dashboard shows a pending request count that stays visible when opened", async () => {
  const { window, calls, close } = await openPage({
    creatorApprovalRequests: [
      { id: "pending-approval-visible", request_kind: "PRICE", status: "pending", creator: { name: "Aanya", creator_team: "SOCIAL" }, work: { id: "pending-work-1", work_number: 1, title: "Aanya work", creator_team: "SOCIAL" }, terms_snapshot: { creator_quotation: "25000", our_quotation: "10000" } },
      { id: "pending-approval-visible-2", request_kind: "PRICE", status: "pending", creator: { name: "Rohan", creator_team: "PERFORMANCE" }, work: { id: "pending-work-2", work_number: 2, title: "Rohan work", creator_team: "PERFORMANCE" }, terms_snapshot: { creator_quotation: "30000", our_quotation: "12000" } }
    ]
  });
  try {
    const doc = window.document;
    await new Promise(resolve => setImmediate(resolve));
    const button = doc.getElementById("newCreatorDashboardBtn");
    assert.match(button.textContent, /Founder Decision Dashboard/);
    const badge = doc.getElementById("founderPendingCountBadge");
    for (let attempt = 0; attempt < 30 && badge.textContent !== "2"; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(badge.textContent, "2");
    assert.equal(badge.hidden, false);
    button.click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("founderDecisionQueueBody").textContent.includes("Aanya work"); attempt++) {
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.match(doc.getElementById("founderDecisionQueueBody").textContent, /Aanya work/);
    assert.match(doc.getElementById("founderDecisionQueueBody").textContent, /Rohan work/);
    assert.ok(calls.some(call => call.url.startsWith("/api/creator-approval-requests?")), "the actionable queue uses current approval requests");
    assert.ok(calls.some(call => call.url === "/api/creator-approval-requests/pending-count"), "the tab requests its own lightweight pending count");
    assert.equal(badge.textContent, "2", "opening the dashboard does not clear pending requests");
  } finally { close(); }
});

test("Founder payment approval row keeps invoice and decision controls compact and readable", async () => {
  const invoiceName = "Screenshot 2026-12-21 152645.png";
  const { window, close } = await openPage({ creatorApprovalRequests: [
    {
      id: "payment-approval-layout", request_kind: "PAYMENT", status: "pending",
      creator: { name: "DummyTest" },
      work: { id: "payment-layout-work", work_number: 2, title: "XOXO", assigned_team_member_name: null },
      requested_at: "2026-12-21T09:00:00Z",
      payable: { id: "payment-layout-payable", amount: "10000.00", invoice_files: [{ id: "payment-layout-invoice", file_name: invoiceName }] }
    }
  ] });
  try {
    const doc = window.document;
    doc.getElementById("newCreatorDashboardBtn").click();
    const rowBody = doc.getElementById("founderPayableApprovalBody");
    for (let attempt = 0; attempt < 40 && !rowBody.querySelector("tr"); attempt++) await new Promise(resolve => setImmediate(resolve));
    const row = rowBody.querySelector("tr");
    assert.ok(row);
    const invoiceButton = row.querySelector(".creator-payment-invoice-button");
    assert.equal(invoiceButton.textContent, "Invoice 1");
    assert.equal(invoiceButton.title, `View ${invoiceName}`);
    assert.equal(invoiceButton.getAttribute("aria-label"), `View invoice 1: ${invoiceName}`);
    assert.equal(row.querySelectorAll(".creator-payment-approval-actions > button").length, 3);
    assert.ok(row.querySelector(".creator-payment-approval-actions .creator-button--primary"));
    assert.ok(row.querySelector(".creator-payment-approval-actions .creator-button--danger"));
    assert.match(doc.getElementById("founderPayableApprovalTable").className, /creator-table/);
    assert.match(doc.querySelector("style").textContent, /#founderPayableApprovalTable \{[^}]*table-layout: fixed/s);
  } finally { close(); }
});

test("Founder Decision Dashboard approves one request and keeps the creator's other work pending", async () => {
  const sharedCreator = { id: "creator-shared", name: "Same Creator", creator_team: "PERFORMANCE" };
  const { window, close, calls } = await openPage({
    creatorApprovalRequests: [
      { id: "approval-work-a", request_kind: "PRICE", status: "pending", creator: sharedCreator, work: { id: "work-a", work_number: 11, title: "Gut Health", creator_team: "PERFORMANCE" }, terms_snapshot: { creator_quotation: 25000, our_quotation: 10000 } },
      { id: "approval-work-b", request_kind: "PRICE", status: "pending", creator: sharedCreator, work: { id: "work-b", work_number: 12, title: "Home Finds", creator_team: "PERFORMANCE" }, terms_snapshot: { creator_quotation: 30000, our_quotation: 12000 } }
    ]
  });
  try {
    const doc = window.document;
    doc.getElementById("newCreatorDashboardBtn").click();
    const body = doc.getElementById("founderDecisionQueueBody");
    for (let attempt = 0; attempt < 30 && body.querySelectorAll("tr").length !== 2; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(body.querySelectorAll("tr").length, 2);
    assert.match(body.textContent, /Gut Health/);
    assert.match(body.textContent, /Home Finds/);
    const badge = doc.getElementById("founderPendingCountBadge");
    for (let attempt = 0; attempt < 30 && badge.textContent !== "2"; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(badge.textContent, "2");
    const firstRow = [...body.querySelectorAll("tr")].find(row => row.textContent.includes("Gut Health"));
    firstRow.querySelector("button").parentElement.querySelectorAll("button")[1].click();
    for (let attempt = 0; attempt < 30 && body.querySelectorAll("tr").length !== 1; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(body.querySelectorAll("tr").length, 1);
    assert.doesNotMatch(body.textContent, /Gut Health/);
    assert.match(body.textContent, /Home Finds/);
    const decision = calls.find(call => call.url === "/api/creator-approval-requests/approval-work-a/decision");
    assert.equal(decision.options.method, "PATCH");
    assert.equal(JSON.parse(decision.options.body).action, "approved");
    assert.equal(calls.some(call => call.url === "/api/creator-approval-requests/approval-work-b/decision"), false);
    for (let attempt = 0; attempt < 30 && badge.textContent !== "1"; attempt++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(badge.textContent, "1", "the badge refreshes after a successful decision");
  } finally { close(); }
});

test("Founder Approval shows Ad Rights from the saved Approach quote", async () => {
  const { window, close } = await openPage({ initialCreators: [
    {
      id: "00000000-0000-4000-8000-000000000002",
      name: "Paid Ad Rights creator",
      instagram_username: "paid_ad_rights",
      followers_count: "1500",
      quotation: "13000.00",
      ad_rights_total: "3000.00",
      first_quote: { videos: [{ video_cost: "10000.00", ad_rights_months: null, ad_rights_amount: null }], ad_rights: [{ months: "3", amount: "1000.00" }] },
      negotiation_decision: "awaiting_founder_confirmation"
    },
    {
      id: "00000000-0000-4000-8000-000000000003",
      name: "No Ad Rights creator",
      instagram_username: "no_ad_rights",
      followers_count: "1800",
      quotation: "10000.00",
      ad_rights_total: "0.00",
      first_quote: { videos: [{ video_cost: "10000.00", ad_rights_months: null, ad_rights_amount: null }], ad_rights: [] },
      negotiation_decision: "above_closing_rate",
      negotiation_next_action: "send_request_to_anshul"
    }
  ] });
  try {
    const doc = window.document;
    doc.getElementById("ongoingDealsBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(doc.getElementById("ongoingDealsTable").querySelector("thead").textContent, /Creator Quotation.*Ad Rights.*Our Quotation Limit/);
    const rows = [...doc.querySelectorAll("#ongoingDealsBody tr")];
    assert.equal(rows.length, 2);
    const rowFor = name => rows.find(row => row.cells[0].textContent === name);
    assert.equal(rowFor("Paid Ad Rights creator").cells[5].textContent, "Yes");
    assert.equal(rowFor("No Ad Rights creator").cells[5].textContent, "No");
  } finally { close(); }
});

test("Founder Approval hydrates the original Approach quote when the list row is incomplete", async () => {
  const id = "00000000-0000-4000-8000-000000000009";
  const listCreator = { id, name: "Hydrated creator", instagram_username: "hydrated", followers_count: "1500", negotiation_decision: "awaiting_founder_confirmation" };
  const fullCreator = { ...listCreator, quotation: "10000.00", video_total: "7000.00", ad_rights_total: "3000.00", first_quote: {
    videos: [{ video_cost: "7000", ad_rights_months: null, ad_rights_amount: null }], ad_rights: [{ months: "3", amount: "1000" }]
  } };
  const { window, close } = await openPage({ initialCreators: [listCreator], creatorDetails: { [id]: fullCreator } });
  try {
    const doc = window.document;
    doc.getElementById("ongoingDealsBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    const row = doc.querySelector("#ongoingDealsBody tr");
    assert.equal(row.cells[4].textContent.includes("₹10,000"), true);
    assert.equal(row.cells[6].textContent, "₹3,000");
    row.cells[4].querySelector(".creator-table-info").focus();
    assert.deepEqual([...row.cells[4].querySelectorAll(".negotiation-history-value")].map(node => node.textContent), ["₹7,000", "₹3,000"]);
  } finally { close(); }
});

test("Founder Approval First Quote info shows original costs, quote fallbacks, zeroes and missing data only in ongoing view", async () => {
  const pending = { negotiation_decision: "awaiting_founder_confirmation", quotation: "13000.00", accepted_quotation_price: "3000.00" };
  const { window, close } = await openPage({ initialCreators: [
    { ...pending, id: "saved", name: "Saved totals", video_total: "10000.00", ad_rights_total: "3000.00", payment_ad_rights_total: "999.00",
      first_quote: { videos: [{ video_cost: "1" }], ad_rights: [{ months: "1", amount: "2" }] } },
    { ...pending, id: "fallback", name: "Saved rows", video_total: null, ad_rights_total: null,
      first_quote: { videos: [{ video_cost: "7000", ad_rights_months: "2", ad_rights_amount: "500" }, { video_cost: "3000" }], ad_rights: [{ months: "4", amount: "500" }] } },
    { ...pending, id: "zero", name: "Recorded zero", video_total: "0.00", ad_rights_total: 0 },
    { ...pending, id: "missing", name: "Not recorded" },
    { ...pending, id: "empty", name: "Empty quote", first_quote: { videos: [{ video_cost: null }], ad_rights: [] } },
    { ...pending, id: "accepted", name: "Accepted creator", negotiation_decision: "founder_confirmed", negotiation_completed: true }
  ] });
  try {
    const doc = window.document;
    doc.getElementById("ongoingDealsBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    const rows = [...doc.querySelectorAll("#ongoingDealsBody tr")];
    assert.equal(rows.length, 5);
    const expectedByCreator = new Map([
      ["Saved totals", ["₹10,000", "₹3,000"]],
      ["Saved rows", ["₹10,000", "₹3,000"]],
      ["Recorded zero", ["₹0", "₹0"]],
      ["Not recorded", ["Not recorded", "Not recorded"]],
      ["Empty quote", ["Not recorded", "Not recorded"]]
    ]);
    for (const row of rows) {
      const expected = expectedByCreator.get(row.cells[0].textContent);
      assert.ok(expected, `Unexpected Founder Approval row: ${row.cells[0].textContent}`);
      const cell = row.cells[4];
      const button = cell.querySelector("button.creator-table-info");
      assert.ok(button);
      assert.equal(button.type, "button");
      button.focus();
      assert.equal(doc.activeElement, button);
      const tooltip = doc.getElementById(button.getAttribute("aria-describedby"));
      assert.equal(button.nextElementSibling, tooltip);
      assert.equal(tooltip.getAttribute("role"), "tooltip");
      assert.equal(tooltip.classList.contains("creator-contact-hover"), true);
      assert.equal(tooltip.classList.contains("creator-contact-hover--viewport"), true);
      assert.deepEqual([...tooltip.querySelectorAll(".negotiation-history-label")].map(node => node.textContent), ["Video cost:", "ADRights Cost:"]);
      assert.deepEqual([...tooltip.querySelectorAll(".negotiation-history-value")].map(node => node.textContent), expected);
    }
    const savedTotalsRow = rows.find(row => row.cells[0].textContent === "Saved totals");
    assert.ok(savedTotalsRow);
    assert.doesNotMatch(savedTotalsRow.cells[4].textContent, /999/);
    doc.getElementById("acceptedDealsBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.querySelector("#acceptedDealsBody td:nth-child(5) .creator-table-info"), null);
    assert.ok(doc.querySelector('#acceptedDealsBody button[title="Show negotiation history"]'));
  } finally { close(); }
});

test("Creator workspace switches between the normalized profile directory and Work List tabs", async () => {
  const profile = { id: "profile-tabs", name: "Aanya", instagram_username: "aanya", creator_team: "SOCIAL", works: [], _worksLoaded: true };
  const work = { id: "work-tabs", creator_profile_id: profile.id, creator: profile, title: "Aanya campaign", work_status: "approach_complete" };
  const { window, close } = await openPage({ splitProfiles: [profile], workDirectory: [work] });
  try {
    const doc = window.document;
    const profileTab = doc.getElementById("heroAddCreatorBtn");
    const workTab = doc.getElementById("createWorkTabBtn");
    assert.equal(doc.getElementById("creatorDirectoryTab").hidden, true, "retired right-side directory tab is not exposed");
    assert.equal(doc.getElementById("creatorProfilesListPanel").hidden, true);
    assert.equal(doc.getElementById("createWorkPanel").hidden, false, "Work List is the landing panel");

    profileTab.click();
    assert.equal(doc.getElementById("creatorProfilesListPanel").hidden, false);
    assert.equal(doc.getElementById("createWorkPanel").hidden, true);
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorProfilesListBody").textContent.includes("Aanya"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(doc.getElementById("creatorProfilesListBody").textContent, /Aanya/);

    workTab.click();
    assert.equal(doc.getElementById("creatorProfilesListPanel").hidden, true);
    assert.equal(doc.getElementById("createWorkPanel").hidden, false);
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Aanya campaign"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 30 && ![...doc.querySelectorAll("#creatorWorkListBody .creator-work-assignee-select option")].some(option => option.textContent === "Sam"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Aanya campaign/);
  } finally { close(); }
});
test("legacy Creator List rows use explicit work-scoped Approach draft saves", async () => {
  const creator = {
    id: "creator-approach-autosave", approach_creator_work_id: "work-approach-autosave", name: "Approach Draft Creator",
    instagram_username: "approach_draft_creator", followers_count: "1000", approach_completed: false
  };
  const { window, calls, close } = await openPage({ initialCreators: [creator], creatorListInitiallyOpen: true, creatorApproachAccess: true });
  try {
    const doc = window.document;
    for (let attempt = 0; attempt < 40 && !doc.querySelector("#creatorListSummaryBody .creator-workflow-status"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const approachButton = doc.querySelector("#creatorListSummaryBody .creator-workflow-status");
    assert.ok(approachButton);
    approachButton.click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("approachDialog").open; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const concept = doc.getElementById("approachConceptIdea");
    assert.equal(doc.getElementById("approachDialog").open, true);
    assert.equal(doc.querySelector("#approachDialog .creator-workflow-nav"), null, "Approach does not show stage arrows or suggest an approval transition");
    concept.value = "A concept saved explicitly";
    concept.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 800));
    assert.equal(calls.some(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT"), false, "typing and idle time do not save Approach drafts");
    assert.equal(calls.some(call => call.url.endsWith("/approach") && call.options?.method === "POST"), false);
    assert.match(doc.getElementById("approachSaveDate").textContent, /Unsaved Approach draft changes/);
    doc.getElementById("saveApproachDraftBtn").click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const explicitSave = calls.find(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT");
    assert.ok(explicitSave);
    assert.equal(explicitSave.options.body.get("concept_idea"), "A concept saved explicitly");
    for (let attempt = 0; attempt < 40 && doc.getElementById("saveApproachDraftBtn").disabled; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    let confirmCalls = 0;
    window.confirm = () => { confirmCalls += 1; return true; };
    const remarks = doc.getElementById("approachRemarks");
    remarks.value = "Save before leaving";
    remarks.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.match(doc.getElementById("approachSaveDate").textContent, /^Unsaved Approach draft changes/);
    doc.getElementById("cancelApproachBtn").click();
    for (let attempt = 0; attempt < 40 && doc.getElementById("approachDialog").open; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.equal(confirmCalls, 1, "closing with unsaved Approach edits should ask before leaving");
    assert.equal(calls.filter(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT").length, 1, "closing discards only after confirmation and sends no draft request");
    assert.equal(doc.getElementById("approachDialog").open, false);
  } finally { close(); }
});

test("explicitly saved Approach and Execution drafts survive a fresh page load", async () => {
  const profile = { id: "profile-reload-drafts", name: "Reload Draft Creator", instagram_username: "reload_drafts" };
  const legacyCreator = {
    id: "legacy-reload-drafts", approach_creator_work_id: "work-reload-drafts", name: profile.name,
    instagram_username: profile.instagram_username, followers_count: "1000", approach_completed: false
  };
  const work = {
    id: "work-reload-drafts", creator_profile_id: profile.id, creator: profile, title: "Reload draft work",
    work_status: "negotiation_complete", accepted_offer_id: "offer-reload-drafts", founder_decision: "approved"
  };
  const options = {
    initialCreators: [legacyCreator], creatorListInitiallyOpen: true, creatorApproachAccess: true,
    workDirectory: [work], workDetails: { [work.id]: work }
  };
  const draftStore = {};
  const first = await openPage({ ...options, draftStore });
  try {
    const doc = first.window.document;
    for (let attempt = 0; attempt < 50 && !doc.querySelector("#creatorListSummaryBody .creator-workflow-status"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    doc.querySelector("#creatorListSummaryBody .creator-workflow-status").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("approachDialog").open; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const concept = doc.getElementById("approachConceptIdea");
    concept.value = "Saved before reload";
    concept.dispatchEvent(new first.window.Event("input", { bubbles: true }));
    doc.getElementById("saveApproachDraftBtn").click();
    for (let attempt = 0; attempt < 60 && !first.calls.some(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(first.calls.some(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT"));

    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('#creatorHistoryDialog input[type="url"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const executionLink = doc.querySelector('#creatorHistoryDialog input[type="url"]');
    executionLink.value = "https://example.com/reloaded-execution";
    executionLink.dispatchEvent(new first.window.Event("input", { bubbles: true }));
    [...doc.querySelectorAll("#creatorHistoryDialog button")].find(button => button.textContent.toLowerCase() === "save execution draft").click();
    for (let attempt = 0; attempt < 60 && !first.calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(first.calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT"));
  } finally { first.close(); }

  const second = await openPage({ ...options, draftStore });
  try {
    const doc = second.window.document;
    for (let attempt = 0; attempt < 50 && !doc.querySelector("#creatorListSummaryBody .creator-workflow-status"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    doc.querySelector("#creatorListSummaryBody .creator-workflow-status").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("approachDialog").open; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(doc.getElementById("approachConceptIdea").value, "Saved before reload");

    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && doc.querySelector('#creatorHistoryDialog input[type="url"]')?.value !== "https://example.com/reloaded-execution"; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(doc.querySelector('#creatorHistoryDialog input[type="url"]').value, "https://example.com/reloaded-execution");
  } finally { second.close(); }
});

test("beforeunload warns for pending Approach edits and unuploaded communication files", async () => {
  const creator = {
    id: "creator-approach-unload", approach_creator_work_id: "work-approach-unload", name: "Unload Approach Creator",
    instagram_username: "unload_approach", followers_count: "1000", approach_completed: false
  };
  const { window, calls, close } = await openPage({ initialCreators: [creator], creatorListInitiallyOpen: true, creatorApproachAccess: true });
  try {
    const doc = window.document;
    for (let attempt = 0; attempt < 50 && !doc.querySelector("#creatorListSummaryBody .creator-workflow-status"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    doc.querySelector("#creatorListSummaryBody .creator-workflow-status").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("approachDialog").open; attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    const concept = doc.getElementById("approachConceptIdea");
    concept.value = "Pending Approach edit";
    concept.dispatchEvent(new window.Event("input", { bubbles: true }));
    const pendingEditUnload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(pendingEditUnload);
    assert.equal(pendingEditUnload.defaultPrevented, true, "unload is blocked while explicit Approach changes remain unsaved");
    assert.equal(calls.some(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT"), false, "idle time does not save Approach edits");
    doc.getElementById("saveApproachDraftBtn").click();
    for (let attempt = 0; attempt < 80 && !/Draft saved at:/.test(doc.getElementById("approachSaveDate").textContent); attempt++) await new Promise(resolve => setTimeout(resolve, 25));
    assert.ok(calls.some(call => call.url.endsWith("/approach-draft") && call.options?.method === "PUT"));
    const savedEditUnload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(savedEditUnload);
    assert.equal(savedEditUnload.defaultPrevented, false, "saved Approach edits no longer prompt");

    const fileInput = doc.getElementById("approachCommunicationFiles");
    Object.defineProperty(fileInput, "files", { configurable: true, value: [new window.File(["proof"], "proof.png", { type: "image/png" })] });
    fileInput.dispatchEvent(new window.Event("change", { bubbles: true }));
    const pendingFileUnload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(pendingFileUnload);
    assert.equal(pendingFileUnload.defaultPrevented, true, "selected communication evidence warns until explicitly uploaded");
  } finally { close(); }
});

test("beforeunload warns for pending Execution edits and unuploaded contract files", async () => {
  const profile = { id: "profile-execution-unload", name: "Unload Execution Creator", instagram_username: "unload_execution" };
  const work = {
    id: "work-execution-unload", creator_profile_id: profile.id, creator: profile, title: "Unload execution work",
    work_status: "negotiation_complete", accepted_offer_id: "offer-execution-unload", founder_decision: "approved"
  };
  const { window, calls, close } = await openPage({ workDirectory: [work], workDetails: { [work.id]: work } });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('#creatorHistoryDialog input[type="url"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    const executionLink = doc.querySelector('#creatorHistoryDialog input[type="url"]');
    executionLink.value = "https://example.com/pending-execution";
    executionLink.dispatchEvent(new window.Event("input", { bubbles: true }));
    const pendingEditUnload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(pendingEditUnload);
    assert.equal(pendingEditUnload.defaultPrevented, true, "unload is blocked while unsaved Execution edits are present");
    [...executionLink.closest("form").querySelectorAll("button")].find(button => button.textContent.toLowerCase() === "save execution draft").click();
    for (let attempt = 0; attempt < 80 && !executionLink.closest("form").querySelector('[role="status"]').textContent.includes("Draft saved."); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT"));
    const savedEditUnload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(savedEditUnload);
    assert.equal(savedEditUnload.defaultPrevented, false, "saved Execution edits no longer prompt");

    const contracts = doc.querySelector('[aria-label="Final contract files"]');
    Object.defineProperty(contracts, "files", { configurable: true, value: [new window.File(["contract"], "contract.pdf", { type: "application/pdf" })] });
    contracts.dispatchEvent(new window.Event("change", { bubbles: true }));
    const pendingFileUnload = new window.Event("beforeunload", { cancelable: true });
    window.dispatchEvent(pendingFileUnload);
    assert.equal(pendingFileUnload.defaultPrevented, true, "selected contracts warn until explicitly uploaded");
    const executionSection = contracts.closest('details[data-work-stage="execution"]');
    const draftSave = [...contracts.closest("form").querySelectorAll("button")].find(button => button.textContent.toLowerCase() === "save execution draft");
    draftSave.click();
    for (let attempt = 0; attempt < 80 && !contracts.closest("form").querySelector('[role="status"]').textContent.includes("Draft saved."); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const contractUpload = [...contracts.closest("form").querySelectorAll("button")].find(button => button.textContent === "Upload selected contracts");
    contractUpload.click();
    for (let attempt = 0; attempt < 80 && !executionSection.textContent.includes("contract.pdf"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(executionSection.open, true, "contract upload leaves Execution expanded");
    assert.match(executionSection.textContent, /contract\.pdf/, "uploaded file appears immediately in the open Execution panel");
    assert.equal(calls.filter(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT").length, 2, "uploading contracts does not trigger another draft save");
  } finally { close(); }
});

test("legacy Creator List disables Approach when no exact work mapping exists", async () => {
  const { window, calls, close } = await openPage({
    initialCreators: [{
      id: "unmapped-approach-row", approach_creator_work_id: null,
      name: "Unmapped Approach Creator", instagram_username: "unmapped_approach_creator"
    }],
    creatorListInitiallyOpen: true,
    creatorApproachAccess: true
  });
  try {
    const button = window.document.querySelector("#creatorListSummaryBody .creator-workflow-status");
    assert.ok(button);
    assert.equal(button.disabled, true);
    assert.match(button.getAttribute("aria-label"), /no exact work is linked; open a specific work from Work List/i);
    assert.match(button.title, /No exact work is linked/);
    assert.equal(calls.some(call => call.url.endsWith("/api/influencers/unmapped-approach-row/approach")), false);
  } finally { close(); }
});

test("Retired Negotiation, Execution and Payment dialogs stay closed while the modern Work List offers active actions", async () => {
  await assertModernWorkListReplacesLegacyWorkflowUI();
});























test.skip("Payment AD Rights saves the optional pair, restores it and includes the extra once in Execution totals", async () => {
  const creator = savedExecutionCreator();
  const originalQuote = JSON.stringify(creator.first_quote);
  const { window, calls, close } = await openPage({
    initialCreators: [creator], paymentAdRightsReady: true,
    paymentSaveResults: [{ payment_ad_rights_rate: "200.10", payment_ad_rights_months: 2, payment_ad_rights_total: "400.20", execution_total_cost: "1475.20", execution_remaining: "1300.20" }]
  });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
    const section = doc.getElementById("creatorPaymentAdRightsSection");
    const rate = doc.querySelector("[data-ad-rights-rate]");
    const months = doc.querySelector("[data-ad-rights-months]");
    assert.equal(section.closest("form").id, "creatorPaymentForm");
    assert.equal(section.hidden, false);
    assert.equal(section.querySelector("h3").textContent, "AD Rights Rate");
    assert.equal(doc.querySelector("[data-ad-rights-total]").readOnly, true);
    assert.equal(rate.required, false);
    assert.equal(months.required, false);
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "0.00");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "900.00");
    rate.value = "200.10";
    months.value = "2";
    months.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "400.20");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "1300.20");
    assert.equal(doc.getElementById("creatorPaymentQuotation").value, "1000.00");
    assert.equal(doc.getElementById("creatorPaymentTerms").value, "10% Advance Given");
    doc.getElementById("creatorPaymentForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    const paymentCall = calls.find(call => call.url.endsWith("/payment"));
    assert.ok(paymentCall);
    assert.equal(paymentCall.options.body.get("ad_rights_rate"), "200.10");
    assert.equal(paymentCall.options.body.get("ad_rights_months"), "2");
    assert.equal(paymentCall.options.body.has("ad_rights_total"), false);
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(rate.value, "200.10");
    assert.equal(months.value, "2");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "1300.20");
    doc.getElementById("paymentPrevBtn").click();
    assert.equal(doc.getElementById("paymentAdRightsCost").readOnly, true);
    assert.equal(doc.getElementById("paymentAdRightsCost").value, "400.20");
    assert.equal(doc.getElementById("paymentTotalCost").value, "1475.20");
    assert.equal(doc.getElementById("paymentRemainingAmount").value, "1300.20");
    assert.equal(doc.getElementById("paymentCreatorCost").value, "1000.00");
    assert.equal(creator.accepted_quotation_price, "1000.00");
    assert.equal(JSON.stringify(creator.first_quote), originalQuote);
    assert.equal(creator.ad_rights_total, "500.00");
    await new Promise(resolve => setImmediate(resolve));
  } finally { close(); }
});

test.skip("Payment AD Rights survives Execution edits and reloads, and clearing both fields removes only the extra", async () => {
  const creator = savedExecutionCreator({ payment_ad_rights_rate: "100.25", payment_ad_rights_months: 3,
    payment_ad_rights_total: "300.75", execution_total_cost: "1375.75", execution_remaining: "1200.75" });
  const { window, calls, close } = await openPage({
    initialCreators: [creator], paymentAdRightsReady: true,
    executionSaveResults: [{ execution_delivery_cost: "35.00", execution_advance: "200.00", execution_total_cost: "1385.75", execution_remaining: "1100.75" }],
    paymentSaveResults: [{ payment_ad_rights_rate: null, payment_ad_rights_months: null, payment_ad_rights_total: "0.00", execution_total_cost: "1085.00", execution_remaining: "800.00" }]
  });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.querySelector("[data-ad-rights-rate]").value, "100.25");
    assert.equal(doc.querySelector("[data-ad-rights-months]").value, "3");
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "300.75");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "1200.75");
    doc.getElementById("paymentPrevBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    doc.getElementById("paymentAdvanceAmount").value = "1100";
    doc.getElementById("paymentForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.some(call => call.url.endsWith("/execution")), false);
    assert.match(doc.getElementById("paymentFormError").textContent, /less than.*accepted quotation/);
    doc.getElementById("paymentDeliveryCost").value = "35";
    doc.getElementById("paymentAdvanceAmount").value = "200";
    doc.getElementById("paymentAdvanceAmount").dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.equal(doc.getElementById("paymentTotalCost").value, "1385.75");
    assert.equal(doc.getElementById("paymentRemainingAmount").value, "1100.75");
    doc.getElementById("paymentForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    const executionCall = calls.find(call => call.url.endsWith("/execution"));
    assert.ok(executionCall);
    assert.equal(executionCall.options.body.get("advance"), "200");
    assert.equal(executionCall.options.body.has("ad_rights_rate"), false);
    doc.getElementById("executionNextBtn").click();
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "1100.75");
    assert.equal(doc.getElementById("creatorPaymentTerms").value, "20% Advance Given");
    doc.querySelector("[data-ad-rights-rate]").value = "";
    doc.querySelector("[data-ad-rights-months]").value = "";
    doc.querySelector("[data-ad-rights-months]").dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "0.00");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "800.00");
    doc.getElementById("creatorPaymentForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    const paymentCall = calls.find(call => call.url.endsWith("/payment"));
    assert.ok(paymentCall);
    assert.equal(paymentCall.options.body.get("ad_rights_rate"), "");
    assert.equal(paymentCall.options.body.get("ad_rights_months"), "");
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[2].click();
    assert.equal(doc.getElementById("paymentAdRightsCost").value, "0.00");
    assert.equal(doc.getElementById("paymentTotalCost").value, "1085.00");
    assert.equal(doc.getElementById("paymentRemainingAmount").value, "800.00");
  } finally { close(); }
  const reloaded = await openPage({ initialCreators: [creator], paymentAdRightsReady: true });
  try {
    const doc = reloaded.window.document;
    doc.getElementById("creatorDirectoryTab").click();
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.querySelector("[data-ad-rights-rate]").value, "");
    assert.equal(doc.querySelector("[data-ad-rights-months]").value, "");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "800.00");
    assert.equal(doc.getElementById("creatorPaymentQuotation").value, "1000.00");
  } finally { reloaded.close(); }
});

test.skip("Payment AD Rights rejects incomplete or invalid pairs and accepts zero rate with the maximum whole months", async () => {
  const { window, calls, close } = await openPage({ initialCreators: [savedExecutionCreator()], paymentAdRightsReady: true });
  try {
    const doc = window.document;
    doc.getElementById("creatorDirectoryTab").click();
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
    const rate = doc.querySelector("[data-ad-rights-rate]");
    const months = doc.querySelector("[data-ad-rights-months]");
    const form = doc.getElementById("creatorPaymentForm");
    // Even a caller bypassing native validity must not send an invalid pair.
    form.reportValidity = () => true;
    for (const [rateValue, monthsValue] of [["25", ""], ["", "2"], ["-1", "2"], ["1.001", "2"], ["1", "0"], ["1", "1.5"], ["1", "2147483648"], ["1e2", "2"], ["9999999999.99", "2"]]) {
      rate.value = rateValue;
      months.value = monthsValue;
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(calls.some(call => call.url.endsWith("/payment")), false, `${rateValue}/${monthsValue} must not save`);
      assert.equal(rate.checkValidity() && months.checkValidity(), false);
    }
    rate.value = "0.29";
    months.value = "3";
    months.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "0.87");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "900.87");
    rate.value = "0";
    months.value = "2147483647";
    months.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.equal(rate.checkValidity(), true);
    assert.equal(months.checkValidity(), true);
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "0.00");
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    const saveCall = calls.find(call => call.url.endsWith("/payment"));
    assert.ok(saveCall);
    assert.equal(saveCall.options.body.get("ad_rights_rate"), "0");
    assert.equal(saveCall.options.body.get("ad_rights_months"), "2147483647");
  } finally { close(); }
});

test.skip("Payment AD Rights capability absent or unavailable preserves the existing Payment save", async t => {
  for (const ready of [false, null]) await t.test(ready === null ? "endpoint unavailable" : "schema not ready", async () => {
    const { window, calls, close } = await openPage({ initialCreators: [savedExecutionCreator()], paymentAdRightsReady: ready });
    try {
      const doc = window.document;
      doc.getElementById("creatorDirectoryTab").click();
      doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
      assert.equal(doc.getElementById("creatorPaymentAdRightsSection").hidden, true);
      assert.equal(doc.querySelector("[data-ad-rights-rate]").disabled, true);
      assert.equal(doc.querySelector("[data-ad-rights-months]").disabled, true);
      doc.getElementById("creatorPaymentForm").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
      await new Promise(resolve => setImmediate(resolve));
      const saveCall = calls.find(call => call.url.endsWith("/payment"));
      assert.ok(saveCall);
      assert.equal(saveCall.options.body.has("ad_rights_rate"), false);
      assert.equal(saveCall.options.body.has("ad_rights_months"), false);
      assert.equal(doc.getElementById("creatorPaymentDialog").open, false);
    } finally { close(); }
  });
});

test.skip("Payment AD Rights late capability response reveals saved inputs without clearing the charge", async () => {
  let resolveAvailability;
  const availability = new Promise(resolve => { resolveAvailability = resolve; });
  const { window, calls, close } = await openPage({
    initialCreators: [savedExecutionCreator({ payment_ad_rights_rate: "100.25", payment_ad_rights_months: 3, payment_ad_rights_total: "300.75", execution_remaining: "1200.75" })],
    paymentAdRightsReady: availability
  });
  try {
    const doc = window.document;
    assert.ok(calls.some(call => call.url === "/api/influencers/payment-ad-rights/availability"));
    doc.getElementById("creatorDirectoryTab").click();
    doc.querySelectorAll("#creatorListSummaryBody .creator-workflow-status")[3].click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.getElementById("creatorPaymentAdRightsSection").hidden, true);
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "1200.75");
    resolveAvailability(true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.getElementById("creatorPaymentAdRightsSection").hidden, false);
    assert.equal(doc.querySelector("[data-ad-rights-rate]").disabled, false);
    assert.equal(doc.querySelector("[data-ad-rights-rate]").value, "100.25");
    assert.equal(doc.querySelector("[data-ad-rights-months]").value, "3");
    assert.equal(doc.querySelector("[data-ad-rights-total]").value, "300.75");
    assert.equal(doc.getElementById("creatorUnpaidAmount").value, "1200.75");
  } finally { resolveAvailability(false); close(); }
});



test("retired Instagram Founders Dashboard stays closed for every role", async () => {
  const { window, calls, close } = await openPage({ founderDashboardAccess: true });
  try {
    const doc = window.document;
    assert.equal(doc.getElementById("partnershipDashboardTab").hidden, true);
    assert.equal(doc.getElementById("creatorPartnershipView").hidden, true);
    doc.getElementById("partnershipDashboardTab").dispatchEvent(new window.Event("click", { bubbles: true }));
    assert.equal(doc.getElementById("creatorPartnershipView").hidden, true);
    assert.equal(calls.some(call => call.url.includes("/api/influencers/team-negotiations") || call.url.includes("/api/influencers/metrics")), false);
  } finally { close(); }
});

test("Instagram Creator Access users see but cannot use Founder Approval", async () => {
  const { window, close } = await openPage({ userRole: "NON_ADMIN", canSaveCreators: true });
  try {
    const doc = window.document;
    const founderApproval = doc.getElementById("ongoingDealsBtn");
    const acceptedDeals = doc.getElementById("acceptedDealsBtn");
    assert.equal(founderApproval.hidden, true);
    assert.equal(founderApproval.disabled, true);
    assert.equal(founderApproval.getAttribute("aria-disabled"), "true");
    assert.match(founderApproval.title, /only be used by the Founder/);
    assert.equal(doc.getElementById("ongoingDealsPanel").hidden, true);
    assert.equal(acceptedDeals.hidden, false);
    assert.equal(acceptedDeals.disabled, false);
    acceptedDeals.click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.getElementById("acceptedDealsPanel").hidden, false);
    founderApproval.click();
    assert.equal(doc.getElementById("ongoingDealsPanel").hidden, true);
  } finally { close(); }
});

test("Retired team negotiation dashboard is absent; modern Work List counter actions remain available", async () => {
  await assertModernWorkListReplacesLegacyWorkflowUI();
});

test("review validates required inputs, previews only in memory and never sends a write", async () => {
  const { window, calls, close } = await openPage();
  try {
    const doc = window.document;
    openAddCreatorProfileDialog(doc);
    assert.equal(doc.getElementById("creatorForm").checkValidity(), false);
    doc.getElementById("name").value = "Jules Creator";
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/jules/";
    fillRequiredCreatorFields(doc, "safe_handle");
    doc.getElementById("followersCount").value = "1500";
    doc.getElementById("previouslyWorked").value = "false";
    assert.equal(doc.getElementById("creatorForm").checkValidity(), true);
    doc.getElementById("reviewCreatorBtn").click();
    assert.match(doc.getElementById("creatorPreview").textContent, /Jules Creator/);
    assert.match(doc.getElementById("creatorPreview").textContent, /1,500/);
    assert.ok(calls.every(call => !call.options || !call.options.method || call.options.method === "GET"));
  } finally { close(); }
});

test("creator preview preserves follower counts beyond JavaScript's safe integer range", async () => {
  const { window, close } = await openPage();
  try {
    const doc = window.document;
    openAddCreatorProfileDialog(doc);
    doc.getElementById("name").value = "Jules Creator";
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/jules/";
    fillRequiredCreatorFields(doc, "aanya");
    doc.getElementById("followersCount").value = "9007199254740993";
    doc.getElementById("previouslyWorked").value = "false";
    doc.getElementById("reviewCreatorBtn").click();
    assert.match(doc.getElementById("creatorPreview").textContent, new RegExp(BigInt("9007199254740993").toLocaleString("en-IN")));
  } finally { close(); }
});

test("preview renders user text without treating it as HTML", async () => {
  const { window, close } = await openPage();
  try {
    const doc = window.document;
    openAddCreatorProfileDialog(doc);
    doc.getElementById("name").value = '<img src=x onerror=alert(1)>';
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/safe_handle/";
    fillRequiredCreatorFields(doc);
    doc.getElementById("followersCount").value = "10";
    doc.getElementById("previouslyWorked").value = "true";
    doc.getElementById("reviewCreatorBtn").click();
    assert.match(doc.getElementById("creatorPreview").textContent, /<img src=x/);
    assert.equal(doc.querySelector("#creatorPreview img"), null);
  } finally { close(); }
});

test("Save Creator sends the reusable profile and then reloads the profile list", async () => {
  const { window, calls, close } = await openPage();
  try {
    const doc = window.document;
    openAddCreatorProfileDialog(doc);
    doc.getElementById("name").value = " Aanya ";
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/Aanya/";
    fillRequiredCreatorFields(doc, "aanya");
    doc.getElementById("followersCount").value = "9007199254740993";
    doc.getElementById("previouslyWorked").value = "false";
    doc.getElementById("saveCreatorBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    const write = calls.find(call => call.url === "/api/creator-profiles" && call.options?.method === "POST");
    assert.ok(write, "Save button must send a POST to the profile API");
    const body = JSON.parse(write.options.body);
    assert.equal(body.instagram_username, "aanya");
    assert.equal(body.followers_count, "9007199254740993");
    for (let attempt = 0; attempt < 50 && (!doc.getElementById("creatorDialog").hidden || !doc.getElementById("creatorProfilesListBody").textContent.includes("Aanya")); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(doc.getElementById("creatorError").textContent, "");
    assert.equal(doc.getElementById("creatorDialog").hidden, true);
    assert.match(doc.getElementById("creatorProfilesListBody").textContent, /Aanya/);
  } finally { close(); }
});

test("Save Creator accepts a blank display name and links additional Instagram accounts", async () => {
  const { window, calls, close } = await openPage();
  try {
    const doc = window.document;
    openAddCreatorProfileDialog(doc);
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/aanya/";
    fillRequiredCreatorFields(doc, "aanya");
    doc.getElementById("followersCount").value = "100";
    doc.getElementById("previouslyWorked").value = "false";
    doc.getElementById("additionalInstagramUsernames").value = "aanya.performance\n@aanya.social";
    doc.getElementById("saveCreatorBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));
    const accountWrites = calls.filter(call => /\/accounts$/.test(call.url) && call.options?.method === "POST");
    assert.deepEqual(accountWrites.map(call => JSON.parse(call.options.body).instagram_username), ["aanya.performance", "aanya.social"]);
    const profileWrite = calls.find(call => call.url === "/api/creator-profiles" && call.options?.method === "POST");
    assert.equal(JSON.parse(profileWrite.options.body).name, "");
  } finally { close(); }
});

test("editing a legacy-shaped Creator List row resolves and saves through the normalized profile", async () => {
  const legacy = {
    id: "legacy-aanya", name: "Aanya", instagram_username: "aanya",
    instagram_profile_url: "https://www.instagram.com/aanya/", contact_number: "+91 98765 43210",
    email: "creator@example.com", content_categories: ["Lifestyle"], content_language: "English",
    previously_worked: true, followers_count: "1500"
  };
  const profile = {
    id: "profile-aanya", name: "Aanya", instagram_username: "aanya",
    instagram_profile_url: "https://www.instagram.com/aanya/", contact_number: "+91 98765 43210",
    email: "creator@example.com", content_categories: ["Lifestyle"], content_language: "English",
    previously_worked: true, followers_count: "1500", instagram_accounts: []
  };
  const { window, calls, close } = await openPage({
    creatorListInitiallyOpen: true, initialCreators: [legacy], splitProfiles: [profile],
    legacyProfileIds: { "legacy-aanya": "profile-aanya" }
  });
  try {
    const doc = window.document;
    for (let attempt = 0; attempt < 30 && !doc.querySelector(".creator-card-actions button"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll(".creator-card-actions button")].find(button => button.textContent === "View").click();
    for (let attempt = 0; attempt < 40 && doc.getElementById("creatorDialog").hidden; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(doc.getElementById("name").value, "Aanya");
    assert.ok(calls.some(call => call.url === "/api/creator-profiles/by-legacy-influencer/legacy-aanya"));
    doc.getElementById("name").value = "Aanya Updated";
    doc.getElementById("saveCreatorBtn").click();
    for (let attempt = 0; attempt < 40 && doc.getElementById("saveCreatorBtn").disabled; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(calls.some(call => call.url === "/api/creator-profiles/profile-aanya" && call.options?.method === "PATCH"));
    assert.equal(doc.getElementById("creatorDialog").hidden, true);
    assert.equal(calls.some(call => call.url === "/api/influencers/legacy-aanya" && call.options?.method === "PATCH"), false);
  } finally { close(); }
});

test("a failed save retains the draft and shows the server error without a saved card", async () => {
  const { window, calls, close } = await openPage({ saveFails: true });
  try {
    const doc = window.document;
    doc.getElementById("addCreatorBtn").click();
    doc.getElementById("name").value = "Aanya";
    doc.getElementById("instagramProfileUrl").value = "https://www.instagram.com/aanya/";
    fillRequiredCreatorFields(doc, "aanya");
    doc.getElementById("followersCount").value = "100";
    doc.getElementById("previouslyWorked").value = "false";
    doc.getElementById("saveCreatorBtn").click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(doc.getElementById("creatorDialog").hidden, false);
    assert.equal(doc.getElementById("name").value, "Aanya");
    assert.match(doc.getElementById("creatorError").textContent, /storage is not ready/);
    assert.equal(doc.getElementById("creatorProfilesListBody").textContent.includes("Aanya"), false);
    assert.equal(calls.filter(call => call.options?.method === "POST").length, 1);
  } finally { close(); }
});

test("Creator List keeps legacy profile-level follow-up controls absent", async () => {
  await assertModernWorkListReplacesLegacyWorkflowUI();
});

test.skip("pending and completed follow-ups show red and green shades without requiring dates", async () => {
  const creator = { id: "00000000-0000-4000-8000-000000000002", name: "Aanya", instagram_username: "aanya", followers_count: "1500" };
  const { window, close } = await openPage({
    initialCreators: [creator],
    followups: [
      { topic_discussed: "Initial call", quoted_price: "15000.00", status: "pending", next_followup_at: null },
      { topic_discussed: "Agreed terms", status: "completed", contacted_at: null }
    ]
  });
  try {
    const doc = window.document;
    doc.querySelector(".creator-card-actions button").click();
    await new Promise(resolve => setImmediate(resolve));
    const entries = [...doc.querySelectorAll(".creator-history-item")];
    assert.equal(entries.length, 2);
    assert.equal(entries[0].querySelectorAll(".creator-history-content").length, 1);
    assert.match(entries[0].textContent, /Quoted price: ₹15,000/);
    assert.doesNotMatch(entries[0].textContent, /\.00/);
    assert.equal(entries[0].querySelector(".creator-followup-status").textContent, "Status: Pending");
    assert.equal(entries[1].querySelector(".creator-followup-status").textContent, "Status: Completed");
    assert.equal(window.getComputedStyle(entries[0]).backgroundColor, "rgb(255, 241, 242)");
    assert.equal(window.getComputedStyle(entries[1]).backgroundColor, "rgb(236, 253, 243)");
    const toggle = doc.querySelector('[data-action="toggle-followups"]');
    assert.equal(toggle.textContent, "Hide history");
    assert.equal(toggle.getAttribute("aria-expanded"), "true");
    toggle.click();
    assert.equal(doc.querySelector(".creator-history").hidden, true);
    assert.equal(toggle.textContent, "View history");
    assert.equal(toggle.getAttribute("aria-expanded"), "false");
  } finally { close(); }
});

test("creator list does not load follow-up history actions", async () => {
  const creator = { id: "00000000-0000-4000-8000-000000000002", name: "Aanya", instagram_username: "aanya", followers_count: "1500" };
  const { window, close } = await openPage({
    initialCreators: [creator],
    followups: [{ topic_discussed: "Initial call", status: "pending" }]
  });
  try {
    const doc = window.document;
    assert.equal(doc.querySelector('[data-action="toggle-followups"]'), null);
    assert.equal(doc.querySelector('[data-action="add-followup"]'), null);
    assert.equal(doc.querySelector(".creator-history-item"), null);
  } finally { close(); }
});

test("unauthenticated page requests, including static-file aliases, go to login", async () => {
  // Fake credentials ensure this test never contacts Supabase.
  process.env.SUPABASE_URL = "http://127.0.0.1:1";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-not-a-real-key";
  process.env.JWT_SECRET = "test-only-not-a-real-secret";
  const app = require("../server");
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    for (const route of [
      "/influencer-followup.html", "/INFLUENCER-FOLLOWUP.HTML", "/%69nfluencer-followup.html"
    ]) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, { redirect: "manual" });
      assert.equal(response.status, 302, route);
      assert.equal(response.headers.get("location"), "/login.html", route);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test("Retired legacy AD Rights invoice dialog is absent while Work List details remain available", async () => {
  await assertModernWorkListReplacesLegacyWorkflowUI();
});

test("Work List filters load all pages and export only matching detailed works", async () => {
  const team = { id: "team-z", employee_name: "Zoe" };
  const profile = { id: "profile-z", name: "Zara Creator", instagram_username: "zara", creator_team: "SOCIAL", assigned_team_member_id: team.id, assigned_team_member_name: team.employee_name, relationship_status: "currently_working", total_amount_spent: "8888", legacy_profile_data: { execution_product_cost: "451", payment_ad_rights_invoices: [{ amount: "777", invoice_path: "rights.pdf" }], payment_contract_path: "nested-contract-path", payment_contract_file_name: "nested-contract.pdf", execution_costs: { execution_delivery_cost: "452" }, payment_ad_rights_rate: "453", payment_ad_rights_months: "4", payment_ad_rights_total: "1812" } };
  const works = Array.from({ length: 51 }, (_, index) => ({
    id: `work-${index + 1}`,
    creator_profile_id: profile.id,
    title: index === 50 ? "Zara Diwali Work" : `Older Work ${index + 1}`,
    work_status: index === 50 ? "content_pending" : "approach_complete",
    content_status: index === 50 ? { content_status: "content_pending", required_units: 3, delivered_units: 0, unknown_history_units: 0 } : { content_status: "deliverables_unknown", required_units: 0, delivered_units: 0, unknown_history_units: 0 },
    creator_settlement_status: index === 50 ? "fully_paid" : "unpaid",
    accepted_offer_id: index === 50 ? "offer-zara" : null,
    founder_decision: null,
    team_response_status: null,
    created_at: index === 50 ? "2026-11-04T12:00:00.000Z" : "2026-11-01T12:00:00.000Z",
    creator: index === 50 ? profile : { ...profile, id: "profile-other", name: `Other Creator ${index + 1}`, instagram_username: `other_${index + 1}`, assigned_team_member_id: "team-other", assigned_team_member_name: "Sam" },
    accepted_offer_total: index === 50 ? "12000.00" : null,
    work_data: index === 50 ? { quotation: "12000", negotiated_rate: "9000", execution_date: "2026-11-04", product_cost: "7001.23", delivery_cost: "7002.34", execution_product_cost: "450", execution_delivery_cost: "125", execution_total_cost: "575", execution_costs: { execution_delivery_cost: "452" }, execution_products: [{ name: "Test product", quantity: 3, unit_price: "9876.54" }], execution_contract_path: "contract-path", execution_contract_file_name: "contract.pdf", payment_ad_rights: "700 for 1 month", payment_ad_rights_rate: "453", payment_ad_rights_months: "4", payment_ad_rights_total: "1812", payment_ad_rights_invoices: [{ amount: "777", invoice_path: "rights.pdf" }], payment_ad_rights_approval: [{ status: "approved", rate: "700" }], payment_invoice_path: "creator-invoice.pdf", payment_invoice_file_name: "creator-invoice.pdf", payment_contract_path: "contract-path", payment_contract_file_name: "contract.pdf", payment_done_at: "2026-11-05", special_notes: "Agreed deliverables" } : {}
  }));
  const { window, calls, close } = await openPage({ splitProfiles: [profile], workDirectory: works });
  try {
    window.URL.createObjectURL = blob => { window.__creatorWorkCsv = blob; return "blob:creator-works"; };
    window.URL.revokeObjectURL = () => {};
    window.document.getElementById("createWorkTabBtn").click();
    assert.equal(window.document.getElementById("creatorWorkIncludeArchived"), null, "the Work List does not expose an archived-record filter");
    const search = window.document.getElementById("creatorWorkSearch");
    search.value = "Zara";
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && window.document.getElementById("creatorWorkListBody").textContent.indexOf("Zara Diwali Work") < 0; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const status = window.document.getElementById("creatorWorkStatusFilter");
    status.value = "payment_complete";
    status.dispatchEvent(new window.Event("change", { bubbles: true }));
    const assignee = window.document.getElementById("creatorWorkAssigneeFilter");
    assignee.value = team.id;
    assignee.dispatchEvent(new window.Event("change", { bubbles: true }));
    const from = window.document.getElementById("creatorWorkDateFrom");
    const to = window.document.getElementById("creatorWorkDateTo");
    from.value = "2026-11-04";
    to.value = "2026-11-04";
    from.dispatchEvent(new window.Event("change", { bubbles: true }));
    to.dispatchEvent(new window.Event("change", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && window.document.getElementById("creatorWorkListBody").textContent.indexOf("Zara Diwali Work") < 0; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const bodyText = window.document.getElementById("creatorWorkListBody").textContent;
    assert.match(bodyText, /Zara Diwali Work/);
    assert.match(bodyText, /Content pending/);
    assert.match(bodyText, /Payment: Fully paid/);
    assert.doesNotMatch(bodyText, /Older Work/);
    assert.ok(calls.some(call => call.url.includes("offset=50")), "filter should load beyond the first page");

    const exportButton = window.document.getElementById("exportCreatorWorksCsvBtn");
    assert.equal(exportButton.disabled, false);
    exportButton.click();
    for (let attempt = 0; attempt < 30 && !window.__creatorWorkCsv; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const csv = await window.__creatorWorkCsv.text();
    assert.match(csv, /Zara Diwali Work/);
    assert.match(csv, /Content pending,content_pending,Fully paid/);
    assert.match(csv, /Work Detail: special_notes/);
    assert.match(csv, /Agreed deliverables/);
    assert.match(csv, /Accepted Combined Creator Total/);
    assert.match(csv, /12000\.00/);
    assert.match(csv, /Zara Creator/);
    assert.doesNotMatch(csv, /product_cost|delivery_cost|7001\.23|7002\.34|execution_product_cost|execution_delivery_cost|execution_total_cost|execution_costs|execution_products|unit_price|9876\.54|Test product|execution_contract_path|execution_contract_file_name|payment_ad_rights|payment_ad_rights_rate|payment_ad_rights_months|payment_ad_rights_total|payment_invoice_path|payment_invoice_file_name|payment_contract_path|payment_contract_file_name|payment_done_at|total_amount_spent|legacy_profile_data|450|451|452|453|125|575|777|8888|1812|rights\.pdf|creator-invoice\.pdf|contract\.pdf|nested-contract/);
    assert.doesNotMatch(csv, /Older Work/);
    assert.ok(calls.some(call => call.url.includes("includeDetails=1")), "export should request detailed work data");
  } finally { close(); }
});

test("Work List filters accepted creator cost and labels unknown historical status age", async () => {
  const profile = { id: "profile-cost", name: "Cost Creator", instagram_username: "cost_creator" };
  const works = [
    { id: "work-10000", creator_profile_id: profile.id, creator: profile, title: "Ten thousand", work_status: "execution_complete", accepted_offer_total: "10000.00", status_changed_at: new Date(Date.now() - 2 * 86400000).toISOString() },
    { id: "work-12000", creator_profile_id: profile.id, creator: profile, title: "Twelve thousand", work_status: "execution_complete", accepted_offer_total: "12000.00", status_changed_at: new Date().toISOString() },
    { id: "work-unknown", creator_profile_id: profile.id, creator: profile, title: "Legacy amount unknown", work_status: "execution_complete", accepted_offer_total: null, status_changed_at: null }
  ];
  const { window, close } = await openPage({ workDirectory: works });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Legacy amount unknown"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(doc.querySelectorAll("#creatorWorkListBody tr").length, 3);
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /In status: \d+ days/);
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Status age unavailable/);

    const minimum = doc.getElementById("creatorWorkCostMin");
    const maximum = doc.getElementById("creatorWorkCostMax");
    minimum.value = "10000";
    minimum.dispatchEvent(new window.Event("input", { bubbles: true }));
    maximum.value = "10000";
    maximum.dispatchEvent(new window.Event("input", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && doc.querySelectorAll("#creatorWorkListBody tr").length !== 1; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(doc.querySelectorAll("#creatorWorkListBody tr").length, 1);
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Ten thousand/);
    assert.doesNotMatch(doc.getElementById("creatorWorkListBody").textContent, /Twelve thousand|Legacy amount unknown/);
  } finally { close(); }
});

test("Execution draft saves only explicitly and keeps a clean saved revision", async () => {
  const profile = { id: "profile-autosave", name: "Auto Save Creator", instagram_username: "autosave_creator" };
  const work = {
    id: "work-autosave", creator_profile_id: profile.id, creator: profile, title: "Execution draft",
    work_status: "negotiation_complete", accepted_offer_id: "offer-autosave", founder_decision: "approved"
  };
  const { window, calls, close } = await openPage({ workDirectory: [work], workDetails: { [work.id]: work } });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('#creatorHistoryDialog input[type="url"]'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const executionLink = doc.querySelector('#creatorHistoryDialog input[type="url"]');
    assert.ok(executionLink);
    executionLink.value = "https://example.com/execution";
    executionLink.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 800));
    assert.equal(calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT"), false, "idle time does not persist Execution edits");
    [...executionLink.closest("form").querySelectorAll("button")].find(button => button.textContent.toLowerCase() === "save execution draft").click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const explicitSave = calls.find(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT");
    assert.ok(explicitSave, "the Save execution draft action persists through the work-scoped endpoint");
    for (let attempt = 0; attempt < 40 && !/Draft saved\./.test(executionLink.closest("form").querySelector('[role="status"]').textContent); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(JSON.parse(explicitSave.options.body).execution_link, "https://example.com/execution");
    assert.match(executionLink.closest("form").querySelector('[role="status"]').textContent, /Draft saved\./);
    assert.equal(calls.some(call => call.url.endsWith("/execution/confirm")), false);

    doc.getElementById("closeCreatorHistoryBtn").click();
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && doc.querySelector('#creatorHistoryDialog input[type="url"]')?.value !== "https://example.com/execution"; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(doc.querySelector('#creatorHistoryDialog input[type="url"]').value, "https://example.com/execution");

    let confirmCalls = 0;
    window.confirm = () => { confirmCalls += 1; return true; };
    const restoredLink = doc.querySelector('#creatorHistoryDialog input[type="url"]');
    restoredLink.value = "https://example.com/execution-updated";
    restoredLink.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.match(restoredLink.closest("form").querySelector('[role="status"]').textContent, /Unsaved changes\./);
    doc.getElementById("closeCreatorHistoryBtn").click();
    for (let attempt = 0; attempt < 40 && doc.getElementById("creatorHistoryDialog").open; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.equal(confirmCalls, 1, "closing with unsaved edits should ask before leaving");
    assert.equal(calls.filter(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT").length, 1, "closing discards only after confirmation and sends no draft request");
    assert.equal(doc.getElementById("creatorHistoryDialog").open, false, "close can discard unsaved edits after explicit confirmation");
  } finally { close(); }
});

test("no-product Execution saves a draft and confirms once without product dispatch fields", async () => {
  const profile = { id: "profile-no-product", name: "No Product Creator", instagram_username: "no_product_creator" };
  const work = {
    id: "work-no-product-confirm", creator_profile_id: profile.id, creator: profile,
    title: "No product execution", work_status: "negotiation_complete",
    accepted_offer_id: "offer-no-product", founder_decision: "approved"
  };
  const { window, calls, close } = await openPage({ workDirectory: [work], workDetails: { [work.id]: work } });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorHistoryDialogBody").textContent.toLowerCase().includes("save execution draft"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const executionSection = doc.querySelector('#creatorHistoryDialogBody details[data-work-stage="execution"]');
    assert.ok(executionSection);
    const executionForm = executionSection.querySelector("form");
    assert.ok(executionForm);
    const noProduct = executionForm.querySelector('input[type="checkbox"]');
    noProduct.checked = true;
    noProduct.dispatchEvent(new window.Event("change", { bubbles: true }));
    const dispatch = executionForm.querySelector("fieldset");
    assert.equal(dispatch.hidden, true, "no-product works skip the dispatch section");
    const date = [...executionForm.querySelectorAll('input[type="date"]')].find(input => input.getAttribute("aria-label") !== "Dispatch date");
    date.value = "2026-12-18";
    date.dispatchEvent(new window.Event("input", { bubbles: true }));
    [...executionForm.querySelectorAll("button")].find(button => button.textContent.toLowerCase() === "save execution draft").click();
    for (let attempt = 0; attempt < 50 && !calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const draftWrite = calls.find(call => call.url === `/api/creator-works/${work.id}/execution-draft` && call.options?.method === "PUT");
    assert.ok(draftWrite);
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorHistoryDialogBody").textContent.includes("Draft saved."); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const draft = JSON.parse(draftWrite.options.body);
    assert.equal(draft.no_product, true);
    assert.equal(draft.execution_date, "2026-12-18");
    assert.deepEqual(draft.products, []);

    window.confirm = () => true;
    [...doc.querySelectorAll("#creatorHistoryDialogBody button")].find(button => button.textContent === "Confirm Execution").click();
    for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorHistoryDialogBody").textContent.includes("No product dispatch required"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const confirmations = calls.filter(call => call.url === `/api/creator-works/${work.id}/execution/confirm` && call.options?.method === "POST");
    assert.equal(confirmations.length, 1, "confirmation is explicit and submitted exactly once");
    assert.deepEqual(JSON.parse(confirmations[0].options.body), { expected_revision: 1 });
    assert.equal(work.work_status, "execution_complete");
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Confirmed 2026-12-18\. No product dispatch required/);
    assert.equal([...doc.querySelectorAll("#creatorHistoryDialogBody button")].some(button => button.textContent === "Confirm Execution"), false, "confirmed Execution is locked");
  } finally { close(); }
});

test("Execution requires legacy product provenance and refreshes stale catalog price before reconfirmation", async () => {
  const profile = { id: "profile-catalog-guard", name: "Catalog Guard Creator", instagram_username: "catalog_guard" };
  const legacyWork = {
    id: "work-legacy-catalog", creator_profile_id: profile.id, creator: profile, title: "Legacy catalog ambiguity",
    work_status: "negotiation_complete", accepted_offer_id: "offer-catalog", founder_decision: "approved",
    execution: { state: "draft", revision: 2, no_product: false, products: [{ name: "Sample Product", quantity: 1, unit_price: "37.00" }] }
  };
  const staleWork = {
    id: "work-stale-catalog", creator_profile_id: profile.id, creator: profile, title: "Stale catalog price",
    work_status: "negotiation_complete", accepted_offer_id: "offer-stale", founder_decision: "approved",
    execution: { state: "draft", revision: 3, no_product: false, dispatch_address: "Test address", dispatch_date: "2026-12-18", products: [{ name: "Sample Product", quantity: 1, unit_price: "50.00", source: "catalog" }] }
  };
  const { window, calls, close } = await openPage({
    workDirectory: [legacyWork, staleWork], workDetails: { [legacyWork.id]: legacyWork, [staleWork.id]: staleWork },
    executionConfirmResults: [{ workId: staleWork.id, code: "EXECUTION_CATALOG_PRICE_CHANGED", catalog: [{ component_name: "Sample Product", db_price: "55.00" }] }]
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(legacyWork.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    window.confirm = () => true;
    const openWork = async work => {
      const row = [...doc.querySelectorAll("#creatorWorkListBody tr")].find(item => item.textContent.includes(work.title));
      [...row.querySelectorAll("button")].find(button => button.textContent === "View details").click();
      for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorHistoryDialogBody").querySelector('select[aria-label="Catalog product"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      return doc.getElementById("creatorHistoryDialogBody");
    };

    let body = await openWork(legacyWork);
    let select = body.querySelector('select[aria-label="Catalog product"]');
    let price = body.querySelector('[aria-label="Product unit price in rupees"]');
    assert.equal(select.value, "__choose_source__", "legacy product must not be assumed catalog-sourced by matching its name");
    assert.equal(price.value, "37.00", "legacy price remains unchanged until the handler chooses a source");
    const legacyConfirm = [...body.querySelectorAll("button")].find(button => button.textContent === "Confirm Execution");
    legacyConfirm.click();
    assert.equal(calls.some(call => call.url.endsWith("/execution/confirm")), false, "legacy ambiguity blocks confirmation");
    assert.match(body.querySelector('[role="status"]').textContent, /Choose Catalog or Custom/);
    select.value = "__custom__";
    select.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.equal(price.value, "37.00", "choosing Custom keeps the saved price");
    for (let attempt = 0; attempt < 50 && !calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT" && JSON.parse(call.options.body).products?.[0]?.source === "custom"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    legacyConfirm.click();
    await new Promise(resolve => setTimeout(resolve, 5));
    const legacySave = calls.filter(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT").at(-1);
    assert.equal(JSON.parse(legacySave.options.body).products[0].source, "custom");
    doc.getElementById("closeCreatorHistoryBtn").click();

    body = await openWork(staleWork);
    const confirm = [...body.querySelectorAll("button")].find(button => button.textContent === "Confirm Execution");
    confirm.click();
    for (let attempt = 0; attempt < 50 && !body.querySelector('[role="status"]').textContent.includes("review them"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    price = body.querySelector('[aria-label="Product unit price in rupees"]');
    assert.equal(price.value, "55.00", "stale catalog price is refreshed visibly");
    assert.match(body.querySelector('[role="status"]').textContent, /review them, then confirm Execution again/);
    let confirms = calls.filter(call => call.url === `/api/creator-works/${staleWork.id}/execution/confirm` && call.options?.method === "POST");
    assert.equal(confirms.length, 1, "stale confirmation attempt is rejected");
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url.endsWith("/execution-draft") && call.options?.method === "PUT" && JSON.parse(call.options.body).products?.[0]?.unit_price === "55.00"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    confirm.click();
    for (let attempt = 0; attempt < 50 && !body.textContent.includes("Dispatch confirmed"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    confirms = calls.filter(call => call.url === `/api/creator-works/${staleWork.id}/execution/confirm` && call.options?.method === "POST");
    assert.equal(confirms.length, 2, "handler explicitly reconfirms after reviewing refreshed price");
    assert.ok(calls.some(call => call.url === "/api/influencers/products"), "stale response refreshes the catalog");
  } finally { close(); }
});

test("payment installment input remains local until the explicit Add action", async () => {
  const profile = { id: "profile-payment-draft", name: "Payment Draft Creator", instagram_username: "payment_draft_creator" };
  const work = {
    id: "work-payment-draft", creator_profile_id: profile.id, creator: profile, title: "Payment draft",
    work_status: "execution_complete", accepted_offer_id: "offer-payment-draft", accepted_deal_id: "deal-payment-draft", founder_decision: "approved"
  };
  const { window, calls, close } = await openPage({
    workDirectory: [work], workDetails: { [work.id]: work },
    workPayables: { [work.id]: {
      accepted_offer_id: work.accepted_offer_id,
      accepted_deal_id: work.accepted_deal_id,
      balance: { balance_available: true, accepted_total: "1000.00", outstanding_balance: "1000.00", paid_total: "0.00" }
    } }
  });
  try {
    const doc = window.document;
    window.confirm = () => true;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('[aria-label="Installment amount"]'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorHistoryDialogBody").textContent.includes("Follow-ups"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const amount = doc.querySelector('[aria-label="Installment amount"]');
    assert.ok(amount, `payment section did not load. Requests: ${calls.map(call => call.url).join(", ")}; sections: ${[...doc.querySelectorAll("details[data-lazy-work-section]")].map(section => `${section.dataset.lazyWorkSection}=${section.open}`).join(", ")}; text: ${doc.getElementById("creatorHistoryDialogBody").textContent.slice(-500)}`);
    assert.equal(doc.querySelector('[aria-label="Handler-entered payment date"]'), null, "the installment creation date is recorded automatically");
    amount.value = "500.00"; amount.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.doesNotMatch(doc.querySelector(".creator-payable-create [role='status']").textContent, /autosav/i);
    assert.equal(window.sessionStorage.getItem(`creator-payable-input-draft:self:${work.id}`), null, "typing does not persist an installment draft");
    assert.equal(calls.some(call => call.url.endsWith("/payables") && call.options?.method === "POST"), false, "typing should not create the payable");

    doc.getElementById("closeCreatorHistoryBtn").click();
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && doc.querySelector('[aria-label="Installment amount"]')?.value !== "500.00"; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorHistoryDialogBody").textContent.includes("Follow-ups"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(doc.querySelector('[aria-label="Installment amount"]').value, "", "unsaved installment input is discarded when Work Details closes");
    doc.querySelector('[aria-label="Installment amount"]').value = "500.00";
    doc.querySelector('[aria-label="Installment amount"]').dispatchEvent(new window.Event("input", { bubbles: true }));

    const payableReadsBeforeCreate = calls.filter(call => call.url.endsWith("/payables") && !call.options?.method).length;
    doc.querySelector(".creator-payable-create button").click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url.endsWith("/payables") && call.options?.method === "POST"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const createCall = calls.find(call => call.url.endsWith("/payables") && call.options?.method === "POST");
    assert.ok(createCall, `No installment request. Button disabled=${doc.querySelector(".creator-payable-create button")?.disabled}; fields=${doc.querySelector(".creator-payable-create")?.textContent}; toast=${doc.querySelector(".premium-toast")?.textContent}; calls=${calls.map(call => call.url).join(",")}`);
    assert.deepEqual(JSON.parse(createCall.options.body), { amount: "500.00" });
    for (let attempt = 0; attempt < 40 && calls.filter(call => call.url.endsWith("/payables") && !call.options?.method).length === payableReadsBeforeCreate; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(window.sessionStorage.getItem(`creator-payable-input-draft:self:${work.id}`), null);
  } finally { close(); }
});

test("incomplete legacy accepted deals remain visible as history and cannot be reconciled", async () => {
  const profile = { id: "profile-reconcile-ui", name: "Reconciliation Creator", instagram_username: "reconcile_creator" };
  const deal = {
    id: "deal-reconcile-ui", source_kind: "legacy_import", transfer_reconciliation_status: "missing_accepted_terms",
    historical_only: true, amount_status: "unknown", allocation_status: "unknown", accepted_total: null
  };
  const makeWork = (id, assigned) => ({
    id, creator_profile_id: profile.id, creator: profile, title: "Unresolved accepted deal",
    assigned_team_member_id: assigned, founder_decision: "approved", team_response_status: "accepted",
    accepted_deal: deal, accepted_deal_id: null
  });
  const historicalWork = makeWork("work-reconcile-ui-historical", "self");
  const page = await openPage({
    workDirectory: [historicalWork], workDetails: { [historicalWork.id]: historicalWork },
    workPayables: { [historicalWork.id]: {
      ...historicalWork, accepted_deal: deal,
      balance: { balance_available: false, accepted_total: null, settlement_status: "historical_only" }
    } }
  });
  try {
    const doc = page.window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(historicalWork.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector("[data-creator-payables]"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const panel = doc.querySelector("[data-creator-payables]");
    assert.ok(panel);
    assert.match(panel.textContent, /retained for history and reporting/i);
    assert.match(panel.textContent, /cannot be changed, reconciled, or used for payment/i);
    assert.equal(doc.querySelector('[aria-label="Verified accepted total"]'), null);
    assert.equal(doc.querySelector('[aria-label="Installment amount"]')?.disabled, true);
    assert.equal(doc.querySelector('[aria-label="Handler-entered payment date"]'), null);
  } finally { page.close(); }
});

test("Work Details keeps content pending while installments move from partial to fully paid", async () => {
  const creator = { id: "creator-installment-flow", name: "Installment Creator", instagram_username: "installment_creator" };
  const work = {
    id: "work-installment-flow", creator_profile_id: creator.id, creator, title: "Three video installment flow",
    work_status: "content_pending", content_status: { content_status: "content_pending", required_units: 3, delivered_units: 0 },
    accepted_offer_id: "offer-installment-flow", accepted_deal_id: "deal-installment-flow", accepted_offer_total: "1000.00", creator_settlement_status: "unpaid",
    founder_decision: "approved",
    execution: { state: "confirmed", revision: 1, dispatch_snapshot: { no_product: true, execution_date: "2026-12-01" } }
  };
  const payableLifecycle = {
    payables: [],
    balance: { balance_available: true, accepted_total: "1000.00", paid_total: "0.00", outstanding_balance: "1000.00", settlement_status: "unpaid" },
    work
  };
  const { window, calls, close } = await openPage({
    splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work },
    workContent: { [work.id]: { work, status: { creator_work_id: work.id, required_units: 3, delivered_units: 0, content_status: "content_pending", unknown_history_units: 0 }, units: [1, 2, 3].map(ordinal => ({ content_unit_id: `video-${ordinal}`, ordinal, label: `Video ${ordinal}`, delivered_on: null, revision_outstanding: false, events: [] })) } },
    payableLifecycle
  });
  try {
    const doc = window.document;
    window.confirm = () => true;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector("[data-creator-payables]"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    const addAndSettle = async (expectedCount, expectedStatus, expectedOutstanding) => {
      const amount = doc.querySelector('[aria-label="Installment amount"]');
      amount.value = "500.00"; amount.dispatchEvent(new window.Event("input", { bubbles: true }));
      doc.querySelector(".creator-payable-create button").click();
      for (let attempt = 0; attempt < 40 && payableLifecycle.payables.length < expectedCount; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.equal(payableLifecycle.payables.length, expectedCount, "Add installment should persist before settlement");
      for (let attempt = 0; attempt < 40 && doc.querySelectorAll(".creator-payable-item").length < expectedCount; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      const payableItems = doc.querySelectorAll(".creator-payable-item");
      assert.ok(payableItems.length >= expectedCount, `expected ${expectedCount} payable rows, got ${payableItems.length}: ${doc.querySelector("[data-creator-payables]")?.textContent}`);
      const item = payableItems[expectedCount - 1];
      const markPaid = [...item.querySelectorAll("button")].find(button => button.textContent === "Mark installment paid");
      assert.ok(markPaid, "approved installment exposes the Admin settlement action");
      markPaid.click();
      doc.getElementById("acceptCreatorConfirmBtn").click();
      for (let attempt = 0; attempt < 40 && !calls.some(call => call.url.endsWith(`/creator-payables/installment-${expectedCount}/paid`)); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.ok(calls.some(call => call.url.endsWith(`/creator-payables/installment-${expectedCount}/paid`)), `settlement action calls the payable paid endpoint: ${calls.map(call => call.url).join(", ")}`);
      for (let attempt = 0; attempt < 40 && payableLifecycle.balance.settlement_status !== expectedStatus; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.equal(payableLifecycle.balance.settlement_status, expectedStatus, JSON.stringify(calls.filter(call => call.url.includes("creator-payables"))));
      for (let attempt = 0; attempt < 40 && !doc.querySelector("[data-creator-payables]").textContent.includes(expectedStatus.replaceAll("_", " ")); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      const summary = doc.querySelector("[data-creator-payables]").textContent;
      assert.match(summary, new RegExp(expectedStatus.replaceAll("_", " "), "i"));
      assert.match(summary, new RegExp(`Outstanding[^0-9]*${expectedOutstanding.replace(".", "\\.")}`));
      assert.equal(work.work_status, "content_pending", "payment settlement must not advance content status");
      assert.equal(payableLifecycle.work.work_status, "content_pending");
      assert.equal(doc.querySelector(".creator-work-history-card--selected .creator-work-history-card__status")?.textContent.trim(), "content pending");
    };

    await addAndSettle(1, "partially_paid", "500.00");
    assert.equal(payableLifecycle.balance.paid_total, "500.00");
    await addAndSettle(2, "fully_paid", "0.00");
    assert.equal(payableLifecycle.balance.paid_total, "1000.00");
    assert.equal(payableLifecycle.balance.outstanding_balance, "0.00");
    assert.deepEqual(calls.filter(call => /\/api\/creator-payables\/[^/]+\/paid$/.test(call.url)).map(call => call.options.method), ["POST", "POST"]);
  } finally { close(); }
});

test("Work Details warns when the stored payment status disagrees with the installment ledger", async () => {
  const creator = { id: "creator-payment-mismatch", name: "Payment Mismatch Creator", instagram_username: "payment_mismatch" };
  const work = {
    id: "work-payment-mismatch", creator_profile_id: creator.id, creator, title: "Payment status mismatch",
    work_status: "content_complete", accepted_offer_id: "offer-payment-mismatch", accepted_offer_total: "1000.00",
    creator_settlement_status: "partially_paid",
    founder_decision: "approved", execution: { state: "confirmed", revision: 1, dispatch_snapshot: { no_product: true, execution_date: "2026-12-01" } }
  };
  const payableLifecycle = {
    payables: [{ id: "installment-paid", amount: "1000.00", creator_amount: "1000.00", ad_rights_amount: "0.00", status: "paid", invoice_files: [] }],
    balance: { balance_available: true, accepted_total: "1000.00", paid_total: "1000.00", outstanding_balance: "0.00", settlement_status: "fully_paid" },
    work
  };
  const { window, close } = await openPage({ splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work }, payableLifecycle });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector("[data-creator-payables]"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const summary = doc.querySelector("[data-creator-payables]").textContent;
    assert.match(summary, /Warning: stored payment status \(partially paid\) differs from the payment ledger\./);
    assert.match(summary, /Outstanding[^0-9]*0\.00/);
    assert.match(summary, /fully paid/i);
  } finally { close(); }
});

test("Creator Payment handler can mark a Founder-approved installment paid when another handler is assigned", async () => {
  const creator = { id: "creator-handler-settlement", name: "Handler Settlement Creator", instagram_username: "handler_settlement_creator" };
  const work = {
    id: "work-handler-settlement", creator_profile_id: creator.id, creator, title: "Handler settlement",
    assigned_team_member_id: "another-handler", work_status: "execution_complete", accepted_offer_id: "offer-handler-settlement",
    accepted_offer_total: "1000.00", founder_decision: "approved", creator_settlement_status: "unpaid"
  };
  const payableLifecycle = {
    payables: [{ id: "handler-approved-installment", amount: "500.00", creator_amount: "500.00", ad_rights_amount: "0.00", status: "approved", invoice_files: [] }],
    balance: { balance_available: true, accepted_total: "1000.00", paid_total: "0.00", outstanding_balance: "1000.00", settlement_status: "unpaid" },
    work
  };
  const { window, calls, close } = await openPage({
    splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work }, payableLifecycle,
    userRole: "NON_ADMIN", canSaveCreators: true
  });
  try {
    window.confirm = () => true;
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('[data-creator-payables] button'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const paid = [...doc.querySelectorAll("[data-creator-payables] button")].find(button => button.textContent === "Mark installment paid");
    assert.ok(paid, "Payment-access handler sees the settlement action after Founder approval");
    paid.click();
    doc.getElementById("acceptCreatorConfirmBtn").click();
    for (let attempt = 0; attempt < 40 && payableLifecycle.payables[0].status !== "paid"; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(payableLifecycle.payables[0].status, "paid");
    assert.ok(calls.some(call => call.url === `/api/creator-payables/${payableLifecycle.payables[0].id}/paid` && call.options?.method === "POST"));
  } finally { close(); }
});

test("Payable invoice set can be corrected only in draft and freezes on submission", async () => {
  const creator = { id: "creator-payable-invoice-flow", name: "Payable Invoice Creator", instagram_username: "payable_invoice_creator" };
  const work = {
    id: "work-payable-invoice-flow", creator_profile_id: creator.id, creator, title: "Payable invoice replacement",
    work_status: "execution_complete", accepted_offer_id: "offer-payable-invoice-flow", founder_decision: "approved",
    creator_settlement_status: "unpaid"
  };
  const payableLifecycle = {
    payables: [{
      id: "payable-invoice-flow", amount: "500.00", creator_amount: "500.00", ad_rights_amount: "0.00",
      handler_date: "2026-12-17", status: "draft",
      invoice_files: [{ id: "payable-invoice-old", file_name: "wrong-invoice.pdf", file_size_bytes: 100, deleted_at: null }]
    }],
    balance: { balance_available: true, accepted_total: "1000.00", paid_total: "0.00", outstanding_balance: "1000.00", settlement_status: "unpaid" },
    work
  };
  const pageOptions = { splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work }, payableLifecycle };
  const openPayable = async options => {
    const page = await openPage({ ...pageOptions, ...options });
    const { window, calls, close } = page;
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector("[data-creator-payables] .creator-payable-item"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    return { window, doc, calls, close };
  };

  const founder = await openPayable({ userRole: "ADMIN" });
  try {
    founder.window.confirm = () => true;
    const remove = [...founder.doc.querySelectorAll("[data-creator-payables] .creator-payable-item button")]
      .find(button => button.textContent === "Delete invoice");
    assert.ok(remove, "Founder sees pre-submission invoice deletion");
    const refreshCount = founder.calls.filter(call => call.url === `/api/creator-works/${work.id}/payables`).length;
    remove.click();
    for (let attempt = 0; attempt < 40 && !payableLifecycle.payables[0].invoice_files[0].deleted_at; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 40 && founder.calls.filter(call => call.url === `/api/creator-works/${work.id}/payables`).length <= refreshCount; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(payableLifecycle.payables[0].invoice_files[0].deleted_at, `Founder deletion soft-deletes the wrong invoice: ${JSON.stringify(founder.calls)}`);
    assert.ok(founder.calls.some(call => call.url === `/api/creator-payables/${payableLifecycle.payables[0].id}/invoices/payable-invoice-old` && call.options?.method === "DELETE"));
    await new Promise(resolve => setTimeout(resolve, 30));
  } finally { founder.close(); }

  const handler = await openPayable({ userRole: "NON_ADMIN", canSaveCreators: true });
  try {
    const upload = handler.doc.querySelector('[data-creator-payables] [aria-label="Upload invoice files for this installment"]');
    assert.ok(upload, "handler can attach a replacement before approval");
    const file = new handler.window.File(["replacement"], "replacement-invoice.pdf", { type: "application/pdf" });
    Object.defineProperty(upload, "files", { configurable: true, value: [file] });
    const refreshCount = handler.calls.filter(call => call.url === `/api/creator-works/${work.id}/payables`).length;
    upload.dispatchEvent(new handler.window.Event("change", { bubbles: true }));
    for (let attempt = 0; attempt < 40 && !payableLifecycle.payables[0].invoice_files.some(invoice => invoice.file_name === "replacement-invoice.pdf"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 40 && ![...handler.doc.querySelectorAll(".creator-payable-item")].some(item => item.textContent.includes("replacement-invoice.pdf")); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(payableLifecycle.payables[0].invoice_files.some(invoice => invoice.file_name === "replacement-invoice.pdf"));
    assert.equal(handler.calls.filter(call => call.url === `/api/creator-works/${work.id}/payables`).length, refreshCount, "invoice metadata is merged into the open payment panel without reloading it");
    assert.ok([...handler.doc.querySelectorAll(".creator-payable-item")].some(item => item.textContent.includes("replacement-invoice.pdf")), `uploaded invoice is not shown in place: ${[...handler.doc.querySelectorAll(".creator-payable-item")].map(item => item.textContent).join(" | ")}`);
    assert.ok(handler.calls.some(call => call.url === `/api/creator-payables/${payableLifecycle.payables[0].id}/invoices` && call.options?.method === "POST"));
    assert.equal([...handler.doc.querySelectorAll("[data-creator-payables] .creator-payable-item button")].some(button => button.textContent === "Delete invoice"), false, "handler cannot delete the invoice");
    await new Promise(resolve => setTimeout(resolve, 30));
  } finally { handler.close(); }

  payableLifecycle.payables[0].status = "pending";
  const pending = await openPayable({ userRole: "ADMIN" });
  try {
    const item = pending.doc.querySelector("[data-creator-payables] .creator-payable-item");
    assert.ok(item);
    assert.equal(item.querySelector('[aria-label="Upload invoice files for this installment"]'), null, "pending invoice set has no upload control");
    assert.equal([...item.querySelectorAll("button")].some(button => button.textContent === "Delete invoice"), false, "pending invoice set has no delete control");
    assert.match(item.textContent, /Invoice files are locked while this payment request is reviewed/i);
  } finally { pending.close(); }

  payableLifecycle.payables[0].status = "approved";
  const approved = await openPayable({ userRole: "ADMIN" });
  try {
    const item = approved.doc.querySelector("[data-creator-payables] .creator-payable-item");
    assert.ok(item);
    assert.equal(item.querySelector('[aria-label="Add invoice files"]'), null, "approved invoice set has no upload control");
    assert.equal([...item.querySelectorAll("button")].some(button => button.textContent === "Delete invoice"), false, "approved invoice set has no delete control");
  } finally { approved.close(); }
});

test("Work Details exposes accessible names for active workflow controls", async () => {
  const creator = { id: "creator-details-accessibility", name: "Accessible Creator", instagram_username: "accessible_creator" };
  const work = {
    id: "work-details-accessibility", creator_profile_id: creator.id, creator, title: "Accessible work details",
    legacy_influencer_id: "legacy-accessibility-details",
    work_status: "execution_complete", founder_decision: "approved", accepted_offer_id: "offer-details-accessibility",
    creator_settlement_status: "unpaid",
    work_events: [
      { event_kind: "baseline", occurred_at: "2026-12-16T12:54:00Z", actor_attribution: "unknown_legacy", after_snapshot: {} },
      { event_kind: "updated", occurred_at: "2026-12-17T16:53:00Z", actor_attribution: "unknown_legacy", after_snapshot: {} }
    ]
  };
  const units = [1, 2, 3].map(ordinal => ({ content_unit_id: `accessible-video-${ordinal}`, ordinal, label: `Video ${ordinal}`, delivered_on: null, revision_outstanding: false, events: [] }));
  const { window, close } = await openPage({
    splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work },
    workPayables: { [work.id]: { accepted_offer_id: work.accepted_offer_id } },
    workContent: { [work.id]: { work, status: { creator_work_id: work.id, required_units: 3, delivered_units: 0, content_status: "content_pending", unknown_history_units: 0 }, units } },
    rightsPurchaseLifecycle: { work: { accepted_offer_id: work.accepted_offer_id }, purchases: [] }
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('[aria-label="AD Rights monthly rate"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const adRightsHistoryButton = doc.querySelector('.creator-work-history-stages-tools [data-ad-rights-history-work-id="work-details-accessibility"]');
    assert.ok(adRightsHistoryButton, doc.getElementById("creatorHistoryDialogBody").innerHTML);
    assert.equal(adRightsHistoryButton.getAttribute("aria-label"), "View AD Rights history for Accessible Creator, including Accessible work details");
    const stageButtons = [...doc.querySelectorAll(".creator-work-history-stage__open")];
    assert.equal(stageButtons.length, 4, "all four workflow stages remain openable from Work Details");
    stageButtons.find(button => button.getAttribute("aria-label") === "Open Approach stage").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("approachDialog").open; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(doc.getElementById("approachDialog").open, true, "Approach stage opens its work-scoped form");
    doc.getElementById("approachDialog").close();
    const addRights = doc.querySelector('.creator-work-history-stages-tools [aria-label^="Add AD Rights"]');
    assert.ok(addRights && !addRights.disabled, "permitted users can open additional AD Rights purchases");
    addRights.click();
    assert.equal(doc.activeElement, doc.querySelector('[aria-label="AD Rights monthly rate"]'), "AD Rights add action opens the work-scoped purchase form");
    stageButtons.find(button => button.getAttribute("aria-label") === "Open Negotiation stage").click();
    assert.equal(doc.querySelector('[data-work-stage="negotiation"]').open, true, "Negotiation stage opens its offer rounds");
    stageButtons.find(button => button.getAttribute("aria-label") === "Open Payment stage").click();
    assert.equal(doc.activeElement, doc.querySelector("[data-creator-payables]"), "Payment stage moves focus to payment records");
    assert.equal(doc.querySelector("#creatorHistoryDialogBody").textContent.includes("Work history and archive"), false, "archive is not presented as an active work action");
    assert.equal(doc.querySelector("#creatorHistoryDialogBody").textContent.includes("Archive work"), false);
    assert.equal(doc.querySelectorAll(".creator-work-audit-entry").length, 2, "stored work audit events remain visible as plain history rows");
    assert.equal(doc.querySelectorAll(".creator-work-audit-entry details, .creator-work-audit-entry summary").length, 0, "audit history does not appear as expandable dropdowns");
    const controls = [...doc.querySelectorAll("#creatorHistoryDialogBody input, #creatorHistoryDialogBody select, #creatorHistoryDialogBody textarea, #creatorHistoryDialogBody button")]
      .filter(control => !control.disabled && control.getAttribute("aria-hidden") !== "true");
    const accessibleName = control => {
      const ariaLabel = control.getAttribute("aria-label")?.trim();
      if (ariaLabel) return ariaLabel;
      const labelledBy = control.getAttribute("aria-labelledby");
      if (labelledBy && labelledBy.split(/\s+/).some(id => doc.getElementById(id)?.textContent.trim())) return labelledBy;
      if (control.labels?.length) return [...control.labels].map(label => label.textContent.trim()).join(" ").trim();
      if (control.closest("label")?.textContent.trim()) return control.closest("label").textContent.trim();
      if (["button", "submit", "reset"].includes(control.type) && (control.textContent.trim() || control.value.trim())) return control.textContent.trim() || control.value.trim();
      return "";
    };
    const unnamed = controls.filter(control => !accessibleName(control)).map(control => `${control.tagName.toLowerCase()}${control.type ? `[type=${control.type}]` : ""}`);
    assert.ok(controls.length >= 15, "fixture should render inputs and actions from Execution, Content, Payment, AD Rights and Follow-ups");
    assert.deepEqual(unnamed, [], `unnamed Work Details controls: ${unnamed.join(", ")}`);
  } finally { close(); }
});

test("assigned handler can place and release a hold; other handlers and View users get no hold action", async () => {
  const creator = { id: "creator-hold", name: "Hold Creator", instagram_username: "hold_creator" };
  const work = {
    id: "work-hold", creator_profile_id: creator.id, creator, title: "Held work", assigned_team_member_id: "self",
    is_on_hold: true, hold_set_at: "2026-12-18T04:00:00.000Z", hold_set_by: "self",
    work_status: "execution_complete", founder_decision: "approved", accepted_offer_id: "offer-hold", creator_settlement_status: "unpaid"
  };
  const { window, calls, close } = await openPage({ splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work } });
  try {
    const doc = window.document;
    window.PremiumUX.toast = () => {};
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('[aria-label="Release hold for Held work"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const release = doc.querySelector('[aria-label="Release hold for Held work"]');
    assert.ok(release, doc.getElementById("creatorHistoryDialogBody").textContent);
    release.click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === `/api/creator-works/${work.id}/hold` && call.options?.method === "POST"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const releaseCall = calls.find(call => call.url === `/api/creator-works/${work.id}/hold` && call.options?.method === "POST");
    assert.deepEqual(JSON.parse(releaseCall.options.body), { action: "release" });
    assert.equal(work.is_on_hold, false);
  } finally { close(); }

  const unheldWork = { ...work, id: "work-hold-new", is_on_hold: false, hold_set_at: null, hold_set_by: null, hold_released_at: null, hold_released_by: null };
  const unheld = await openPage({ splitProfiles: [creator], workDirectory: [unheldWork], workDetails: { [unheldWork.id]: unheldWork } });
  try {
    const doc = unheld.window.document;
    unheld.window.PremiumUX.toast = () => {};
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(unheldWork.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('[aria-label="Place on hold for Held work"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const hold = doc.querySelector('[aria-label="Place on hold for Held work"]');
    assert.ok(hold);
    hold.click();
    for (let attempt = 0; attempt < 40 && !unheld.calls.some(call => call.url === `/api/creator-works/${unheldWork.id}/hold` && call.options?.method === "POST"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const holdCall = unheld.calls.find(call => call.url === `/api/creator-works/${unheldWork.id}/hold` && call.options?.method === "POST");
    assert.deepEqual(JSON.parse(holdCall.options.body), { action: "hold" });
    assert.equal(unheldWork.is_on_hold, true);
  } finally { unheld.close(); }

  for (const access of [{ assigned: "teammate", canSaveCreators: true }, { assigned: "self", canSaveCreators: false }]) {
    const restrictedWork = { ...work, id: `work-hold-${access.assigned}-${access.canSaveCreators}`, assigned_team_member_id: access.assigned, is_on_hold: true };
    const restricted = await openPage({ splitProfiles: [creator], workDirectory: [restrictedWork], workDetails: { [restrictedWork.id]: restrictedWork }, canSaveCreators: access.canSaveCreators });
    try {
      const doc = restricted.window.document;
      restricted.window.PremiumUX.toast = () => {};
      doc.getElementById("createWorkTabBtn").click();
      for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(restrictedWork.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      const viewButton = [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details");
      if (viewButton) {
        viewButton.click();
        for (let attempt = 0; attempt < 50 && !doc.querySelector('[data-creator-rights-purchases]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.equal(doc.querySelector('[aria-label^="Release hold"]'), null);
    } finally { restricted.close(); }
  }
});

test("legacy work approved and accepted by Founder can start an additional AD Rights purchase", async () => {
  const creator = { id: "creator-legacy-rights", name: "Legacy Rights Creator", instagram_username: "legacy_rights_creator" };
  const work = {
    id: "work-legacy-rights", creator_profile_id: creator.id, creator, title: "Older approved work",
    work_status: "execution_complete", founder_decision: "approved", team_response_status: "accepted"
  };
  const rightsPurchaseLifecycle = { work, purchases: [] };
  const { window, calls, close } = await openPage({
    splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work }, rightsPurchaseLifecycle
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector('[aria-label="AD Rights monthly rate"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const panel = doc.querySelector("[data-creator-rights-purchases]");
    const add = [...panel.querySelectorAll("button")].find(button => button.textContent === "Add AD Rights purchase");
    assert.ok(add && !add.disabled, "legacy approved and accepted work is eligible without a normalized accepted offer ID");
    panel.querySelector('[aria-label="AD Rights monthly rate"]').value = "233";
    panel.querySelector('[aria-label="AD Rights duration in whole months"]').value = "2";
    panel.querySelector('[aria-label="AD Rights execution link"]').value = "https://example.com/rights";
    add.click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === `/api/creator-works/${work.id}/rights-purchases` && call.options?.method === "POST"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(calls.some(call => call.url === `/api/creator-works/${work.id}/rights-purchases` && call.options?.method === "POST"));
    await new Promise(resolve => setTimeout(resolve, 100));
  } finally { close(); }
});

test("AD Rights invoice set permits pre-approval replacement and freezes the batch on approval", async () => {
  const creator = { id: "creator-rights-invoice-flow", name: "Rights Invoice Creator", instagram_username: "rights_invoice_creator" };
  const work = {
    id: "work-rights-invoice-flow", creator_profile_id: creator.id, creator, title: "Rights invoice sequence",
    work_status: "approach_complete", accepted_offer_id: "offer-rights-invoice-flow", founder_decision: "approved"
  };
  const rightsPurchaseLifecycle = { work, purchases: [] };
  const { window, calls, close } = await openPage({ splitProfiles: [creator], workDirectory: [work], workDetails: { [work.id]: work }, rightsPurchaseLifecycle });
  try {
    const doc = window.document;
    window.confirm = () => true;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector("[data-creator-rights-purchases]"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const paymentsStage = doc.querySelector('#creatorHistoryDialogBody details[data-lazy-work-section="Payments and amount remaining"]');
    if (paymentsStage && !paymentsStage.open) paymentsStage.querySelector("summary").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('[aria-label="AD Rights monthly rate"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    doc.querySelector('[aria-label="AD Rights monthly rate"]').value = "7000";
    doc.querySelector('[aria-label="AD Rights duration in whole months"]').value = "1";
    doc.querySelector('[aria-label="AD Rights execution link"]').value = "https://example.com/rights-flow";
    doc.querySelector('[data-creator-rights-purchases] button').click();
    for (let attempt = 0; attempt < 40 && rightsPurchaseLifecycle.purchases.length !== 1; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const purchaseId = rightsPurchaseLifecycle.purchases[0].id;
    assert.equal(rightsPurchaseLifecycle.purchases[0].status, "draft");
    assert.equal(rightsPurchaseLifecycle.purchases[0].invoice_files.length, 0);

    for (let attempt = 0; attempt < 40 && !doc.querySelector("[data-creator-rights-purchases] .creator-payable-item"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const draftCard = doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
    [...draftCard.querySelectorAll("button")].find(button => button.textContent === "Submit for Founder approval").click();
    for (let attempt = 0; attempt < 40 && rightsPurchaseLifecycle.purchases[0].status !== "pending"; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(rightsPurchaseLifecycle.purchases[0].status, "pending", "draft submits without requiring an invoice");
    let pendingCard = doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
    assert.ok(pendingCard.querySelector('[aria-label="Attach AD Rights invoice files"]'));
    assert.ok([...pendingCard.querySelectorAll("button")].some(button => button.textContent === "Delete invoice") === false, "no delete action appears before an invoice exists");

    const attachInvoice = async (names) => {
      const fileNames = Array.isArray(names) ? names : [names];
      const card = doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
      const input = card.querySelector('[aria-label="Attach AD Rights invoice files"]');
      assert.ok(input, `${rightsPurchaseLifecycle.purchases[0].status} rights purchase exposes the invoice upload control`);
      const expectedCount = rightsPurchaseLifecycle.purchases[0].invoice_files.filter(invoice => !invoice.deleted_at).length + fileNames.length;
      const files = fileNames.map(name => new window.File(["invoice"], name, { type: "application/pdf" }));
      Object.defineProperty(input, "files", { configurable: true, value: files });
      input.dispatchEvent(new window.Event("change", { bubbles: true }));
      for (let attempt = 0; attempt < 40 && rightsPurchaseLifecycle.purchases[0].invoice_files.filter(invoice => !invoice.deleted_at).length < expectedCount; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.ok(fileNames.every(name => rightsPurchaseLifecycle.purchases[0].invoice_files.some(invoice => invoice.file_name === name && !invoice.deleted_at)));
      for (let attempt = 0; attempt < 40 && !fileNames.every(name => doc.querySelector("[data-creator-rights-purchases]")?.textContent.includes(name)); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.ok(fileNames.every(name => doc.querySelector("[data-creator-rights-purchases]")?.textContent.includes(name)),
        `invoice files did not render; calls=${JSON.stringify(calls.filter(call => call.url.includes("rights-purchases")))}`);
      return doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
    };

    pendingCard = await attachInvoice("pending.pdf");
    assert.ok([...pendingCard.querySelectorAll("button")].some(button => button.textContent === "Delete invoice"), "Founder can remove a pre-approval invoice");
    assert.equal(pendingCard.querySelector('[aria-label="Attach AD Rights invoice files"]'), null, "an attached set hides further uploads");
    [...pendingCard.querySelectorAll("button")].find(button => button.textContent === "Delete invoice").click();
    for (let attempt = 0; attempt < 40 && rightsPurchaseLifecycle.purchases[0].invoice_files.some(invoice => !invoice.deleted_at); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 40 && !doc.querySelector('[aria-label="Attach AD Rights invoice files"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    pendingCard = doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
    assert.ok(pendingCard.querySelector('[aria-label="Attach AD Rights invoice files"]'), "Founder deletion reopens the handler's replacement upload");
    pendingCard = await attachInvoice(["replacement-a.pdf", "replacement-b.pdf"]);
    assert.equal(pendingCard.querySelector('[aria-label="Attach AD Rights invoice files"]'), null,
      `upload visibility after replacement; files=${JSON.stringify(rightsPurchaseLifecycle.purchases[0].invoice_files)}; card=${pendingCard.textContent}; calls=${JSON.stringify(calls.filter(call => call.url.includes("rights-purchases") && call.options?.method === "POST"))}`);
    pendingCard = doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
    assert.equal(pendingCard.querySelector('[aria-label="Attach AD Rights invoice files"]'), null, "one complete batch is attached before approval");
    const approvalId = rightsPurchaseLifecycle.purchases[0].approval_request.id;
    await window.fetch(`/api/creator-approval-requests/${approvalId}/decision`, { method: "PATCH", body: JSON.stringify({ action: "approved" }) });
    assert.equal(rightsPurchaseLifecycle.purchases[0].status, "approved");

    doc.getElementById("closeCreatorHistoryBtn").click();
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector("[data-creator-rights-purchases] .creator-payable-item"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const approvedCard = doc.querySelector("[data-creator-rights-purchases] .creator-payable-item");
    assert.equal(purchaseId, rightsPurchaseLifecycle.purchases[0].id);
    assert.equal(approvedCard.querySelector('[aria-label="Attach AD Rights invoice files"]'), null, "approved purchase never exposes invoice upload");
    assert.equal([...approvedCard.querySelectorAll("button")].some(button => button.textContent === "Delete invoice"), false, "approved invoice set is immutable and has no delete action");
    assert.deepEqual(rightsPurchaseLifecycle.purchases[0].invoice_files.filter(invoice => !invoice.deleted_at).map(invoice => invoice.file_name), ["replacement-a.pdf", "replacement-b.pdf"]);
    assert.ok(calls.some(call => call.url === `/api/creator-rights-purchases/${purchaseId}/submit` && call.options?.method === "POST"));
    assert.equal(calls.filter(call => call.url === `/api/creator-rights-purchases/${purchaseId}/invoices` && call.options?.method === "POST").length, 2);
  } finally { close(); }
});

test("Work List keeps an inactive handler visible as an unavailable current assignment", async () => {
  const { window, close } = await openPage({ workDirectory: [{
    id: "inactive-handler-work", title: "Open work", work_status: "approach_complete",
    assigned_team_member_id: "inactive-handler", assigned_team_member_name: "Former teammate",
    creator: { id: "profile-inactive", name: "Creator", instagram_username: "creator" }
  }] });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Open work"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    for (let attempt = 0; attempt < 30 && ![...doc.querySelectorAll("#creatorWorkListBody .creator-work-assignee-select option")].some(option => option.textContent === "Sam"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const assignment = doc.querySelector("#creatorWorkListBody .creator-work-assignee-select");
    assert.ok(assignment);
    assert.equal(assignment.value, "__unavailable_current_assignee__");
    assert.equal(assignment.selectedOptions[0].textContent, "Current assignment unavailable");
    assert.equal(assignment.selectedOptions[0].disabled, true);
  } finally { close(); }
});

test("Work List details show full creator history while highlighting the selected work", async () => {
  const profile = {
    id: "profile-multi-status",
    name: "Dummy Creator",
    instagram_username: "dummy",
    creator_team: "SOCIAL",
    relationship_status: "currently_working",
    works: [
      {
        id: "work-rejected",
        creator_profile_id: "profile-multi-status",
        title: "Rejected campaign",
        work_status: "rejected",
        founder_decision: "rejected",
        created_at: "2026-11-06T12:00:00.000Z",
        rejection_reason: "Not good enough",
        work_data: { rejection_reason: "Not good enough" }
      },
      {
        id: "work-active",
        creator_profile_id: "profile-multi-status",
        title: "Active campaign",
        work_status: "negotiation_complete",
        founder_decision: "approved",
        created_at: "2026-11-05T12:00:00.000Z",
        work_data: {}
      }
    ]
  };
  const { window, calls, close } = await openPage({
    splitProfiles: [profile],
    workDirectory: profile.works.map(work => ({ ...work, creator: profile }))
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 30 && !doc.getElementById("creatorWorkListBody").textContent.includes("Rejected campaign"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const status = doc.getElementById("creatorWorkStatusFilter");
    status.value = "rejected";
    status.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise(resolve => setImmediate(resolve));
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Rejected campaign/);
    assert.doesNotMatch(doc.getElementById("creatorWorkListBody").textContent, /Active campaign/);
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Reason: Not good enough/);

    const callsBeforeDetails = calls.length;
    doc.querySelector("#creatorWorkListBody tr").cells[2].click();
    for (let attempt = 0; attempt < 30 && !doc.querySelector(".creator-work-history-card__selected"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const detailCalls = calls.slice(callsBeforeDetails);
    assert.equal(detailCalls.filter(call => /\/api\/creator-works\/[^/]+\/history$/.test(call.url)).length, 1);
    assert.equal(detailCalls.filter(call => /\/api\/creator-works\/[^/]+\/audit$/.test(call.url)).length, 1, "Work History uses the small audit response");
    assert.equal(doc.querySelectorAll(".creator-work-history-card").length, 2);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Not good enough/);
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Active campaign/);
    doc.getElementById("closeCreatorHistoryBtn").click();
    for (let attempt = 0; attempt < 30 && doc.getElementById("creatorHistoryDialog").open; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(status.value, "rejected", "closing Work Details preserves the active Work List filter");
    assert.match(doc.getElementById("creatorWorkListBody").textContent, /Rejected campaign/);
    assert.doesNotMatch(doc.getElementById("creatorWorkListBody").textContent, /Active campaign/);
  } finally { close(); }
});

test("Work Details refreshes stale creator history for a newly created work and collapses sibling cards", async () => {
  const profile = { id: "profile-new-work", name: "DummyTest", instagram_username: "dummytest", relationship_status: "currently_working" };
  const first = { id: "work-first", creator_profile_id: profile.id, creator: profile, title: "Test", work_status: "payment_complete", created_at: "2026-12-20T00:00:00Z" };
  const second = { id: "work-second", creator_profile_id: profile.id, creator: profile, title: "XOXO", work_status: "approach_complete", created_at: "2026-12-21T00:00:00Z" };
  profile.works = [{ ...first, creator: undefined }];
  const directory = [first];
  const { window, calls, close } = await openPage({ splitProfiles: [profile], workDirectory: directory });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes("Test"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const rowFor = title => [...doc.querySelectorAll("#creatorWorkListBody tr")].find(row => row.textContent.includes(title));
    rowFor("Test").cells[2].click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-first"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    directory.push(second);
    doc.getElementById("refreshCreatorWorkListBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes("XOXO"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const beforeSecond = calls.filter(call => /\/api\/creator-works\/[^/]+\/history$/.test(call.url)).length;
    rowFor("XOXO").cells[2].click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-second"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(calls.filter(call => /\/api\/creator-works\/[^/]+\/history$/.test(call.url)).length, beforeSecond + 1, "a cache missing the selected work is refreshed");
    assert.ok(doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-second"]'));
    assert.equal(doc.querySelectorAll(".creator-work-history-card").length, 2);
    assert.ok(doc.querySelector('.creator-work-history-card--collapsed[data-creator-work-id="work-first"]'));
    const openFirst = doc.querySelector('.creator-work-history-card--collapsed[data-creator-work-id="work-first"] .creator-work-history-card__open');
    assert.ok(openFirst, "sibling work has an explicit expand action");
    openFirst.click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-first"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-first"]'), "the sibling can be expanded on demand");
  } finally { close(); }
});

test("Work Details ignores a late history response after another work opens", async () => {
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const profile = { id: "profile-detail-race", name: "Race Creator", instagram_username: "race_creator" };
  const works = [
    { id: "work-detail-race-a", creator_profile_id: profile.id, creator: profile, title: "Slow work A", work_status: "approach_complete", created_at: "2026-12-20T00:00:00Z" },
    { id: "work-detail-race-b", creator_profile_id: profile.id, creator: profile, title: "Fast work B", work_status: "approach_complete", created_at: "2026-12-19T00:00:00Z" }
  ];
  profile.works = works.map(({ creator: _creator, ...work }) => work);
  const { window, close } = await openPage({
    splitProfiles: [profile], workDirectory: works,
    workHistoryGates: { "work-detail-race-a": firstGate }
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes("Fast work B"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const rowFor = title => [...doc.querySelectorAll("#creatorWorkListBody tr")].find(row => row.textContent.includes(title));
    assert.ok(rowFor("Slow work A"), doc.getElementById("creatorWorkListStatus").textContent);
    rowFor("Slow work A").cells[2].click();
    for (let attempt = 0; attempt < 40 && doc.getElementById("creatorHistoryDialogBody").dataset.activeWorkId !== "work-detail-race-a"; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    rowFor("Fast work B").cells[2].click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-detail-race-b"]'); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-detail-race-b"]'));
    releaseFirst();
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(doc.getElementById("creatorHistoryDialogBody").dataset.activeWorkId, "work-detail-race-b");
    assert.ok(doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-detail-race-b"]'));
    assert.equal(doc.querySelector('.creator-work-history-card--selected[data-creator-work-id="work-detail-race-a"]'), null);
  } finally { releaseFirst(); close(); }
});

test("Work Details shows selected-work offer rounds with Founder decisions and excludes sibling rounds", async () => {
  const profile = { id: "profile-offer-history", name: "Offer History Creator", instagram_username: "offers", creator_team: "SOCIAL", relationship_status: "currently_working" };
  const selected = { id: "work-offer-selected", creator_profile_id: profile.id, creator: profile, title: "Selected campaign", work_status: "approach_complete", approach_status: "submitted", founder_decision: "pending", created_at: "2026-12-17T10:00:00.000Z" };
  const sibling = { id: "work-offer-sibling", creator_profile_id: profile.id, creator: profile, title: "Sibling campaign", work_status: "approach_complete", created_at: "2026-12-16T10:00:00.000Z" };
  profile.works = [{ ...selected, creator: undefined }, { ...sibling, creator: undefined }];
  const { window, calls, close } = await openPage({
    splitProfiles: [profile], workDirectory: [selected, sibling], workDetails: { [selected.id]: selected },
    workOfferHistory: {
      [selected.id]: [
        { round_number: 1, offer_party: "creator", content_amount: "25000.00", ad_rights_amount: "7000.00", total_amount: "32000.00", created_by_name: "Anjali", created_at: "2026-12-17T10:00:00.000Z" },
        { round_number: 2, offer_party: "founder", content_amount: "20000.00", ad_rights_amount: "7000.00", total_amount: "27000.00", note: "Bundled counter", created_by_name: "Founder", created_at: "2026-12-18T10:30:00.000Z", approval_requests: [{ status: "rejected", decision_reason: "Please revisit the content amount." }] }
      ],
      [sibling.id]: [{ round_number: 1, offer_party: "creator", content_amount: "99999.00", total_amount: "99999.00", note: "sibling only" }]
    }
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(selected.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const selectedRow = [...doc.querySelectorAll("#creatorWorkListBody tr")].find(row => row.textContent.includes(selected.title));
    assert.ok(selectedRow, doc.getElementById("creatorWorkListStatus").textContent);
    [...selectedRow.querySelectorAll("button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 80 && !doc.querySelector("[data-creator-work-followups]"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const cards = [...doc.querySelectorAll(".creator-work-history-card")];
    const selectedCard = cards.find(card => card.dataset.creatorWorkId === selected.id);
    const siblingCard = cards.find(card => card.dataset.creatorWorkId === sibling.id);
    assert.ok(selectedCard);
    assert.ok(siblingCard);
    const history = selectedCard.querySelector(".creator-offer-history");
    assert.ok(history);
    assert.match(history.textContent, /Creator - ₹25,000/);
    assert.match(history.textContent, /25,000/);
    assert.match(history.textContent, /Founder - ₹20,000/);
    assert.match(history.textContent, /Bundled counter/);
    assert.match(history.textContent, /Founder rejected/);
    assert.match(history.textContent, /Please revisit the content amount/);
    assert.match(history.textContent, /Anjali - 17 Dec 2026/);
    assert.match(history.textContent, /Founder - 18 Dec 2026/);
    assert.match(history.textContent, /17 Dec 2026/);
    assert.doesNotMatch(siblingCard.textContent, /Offer rounds|sibling only|₹99,999/);
    const offerForm = history.querySelector("form");
    assert.ok(offerForm, "a stale pending status without an active approval request does not block the first Team offer");
    assert.equal(offerForm.elements.offer_party.value, "TEAM", "existing creator opening quote defaults the next round to Team");
    offerForm.elements.content_amount.value = "23000";
    offerForm.elements.note.value = "Updated bundled offer";
    offerForm.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === `/api/creator-works/${selected.id}/offers` && call.options?.method === "POST"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const offerWrite = calls.find(call => call.url === `/api/creator-works/${selected.id}/offers` && call.options?.method === "POST");
    assert.ok(offerWrite);
    assert.deepEqual(JSON.parse(offerWrite.options.body), {
      offer_party: "TEAM", content_amount: "23000", pricing_mode: "PACKAGE", note: "Updated bundled offer"
    });
    for (let attempt = 0; attempt < 60 && calls.filter(call => call.url === `/api/creator-works/${selected.id}/offers` && call.options?.method !== "POST").length < 2; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(calls.filter(call => call.url === `/api/creator-works/${selected.id}/offers` && call.options?.method !== "POST").length, 2, "offer history reloads after the write");
    assert.equal(doc.querySelector('.creator-work-history-card--selected [data-work-stage="negotiation"]')?.open, true, "saving an offer leaves Negotiation expanded");
  } finally { close(); }
});

test("Negotiation explains a pending legacy Founder request and keeps offer entry blocked", async () => {
  const profile = { id: "profile-legacy-pending-offer", name: "Pending Creator", instagram_username: "pending_creator" };
  const work = { id: "work-legacy-pending-offer", creator_profile_id: profile.id, creator: profile, title: "Pending Founder work", work_status: "approach_complete", founder_decision: "pending" };
  const { window, close } = await openPage({
    splitProfiles: [profile], workDirectory: [work], workDetails: { [work.id]: work },
    workOfferPendingApprovals: { [work.id]: { target_kind: "LEGACY_WORK", source_kind: "legacy_import" } }
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 60 && !doc.querySelector(".creator-offer-history"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const history = doc.querySelector(".creator-offer-history");
    assert.ok(history);
    assert.match(history.textContent, /Founder approval is pending for this work/);
    assert.match(history.textContent, /Resolve it in Founder approvals/);
    assert.equal(history.querySelector("form"), null);
  } finally { close(); }
});

test("Work List sends modern creator accept and bundled counter responses for the selected work", async () => {
  const creator = { id: "profile-team-response", name: "Team Response Creator", instagram_username: "team_response" };
  const acceptWork = { id: "work-team-accept", creator_profile_id: creator.id, creator, title: "Accept campaign", work_status: "negotiation_complete", founder_decision: "approved", team_response_status: "pending" };
  const counterWork = { id: "work-team-counter", creator_profile_id: creator.id, creator, title: "Counter campaign", work_status: "negotiation_complete", founder_decision: "approved", team_response_status: "pending" };
  const { window, calls, close } = await openPage({ splitProfiles: [creator], workDirectory: [acceptWork, counterWork] });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(acceptWork.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const rowFor = title => [...doc.querySelectorAll("#creatorWorkListBody tr")].find(row => row.textContent.includes(title));
    const acceptButton = [...rowFor(acceptWork.title).querySelectorAll("button")].find(button => button.textContent === "Creator accepted");
    assert.ok(acceptButton, "approved pending offer exposes the creator acceptance action");
    acceptButton.click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === `/api/creator-works/${acceptWork.id}/team-response`); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const acceptCall = calls.find(call => call.url === `/api/creator-works/${acceptWork.id}/team-response`);
    assert.equal(acceptCall.options.method, "PATCH");
    assert.deepEqual(JSON.parse(acceptCall.options.body), { action: "accept", ad_rights_amount: null });

    const prompts = ["22000", "7000"];
    window.prompt = () => prompts.shift();
    const counterButton = [...rowFor(counterWork.title).querySelectorAll("button")].find(button => button.textContent === "Enter counter-offer");
    assert.ok(counterButton, "approved pending offer exposes the creator counter action");
    counterButton.click();
    for (let attempt = 0; attempt < 40 && !calls.some(call => call.url === `/api/creator-works/${counterWork.id}/team-response`); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const counterCall = calls.find(call => call.url === `/api/creator-works/${counterWork.id}/team-response`);
    assert.equal(counterCall.options.method, "PATCH");
    assert.deepEqual(JSON.parse(counterCall.options.body), { action: "renegotiate", price: "22000", ad_rights_amount: "7000" });
    for (let attempt = 0; attempt < 80 && /Loading Founder decisions|Loading AD Rights approvals|Loading payment approvals/.test([
      doc.getElementById("founderDecisionQueueStatus").textContent,
      doc.getElementById("founderAdRightsApprovalStatus").textContent,
      doc.getElementById("founderPayableApprovalStatus").textContent
    ].join(" ")); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    for (let attempt = 0; attempt < 3; attempt++) await new Promise(resolve => setImmediate(resolve));
  } finally { close(); }
});

test("Work Details adds simple remarks and keeps follow-up history readable", async () => {
  const profile = { id: "profile-followup-acceptance", name: "Follow-up Creator", instagram_username: "followup_creator" };
  const work = {
    id: "work-followup-acceptance", creator_profile_id: profile.id, creator: profile,
    title: "Follow-up acceptance work", work_status: "approach_complete"
  };
  const { window, calls, close } = await openPage({ workDirectory: [work], workDetails: { [work.id]: work } });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 50 && !doc.querySelector("[data-creator-work-followups] form"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    const followupUrl = `/api/creator-works/${work.id}/followups`;
    const createdRemark = doc.querySelector("[data-creator-work-followups] form");
    assert.ok(createdRemark);
    assert.equal(createdRemark.elements.item_kind, undefined);
    assert.equal(createdRemark.elements.contact, undefined);
    assert.equal(createdRemark.elements.channel, undefined);
    assert.equal(createdRemark.elements.next_due_date, undefined);
    createdRemark.elements.remark.value = "Discussed initial campaign scope.";
    createdRemark.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorHistoryDialogBody").textContent.includes("Discussed initial campaign scope."); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const remarkPost = calls.find(call => call.url === followupUrl && call.options?.method === "POST");
    assert.ok(remarkPost);
    assert.deepEqual(JSON.parse(remarkPost.options.body), { item_kind: "remark", remark: "Discussed initial campaign scope." });
    assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, /Added by Alex/);
    assert.equal(doc.getElementById("creatorHistoryDialogBody").textContent.includes("No remarks or scheduled follow-ups."), false);
  } finally { close(); }
});

test("Work Details records dated delivery per video and completes content only after the third of three", async () => {
  const profile = { id: "profile-content-three", name: "Three Video Creator", instagram_username: "three_video_creator" };
  const work = {
    id: "work-content-three", creator_profile_id: profile.id, creator: profile,
    title: "Three video content delivery", work_status: "content_pending"
  };
  const content = {
    work,
    status: { creator_work_id: work.id, required_units: 3, delivered_units: 0, content_status: "content_pending", unknown_history_units: 0 },
    units: [1, 2, 3].map(ordinal => ({
      content_unit_id: `content-unit-${ordinal}`, creator_work_id: work.id, ordinal,
      label: `Video ${ordinal}`, delivered_on: null, revision_outstanding: false,
      publication_count: 0, events: [], publications: []
    }))
  };
  const { window, calls, close } = await openPage({
    splitProfiles: [profile],
    workDirectory: [work],
    workDetails: { [work.id]: work },
    workContent: { [work.id]: content }
  });
  try {
    const doc = window.document;
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 40 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const openContentWork = [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details");
    assert.ok(openContentWork, JSON.stringify({ html: doc.getElementById("creatorWorkListBody").innerHTML, status: doc.getElementById("creatorWorkListStatus").textContent, calls: calls.map(call => call.url) }));
    openContentWork.click();
    for (let attempt = 0; attempt < 50 && doc.querySelectorAll(".creator-content-unit").length !== 3; attempt++) await new Promise(resolve => setTimeout(resolve, 10));

    const recordDelivery = async (ordinal, date) => {
      const unit = [...doc.querySelectorAll(".creator-content-unit")].find(item => item.querySelector("h5").textContent === `Video ${ordinal}`);
      assert.ok(unit, `video ${ordinal} has a delivery control`);
      const dateInput = unit.querySelector('[aria-label="Content event date"]');
      dateInput.value = date;
      unit.querySelector("button").click();
      for (let attempt = 0; attempt < 50 && !doc.getElementById("creatorHistoryDialogBody").textContent.includes(`${ordinal} of 3 videos delivered`); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      assert.match(doc.getElementById("creatorHistoryDialogBody").textContent, new RegExp(`${ordinal} of 3 videos delivered`));
      assert.equal(content.status.content_status, ordinal === 3 ? "content_complete" : "content_pending");
      const refreshedUnit = [...doc.querySelectorAll(".creator-content-unit")].find(item => item.querySelector("h5").textContent === `Video ${ordinal}`);
      assert.match(refreshedUnit.textContent, new RegExp(`Delivered ${date}`));
      assert.match(refreshedUnit.textContent, /Alex/);
    };

    await recordDelivery(1, "2026-12-10");
    assert.equal(work.work_status, "content_pending", "one delivered video leaves the work content pending");
    await recordDelivery(2, "2026-12-11");
    assert.equal(work.work_status, "content_pending", "two of three delivered videos leaves the work content pending");
    await recordDelivery(3, "2026-12-12");
    assert.equal(work.work_status, "content_complete", "the third dated delivery completes content without a publication");

    const eventWrites = calls.filter(call => /\/content-units\/[^/]+\/events$/.test(call.url) && call.options?.method === "POST");
    assert.equal(eventWrites.length, 3);
    assert.deepEqual(eventWrites.map(call => call.url), [
      `/api/creator-works/${work.id}/content-units/content-unit-1/events`,
      `/api/creator-works/${work.id}/content-units/content-unit-2/events`,
      `/api/creator-works/${work.id}/content-units/content-unit-3/events`
    ]);
    assert.deepEqual(eventWrites.map(call => JSON.parse(call.options.body)), [
      { event_kind: "DELIVERED", event_date: "2026-12-10", note: "" },
      { event_kind: "DELIVERED", event_date: "2026-12-11", note: "" },
      { event_kind: "DELIVERED", event_date: "2026-12-12", note: "" }
    ]);
    assert.equal(calls.some(call => call.url.includes("/publications") && call.options?.method === "POST"), false, "publication is optional for content completion");
    assert.ok(calls.filter(call => call.url.endsWith("/content") && !call.options?.method).length >= 4, "content state is reloaded after every dated delivery");
  } finally { close(); }
});

test("legacy delivery with unknown history requires a confirmed date before recording delivery", async () => {
  const profile = { id: "profile-unknown-delivery", name: "Unknown Delivery Creator", instagram_username: "unknown_delivery_creator" };
  const work = { id: "work-unknown-delivery", creator_profile_id: profile.id, creator: profile, title: "Unknown old delivery", work_status: "execution_complete" };
  const content = {
    work,
    status: { creator_work_id: work.id, required_units: 1, delivered_units: 0, content_status: "delivery_history_unknown", unknown_history_units: 1 },
    units: [{ content_unit_id: "unknown-delivery-unit", creator_work_id: work.id, ordinal: 1, label: "Video 1", delivered_on: null, delivery_history_unknown: true, revision_outstanding: false, publication_count: 0, events: [], publications: [] }]
  };
  const { window, calls, close } = await openPage({ splitProfiles: [profile], workDirectory: [work], workDetails: { [work.id]: work }, workContent: { [work.id]: content } });
  try {
    const doc = window.document;
    window.PremiumUX.toast = () => {};
    doc.getElementById("createWorkTabBtn").click();
    for (let attempt = 0; attempt < 35 && !doc.getElementById("creatorWorkListBody").textContent.includes(work.title); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    [...doc.querySelectorAll("#creatorWorkListBody button")].find(button => button.textContent === "View details").click();
    for (let attempt = 0; attempt < 40 && !doc.querySelector(".creator-content-unit"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const unit = doc.querySelector(".creator-content-unit");
    assert.match(unit.textContent, /Historical delivery status unknown\. Record a delivery only when its date is confirmed\./);
    const date = unit.querySelector('[aria-label="Content event date"]');
    assert.equal(date.value, "");
    assert.equal(date.required, true);
    unit.querySelector("button").click();
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(calls.some(call => call.url.endsWith("/content-units/unknown-delivery-unit/events") && call.options?.method === "POST"), false);
    assert.equal(content.status.content_status, "delivery_history_unknown");

    date.value = "2026-10-05";
    unit.querySelector("button").click();
    for (let attempt = 0; attempt < 50 && !calls.some(call => call.url.endsWith("/content-units/unknown-delivery-unit/events") && call.options?.method === "POST"); attempt++) await new Promise(resolve => setTimeout(resolve, 10));
    const write = calls.find(call => call.url.endsWith("/content-units/unknown-delivery-unit/events") && call.options?.method === "POST");
    assert.ok(write);
    assert.equal(JSON.parse(write.options.body).event_date, "2026-10-05");
    assert.equal(content.status.content_status, "content_complete");
    assert.equal(content.units[0].delivery_history_unknown, false);
  } finally { close(); }
});

test("Creator workspace tabs expose their active panels and support arrow-key navigation", async () => {
  const { window, close } = await openPage();
  try {
    const doc = window.document;
    const tablist = doc.getElementById("creatorHeroActions");
    const creatorTab = doc.getElementById("heroAddCreatorBtn");
    const workTab = doc.getElementById("createWorkTabBtn");
    const founderTab = doc.getElementById("newCreatorDashboardBtn");
    const creatorPanel = doc.getElementById("creatorProfilesListPanel");
    const workPanel = doc.getElementById("createWorkPanel");
    const founderPanel = doc.getElementById("newCreatorDashboardPanel");

    assert.equal(workTab.getAttribute("aria-selected"), "true");
    assert.equal(workPanel.hidden, false);
    assert.equal(workPanel.getAttribute("aria-labelledby"), workTab.id);
    assert.equal(creatorPanel.getAttribute("aria-labelledby"), creatorTab.id);
    assert.equal(founderPanel.getAttribute("aria-labelledby"), founderTab.id);

    workTab.focus();
    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    assert.equal(doc.activeElement, creatorTab);
    assert.equal(creatorTab.getAttribute("aria-selected"), "true");
    assert.equal(creatorPanel.hidden, false);
    assert.equal(workTab.getAttribute("aria-selected"), "false");
    assert.equal(workPanel.hidden, true);

    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert.equal(doc.activeElement, workTab);
    assert.equal(workTab.getAttribute("aria-selected"), "true");
    assert.equal(workPanel.hidden, false);

    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert.equal(doc.activeElement, founderTab);
    assert.equal(founderTab.getAttribute("aria-selected"), "true");
    assert.equal(founderPanel.hidden, false);
    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    assert.equal(doc.activeElement, creatorTab, "Home moves focus to the first available tab");
    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "End", bubbles: true }));
    assert.equal(doc.activeElement, founderTab, "End moves focus to the last available tab");
    await new Promise(resolve => setTimeout(resolve, 100));
  } finally { close(); }
});

test("view-only users can keyboard-navigate visible workspace tabs without landing on hidden Founder tabs", async () => {
  const work = { id: "viewable-work-tab", title: "Viewable work", work_status: "not_started", creator_settlement_status: "unpaid" };
  const { window, close } = await openPage({
    userRole: "NON_ADMIN", canSaveCreators: false, creatorViewAccess: true, creatorEditAccess: false,
    workDirectory: [work]
  });
  try {
    const doc = window.document;
    const tablist = doc.getElementById("creatorHeroActions");
    const creatorTab = doc.getElementById("heroAddCreatorBtn");
    const workTab = doc.getElementById("createWorkTabBtn");
    const founderTab = doc.getElementById("newCreatorDashboardBtn");
    assert.equal(founderTab.hidden, true);
    assert.equal(workTab.disabled, false, "View access keeps Work List navigable without Edit access");
    assert.equal(doc.getElementById("openCreateWorkBtn").hidden, true, "View users cannot see the Add Work action");

    workTab.focus();
    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert.equal(doc.activeElement, creatorTab, "hidden Founder tab is skipped when navigation wraps");
    assert.equal(creatorTab.getAttribute("aria-selected"), "true");
    assert.equal(doc.getElementById("creatorProfilesListPanel").hidden, false);

    tablist.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert.equal(doc.activeElement, workTab);
    assert.equal(workTab.getAttribute("aria-selected"), "true");
    assert.equal(doc.getElementById("createWorkPanel").hidden, false);
    await new Promise(resolve => setTimeout(resolve, 150));
  } finally { close(); }
});

test("Work List shows paid settlement separately from outstanding content", async () => {
  const creator = { id: "creator-early-paid", name: "Early Paid Creator", instagram_username: "early_paid" };
  const work = {
    id: "work-early-paid", creator_profile_id: creator.id, creator, title: "Three video campaign",
    work_status: "content_pending", creator_settlement_status: "fully_paid", accepted_offer_id: "offer-early-paid",
    work_data: { payment_done_at: "2026-12-17T10:00:00Z", payment_invoice_path: "invoice.pdf" }
  };
  const { window, close } = await openPage({ splitProfiles: [creator], workDirectory: [work] });
  try {
    const doc = window.document;
    const body = doc.getElementById("creatorWorkListBody");
    for (let attempt = 0; attempt < 30 && !body.textContent.includes("Three video campaign"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    const row = body.querySelector("tr");
    assert.ok(row);
    assert.match(row.cells[5].textContent, /Content pending/);
    assert.match(row.cells[5].textContent, /Payment: Fully paid/);
    assert.match(doc.getElementById("creatorWorkListStatus").textContent, /Active 1/);
    assert.match(doc.getElementById("creatorWorkListStatus").textContent, /Payment pending 0/);

    const filter = doc.getElementById("creatorWorkStatusFilter");
    filter.value = "payment_complete";
    filter.dispatchEvent(new window.Event("change", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && !body.textContent.includes("Three video campaign"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.match(body.textContent, /Three video campaign/);
    filter.value = "payment_pending";
    filter.dispatchEvent(new window.Event("change", { bubbles: true }));
    for (let attempt = 0; attempt < 30 && body.textContent.includes("Three video campaign"); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.doesNotMatch(body.textContent, /Three video campaign/);
  } finally { close(); }
});
