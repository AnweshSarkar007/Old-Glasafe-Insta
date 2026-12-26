const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeProfile, normalizeCreatorAccount, addCreatorAccount, setCreatorPrimaryAccount, normalizeApproach, normalizeApproachCommunicationFiles, normalizeCreatorWorkflowNegotiation, normalizeCreatorExecution, normalizePaymentAdRights, normalizeAcceptedDetails, createCreatorProfile, updateCreatorProfile, updateCreatorProfileRelationshipStatus, createCreatorWork, listCreators, listCreatorProfiles, listCreatorWorkDirectory, listCreatorFounderDecisionQueue, listCreatorPayables, getCreatorWorkPaymentSummary, getCreatorWorkAudit, getCreator, findCreatorByInstagramUsername, getCreatorHistory, listCreatorProfileFollowups, createCreatorWorkFollowup, transitionCreatorWorkFollowup, saveCreatorWorkApproach, updateCreatorWorkflowNegotiation, confirmCreatorWorkflowNegotiation, updateCreatorPayment, updateCreatorMetrics, decideCreatorWork, respondToCreatorWorkOffer, markCreatorPayablePaid, recordCreatorContentUnitEvent, addCreatorContentPublication, addCreatorPayableInvoiceFiles, addCreatorRightsPurchaseInvoiceFiles, getCreatorWorkContent, reassignCreatorWork, getCreatorPaymentDocumentPath, getCreatorExecutionContractPath, getCreatorApproachCommunicationFilePath, getCreatorAdRightsInvoice, getCreatorWorkApproachCommunicationFilePath, getCreatorWorkExecutionContractPath, countCreatorPendingApprovals, creatorWorkStatus, creatorWorkIsClosed, CreatorError } = require("../services/influencerCore");

test("Creator Founder tab count sums all actionable approval kinds", async () => {
  const seenKinds = [];
  const db = {
    from(table) {
      assert.equal(table, "creator_approval_requests");
      const query = { kind: null,
        select(_columns, options) { assert.deepEqual(options, { count: "exact", head: true }); return this; },
        eq(column, value) { if (column === "request_kind") this.kind = value; else assert.deepEqual([column, value], ["status", "pending"]); return this; },
        then(resolve, reject) { seenKinds.push(this.kind); return Promise.resolve({ data: null, error: null, count: { PRICE: 2, AD_RIGHTS: 3, PAYMENT: 4 }[this.kind] }).then(resolve, reject); }
      };
      return query;
    }
  };
  assert.equal(await countCreatorPendingApprovals(db), 9);
  assert.deepEqual(seenKinds.sort(), ["AD_RIGHTS", "PAYMENT", "PRICE"]);
});

test("legacy Creator metrics endpoint writes the mapped canonical normalized profile", async () => {
  const legacyId = "00000000-0000-4000-8000-000000000301";
  const sourceProfileId = "00000000-0000-4000-8000-000000000302";
  const canonicalProfileId = "00000000-0000-4000-8000-000000000303";
  const writes = [];
  const db = {
    from(table) {
      const state = { table, filters: {}, values: null, columns: "" };
      const builder = {
        select(columns) { state.columns = columns; return this; },
        update(values) { state.values = values; writes.push({ table, values }); return this; },
        eq(column, value) { state.filters[column] = value; return this; },
        is(column, value) { state.filters[column] = value; return this; },
        async maybeSingle() {
          if (table === "creator_works") return { data: { creator_profile_id: sourceProfileId }, error: null };
          if (table === "creator_profiles" && !state.values) return state.filters.id === sourceProfileId
            ? { data: { id: sourceProfileId, merged_into_creator_profile_id: canonicalProfileId }, error: null }
            : { data: null, error: null };
          return { data: { id: canonicalProfileId, ads_running_currently: 4 }, error: null };
        }
      };
      return builder;
    }
  };
  const result = await updateCreatorMetrics(db, legacyId, { ads_running_currently: "4" });
  assert.deepEqual(result, { id: canonicalProfileId, ads_running_currently: 4 });
  assert.deepEqual(writes, [{ table: "creator_profiles", values: { ads_running_currently: 4 } }]);
});

test("legacy Creator metrics endpoint fails closed without an exact normalized work mapping", async () => {
  const db = {
    from(table) {
      assert.ok(["creator_profiles", "creator_works"].includes(table));
      return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: null, error: null }; } };
    }
  };
  await assert.rejects(updateCreatorMetrics(db, "00000000-0000-4000-8000-000000000304", { ads_running_currently: "2" }),
    error => error instanceof CreatorError && error.status === 409 && /normalized work mapping/.test(error.message));
});

test("Social, Performance and Influencer Marketing handlers can be assigned to work", async () => {
  const workId = "00000000-0000-4000-8000-000000000121";
  const assigneeId = "00000000-0000-4000-8000-000000000122";
  const actorId = "00000000-0000-4000-8000-000000000123";
  let rpcCall;
  const db = {
    from(table) {
      assert.equal(table, "employee_users");
      return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: { id: assigneeId, designation: "Influencer Marketing" }, error: null }; } };
    },
    async rpc(name, args) { rpcCall = { name, args }; return { data: { id: workId, assigned_team_member_id: assigneeId }, error: null }; }
  };
  const result = await reassignCreatorWork(db, workId, { assigned_team_member_id: assigneeId }, actorId);
  assert.equal(result.id, workId);
  assert.deepEqual(rpcCall, { name: "reassign_creator_work", args: {
    p_creator_work_id: workId, p_assigned_team_member_id: assigneeId, p_assigned_by: actorId
  } });
});

test("handler reassignment rejects inactive or non-team assignees before writing", async () => {
  const workId = "00000000-0000-4000-8000-000000000131";
  const assigneeId = "00000000-0000-4000-8000-000000000132";
  let rpcCalled = false;
  const db = {
    from() { return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: { id: assigneeId, designation: "Admin" }, error: null }; } }; },
    async rpc() { rpcCalled = true; return { data: null, error: null }; }
  };
  await assert.rejects(reassignCreatorWork(db, workId, { assigned_team_member_id: assigneeId }, "00000000-0000-4000-8000-000000000133"), /active Social, Performance, or Influencer Marketing team member/i);
  assert.equal(rpcCalled, false);
});

test("content delivery service validates feedback and sends dated events to the atomic RPC", async () => {
  const workId = "00000000-0000-4000-8000-000000000101";
  const unitId = "00000000-0000-4000-8000-000000000102";
  const actorId = "00000000-0000-4000-8000-000000000103";
  const calls = [];
  const db = { async rpc(name, args) { calls.push({ name, args }); return { data: { id: "event-1" }, error: null }; } };
  await assert.rejects(recordCreatorContentUnitEvent(db, workId, unitId, {
    event_kind: "FEEDBACK", event_date: "2026-12-17", note: "   "
  }, actorId), /feedback or revision details/i);
  assert.equal(calls.length, 0);
  const event = await recordCreatorContentUnitEvent(db, workId, unitId, {
    event_kind: "delivered", event_date: "2026-12-17", note: "Initial cut received"
  }, actorId);
  assert.equal(event.id, "event-1");
  assert.equal(calls[0].name, "record_creator_content_unit_event");
  assert.equal(calls[0].args.p_event_kind, "DELIVERED");
  assert.equal(calls[0].args.p_event_date, "2026-12-17");
  assert.equal(calls[0].args.p_actor_id, actorId);
});

test("content publications validate URL and date and map duplicate ledger conflicts", async () => {
  const workId = "00000000-0000-4000-8000-000000000111";
  const unitId = "00000000-0000-4000-8000-000000000112";
  const actorId = "00000000-0000-4000-8000-000000000113";
  let called = false;
  const db = { async rpc(name, args) { called = true; assert.equal(name, "add_creator_content_publication"); assert.equal(args.p_publication_url, "https://instagram.com/p/abc"); return { error: { code: "23505", message: "duplicate publication" } }; } };
  await assert.rejects(addCreatorContentPublication(db, workId, unitId, {
    publication_url: "javascript:alert(1)", published_on: "2026-12-17"
  }, actorId), /HTTP or HTTPS/i);
  assert.equal(called, false);
  await assert.rejects(addCreatorContentPublication(db, workId, unitId, {
    publication_url: "https://instagram.com/p/abc", published_on: "2026-12-17"
  }, actorId), error => error instanceof CreatorError && error.status === 409 && /duplicate publication/.test(error.message));
  assert.equal(called, true);
});

test("profile inputs are normalized to the two-table schema without accepting client-owned columns", () => {
  const profile = normalizeProfile({
    name: "  Aanya Sharma ", instagram_username: "  Aanya.Creates ", followers_count: "9007199254740993",
    previously_worked: false, content_categories: ["Beauty", " Lifestyle "],
    manager_contact_number: " +91 91234 56789 ", manager_email: "manager@example.com",
    assigned_team_member_id: null, id: "overridden", created_at: "yesterday"
  });
  assert.equal(profile.name, "Aanya Sharma");
  assert.equal(profile.instagram_username, "aanya.creates");
  assert.equal(profile.followers_count, "9007199254740993");
  assert.equal(profile.previously_worked, false);
  assert.equal(profile.relationship_status, "previously_worked");
  assert.equal(profile.manager_contact_number, "+91 91234 56789");
  assert.equal(profile.manager_email, "manager@example.com");
  assert.deepEqual(profile.content_categories, ["Beauty", "Lifestyle"]);
  assert.equal("id" in profile, false);
  assert.equal("created_at" in profile, false);
});

test("profile relationship status accepts only the two supported values", () => {
  const base = { name: "A", instagram_username: "a_creator", followers_count: "1", previously_worked: false };
  assert.equal(normalizeProfile({ ...base, relationship_status: "currently_working" }).relationship_status, "currently_working");
  assert.throws(() => normalizeProfile({ ...base, relationship_status: "prospect" }), /relationship status/i);
});

test("legacy Creator relationship status writes only to the normalized profile", async () => {
  const profileId = "00000000-0000-4000-8000-000000000099";
  let updatePayload;
  const db = { from(table) {
    assert.equal(table, "creator_profiles");
    return {
      update(payload) { updatePayload = payload; return this; },
      eq(column, value) { assert.equal(column, "id"); assert.equal(value, profileId); return this; },
      is() { return this; },
      select() { return this; },
      async maybeSingle() { return { data: { id: profileId, relationship_status: updatePayload.relationship_status }, error: null }; }
    };
  } };
  assert.deepEqual(await updateCreatorProfileRelationshipStatus(db, profileId, "previously_worked"), {
    id: profileId, relationship_status: "previously_worked"
  });
  assert.equal(updatePayload.relationship_status, "previously_worked");
  await assert.rejects(updateCreatorProfileRelationshipStatus(db, profileId, "prospect"), /Invalid creator relationship status/);
});

test("split creator identity allows a blank display name and normalizes additional Instagram accounts", () => {
  const profile = normalizeProfile({
    instagram_username: "Aanya.Style", followers_count: "0", previously_worked: false
  }, { allowBlankName: true });
  assert.equal(profile.name, null);
  assert.equal(profile.instagram_username, "aanya.style");
  assert.deepEqual(normalizeCreatorAccount({ instagram_username: "@Aanya.Performance" }), {
    instagram_username: "aanya.performance",
    instagram_profile_url: "https://www.instagram.com/aanya.performance/",
    followers_count: null
  });
  assert.throws(() => normalizeProfile({
    instagram_username: "aanya", followers_count: "0", previously_worked: false
  }), /Creator name is required/);
});

test("Instagram identity normalization unifies at-signs and valid profile URLs", () => {
  const base = { name: "A", followers_count: "1", previously_worked: false };
  assert.equal(normalizeProfile({ ...base, instagram_username: " @Example " }).instagram_username, "example");
  assert.equal(normalizeProfile({ ...base, instagram_username: "https://www.instagram.com/Example/" }).instagram_username, "example");
  assert.throws(() => normalizeProfile({ ...base, instagram_username: "https://example.com/Example" }), /Instagram profile URL/);
  assert.throws(() => normalizeProfile({ ...base, instagram_username: "@" }), /Invalid Instagram username/);
});

test("adding another Instagram account keeps creator identity separate from phone numbers", async () => {
  const profileId = "00000000-0000-4000-8000-000000000050";
  let inserted;
  const account = { id: "00000000-0000-4000-8000-000000000051", creator_profile_id: profileId, instagram_username: "creator.performance", is_primary: false };
  const db = {
    from(table) {
      if (table === "creator_profiles") return {
        select() { return this; }, eq() { return this; },
        async maybeSingle() { return { data: { id: profileId }, error: null }; }
      };
      assert.equal(table, "creator_accounts");
      return {
        insert(value) { inserted = value; return this; },
        select() { return this; },
        async single() { return { data: account, error: null }; }
      };
    }
  };
  const saved = await addCreatorAccount(db, profileId, { instagram_username: "@Creator.Performance" });
  assert.equal(inserted.creator_profile_id, profileId);
  assert.equal(inserted.instagram_username, "creator.performance");
  assert.equal(inserted.is_primary, false);
  assert.equal(saved.id, account.id);
});

test("changing primary Instagram account updates the stable profile and retains account rows", async () => {
  const profileId = "00000000-0000-4000-8000-000000000060";
  const accountId = "00000000-0000-4000-8000-000000000061";
  const account = { id: accountId, creator_profile_id: profileId, instagram_username: "creator.performance", instagram_profile_url: "https://www.instagram.com/creator.performance/", followers_count: "700" };
  let profileUpdate;
  const db = {
    from(table) {
      if (table === "creator_profiles") return {
        update(value) { profileUpdate = value; return this; }, eq() { return this; }, select() { return this; }, in() { return this; },
        async maybeSingle() { return { data: { id: profileId }, error: null }; },
        then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); }
      };
      assert.equal(table, "creator_accounts");
      return {
        select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; },
        async maybeSingle() { return { data: account, error: null }; },
        then(resolve) { return Promise.resolve({ data: [{ ...account, is_primary: true }], error: null }).then(resolve); }
      };
    }
  };
  const accounts = await setCreatorPrimaryAccount(db, profileId, accountId);
  assert.equal(profileUpdate.instagram_username, "creator.performance");
  assert.equal(profileUpdate.followers_count, "700");
  assert.equal(accounts[0].is_primary, true);
});

function creatorHistoryDb(datasets, queryLog = []) {
  return {
    from(table) {
      const filters = [];
      const ordering = [];
      let start = 0;
      let end = Infinity;
      const query = {
        select() { return this; },
        eq(column, value) {
          queryLog.push({ table, method: "eq", column, value });
          filters.push(row => column === "source_row->>instagram_username"
            ? row.source_row?.instagram_username === value
            : row[column] === value);
          return this;
        },
        in(column, values) {
          queryLog.push({ table, method: "in", column, values });
          filters.push(row => values.includes(row[column]));
          return this;
        },
        is(column, value) { filters.push(row => row[column] === value); return this; },
        order(column, options) { ordering.push({ column, options }); return this; },
        range(first, last) { start = first; end = last; return this; },
        then(resolve, reject) {
          let rows = (datasets[table] || []).filter(row => filters.every(filter => filter(row)));
          for (const { column, options } of ordering.reverse()) {
            rows = [...rows].sort((left, right) => {
              const result = String(left[column] || "").localeCompare(String(right[column] || ""));
              return options?.ascending ? result : -result;
            });
          }
          return Promise.resolve({ data: rows.slice(start, end + 1), count: rows.length, error: null }).then(resolve, reject);
        }
      };
      return query;
    }
  };
}

test("creator history groups repeat campaigns and totals paid videos and AD Rights", async () => {
  const profileId = "profile-aanya";
  const historyRows = [
    { id: "campaign-2", instagram_username: "aanya_style", payment_invoice_path: "invoice.pdf", payment_done_at: "2026-10-13", first_quote: { videos: [{}, {}] }, quotation: "5000.00", video_total: "3500.00", negotiated_rate: "3500.00", accepted_quotation_price: "3500.00", execution_date: "2026-10-12", ad_rights_total: "1700.00", created_at: "2026-10-13" },
    { id: "campaign-1", instagram_username: "aanya_style", payment_invoice_path: null, first_quote: { videos: [{}] }, quotation: "2000.00", video_total: "2000.00", negotiated_rate: "1800.00", execution_date: "2026-09-05", ad_rights_total: "100.00", created_at: "2026-09-05" }
  ];
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: historyRows.map(row => ({ source_id: row.id, source_table: "influencers", event_kind: "updated", source_row: row })),
    creator_profiles: [{ id: profileId, merged_into_creator_profile_id: null, instagram_username: "aanya_style" }],
    creator_accounts: [],
    creator_works: historyRows.map(row => ({ id: `work-${row.id}`, legacy_influencer_id: row.id, creator_profile_id: profileId, creator_settlement_status: "unpaid" })),
    creator_payables: [],
    creator_payable_invoice_files: []
  });
  const history = await getCreatorHistory(db, "@Aanya_Style");
  assert.equal(history.total_records, 2);
  assert.equal(history.paid_records, 1);
  assert.equal(history.total_paid_video_count, 2);
  assert.equal(history.total_paid_video_amount, "3500.00");
  assert.equal(history.total_paid_amount, "3500.00");
  assert.equal(history.records[0].paid_total_amount, "3500.00");
  assert.equal(history.records[1].paid_video_count, 0);
  assert.equal(history.records[1].paid_total_amount, "0.00");
  assert.equal(history.records[0].quotation, "5000.00");
  assert.equal(history.records[0].negotiated_rate, "3500.00");
  assert.equal(history.records[0].execution_date, "2026-10-12");
});

test("creator history orders campaign timestamps by instant across ISO offsets", async () => {
  const rows = [
    { id: "earlier-utc", instagram_username: "offset_creator", created_at: "2026-10-13T11:00:00Z" },
    { id: "later-offset", instagram_username: "offset_creator", created_at: "2026-10-13T10:30:00-02:00" }
  ];
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: rows.map(row => ({ source_id: row.id, source_table: "influencers", event_kind: "updated", source_row: row })),
    creator_profiles: [], creator_accounts: [], creator_works: [], creator_payables: [], creator_payable_invoice_files: []
  });

  const history = await getCreatorHistory(db, "offset_creator");
  assert.deepEqual(history.records.map(record => record.id), ["later-offset", "earlier-utc"]);
});

test("creator history reads direct username matches from snapshots for legacy rows without profile linkage", async () => {
  const queryLog = [];
  const legacyRow = { id: "legacy-unlinked", instagram_username: "unlinked_creator", created_at: "2026-12-01", payment_invoice_path: "old.pdf", payment_done_at: "2026-12-02", first_quote: { videos: [{ video_cost: "1250" }] }, quotation: "1500", video_total: "1250", accepted_quotation_price: "1250" };
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: [
      { source_id: legacyRow.id, source_table: "influencers", event_kind: "updated", source_row: legacyRow },
      { source_id: "legacy-other", source_table: "influencers", event_kind: "updated", source_row: { ...legacyRow, id: "legacy-other", instagram_username: "other_creator" } },
      { source_id: "legacy-deleted", source_table: "influencers", event_kind: "deleted", source_row: legacyRow }
    ],
    creator_profiles: [], creator_accounts: [], creator_works: [], creator_payables: [], creator_payable_invoice_files: []
  }, queryLog);

  const history = await getCreatorHistory(db, "unlinked_creator");
  assert.equal(history.total_records, 1);
  assert.equal(history.records[0].id, legacyRow.id);
  assert.equal(history.total_paid_amount, "1250.00");
  assert.ok(queryLog.some(call => call.table === "creator_legacy_latest_source_snapshot"
    && call.column === "source_row->>instagram_username" && call.value === "unlinked_creator"));
});

test("creator history joins linked work IDs to snapshots without querying influencers", async () => {
  const profileId = "profile-renamed";
  const legacyId = "legacy-renamed-handle";
  const legacyRow = { id: legacyId, instagram_username: "old_handle", created_at: "2026-11-01", payment_invoice_path: null, quotation: "2400", video_total: "2400", negotiation_completed: true };
  const queryLog = [];
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: [{ source_id: legacyId, source_table: "influencers", event_kind: "updated", source_row: legacyRow }],
    creator_profiles: [{ id: profileId, instagram_username: "current_handle", merged_into_creator_profile_id: null }],
    creator_accounts: [{ creator_profile_id: profileId, instagram_username: "old_handle" }],
    creator_works: [{ id: "work-renamed", creator_profile_id: profileId, legacy_influencer_id: legacyId, creator_settlement_status: "unpaid" }],
    creator_payables: [], creator_payable_invoice_files: []
  }, queryLog);

  const history = await getCreatorHistory(db, "old_handle");
  assert.equal(history.total_records, 1);
  assert.equal(history.records[0].id, legacyId);
  assert.equal(history.records[0].instagram_username, "old_handle");
  assert.ok(queryLog.some(call => call.table === "creator_legacy_latest_source_snapshot"
    && call.method === "in" && call.column === "source_id" && call.values.includes(legacyId)));
  assert.ok(queryLog.every(call => call.table !== "influencers"));
});

test("Creator History uses normalized execution costs when a linked legacy snapshot is superseded", async () => {
  const legacyRow = {
    id: "legacy-execution-cost", instagram_username: "execution_cost_creator", created_at: "2026-12-01",
    execution_product_cost: "25788.90", execution_delivery_cost: "150.00"
  };
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: [{ source_id: legacyRow.id, source_table: "influencers", event_kind: "updated", source_row: legacyRow }],
    creator_profiles: [{ id: "profile-execution-cost", instagram_username: "execution_cost_creator", merged_into_creator_profile_id: null }],
    creator_accounts: [],
    creator_works: [{ id: "work-execution-cost", creator_profile_id: "profile-execution-cost", legacy_influencer_id: legacyRow.id, creator_settlement_status: "unpaid" }],
    creator_work_executions: [{ creator_work_id: "work-execution-cost", execution_date: "2026-12-02", no_product: false, products: [{ quantity: 2, unit_price: "500.00" }] }],
    creator_payables: [], creator_payable_invoice_files: []
  });

  const history = await getCreatorHistory(db, "execution_cost_creator");
  assert.equal(history.total_product_cost, "1000.00");
  assert.equal(history.total_delivery_cost, "0.00");
  assert.equal(history.records[0].execution_product_cost, "1000.00");
  assert.equal(history.records[0].execution_delivery_cost, null);
});

test("creator history service no longer queries the influencers base table", () => {
  const source = require("fs").readFileSync(require.resolve("../services/influencerCore"), "utf8");
  const start = source.indexOf("async function getCreatorHistory(");
  const end = source.indexOf("\nasync function saveCreatorAttachmentRow(", start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(source.slice(start, end), /\.from\(["']influencers["']\)/);
});

test("creator history excludes un-invoiced negotiated rates from reported spend", async () => {
  const rates = ["7000", "6000", "12000", "7000", "8000", "6000", "8000", "10000"];
  const historyRows = rates.map((rate, index) => ({
    id: `campaign-${index}`, instagram_username: "krishna_ganguli", payment_invoice_path: null,
    negotiated_rate: rate, accepted_quotation_price: null, quotation: rate,
    payment_ad_rights: null, total_amount_spent: null
  }));
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: historyRows.map(row => ({ source_id: row.id, source_table: "influencers", event_kind: "updated", source_row: row })),
    creator_profiles: [], creator_accounts: [], creator_works: [], creator_payables: [], creator_payable_invoice_files: []
  });
  const history = await getCreatorHistory(db, "@krishna_ganguli");
  assert.equal(history.total_records, 8);
  assert.equal(history.paid_records, 0);
  assert.equal(history.total_paid_amount, "0.00");
  assert.equal(history.records[0].paid_total_amount, "0.00");
});

test("creator spend reports include paid AD Rights while excluding product and delivery costs", async () => {
  const legacyCreator = {
    id: "legacy-rights-only-costs", instagram_username: "spend_audit", created_at: "2026-12-02",
    payment_invoice_path: "legacy-invoice.pdf", payment_done_at: "2026-12-03",
    payment_ad_rights: "100.00*2=200.00",
    payment_ad_rights_invoices: [
      { invoice_path: "rights/one.pdf", rate: "50.00", months: "2" },
      { invoice_path: "rights/two.pdf", rate: 25, months: 4 },
      { invoice_path: "", rate: "999.00", months: "1" },
      { invoice_path: "rights/invalid.pdf", rate: "bad", months: "1" },
      { invoice_path: "rights/invalid-months.pdf", rate: "100.00", months: "0" }
    ],
    first_quote: { videos: [{ video_cost: "1000.00" }, { video_cost: "1500.00" }] },
    video_total: "3000.00", ad_rights_total: "700.00",
    execution_product_cost: "250.00", execution_delivery_cost: "50.00"
  };
  const modernCreator = {
    id: "legacy-modern-spend", instagram_username: "spend_audit", created_at: "2026-12-01",
    payment_invoice_path: null, payment_done_at: null, first_quote: { videos: [{ video_cost: "4000.00" }] },
    video_total: "4000.00", ad_rights_total: "1000.00",
    execution_product_cost: "300.00", execution_delivery_cost: "75.00"
  };
  const legacyRightsOnly = {
    id: "legacy-rights-only", instagram_username: "spend_audit", created_at: "2026-11-30",
    payment_invoice_path: "rights-only-invoice.pdf", payment_done_at: "2026-12-01",
    first_quote: { videos: [] }, video_total: null, ad_rights_total: "1200.00",
    quotation: "1200.00", execution_product_cost: "0.00", execution_delivery_cost: "0.00"
  };
  const legacyBundledTotal = {
    id: "legacy-bundled-total", instagram_username: "spend_audit", created_at: "2026-11-29",
    payment_invoice_path: "bundled-invoice.pdf", payment_done_at: "2026-12-01",
    first_quote: { videos: [] }, video_total: "5000.00", ad_rights_total: "1200.00",
    quotation: "5000.00", execution_product_cost: "200.00", execution_delivery_cost: "40.00"
  };
  const historyRows = [legacyCreator, modernCreator, legacyRightsOnly, legacyBundledTotal];
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: historyRows.map(row => ({ source_id: row.id, source_table: "influencers", event_kind: "updated", source_row: row })),
    creator_profiles: [{ id: "profile-spend-audit", instagram_username: "spend_audit", merged_into_creator_profile_id: null }],
    creator_accounts: [],
    creator_works: [{ id: "work-modern-spend", creator_profile_id: "profile-spend-audit", legacy_influencer_id: modernCreator.id, creator_settlement_status: "fully_paid" }],
    creator_payables: [{ id: "payable-modern-spend", creator_work_id: "work-modern-spend", creator_amount: "4000.00", ad_rights_amount: "1000.00", status: "paid" }],
    creator_payable_invoice_files: [{ payable_id: "payable-modern-spend", deleted_at: null }]
  });

  const history = await getCreatorHistory(db, "spend_audit");
  assert.equal(history.total_invoiced_creator_amount, "12700.00");
  assert.equal(history.total_invoiced_ad_rights_amount, "1200.00");
  assert.equal(history.total_paid_creator_amount, "12700.00");
  assert.equal(history.total_paid_ad_rights_amount, "1200.00");
  assert.equal(history.total_paid_amount, "12700.00");
  assert.deepEqual(history.records.map(record => record.invoiced_creator_amount), ["2500.00", "4000.00", "0.00", "5000.00"]);
  assert.deepEqual(history.records.map(record => record.paid_creator_amount), ["2500.00", "4000.00", "0.00", "5000.00"]);
  assert.deepEqual(history.records.map(record => record.paid_ad_rights_amount), ["200.00", "1000.00", "0.00", "0.00"]);
  assert.deepEqual(history.records.map(record => record.invoiced_ad_rights_amount), ["200.00", "1000.00", "0.00", "0.00"]);
  assert.equal(history.records[0].paid_creator_spend, "2700.00", "invoiced rights do not change paid Creator Spend");
  assert.equal(history.records[0].invoiced_creator_spend, "2700.00", "invoiced Creator Spend includes only invoice-backed components");
  assert.equal(history.records[0].paid_creator_spend, "2700.00");
});

test("Creator Spend equals paid work quotation plus paid AD Rights", async () => {
  const row = { id: "creator-spend-example", instagram_username: "spend_example", payment_done_at: "2026-12-03", payment_invoice_path: "invoice.pdf", first_quote: { videos: [{ video_cost: "10000.00" }] }, video_total: "10000.00", payment_ad_rights: "5000.00*1=5000.00", execution_product_cost: "1500.00", execution_delivery_cost: "200.00" };
  const history = await getCreatorHistory(creatorHistoryDb({
    creator_legacy_latest_source_snapshot: [{ source_id: row.id, source_table: "influencers", event_kind: "updated", source_row: row }],
    creator_profiles: [], creator_accounts: [], creator_works: [], creator_payables: [], creator_payable_invoice_files: []
  }), "spend_example");
  assert.equal(history.total_paid_creator_amount, "15000.00");
  assert.equal(history.total_paid_ad_rights_amount, "5000.00");
  assert.equal(history.records[0].execution_product_cost, "1500.00", "product cost stays separately visible");
  assert.equal(history.records[0].execution_delivery_cost, "200.00", "delivery cost stays separately visible");
});

test("Creator History includes native normalized work once and uses paid payable allocations", async () => {
  const profileId = "profile-native-history";
  const legacy = { id: "legacy-native-history", instagram_username: "native_history", created_at: "2026-12-01", payment_done_at: "2026-12-04", payment_invoice_path: "legacy.pdf", video_total: "3000.00", quotation: "3000.00" };
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: [
      { source_id: legacy.id, source_table: "influencers", event_kind: "updated", source_row: legacy }
    ],
    creator_profiles: [{ id: profileId, name: "Native History Creator", instagram_username: "profile_level_handle", relationship_status: "currently_working", merged_into_creator_profile_id: null }],
    creator_accounts: [{ id: "account-native-history", creator_profile_id: profileId, instagram_username: "native_history", instagram_profile_url: "https://instagram.com/native_history" }],
    creator_works: [
      { id: "work-linked-history", creator_profile_id: profileId, creator_account_id: "account-native-history", creator_team: "SOCIAL", legacy_influencer_id: legacy.id, creator_settlement_status: "fully_paid", created_at: "2026-12-01" },
      { id: "work-native-history", creator_profile_id: profileId, creator_account_id: "account-native-history", creator_team: "PERFORMANCE", title: "Native campaign", legacy_influencer_id: null, creator_settlement_status: "fully_paid", created_at: "2026-12-02" }
    ],
    creator_accepted_deals: [{ id: "deal-native-history", creator_work_id: "work-native-history", accepted_total: "15000.00", creator_amount: "10000.00", ad_rights_amount: "5000.00", amount_status: "known", allocation_status: "itemized", historical_only: false, is_current: true }],
    creator_work_executions: [{ creator_work_id: "work-native-history", execution_date: "2026-12-03", no_product: false, products: [{ quantity: 1, unit_price: "1500.00" }] }],
    creator_work_content_units: [{ id: "unit-native-1", creator_work_id: "work-native-history", ordinal: 1 }, { id: "unit-native-2", creator_work_id: "work-native-history", ordinal: 2 }],
    creator_payables: [
      { id: "paid-native-history", creator_work_id: "work-native-history", creator_amount: "10000.00", ad_rights_amount: "5000.00", status: "paid" },
      { id: "pending-native-history", creator_work_id: "work-native-history", creator_amount: "0.00", ad_rights_amount: "0.00", status: "pending" }
    ],
    creator_payable_invoice_files: [{ payable_id: "pending-native-history", deleted_at: null }]
  });
  const history = await getCreatorHistory(db, "native_history");
  assert.equal(history.total_records, 2, "legacy direct+linked snapshot is one row, plus one native work row");
  const native = history.records.find(record => record.creator_work_id === "work-native-history");
  assert.ok(native);
  assert.equal(native.source_kind, "normalized");
  assert.equal(native.name, "Native History Creator");
  assert.equal(native.creator_team, "PERFORMANCE");
  assert.equal(native.quotation, "15000.00");
  assert.equal(native.execution_date, "2026-12-03");
  assert.equal(native.paid_creator_amount, "10000.00");
  assert.equal(native.paid_ad_rights_amount, "5000.00");
  assert.equal(native.paid_creator_spend, "15000.00");
  assert.equal(native.invoiced_creator_spend, "0.00", "zero-value pending invoice does not double-count paid spend");
  assert.equal(native.execution_product_cost, "1500.00");
  assert.equal(native.execution_delivery_cost, null, "unknown native delivery cost is not invented");
  assert.equal(history.total_paid_creator_amount, "18000.00");
  assert.equal(history.total_paid_ad_rights_amount, "5000.00");
  assert.equal(history.total_paid_amount, "18000.00");
  assert.equal(history.total_product_cost, "1500.00");
  assert.equal(history.records.filter(record => record.creator_work_id === "work-linked-history").length, 1);
});

test("native Creator History reports partial paid spend separately from invoiced allocations", async () => {
  const profileId = "profile-native-partial";
  const db = creatorHistoryDb({
    creator_legacy_latest_source_snapshot: [],
    creator_profiles: [{ id: profileId, name: "Partial Creator", instagram_username: "native_partial", relationship_status: "currently_working", merged_into_creator_profile_id: null }],
    creator_accounts: [{ id: "account-native-partial", creator_profile_id: profileId, instagram_username: "native_partial" }],
    creator_works: [{ id: "work-native-partial", creator_profile_id: profileId, creator_account_id: "account-native-partial", creator_team: "SOCIAL", legacy_influencer_id: null, creator_settlement_status: "partially_paid", created_at: "2026-12-02" }],
    creator_accepted_deals: [{ id: "deal-native-partial", creator_work_id: "work-native-partial", accepted_total: "15000.00", creator_amount: "10000.00", ad_rights_amount: "5000.00", amount_status: "known", allocation_status: "itemized", historical_only: false, is_current: true }],
    creator_work_executions: [{ creator_work_id: "work-native-partial", execution_date: "2026-12-03", no_product: true, products: [] }],
    creator_work_content_units: [{ id: "unit-native-partial", creator_work_id: "work-native-partial", ordinal: 1 }],
    creator_payables: [
      { id: "paid-native-partial", creator_work_id: "work-native-partial", creator_amount: "4000.00", ad_rights_amount: "1000.00", status: "paid" },
      { id: "invoiced-native-partial", creator_work_id: "work-native-partial", creator_amount: "2000.00", ad_rights_amount: "500.00", status: "pending" }
    ],
    creator_payable_invoice_files: [{ payable_id: "invoiced-native-partial", deleted_at: null }]
  });
  const history = await getCreatorHistory(db, "native_partial");
  assert.equal(history.total_records, 1);
  assert.equal(history.total_paid_creator_amount, "5000.00");
  assert.equal(history.total_invoiced_creator_amount, "2500.00");
  assert.equal(history.records[0].paid, false);
  assert.equal(history.records[0].paid_video_amount, "4000.00");
  assert.equal(history.records[0].paid_creator_spend, "5000.00");
  assert.equal(history.records[0].execution_product_cost, "0.00");
  assert.equal(history.records[0].execution_delivery_cost, null);
});


function creatorDocumentLookupDb(creatorId, sourceRow, copies = [], eventKind = "updated") {
  const calls = [];
  return {
    calls,
    from(table) {
      const filters = [];
      return {
        select() { return this; },
        eq(column, value) { filters.push([column, value]); return this; },
        async maybeSingle() {
          calls.push({ table, filters: [...filters] });
          if (table === "creator_document_path_aliases") return { data: null, error: null };
          if (table === "creator_legacy_document_copy_aliases") return { data: null, error: null };
          if (table === "creator_legacy_latest_source_snapshot") {
            const matches = filters.some(([column, value]) => column === "source_table" && value === "influencers")
              && filters.some(([column, value]) => column === "source_id" && value === creatorId);
            return { data: matches && sourceRow ? { source_id: creatorId, event_kind: eventKind, source_row: sourceRow } : null, error: null };
          }
          if (table === "creator_legacy_document_copies") {
            const bucket = filters.find(([column]) => column === "source_bucket")?.[1];
            const path = filters.find(([column]) => column === "source_path")?.[1];
            return { data: copies.find(copy => copy.source_bucket === bucket && copy.source_path === path) || null, error: null };
          }
          throw new Error(`Unexpected document lookup table: ${table}`);
        }
      };
    }
  };
}

test("legacy document path helpers read snapshots and resolve verified private copies", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000601";
  const sourceRow = {
    execution_contract_path: "contracts/contract.pdf",
    payment_invoice_path: "invoices/payment.pdf",
    approach_communication_files: [{ id: "comm-1", path: "approach/email.pdf", storage_bucket: "GlasafeOPS", file_name: "email.pdf" }],
    payment_ad_rights_invoices: [{ entry_id: creatorId, invoice_path: "rights/rights.pdf", file_name: "rights.pdf", rate: "12.5", months: "2" }]
  };
  const copies = [
    ["GlasafeOPS", "contracts/contract.pdf", "private/contract.pdf"],
    ["GlasafeOPS", "invoices/payment.pdf", "private/payment.pdf"],
    ["GlasafeOPS", "approach/email.pdf", "private/email.pdf"],
    ["creator-ad-rights-invoices", "rights/rights.pdf", "private/rights.pdf"]
  ].map(([source_bucket, source_path, target_path]) => ({
    source_bucket, source_path, target_bucket: "creator-private-documents", target_path, verified_at: "2026-12-17T00:00:00Z"
  }));
  const db = creatorDocumentLookupDb(creatorId, sourceRow, copies);

  assert.deepEqual(await getCreatorPaymentDocumentPath(db, creatorId, "contract"), {
    storage_bucket: "creator-private-documents", storage_path: "private/contract.pdf"
  });
  assert.deepEqual(await getCreatorPaymentDocumentPath(db, creatorId, "invoice"), {
    storage_bucket: "creator-private-documents", storage_path: "private/payment.pdf"
  });
  assert.deepEqual(await getCreatorExecutionContractPath(db, creatorId), {
    storage_bucket: "creator-private-documents", storage_path: "private/contract.pdf"
  });
  assert.deepEqual(await getCreatorApproachCommunicationFilePath(db, creatorId, "comm-1"), {
    id: "comm-1", path: "private/email.pdf", storage_bucket: "creator-private-documents",
    storage_path: "private/email.pdf", file_name: "email.pdf"
  });
  assert.deepEqual(await getCreatorAdRightsInvoice(db, creatorId, creatorId), {
    entry_id: creatorId, invoice_path: "rights/rights.pdf", file_name: "rights.pdf", rate: "12.5", months: "2",
    storage_bucket: "creator-private-documents", storage_path: "private/rights.pdf", path: "private/rights.pdf"
  });
  assert.ok(db.calls.every(call => call.table !== "influencers"));
  assert.ok(db.calls.filter(call => call.table === "creator_legacy_latest_source_snapshot").every(call =>
    call.filters.some(([column, value]) => column === "source_table" && value === "influencers")
      && call.filters.some(([column, value]) => column === "source_id" && value === creatorId)));
  assert.equal(db.calls.filter(call => call.table === "creator_legacy_document_copies").length, 5);
});

test("legacy document helpers preserve not-found behavior for missing or deleted snapshots", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000602";
  const missingDb = creatorDocumentLookupDb(creatorId, null);
  await assert.rejects(getCreatorPaymentDocumentPath(missingDb, creatorId, "invoice"), error => error.status === 404 && /Creator not found/.test(error.message));
  const deletedDb = creatorDocumentLookupDb(creatorId, { payment_invoice_path: "old.pdf" }, [], "deleted");
  await assert.rejects(getCreatorPaymentDocumentPath(deletedDb, creatorId, "invoice"), error => error.status === 404 && /Creator not found/.test(error.message));
});

test("legacy document path helpers no longer query the influencers base table", () => {
  const source = require("fs").readFileSync(require.resolve("../services/influencerCore"), "utf8");
  const names = ["getCreatorAdRightsInvoice", "getCreatorPaymentDocumentPath", "getCreatorExecutionContractPath", "getCreatorApproachCommunicationFilePath"];
  for (const name of names) {
    const start = source.indexOf(`async function ${name}(`);
    assert.ok(start >= 0, `${name} source found`);
    const end = source.indexOf("\nasync function ", start + 1);
    assert.ok(end > start, `${name} source boundary found`);
    assert.doesNotMatch(source.slice(start, end), /\.from\(["']influencers["']\)/, `${name} should read the transfer snapshot`);
  }
});

test("profile follow-up history reads normalized snapshots and deduplicates versions after merge", async () => {
  const profileId = "00000000-0000-4000-8000-000000000030";
  const profileFollowupId = "00000000-0000-4000-8000-000000000032";
  const linkedFollowupId = "00000000-0000-4000-8000-000000000033";
  const deletedFollowupId = "00000000-0000-4000-8000-000000000034";
  const responses = [
    { source_followup_id: profileFollowupId, source_version: 2, source_event: "updated", topic_discussed: "Profile call", quoted_price: "9000.00", source_created_at: "2026-11-12T10:00:00.000Z", source_snapshot: {} },
    { source_followup_id: linkedFollowupId, source_version: 1, source_event: "imported", topic_discussed: "Older campaign call", quoted_price: "8000.00", source_created_at: "2026-11-10T10:00:00.000Z", source_snapshot: {} },
    { source_followup_id: profileFollowupId, source_version: 1, source_event: "imported", topic_discussed: "Stale profile version", quoted_price: "7000.00", source_created_at: "2026-11-12T10:00:00.000Z", source_snapshot: {} },
    { source_followup_id: deletedFollowupId, source_version: 2, source_event: "deleted", topic_discussed: "Deleted row", quoted_price: "1000.00", source_created_at: "2026-11-09T10:00:00.000Z", source_snapshot: {} }
  ];
  const db = {
    from(table) {
      assert.equal(table, "creator_legacy_followup_history");
      return {
        select() { return this; },
        eq(column, value) { assert.equal(column, "creator_profile_id"); assert.equal(value, profileId); return this; },
        order() { return this; },
        then(resolve, reject) {
          return Promise.resolve({ data: responses, error: null }).then(resolve, reject);
        }
      };
    }
  };
  const result = await listCreatorProfileFollowups(db, profileId, { offset: 0, limit: 50 });
  assert.equal(result.total, 2);
  assert.deepEqual(result.data.map(row => row.id), [profileFollowupId, linkedFollowupId]);
  assert.equal(result.data[0].quoted_price, "9000.00");
  assert.equal(result.data[1].quoted_price, "8000.00");
});

test("work-scoped Approach draft and submit use normalized RPCs for legacy-linked works", async () => {
  const workId = "00000000-0000-4000-8000-000000000015";
  const actorId = "00000000-0000-4000-8000-000000000016";
  const calls = [];
  const db = {
    from(table) {
      assert.equal(table, "creator_work_approaches");
      return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: null, error: null }; } };
    },
    async rpc(name, args) {
      calls.push({ name, args });
      return { data: { revision: name === "save_creator_work_approach_draft_normalized" ? 1 : 2 }, error: null };
    }
  };
  const outcome = {};
  const saved = await saveCreatorWorkApproach(db, workId, {
    expected_revision: 0,
    approach_date: "2026-12-17",
    approached_via: "whatsapp",
    quote: { videos: [{ video_cost: "15000" }], ad_rights: [] }
  }, actorId, { submit: true }, outcome);
  assert.equal(saved.revision, 2);
  assert.equal(outcome.persisted, true);
  assert.deepEqual(calls.map(call => call.name), [
    "save_creator_work_approach_draft_normalized",
    "submit_creator_work_approach_normalized"
  ]);
  assert.equal(calls[0].args.p_content_amount, "15000");
  assert.equal(calls[1].args.p_expected_revision, 1);
});

test("normalized Approach dates stay date-only across timezone boundaries and submission rejects zero quote or missing dates", async () => {
  const originalTimezone = process.env.TZ;
  const workId = "00000000-0000-4000-8000-000000000025";
  const actorId = "00000000-0000-4000-8000-000000000026";
  const validApproach = {
    approached_via: "whatsapp",
    quote: { videos: [{ video_cost: "1" }], ad_rights: [] }
  };
  assert.equal(normalizeApproach({ ...validApproach, approach_date: "" }, { allowIncomplete: true }).approach_date, null,
    "a manually saved Approach draft may omit the date until final submission");
  try {
    process.env.TZ = "Pacific/Kiritimati";
    assert.equal(normalizeApproach({ ...validApproach, approach_date: "2027-01-01" }).approach_date, "2027-01-01");
    process.env.TZ = "America/Adak";
    assert.equal(normalizeApproach({ ...validApproach, approach_date: "2026-12-31" }).approach_date, "2026-12-31");
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }

  for (const approachDate of [undefined, "", "2026-02-29", "2027-01-01T00:30:00+14:00"]) {
    assert.throws(() => normalizeApproach({ ...validApproach, approach_date: approachDate }), /Approach date/);
  }

  let rpcCalls = 0;
  const db = {
    from() {
      return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: null, error: null }; } };
    },
    async rpc() { rpcCalls += 1; return { data: { revision: 1 }, error: null }; }
  };
  await assert.rejects(saveCreatorWorkApproach(db, workId, {
    ...validApproach, approach_date: "2027-01-01",
    quote: { videos: [{ video_cost: "0" }], ad_rights: [] }
  }, actorId, { submit: true }), /Creator quote must be greater than zero/);
  assert.equal(rpcCalls, 0, "a zero-value quote must not call either persistence RPC");
});

test("Approach concept and link fields may be omitted", () => {
  const approach = normalizeApproach({
    approach_date: "2026-10-28",
    approached_via: "whatsapp",
    quote: { videos: [{ video_cost: "15000" }], ad_rights: [] }
  });
  assert.equal(approach.approach_concept_idea, null);
  assert.equal(approach.approach_concept_link, null);
  assert.equal(approach.approach_script_link, null);
});

test("Approach communication file metadata requires a bounded list with safe scalar values", () => {
  assert.deepEqual(normalizeApproachCommunicationFiles([{
    id: "communication-1",
    path: "creator-approach-communication/file.png",
    storage_bucket: "creator-private-documents",
    file_name: "file.png",
    content_type: "image/png",
    size: "1024"
  }]), [{
    id: "communication-1",
    path: "creator-approach-communication/file.png",
    storage_bucket: "creator-private-documents",
    file_name: "file.png",
    content_type: "image/png",
    size: "1024"
  }]);
  assert.throws(() => normalizeApproachCommunicationFiles([{ id: "", path: "x", file_name: "x", size: 1 }]), /Communication file 1 id/);
});

test("work-scoped Approach and Execution file lookups preserve the originating bucket", async () => {
  const workId = "00000000-0000-4000-8000-000000000141";
  const communication = { id: "comm-1", path: "creator-approach-communication/file.pdf", storage_bucket: "creator-private-documents" };
  const contract = { storage_path: "creator-work-execution-contracts/file.pdf", storage_bucket: "creator-private-documents" };
  const db = {
    from(table) {
      let selected;
      return {
        select(columns) { selected = columns; return this; },
        eq() { return this; },
        async maybeSingle() {
          if (table === "creator_document_path_aliases") return { data: null, error: null };
          if (table === "creator_legacy_document_copy_aliases") return { data: null, error: null };
          if (table === "creator_work_approaches") return { data: { status: "draft", communication_files: [communication] }, error: null };
          assert.equal(table, "creator_work_execution_contract_files");
          assert.equal(selected, "storage_bucket, storage_path");
          return { data: contract, error: null };
        }
      };
    }
  };
  assert.deepEqual(await getCreatorWorkApproachCommunicationFilePath(db, workId, "comm-1"), {
    ...communication, storage_path: communication.path
  });
  assert.deepEqual(await getCreatorWorkExecutionContractPath(db, workId, "00000000-0000-4000-8000-000000000142"), contract);
});

test("legacy Creator document reads fail closed without a verified private copy", async () => {
  const workId = "00000000-0000-4000-8000-000000000151";
  const fileId = "00000000-0000-4000-8000-000000000152";
  const db = {
    from(table) {
      return {
        select() { return this; }, order() { return this; }, limit() { return this; }, in() { return this; },
        eq() { return this; },
        async maybeSingle() {
          if (table === "creator_document_path_aliases") return { data: null, error: null };
          if (table === "creator_legacy_document_copy_aliases") return { data: null, error: null };
          if (table === "creator_approval_requests") return { data: null, error: null };
          if (table === "creator_work_execution_contract_files") {
            return { data: { storage_bucket: "GlasafeOPS", storage_path: "creator-execution-contracts/old.pdf" }, error: null };
          }
          assert.equal(table, "creator_legacy_document_copies");
          return { data: null, error: null };
        }
      };
    }
  };
  await assert.rejects(
    getCreatorWorkExecutionContractPath(db, workId, fileId),
    error => error instanceof CreatorError && error.status === 404 && /verified private copy/i.test(error.message)
  );
});

test("legacy Creator document reads resolve only verified private copy-ledger rows", async () => {
  const workId = "00000000-0000-4000-8000-000000000161";
  const fileId = "00000000-0000-4000-8000-000000000162";
  const db = {
    from(table) {
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() {
          if (table === "creator_document_path_aliases") return { data: null, error: null };
          if (table === "creator_work_execution_contract_files") {
            return { data: { storage_bucket: "GlasafeOPS", storage_path: "creator-execution-contracts/old.pdf" }, error: null };
          }
          if (table === "creator_legacy_document_copy_aliases") return { data: null, error: null };
          assert.equal(table, "creator_legacy_document_copies");
          return { data: { target_bucket: "creator-private-documents", target_path: "creator-execution-contracts/copied.pdf", verified_at: "2026-12-17T10:00:00Z" }, error: null };
        }
      };
    }
  };
  assert.deepEqual(await getCreatorWorkExecutionContractPath(db, workId, fileId), {
    storage_bucket: "creator-private-documents", storage_path: "creator-execution-contracts/copied.pdf"
  });
});

test("Work List keeps legacy invoice presence as Payment pending", async () => {
  const rows = {
    creator_works: [{
      id: "00000000-0000-4000-8000-000000000010",
      creator_profile_id: "00000000-0000-4000-8000-000000000011",
      title: "Malavikaa campaign",
      work_status: "execution_complete",
      creator_settlement_status: "unpaid",
      assigned_team_member_id: null,
      founder_decision: "approved",
      team_response_status: "accepted",
      legacy_influencer_id: "00000000-0000-4000-8000-000000000012",
      created_at: "2026-11-28T10:00:00.000Z",
      updated_at: "2026-11-28T10:00:00.000Z"
    }],
    creator_profiles: [{ id: "00000000-0000-4000-8000-000000000011", name: "Malavikaa", instagram_username: "malavikaa", creator_team: "SOCIAL", assigned_team_member_id: null }],
    creator_legacy_latest_source_snapshot: [{ source_id: "00000000-0000-4000-8000-000000000012", source_row: { payment_invoice_path: "creator-payment-invoices/malavikaa.pdf", quotation_status: "accepted", negotiation_completed: true, execution_saved_at: "2026-11-28T09:00:00.000Z", approach_completed: true } }]
  };
  let workColumns = "";
  const db = {
    from(table) {
      return {
        select(columns) { if (table === "creator_works") workColumns = columns; return this; },
        is() { return this; },
        order() { return this; },
        range() { return this; },
        in() { return this; },
        eq() { return this; },
        then(resolve, reject) { return Promise.resolve({ data: rows[table] || [], count: rows[table]?.length || 0, error: null }).then(resolve, reject); }
      };
    }
  };
  const result = await listCreatorWorkDirectory(db, { offset: 0, limit: 50 });
  assert.equal(result.data[0].work_status, "payment_pending");
  assert.equal(result.data[0].creator_settlement_status, "unpaid");
  assert.match(workColumns, /creator_settlement_status/);
});

test("creator work directory preserves status age independently from unrelated edits and overdue deadline", async () => {
  const stableStatusAt = "2026-11-20T08:00:00.000Z";
  const row = {
    id: "00000000-0000-4000-8000-000000000019",
    creator_profile_id: "00000000-0000-4000-8000-000000000020",
    title: "Unchanged workflow stage",
    work_status: "approach_complete",
    creator_settlement_status: "unpaid",
    deadline_date: "2026-11-25",
    status_changed_at: stableStatusAt,
    created_at: "2026-11-10T08:00:00.000Z",
    updated_at: "2026-12-10T08:00:00.000Z"
  };
  let workColumns = "";
  const db = {
    from(table) {
      return {
        select(columns) { if (table === "creator_works") workColumns = columns; return this; },
        is() { return this; }, order() { return this; }, range() { return this; }, in() { return this; }, eq() { return this; },
        then(resolve, reject) {
          const data = table === "creator_works" ? [row]
            : table === "creator_profiles" ? [{ id: row.creator_profile_id, name: "Status Age Creator", instagram_username: "status_age" }]
              : [];
          return Promise.resolve({ data, count: data.length, error: null }).then(resolve, reject);
        }
      };
    }
  };

  const result = await listCreatorWorkDirectory(db, { offset: 0, limit: 50 });
  const [work] = result.data;
  assert.match(workColumns, /status_changed_at/);
  assert.equal(work.status_changed_at, stableStatusAt, "a newer unrelated updated_at does not replace the status-entry timestamp");
  assert.equal(work.updated_at, "2026-12-10T08:00:00.000Z");
  assert.equal(work.deadline_date, "2026-11-25", "the past deadline remains available for overdue classification");
  assert.equal(work.work_status, "approach_complete");
});

test("creator work directory projects accepted combined offer totals for cost filtering", async () => {
  const profileId = "00000000-0000-4000-8000-000000000111";
  const offerId = "00000000-0000-4000-8000-000000000112";
  const rows = {
    creator_works: [
      { id: "00000000-0000-4000-8000-000000000113", creator_profile_id: profileId, title: "Accepted offer", work_status: "negotiation_complete", accepted_offer_id: offerId, created_at: "2026-12-01T00:00:00Z" },
      { id: "00000000-0000-4000-8000-000000000114", creator_profile_id: profileId, title: "Legacy terms", work_status: "approach_complete", accepted_offer_id: null, created_at: "2026-12-02T00:00:00Z" }
    ],
    creator_accepted_deals: [{ creator_work_id: "00000000-0000-4000-8000-000000000113", accepted_total: "12500.50", is_current: true }],
    creator_profiles: [{ id: profileId, name: "Cost Filter Creator", instagram_username: "cost_filter" }]
  };
  const queriedTables = [];
  const db = {
    from(table) {
      queriedTables.push(table);
      return {
        select() { return this; }, is() { return this; }, order() { return this; }, range() { return this; }, in() { return this; }, eq() { return this; },
        then(resolve, reject) { return Promise.resolve({ data: rows[table] || [], count: rows[table]?.length || 0, error: null }).then(resolve, reject); }
      };
    }
  };

  const result = await listCreatorWorkDirectory(db, { offset: 0, limit: 50 });
  assert.equal(result.data.find(work => work.accepted_offer_id === offerId).accepted_offer_total, "12500.50");
  assert.equal(result.data.find(work => work.accepted_offer_id === null).accepted_offer_total, null);
  assert.ok(queriedTables.includes("creator_accepted_deals"));
});

test("payable settlement service delegates settlement to the atomic RPC without a content gate", async () => {
  const calls = [];
  const db = {
    async rpc(name, params) {
      calls.push({ name, params });
      return { data: { payable_id: params.p_payable_id, settlement_status: "fully_paid" }, error: null };
    },
    from() { throw new Error("Settlement must not inspect client-side content state"); }
  };
  const result = await markCreatorPayablePaid(db, "00000000-0000-4000-8000-000000000121", { note: "Settled early" }, "00000000-0000-4000-8000-000000000122");
  assert.equal(result.settlement_status, "fully_paid");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, "mark_creator_payable_paid");
  assert.equal(calls[0].params.p_note, "Settled early");
});

test("payables with no accepted deal return an unavailable balance instead of throwing", async () => {
  const workId = "00000000-0000-4000-8000-000000000123";
  const db = {
    from(table) {
      const query = {
        select() { return this; }, eq() { return this; }, in() { return this; }, is() { return this; },
        order() { return this; }, limit() { return this; },
        maybeSingle() { return Promise.resolve({ data: table === "creator_works" ? { id: workId, creator_settlement_status: "unpaid" } : null, error: null }); },
        then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); }
      };
      return query;
    }
  };
  const result = await listCreatorPayables(db, workId);
  assert.equal(result.balance.balance_available, false);
  assert.equal(result.balance.accepted_total, null);
  assert.equal(result.balance.settlement_status, "needs_reconciliation");
  assert.deepEqual(result.data, []);
});

test("payment summary reads work and rights records once and does not duplicate installments", async () => {
  const workId = "00000000-0000-4000-8000-000000000124";
  const payableId = "00000000-0000-4000-8000-000000000125";
  const purchaseId = "00000000-0000-4000-8000-000000000126";
  const rows = {
    creator_works: [{ id: workId, accepted_offer_id: "offer", accepted_deal_id: "deal", creator_settlement_status: "unpaid" }],
    creator_accepted_deals: [{ id: "deal", accepted_offer_id: "offer", accepted_total: "100.00", creator_amount: "0.00", ad_rights_amount: "100.00", amount_status: "known", allocation_status: "itemized", transfer_reconciliation_status: "native_accepted", source_kind: "native", historical_only: false }],
    creator_payables: [{ id: payableId, creator_work_id: workId, rights_purchase_id: purchaseId, amount: "25.00", status: "approved" }],
    creator_payable_balances: [{ accepted_total: "100.00", paid_total: "0.00", outstanding_balance: "75.00", settlement_status: "partially_paid" }],
    creator_rights_purchases: [{ id: purchaseId, creator_work_id: workId, purchase_kind: "ADDITIONAL", monthly_rate: "100.00", whole_months: 1, total_amount: "100.00", status: "approved" }]
  };
  const calls = [];
  const db = {
    from(table) {
      calls.push(table);
      const query = {
        select() { return this; }, eq() { return this; }, in() { return this; }, is() { return this; }, order() { return this; }, limit() { return this; },
        maybeSingle() { return Promise.resolve({ data: rows[table]?.[0] || null, error: null }); },
        then(resolve, reject) { return Promise.resolve({ data: rows[table] || [], error: null }).then(resolve, reject); }
      };
      return query;
    }
  };
  const result = await getCreatorWorkPaymentSummary(db, workId);
  assert.equal(calls.filter(table => table === "creator_works").length, 1);
  assert.equal(calls.filter(table => table === "creator_rights_purchases").length, 1);
  assert.equal(result.rights_purchases.length, 1);
  assert.equal(Object.hasOwn(result.rights_purchases[0], "installments"), false);
  assert.equal(result.data[0].rights_purchase.id, purchaseId);
});

test("work audit reads only visible audit fields and joins actors in one batch", async () => {
  const workId = "00000000-0000-4000-8000-000000000127";
  const selections = new Map();
  const rows = {
    creator_works: [{ id: workId, title: "Audit work", is_on_hold: true, assigned_team_member_id: "handler", hold_set_by: "founder", archived_at: null }],
    creator_work_events: [{ id: "event", event_kind: "updated", changed_by: "founder", actor_attribution: "known", occurred_at: "2026-12-20T00:00:00Z", reason: "Terms saved" }],
    employee_users: [{ id: "handler", employee_name: "Handler" }, { id: "founder", employee_name: "Founder" }]
  };
  const db = {
    from(table) {
      const query = {
        select(columns) { selections.set(table, columns); return this; }, eq() { return this; }, order() { return this; }, in() { return this; },
        maybeSingle() { return Promise.resolve({ data: rows[table]?.[0] || null, error: null }); },
        then(resolve, reject) { return Promise.resolve({ data: rows[table] || [], error: null }).then(resolve, reject); }
      };
      return query;
    }
  };
  const result = await getCreatorWorkAudit(db, workId);
  assert.doesNotMatch(selections.get("creator_work_events"), /before_snapshot|after_snapshot/);
  assert.equal(result.hold_set_by_name, "Founder");
  assert.equal(result.work_events[0].changed_by_name, "Founder");
});

test("paid legacy projection preserves modern content state and close only follows completed content and settlement", async () => {
  const paidLegacy = { payment_done_at: "2026-12-17T10:00:00Z", payment_invoice_path: "invoice.pdf", execution_saved_at: "2026-12-01T10:00:00Z" };
  assert.equal(creatorWorkStatus({ work_status: "content_pending" }, paidLegacy), "content_pending");
  assert.equal(creatorWorkStatus({ work_status: "content_complete" }, paidLegacy), "content_complete");
  assert.equal(creatorWorkStatus({ work_status: "execution_complete" }, paidLegacy), "payment_complete");
  assert.equal(creatorWorkIsClosed({ work_status: "content_pending", creator_settlement_status: "fully_paid" }), false);
  assert.equal(creatorWorkStatus({ work_status: "payment_complete", creator_settlement_status: "fully_paid" }, paidLegacy), "payment_complete");
  assert.equal(creatorWorkIsClosed({ work_status: "payment_complete", creator_settlement_status: "fully_paid", content_status: { content_status: "delivery_history_unknown" } }), false);
  assert.equal(creatorWorkIsClosed({ work_status: "payment_complete", creator_settlement_status: "fully_paid", content_status: { content_status: "content_pending" } }), false);
  assert.equal(creatorWorkIsClosed({ work_status: "payment_complete", creator_settlement_status: "fully_paid", content_status: { content_status: "content_complete" } }), true);
  assert.equal(creatorWorkIsClosed({ work_status: "content_complete", creator_settlement_status: "unpaid", work_data: paidLegacy }), false);
  assert.equal(creatorWorkIsClosed({ work_status: "content_complete", creator_settlement_status: "fully_paid" }), true);
});

test("Creator relationship summary keeps paid legacy work active until tracked content is complete", async () => {
  const profile = { id: "profile-content-summary", name: "Paid Legacy Creator", instagram_username: "paid_legacy_creator", found_by_employee_id: null, recorded_by_employee_id: null, assigned_team_member_id: null, merged_into_creator_profile_id: null, archived_at: null, created_at: "2026-01-01T00:00:00Z" };
  const work = { id: "work-content-summary", creator_profile_id: profile.id, creator_team: "SOCIAL", work_number: 1, legacy_influencer_id: "legacy-content-summary", title: "Paid with content outstanding", work_status: "payment_complete", creator_settlement_status: "fully_paid", accepted_offer_id: "offer-content-summary", negotiation_started: true, founder_decision: "approved", team_response_status: "accepted", work_data: {}, archived_at: null, created_at: "2026-01-02T00:00:00Z" };
  const snapshots = new Map([[work.legacy_influencer_id, { execution_saved_at: "2026-01-02T00:00:00Z", payment_done_at: "2026-01-03T00:00:00Z", payment_invoice_path: "invoice.pdf" }]]);
  let contentState = "delivery_history_unknown";
  const datasets = {
    creator_profiles: [profile],
    creator_accounts: [],
    creator_works: [work],
    creator_legacy_latest_source_snapshot: [{ source_id: work.legacy_influencer_id, source_row: snapshots.get(work.legacy_influencer_id) }],
    creator_work_content_status: [],
    creator_accepted_deals: [],
    employee_users: []
  };
  const db = {
    from(table) {
      const filters = [];
      let start = 0;
      let end = Infinity;
      const query = {
        select() { return this; },
        eq(column, value) { filters.push(row => row[column] === value); return this; },
        is(column, value) { filters.push(row => row[column] === value); return this; },
        in(column, values) { filters.push(row => values.includes(row[column])); return this; },
        order() { return this; },
        range(first, last) { start = first; end = last; return this; },
        then(resolve, reject) {
          let rows = datasets[table] || [];
          if (table === "creator_work_content_status") rows = [{ creator_work_id: work.id, required_units: 2, delivered_units: 0, content_status: contentState, unknown_history_units: contentState === "delivery_history_unknown" ? 2 : 0 }];
          for (const filter of filters) rows = rows.filter(filter);
          return Promise.resolve({ data: rows.slice(start, end + 1), count: rows.length, error: null }).then(resolve, reject);
        }
      };
      return query;
    }
  };

  const pending = await listCreatorProfiles(db, { summary: "1" });
  assert.equal(pending.data[0].relationship_status, "currently_working");
  assert.equal(pending.data[0].active_work_count, 1);
  assert.equal(pending.data[0].works[0].content_status.content_status, "delivery_history_unknown");

  contentState = "content_complete";
  const complete = await listCreatorProfiles(db, { summary: "1" });
  assert.equal(complete.data[0].relationship_status, "previously_worked");
  assert.equal(complete.data[0].active_work_count, 0);
});

test("Creator assignment options return compact names and accounts without reading work summaries", async () => {
  const profileId = "profile-assignment-options";
  const profile = { id: profileId, name: "Compact Creator", instagram_username: "compact_creator", merged_into_creator_profile_id: null, archived_at: null, created_at: "2026-12-21T00:00:00Z" };
  const account = { id: "account-assignment-options", creator_profile_id: profileId, instagram_username: "compact_creator_alt", is_primary: false };
  const datasets = { creator_profiles: [profile], creator_accounts: [account], employee_users: [] };
  const db = creatorHistoryDb(datasets);
  const result = await listCreatorProfiles(db, { assignmentOptions: "1", includeArchived: "1", offset: 0, limit: 50 });
  assert.equal(result.total, 1);
  assert.equal(result.hasMore, false);
  assert.deepEqual(result.data[0].instagram_accounts.map(row => row.id), [account.id]);
  assert.equal(result.data[0].name, profile.name);
  assert.equal(Object.hasOwn(result.data[0], "works"), false);
  assert.equal(Object.hasOwn(result.data[0], "relationship_status"), false);
});

test("Creator relationship treats sparse historical work as previously worked despite a stale stored current label", async () => {
  const profile = { id: "profile-historical-status", name: "Historical Creator", instagram_username: "historical_status", relationship_status: "currently_working", previously_worked: false, merged_into_creator_profile_id: null, archived_at: null, created_at: "2026-12-01" };
  const work = { id: "work-historical-status", creator_profile_id: profile.id, legacy_influencer_id: "legacy-historical-status", is_historical: true, title: "Sparse imported work", work_status: "approach_complete", creator_settlement_status: "unpaid", archived_at: null, created_at: "2026-12-01", work_data: {} };
  const db = creatorHistoryDb({
    creator_profiles: [profile], creator_accounts: [], creator_works: [work],
    creator_legacy_latest_source_snapshot: [], creator_work_content_status: [], employee_users: []
  });

  for (const query of [{ summary: "1" }, {}]) {
    const result = await listCreatorProfiles(db, query);
    assert.equal(result.data[0].relationship_status, "previously_worked");
    assert.equal(result.data[0].has_active_work, false);
    assert.equal(result.data[0].active_work_count, 0);
  }
});

test("per-video content progress stays pending at two of three, permits final settlement, then completes on third delivery without publication", async () => {
  const workId = "00000000-0000-4000-8000-000000000141";
  const actorId = "00000000-0000-4000-8000-000000000142";
  const unitIds = ["00000000-0000-4000-8000-000000000143", "00000000-0000-4000-8000-000000000144", "00000000-0000-4000-8000-000000000145"];
  let deliveredCount = 2;
  let workStatus = "content_pending";
  let settlementStatus = "partially_paid";
  const db = {
    from(table) {
      const query = {
        select() { return this; }, eq() { return this; }, in() { return this; },
        order() { return this; },
        async maybeSingle() {
          if (table === "creator_works") return { data: { id: workId, work_status: workStatus, creator_settlement_status: settlementStatus, archived_at: null }, error: null };
          if (table === "creator_work_content_status") return { data: {
            creator_work_id: workId, required_units: 3, delivered_units: deliveredCount,
            content_status: deliveredCount === 3 ? "content_complete" : "content_pending", unknown_history_units: 0
          }, error: null };
          return { data: null, error: null };
        },
        then(resolve, reject) {
          const data = table === "creator_content_unit_status" ? unitIds.map((id, index) => ({
            content_unit_id: id, creator_work_id: workId, ordinal: index + 1,
            delivered_on: index < deliveredCount ? "2026-12-17" : null,
            revisions_requested: 0, revisions_received: 0, revision_outstanding: false,
            publication_count: 0, delivery_history_unknown: false
          })) : [];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
      return query;
    },
    async rpc(name, params) {
      if (name === "record_creator_content_unit_event") {
        assert.equal(params.p_event_kind, "DELIVERED");
        deliveredCount = 3;
        workStatus = "content_complete";
        return { data: { id: "delivery-event-3" }, error: null };
      }
      if (name === "mark_creator_payable_paid") {
        assert.equal(workStatus, "content_pending");
        settlementStatus = "fully_paid";
        return { data: { payable_id: params.p_payable_id, settlement_status: settlementStatus }, error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    }
  };

  const twoOfThree = await getCreatorWorkContent(db, workId);
  assert.equal(twoOfThree.status.required_units, 3);
  assert.equal(twoOfThree.status.delivered_units, 2);
  assert.equal(twoOfThree.status.content_status, "content_pending");
  assert.equal(twoOfThree.units.filter(unit => unit.delivered_on).length, 2);
  assert.equal(twoOfThree.units.flatMap(unit => unit.publications).length, 0);

  const settlement = await markCreatorPayablePaid(db, "00000000-0000-4000-8000-000000000146", {}, actorId);
  assert.equal(settlement.settlement_status, "fully_paid");
  assert.equal(creatorWorkStatus({ work_status: workStatus, creator_settlement_status: settlementStatus }), "content_pending");
  assert.equal(creatorWorkIsClosed({ work_status: workStatus, creator_settlement_status: settlementStatus }), false);

  await recordCreatorContentUnitEvent(db, workId, unitIds[2], {
    event_kind: "DELIVERED", event_date: "2026-12-17"
  }, actorId);
  const allDelivered = await getCreatorWorkContent(db, workId);
  assert.equal(allDelivered.status.delivered_units, 3);
  assert.equal(allDelivered.status.content_status, "content_complete");
  assert.equal(allDelivered.units.filter(unit => unit.delivered_on).length, 3);
  assert.equal(allDelivered.units.flatMap(unit => unit.publications).length, 0);
  assert.equal(creatorWorkStatus({ work_status: workStatus, creator_settlement_status: settlementStatus }), "content_complete");
  assert.equal(creatorWorkIsClosed({ work_status: workStatus, creator_settlement_status: settlementStatus }), true);
});

test("work follow-ups keep every transition scoped to its work and recorder", async () => {
  const calls = [];
  const db = { async rpc(name, params) { calls.push({ name, params }); return { data: { id: params.p_followup_id || "followup", ...params }, error: null }; } };
  const workId = "00000000-0000-4000-8000-000000000131";
  const followupId = "00000000-0000-4000-8000-000000000132";
  const actorId = "00000000-0000-4000-8000-000000000133";

  await createCreatorWorkFollowup(db, workId, {
    item_kind: "scheduled", remark: "Call about the next brief", contact: "Creator", channel: "WhatsApp", next_due_date: "2026-12-20"
  }, actorId);
  await transitionCreatorWorkFollowup(db, workId, followupId, {
    action: "edit", remark: "Updated call note", contact: "Creator", channel: "Email", next_due_date: "2026-12-22"
  }, actorId);
  await transitionCreatorWorkFollowup(db, workId, followupId, { action: "reschedule", next_due_date: "2026-12-27" }, actorId);
  await transitionCreatorWorkFollowup(db, workId, followupId, { action: "complete" }, actorId);
  await transitionCreatorWorkFollowup(db, workId, followupId, { action: "reopen" }, actorId);
  await transitionCreatorWorkFollowup(db, workId, followupId, { action: "remove" }, actorId);

  assert.equal(calls[0].name, "create_creator_work_followup");
  assert.equal(calls[0].params.p_creator_work_id, workId);
  assert.equal(calls[0].params.p_actor_id, actorId);
  assert.equal(calls[0].params.p_due_date, "2026-12-20");
  assert.deepEqual(calls.slice(1).map(call => call.params.p_action), ["edit", "reschedule", "complete", "reopen", "remove"]);
  assert.ok(calls.every(call => call.params.p_creator_work_id === workId && call.params.p_actor_id === actorId));
  assert.deepEqual(calls[1].params.p_payload, {
    remark: "Updated call note", contact: "Creator", channel: "Email"
  });
  assert.deepEqual(calls[2].params.p_payload, { next_due_date: "2026-12-27" });
  assert.deepEqual(calls.slice(3).map(call => call.params.p_payload), [{}, {}, {}]);
});

test("creator workflow Negotiation is validated against the saved First Quote and persisted", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000001";
  const accepted = normalizeCreatorWorkflowNegotiation({
    negotiated_rate: "30000",
    negotiation_decision: "awaiting_founder_confirmation",
    negotiation_next_action: "founder_confirmation",
    negotiation_rounds: [
      { quotation_number: 2, price: "50000", status: "renegotiate" },
      { quotation_number: 3, price: "30000", status: "accepted" }
    ],
    accepted_quotation_number: 3,
    accepted_quotation_price: "30000",
    negotiation_completed: false,
    payment_available: false
  }, "100000");
  assert.equal(accepted.negotiated_rate, "30000");
  assert.equal(accepted.accepted_quotation_price, "30000");
  assert.equal(accepted.negotiation_rounds[1].status, "accepted");
  const safeZoneNegotiation = normalizeCreatorWorkflowNegotiation({
    negotiated_rate: "5000",
    negotiation_decision: "awaiting_founder_confirmation",
    negotiation_next_action: "founder_confirmation",
    negotiation_rounds: [{ quotation_number: 2, price: "3000.01", status: "accepted" }],
    accepted_quotation_number: 2,
    accepted_quotation_price: "3000.01",
    negotiation_completed: false,
    payment_available: false
  }, "10000");
  assert.equal(safeZoneNegotiation.negotiation_decision, "awaiting_founder_confirmation");
  assert.throws(() => normalizeCreatorWorkflowNegotiation({
    negotiated_rate: "3000.01",
    negotiation_decision: "team_accepted",
    negotiation_next_action: "execution",
    negotiation_rounds: [{ quotation_number: 2, price: "3000.01", status: "accepted" }],
    accepted_quotation_number: 2,
    accepted_quotation_price: "3000.01",
    negotiation_completed: true,
    payment_available: false
  }, "10000"), /require Founder confirmation/);

  let updatePayload;
  let operation = "read";
  const db = {
    from(table) {
      if (table === "creator_works") {
        return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: null, error: null }; } };
      }
      assert.equal(table, "influencers");
      return {
        select() { return this; },
        update(payload) { operation = "update"; updatePayload = payload; return this; },
        eq() { return this; }, is() { return this; },
        async maybeSingle() {
          return operation === "read"
            ? { data: { id: creatorId, quotation: "100000" }, error: null }
            : { data: { id: creatorId, ...updatePayload }, error: null };
        }
      };
    }
  };
  const saved = await updateCreatorWorkflowNegotiation(db, creatorId, {
    negotiated_rate: "30000",
    negotiation_decision: "awaiting_founder_confirmation",
    negotiation_next_action: "founder_confirmation",
    negotiation_rounds: [],
    accepted_quotation_number: 1,
    accepted_quotation_price: "30000",
    negotiation_completed: false,
    payment_available: false
  });
  assert.equal(updatePayload.negotiation_decision, "awaiting_founder_confirmation");
  assert.equal(updatePayload.accepted_quotation_number, 1);
  assert.equal(updatePayload.negotiation_completed, false);
  assert.equal(saved.negotiated_rate, "30000");
});

test("creator workflow negotiation preserves earlier rounds and persists round 51 without a round-count cap", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000001";
  const earlierRounds = Array.from({ length: 50 }, (_, index) => ({
    quotation_number: index + 2,
    price: String(50000 - index * 100),
    status: "renegotiate",
    actor_id: `actor-${index + 2}`
  }));
  const submittedRounds = [
    ...earlierRounds.map(({ quotation_number, price, status }) => ({ quotation_number, price, status })),
    { quotation_number: 52, price: null, status: "pending" }
  ];
  let updatePayload;
  let operation = "read";
  const db = {
    from(table) {
      assert.equal(table, "influencers");
      return {
        select() { return this; },
        update(payload) { operation = "update"; updatePayload = payload; return this; },
        eq() { return this; },
        async maybeSingle() {
          return operation === "read"
            ? { data: { id: creatorId, quotation: "100000", negotiation_rounds: earlierRounds }, error: null }
            : { data: { id: creatorId, ...updatePayload }, error: null };
        }
      };
    }
  };

  const saved = await updateCreatorWorkflowNegotiation(db, creatorId, {
    negotiated_rate: "50000",
    negotiation_decision: "above_closing_rate",
    negotiation_next_action: "renegotiate",
    negotiation_rounds: submittedRounds,
    accepted_quotation_number: null,
    accepted_quotation_price: null,
    negotiation_completed: false,
    payment_available: false
  }, "00000000-0000-4000-8000-000000000002");

  assert.deepEqual(updatePayload.negotiation_rounds.map(round => round.quotation_number),
    Array.from({ length: 51 }, (_, index) => index + 2));
  assert.equal(updatePayload.negotiation_rounds[49].quotation_number, 51);
  assert.equal(updatePayload.negotiation_rounds[50].quotation_number, 52);
  assert.equal(updatePayload.negotiation_rounds[49].actor_id, "actor-51");
  assert.equal(updatePayload.negotiation_rounds[50].status, "pending");
  assert.equal(updatePayload.negotiation_rounds[50].actor_id, "00000000-0000-4000-8000-000000000002");
  assert.equal(saved.negotiation_rounds.length, 51);
});

test("Founder confirmation unlocks Execution only for a valid pending quotation", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000001";
  let updatePayload;
  let operation = "read";
  const db = {
    from(table) {
      assert.equal(table, "influencers");
      return {
        select() { return this; },
        update(payload) { operation = "update"; updatePayload = payload; return this; },
        eq() { return this; }, is() { return this; },
        async maybeSingle() {
          if (operation === "update") return { data: { id: creatorId, ...updatePayload }, error: null };
          return { data: {
            id: creatorId,
            quotation: "10000.00",
            negotiation_decision: "awaiting_founder_confirmation",
            negotiation_rounds: [
              { quotation_number: 2, price: "5000.00", status: "renegotiate" },
              { quotation_number: 3, price: "3000.00", status: "accepted" }
            ],
            accepted_quotation_number: 3,
            accepted_quotation_price: "3000.00"
          }, error: null };
        }
      };
    }
  };
  const saved = await confirmCreatorWorkflowNegotiation(db, creatorId);
  assert.equal(updatePayload.negotiation_decision, "founder_confirmed");
  assert.equal(updatePayload.negotiation_next_action, "execution");
  assert.equal(updatePayload.negotiation_completed, true);
  assert.equal(updatePayload.payment_available, false);
  assert.equal(saved.negotiation_decision, "founder_confirmed");
});

test("accepted creator details accept blank future-fill fields and validate ad links", () => {
  assert.deepEqual(normalizeAcceptedDetails({
    active_ad_link: "https://example.com/ad/123",
    active_domain: "Beauty",
    active_language: "Hindi",
    active_time: "6 months"
  }), {
    active_ad_link: "https://example.com/ad/123",
    active_domain: "Beauty",
    active_language: "Hindi",
    active_time: "6 months"
  });
  assert.deepEqual(normalizeAcceptedDetails({}), {
    active_ad_link: null,
    active_domain: null,
    active_language: null,
    active_time: null
  });
  assert.throws(() => normalizeAcceptedDetails({ active_ad_link: "javascript:alert(1)" }), /HTTP or HTTPS/);
});

test("unsafe numbers, excessive decimals and impossible calendar dates are rejected", () => {
  const base = { name: "Aanya", instagram_username: "aanya", followers_count: "100", previously_worked: false };
  assert.throws(() => normalizeProfile({ ...base, followers_count: Number("9007199254740993") }), /whole number/);
});

test("execution inputs normalize products, quantities, dates and calculated costs", () => {
  const execution = normalizeCreatorExecution({
    products: [
      { component_name: "Glass Bottle", quantity: 3 },
      { component_name: " glass bottle ", quantity: 1 }
    ],
    contract_path: "creator-execution-contracts/contract.pdf",
    contract_file_name: "contract.pdf",
    tracking_link: "",
    dispatch_date: "2026-10-29",
    product_reached_date: "2026-10-31",
    execution_link: "https://instagram.com/reel/123",
    execution_date: "2026-11-01",
    product_cost: "100.00",
    delivery_cost: "50.00",
    advance: "1000.00"
  }, "4500.00");
  assert.deepEqual(execution.execution_products, [{ component_name: "Glass Bottle", quantity: 4 }]);
  assert.equal(execution.execution_creator_cost, undefined);
  assert.equal(execution.execution_total_cost, undefined);
  assert.equal(execution.execution_remaining, "3500.00");
  assert.equal(execution.execution_dispatch_date, "2026-10-29");
  assert.equal(execution.execution_tracking_link, null);
  assert.throws(() => normalizeCreatorExecution({ ...execution, execution_products: undefined }), /Products to dispatch/);
});

test("execution completion fields can be left blank for later editing", () => {
  const execution = normalizeCreatorExecution({
    products: [{ component_name: "Glass Bottle", quantity: 1 }],
    contract_path: "creator-execution-contracts/contract.pdf",
    contract_file_name: "contract.pdf",
    tracking_link: "https://tracking.example.com/order/123",
    dispatch_date: "2026-10-29",
    product_reached_date: "",
    execution_link: "",
    execution_date: "2026-11-01",
    product_cost: "100.00",
    delivery_cost: "",
    advance: "1000.00"
  }, "4500.00");
  assert.equal(execution.execution_product_reached_date, null);
  assert.equal(execution.execution_link, null);
  assert.equal(execution.execution_delivery_cost, undefined);
  assert.equal(execution.execution_total_cost, undefined);
});

test("Payment reuses the saved Execution contract instead of accepting a second contract", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000001";
  const executionContractPath = "creator-execution-contracts/contract.pdf";
  let updatePayload;
  let fromCalls = 0;
  const db = {
    from(table) {
      if (table === "creator_works") return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: null, error: null }; } };
      assert.equal(table, "influencers");
      fromCalls += 1;
      return {
        update(payload) { updatePayload = payload; return this; },
        eq() { return this; }, is() { return this; },
        select() { return this; },
        async maybeSingle() {
          return fromCalls === 1
            ? { data: { id: creatorId, execution_saved_at: "2026-10-29T15:00:00.000Z", execution_date: "2026-11-01", execution_contract_path: executionContractPath }, error: null }
            : { data: { id: creatorId, execution_contract_path: executionContractPath, ...updatePayload }, error: null };
        }
      };
    }
  };
  const saved = await updateCreatorPayment(db, creatorId, {
    contract_date: "2026-10-29",
    payment_terms: "50% advance, 50% after posting",
    unpaid_payment_date: "2026-11-01",
    invoice_path: "creator-payment-invoices/invoice.pdf"
  });
  assert.equal("payment_contract_path" in updatePayload, false);
  assert.equal(updatePayload.payment_contract_date, "2026-11-01");
  assert.equal(saved.execution_contract_path, executionContractPath);
});

test("Payment terms can be blank while an existing invoice is reused", async () => {
  const creatorId = "00000000-0000-4000-8000-000000000001";
  let updatePayload;
  let fromCalls = 0;
  const db = {
    from(table) {
      if (table === "creator_works") return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: null, error: null }; } };
      assert.equal(table, "influencers");
      fromCalls += 1;
      return {
        update(payload) { updatePayload = payload; return this; },
        eq() { return this; }, is() { return this; },
        select() { return this; },
        async maybeSingle() {
          return fromCalls === 1
            ? { data: {
                id: creatorId,
                execution_saved_at: "2026-10-29T15:00:00.000Z",
                execution_contract_path: "creator-execution-contracts/contract.pdf",
                payment_invoice_path: "creator-payment-invoices/invoice.pdf"
              }, error: null }
            : { data: { id: creatorId, execution_contract_path: "creator-execution-contracts/contract.pdf", ...updatePayload }, error: null };
        }
      };
    }
  };
  await updateCreatorPayment(db, creatorId, {
    contract_date: "",
    payment_terms: "",
    unpaid_payment_date: "",
    invoice_path: null
  });
  assert.equal(updatePayload.payment_contract_date, null);
  assert.equal(updatePayload.payment_terms, null);
  assert.equal(updatePayload.payment_unpaid_date, null);
  assert.equal(updatePayload.payment_invoice_path, "creator-payment-invoices/invoice.pdf");
});

test("Payment AD Rights normalizes the optional pair into one canonical string", () => {
  assert.deepEqual(normalizePaymentAdRights({ ad_rights_rate: "100", ad_rights_months: "12" }), {
    provided: true,
    value: "100*12=1200"
  });
  assert.deepEqual(normalizePaymentAdRights({
    ad_rights_entries: JSON.stringify([{ rate: "100", months: "12" }, { rate: "250.50", months: "2" }])
  }), {
    provided: true,
    value: "100*12=1200;250.50*2=501"
  });
  assert.deepEqual(normalizePaymentAdRights({ ad_rights_rate: "100.25", ad_rights_months: "2" }), {
    provided: true,
    value: "100.25*2=200.5"
  });
  assert.deepEqual(normalizePaymentAdRights({ ad_rights_rate: "", ad_rights_months: "" }), { provided: true, value: null });
  assert.deepEqual(normalizePaymentAdRights({}, {}), { provided: false, value: null });
  assert.throws(() => normalizePaymentAdRights({ ad_rights_rate: "100" }), /entered together/);
  assert.throws(() => normalizePaymentAdRights({ ad_rights_rate: "100", ad_rights_months: "0" }), /positive whole number/);
  assert.throws(() => normalizePaymentAdRights({ ad_rights_rate: "100.001", ad_rights_months: "1" }), /at most two decimal places/);
  assert.throws(() => normalizePaymentAdRights({ ad_rights_rate: "10000000000", ad_rights_months: "1" }), /at most two decimal places/);
  assert.throws(() => normalizePaymentAdRights({ ad_rights_rate: "100", ad_rights_months: "2147483648" }), /positive whole number/);
});

test("Unversioned Payment clients cannot change AD Rights", async () => {
  const db = { from() { return {
    select() { return this; }, eq() { return this; },
    async maybeSingle() { return { data: { execution_saved_at: "saved", execution_contract_path: "contract" } }; }
  }; } };
  await assert.rejects(updateCreatorPayment(db, "00000000-0000-4000-8000-000000000001", {
    ad_rights_rate: "100", ad_rights_months: "12"
  }), /Reload Payment/);
});

test("creator list reads normalized profiles and applies team filters through normalized works", async () => {
  const calls = [];
  const db = {
    rpc() { assert.fail("Creator list must not call a legacy list RPC"); },
    from(table) {
      calls.push({ table });
      const query = {
        select() { return this; }, eq(column, value) { calls.push({ table, column, value }); return this; },
        is() { return this; }, in() { return this; }, order() { return this; }, range() { return this; },
        then(resolve, reject) { return Promise.resolve({ data: [], count: 0, error: null }).then(resolve, reject); }
      };
      return query;
    }
  };
  const performance = await listCreators(db, { team: "performance", offset: "0", limit: "50" });
  const all = await listCreators(db, { team: "all", offset: "0", limit: "50" });
  assert.deepEqual(performance, { data: [], total: 0, hasMore: false });
  assert.deepEqual(all, { data: [], total: 0, hasMore: false });
  assert.ok(calls.some(call => call.table === "creator_works" && call.column === "creator_team" && call.value === "PERFORMANCE"));
  assert.ok(calls.some(call => call.table === "creator_profiles"));
  await assert.rejects(() => listCreators(db, { team: "other" }), /social or performance/);
});

test("creator list uses normalized identity and work status with immutable snapshot history", async () => {
  const profile = {
    id: "profile-1", name: "Canonical Creator", instagram_username: "canonical.creator",
    creator_team: "SOCIAL", followers_count: "5000", content_categories: ["Health"],
    assigned_team_member_id: null, found_by_employee_id: null, recorded_by_employee_id: null,
    merged_into_creator_profile_id: null, archived_at: null, created_at: "2026-12-01T00:00:00Z"
  };
  const work = {
    id: "work-1", creator_profile_id: profile.id, creator_team: "PERFORMANCE", work_number: 1,
    legacy_influencer_id: "legacy-1", assigned_team_member_id: null, title: "Gut Health",
    work_status: "approach_complete", creator_settlement_status: "unpaid", accepted_offer_id: null,
    negotiation_started: false, founder_decision: null, founder_decision_type: null,
    founder_offer_price: null, team_response_status: null, team_counter_price: null,
    work_data: {}, archived_at: null, created_at: "2026-12-12T00:00:00Z"
  };
  const calls = [];
  const db = {
    rpc() { assert.fail("Creator list must not call a legacy list RPC"); },
    from(table) {
      const state = { filters: [], table };
      calls.push(state);
      const query = {
        select(columns) { state.columns = columns; return this; },
        eq(column, value) { state.filters.push([column, value]); return this; },
        is(column, value) { state.filters.push([column, value]); return this; },
        in(column, value) { state.filters.push([column, value]); return this; },
        order() { return this; }, range() { return this; },
        then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
        async maybeSingle() { return result(); }
      };
      function result() {
        let data = [];
        if (table === "creator_profiles") {
          if (state.filters.some(([column]) => column === "creator_team")) data = [{ id: profile.id }];
          else if (state.columns === "id, merged_into_creator_profile_id") data = [];
          else data = [profile];
        } else if (table === "creator_works") data = [work];
        else if (table === "creator_legacy_latest_source_snapshot") data = [{
          source_id: "legacy-1", event_kind: "updated", source_row: {
            name: "Stale legacy name", instagram_username: "old.handle", creator_team: "MARKETING",
            quotation_status: "negotiating", payment_done_at: null, quotation: "12000.00"
          }
        }];
        else if (table === "creator_work_approaches") data = [{ creator_work_id: work.id, status: "submitted", submitted_at: "2026-12-12T00:00:00Z" }];
        return { data, count: data.length, error: null };
      }
      return query;
    }
  };
  const page = await listCreators(db, { team: "performance", offset: 0, limit: 50 });
  assert.equal(page.total, 1);
  assert.equal(page.data[0].name, "Canonical Creator");
  assert.equal(page.data[0].instagram_username, "canonical.creator");
  assert.equal(page.data[0].id, "legacy-1");
  assert.equal(page.data[0].creator_profile_id, profile.id);
  assert.equal(page.data[0].creator_work_id, work.id);
  assert.equal(page.data[0].creator_team, "PERFORMANCE");
  assert.equal(page.data[0].quotation, "12000.00");
  assert.equal(page.data[0].approach_completed, true);
  assert.equal(calls.some(call => call.table === "influencers" || call.table === "list_influencers_page"), false);
});

test("getCreator reads the exact latest snapshot and preserves its full row plus assignee names", async () => {
  const id = "00000000-0000-4000-8000-000000000401";
  const employeeId = "00000000-0000-4000-8000-000000000402";
  const row = {
    id: "stale-row-id", name: "Creator", instagram_username: "sample.creator",
    followers_count: 98765, highest_reel_views: 123456,
    total_amount_spent: 12345.67, quotation: 25000, accepted_quotation_price: 22500.5,
    first_quote: { videos: [{ video_cost: 22500.5, ad_rights_amount: 3500 }], ad_rights: [{ monthly_rate: 1750, total: 3500 }] },
    assigned_team_member_id: employeeId, found_by_employee_id: "00000000-0000-4000-8000-000000000403",
    payment_ad_rights: "12.50*2=25", payment_ad_rights_invoices: [{ entry_id: id, invoice_path: "private/invoice.pdf" }],
    payment_ad_rights_approval: [{ entry_id: id, status: "approved" }], created_at: "2026-12-17T00:00:00Z"
  };
  const calls = [];
  const db = {
    from(table) {
      const call = { table, filters: [] };
      calls.push(call);
      return {
        select(columns) { call.columns = columns; return this; },
        eq(column, value) { call.filters.push([column, value]); return this; },
        in(column, values) { call.filters.push([column, values]); return this; },
        async maybeSingle() {
          if (table === "creator_legacy_latest_source_snapshot") return { data: {
            source_id: id, event_kind: "updated", source_row: row
          }, error: null };
          return { data: null, error: null };
        },
        then(resolve, reject) {
          assert.equal(table, "employee_users");
          assert.deepEqual(call.filters, [["id", [employeeId, row.found_by_employee_id]]]);
          return Promise.resolve({ data: [{ id: employeeId, employee_name: "Assigned Handler" }], error: null }).then(resolve, reject);
        }
      };
    }
  };
  const creator = await getCreator(db, id);
  const { assigned_team_member_name, found_by_employee_name, recorded_by_employee_name, ...payload } = creator;
  assert.deepEqual({ ...payload, id: row.id }, row);
  assert.equal(creator.id, id);
  assert.equal(creator.payment_ad_rights_invoices, row.payment_ad_rights_invoices);
  assert.equal(creator.payment_ad_rights_approval, row.payment_ad_rights_approval);
  assert.equal(typeof creator.followers_count, "number");
  assert.equal(typeof creator.total_amount_spent, "number");
  assert.equal(typeof creator.quotation, "number");
  assert.equal(typeof creator.first_quote.videos[0].video_cost, "number");
  assert.equal(typeof creator.first_quote.ad_rights[0].total, "number");
  assert.equal(assigned_team_member_name, "Assigned Handler");
  assert.equal(found_by_employee_name, "Former team member");
  assert.equal(recorded_by_employee_name, null);
  assert.deepEqual(calls[0], {
    table: "creator_legacy_latest_source_snapshot",
    filters: [["source_table", "influencers"], ["source_id", id]],
    columns: "source_id, event_kind, source_row"
  });
});

test("getCreator treats missing and deleted snapshots as not found", async () => {
  const id = "00000000-0000-4000-8000-000000000411";
  for (const snapshot of [null, { source_id: id, event_kind: "deleted", source_row: { id } }]) {
    const db = { from(table) {
      assert.equal(table, "creator_legacy_latest_source_snapshot");
      return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: snapshot, error: null }; } };
    } };
    await assert.rejects(getCreator(db, id), error => error.status === 404 && error.message === "Creator not found");
  }
});

test("getCreator source has no direct influencers base-table read", () => {
  const source = require("fs").readFileSync(require.resolve("../services/influencerCore"), "utf8");
  const start = source.indexOf("async function getCreator(");
  const end = source.indexOf("\nasync function findCreatorByInstagramUsername(", start);
  assert.ok(start >= 0 && end > start);
  assert.match(source.slice(start, end), /creator_legacy_latest_source_snapshot/);
  assert.doesNotMatch(source.slice(start, end), /\.from\(["']influencers["']\)/);
});

test("Founder decision queue loads exact legacy IDs from snapshots, preserves row order and quote JSON, and skips tombstones", async () => {
  const profileA = "00000000-0000-4000-8000-000000000431";
  const profileB = "00000000-0000-4000-8000-000000000432";
  const profileC = "00000000-0000-4000-8000-000000000436";
  const legacyA = "00000000-0000-4000-8000-000000000433";
  const legacyB = "00000000-0000-4000-8000-000000000434";
  const legacyC = "00000000-0000-4000-8000-000000000435";
  const works = [
    { id: "work-a", creator_profile_id: profileA, work_number: 1, legacy_influencer_id: legacyA, founder_decision: "pending", created_at: "2026-12-17T03:00:00Z" },
    { id: "work-b", creator_profile_id: profileB, work_number: 1, legacy_influencer_id: legacyB, founder_decision: "pending", created_at: "2026-12-17T02:00:00Z" },
    { id: "work-c", creator_profile_id: profileC, work_number: 1, legacy_influencer_id: legacyC, founder_decision: "pending", created_at: "2026-12-17T01:00:00Z" }
  ];
  const profiles = [
    { id: profileA, name: "Creator A", last_work_number: 1, merged_into_creator_profile_id: null },
    { id: profileB, name: "Creator B", last_work_number: 1, merged_into_creator_profile_id: null },
    { id: profileC, name: "Creator C", last_work_number: 1, merged_into_creator_profile_id: null }
  ];
  const snapshots = [
    { source_id: legacyA, event_kind: "updated", source_row: {
      id: "stale-legacy-id", first_quote: { videos: [{ video_cost: 25000, ad_rights_amount: 3500 }] },
      video_total: 25000, ad_rights_total: 3500, quotation: 28500, negotiated_rate: 24000,
      negotiation_decision: "above_closing_rate", negotiation_next_action: "renegotiate",
      accepted_quotation_price: 24000, approach_remarks: "Counter requested", approach_concept_idea: "Idea",
      approach_concept_link: null, approach_script_link: "https://example.com/script", approach_date: "2026-12-01",
      approached_via: ["Email"]
    } },
    { source_id: legacyB, event_kind: "deleted", source_row: {
      id: legacyB, first_quote: { videos: [{ video_cost: 100 }] }, video_total: 100,
      negotiation_decision: "awaiting_founder_confirmation"
    } }
  ];
  const calls = [];
  const db = { from(table) {
    const call = { table, filters: [], orders: [] }; calls.push(call);
    return {
      select(columns) { call.columns = columns; return this; },
      eq(column, value) { call.filters.push([column, value]); return this; },
      in(column, values) { call.filters.push([column, values]); return this; },
      order(column, options) { call.orders.push([column, options]); return this; },
      then(resolve, reject) {
        let data = [];
        if (table === "creator_works") data = works;
        else if (table === "creator_profiles" && call.columns === "id, last_work_number, merged_into_creator_profile_id") data = profiles;
        else if (table === "creator_profiles") data = profiles.map(({ id, name }) => ({ id, name, assigned_team_member_id: null }));
        else if (table === "creator_legacy_latest_source_snapshot") data = snapshots;
        else assert.fail(`Unexpected table ${table}`);
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      }
    };
  } };

  const queue = await listCreatorFounderDecisionQueue(db);
  assert.deepEqual(queue.map(work => work.id), ["work-a", "work-b", "work-c"]);
  assert.equal(queue[0].quote.id, legacyA);
  assert.deepEqual(queue[0].quote.first_quote, snapshots[0].source_row.first_quote);
  assert.equal(queue[0].quote.video_total, 25000);
  assert.equal(typeof queue[0].quote.video_total, "number");
  assert.equal(typeof queue[0].quote.first_quote.videos[0].video_cost, "number");
  assert.deepEqual(Object.keys(queue[0].quote), ["id", "first_quote", "video_total", "ad_rights_total", "quotation", "negotiated_rate", "negotiation_decision", "negotiation_next_action", "accepted_quotation_price", "approach_remarks", "approach_concept_idea", "approach_concept_link", "approach_script_link", "approach_date", "approached_via"]);
  assert.equal(queue[0].team_counter_price, 24000);
  assert.equal(queue[0].founder_request_reason, "Above 30% limit");
  assert.equal(queue[1].quote, null);
  assert.equal(queue[2].quote, null);
  const snapshotCall = calls.find(call => call.table === "creator_legacy_latest_source_snapshot");
  assert.equal(snapshotCall.columns, "source_id, event_kind, source_row");
  assert.deepEqual(snapshotCall.filters, [["source_table", "influencers"], ["source_id", [legacyA, legacyB, legacyC]]]);
});

test("Founder decision queue keeps only the newest work across a canonical creator and merged aliases", async () => {
  const canonicalId = "00000000-0000-4000-8000-000000000441";
  const aliasId = "00000000-0000-4000-8000-000000000442";
  const canonicalLegacyId = "00000000-0000-4000-8000-000000000443";
  const aliasLegacyId = "00000000-0000-4000-8000-000000000444";
  const profiles = [
    { id: canonicalId, name: "Canonical Creator", last_work_number: 2, merged_into_creator_profile_id: null, assigned_team_member_id: null },
    { id: aliasId, name: "Merged Alias", last_work_number: 1, merged_into_creator_profile_id: canonicalId, assigned_team_member_id: null }
  ];
  const works = [
    { id: "alias-pending-work", creator_profile_id: aliasId, work_number: 1, legacy_influencer_id: aliasLegacyId, founder_decision: "pending", created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-03T00:00:00Z" },
    { id: "canonical-latest-work", creator_profile_id: canonicalId, work_number: 2, legacy_influencer_id: canonicalLegacyId, founder_decision: "pending", created_at: "2026-12-02T00:00:00Z", updated_at: "2026-12-02T00:00:00Z" }
  ];
  const snapshots = [
    { source_id: aliasLegacyId, event_kind: "updated", source_row: { negotiation_decision: "awaiting_founder_confirmation" } },
    { source_id: canonicalLegacyId, event_kind: "updated", source_row: { negotiation_decision: "awaiting_founder_confirmation" } }
  ];
  const db = { from(table) {
    const call = { table, filters: [], columns: null };
    return {
      select(columns) { call.columns = columns; return this; },
      eq(column, value) { call.filters.push(row => row[column] === value); return this; },
      in(column, values) { call.filters.push(row => values.includes(row[column])); return this; },
      order() { return this; },
      then(resolve, reject) {
        let data = table === "creator_works" ? works
          : table === "creator_profiles" ? profiles
            : table === "creator_legacy_latest_source_snapshot" ? snapshots
              : table === "employee_users" ? []
                : assert.fail(`Unexpected table ${table}`);
        for (const filter of call.filters) data = data.filter(filter);
        return Promise.resolve({ data, count: data.length, error: null }).then(resolve, reject);
      }
    };
  } };

  const queue = await listCreatorFounderDecisionQueue(db);
  assert.deepEqual(queue.map(work => work.id), ["canonical-latest-work"]);
  assert.equal(queue[0].creator.name, "Canonical Creator");
  assert.equal(queue[0].creator_profile_id, canonicalId, "the work keeps its original creator identity");
});

test("Founder decision queue source has no direct influencers base-table read", () => {
  const source = require("fs").readFileSync(require.resolve("../services/influencerCore"), "utf8");
  const start = source.indexOf("async function listCreatorFounderDecisionQueue(");
  const end = source.indexOf("\nasync function listCreatorApprovalRequests(", start);
  assert.ok(start >= 0 && end > start);
  assert.match(source.slice(start, end), /listLatestCreatorLegacySnapshots/);
  assert.doesNotMatch(source.slice(start, end), /\.from\(["']influencers["']\)/);
});

test("findCreatorByInstagramUsername chooses the newest exact nondeleted snapshot by offset-aware microsecond instant", async () => {
  const expectedId = "00000000-0000-4000-8000-000000000421";
  const employeeId = "00000000-0000-4000-8000-000000000422";
  const rows = [
    { source_id: "00000000-0000-4000-8000-000000000423", event_kind: "updated", source_row: {
      id: "older", instagram_username: "sample.creator", created_at: "2026-12-17T04:30:00.123456Z", name: "One microsecond earlier"
    } },
    { source_id: expectedId, event_kind: "updated", source_row: {
      id: "stale", instagram_username: "sample.creator", created_at: "2026-12-17T10:00:00.123457+05:30", name: "Latest exact match",
      followers_count: 98765, total_amount_spent: 12345.67, assigned_team_member_id: employeeId,
      first_quote: { videos: [{ video_cost: 22500.5 }] }
    } },
    { source_id: "00000000-0000-4000-8000-000000000424", event_kind: "updated", source_row: {
      id: "case-variant", instagram_username: "Sample.Creator", created_at: "2026-12-17T12:00:00Z", name: "Must not match"
    } },
    { source_id: "00000000-0000-4000-8000-000000000425", event_kind: "deleted", source_row: {
      id: "deleted", instagram_username: "sample.creator", created_at: "2026-12-17T12:00:00Z", name: "Deleted newer duplicate"
    } }
  ];
  const calls = [];
  const db = { from(table) {
    const call = { table, filters: [] }; calls.push(call);
    return {
      select(columns) { call.columns = columns; return this; },
      eq(column, value) { call.filters.push([column, value]); return this; },
      in(column, values) { call.filters.push([column, values]); return this; },
      then(resolve, reject) {
        if (table === "creator_legacy_latest_source_snapshot") return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
        assert.equal(table, "employee_users");
        return Promise.resolve({ data: [{ id: employeeId, employee_name: "Handler" }], error: null }).then(resolve, reject);
      }
    };
  } };
  const creator = await findCreatorByInstagramUsername(db, "@Sample.Creator");
  assert.equal(creator.id, expectedId);
  assert.equal(creator.name, "Latest exact match");
  assert.equal(creator.followers_count, 98765);
  assert.equal(creator.total_amount_spent, 12345.67);
  assert.equal(creator.first_quote.videos[0].video_cost, 22500.5);
  assert.equal(creator.assigned_team_member_name, "Handler");
  assert.deepEqual(calls[0], {
    table: "creator_legacy_latest_source_snapshot",
    filters: [["source_table", "influencers"], ["source_row->>instagram_username", "sample.creator"]],
    columns: "source_id, event_kind, source_row"
  });
});

test("findCreatorByInstagramUsername excludes tombstones and returns null without an active match", async () => {
  const db = { from(table) {
    assert.equal(table, "creator_legacy_latest_source_snapshot");
    return { select() { return this; }, eq() { return this; }, then(resolve, reject) {
      return Promise.resolve({ data: [{ source_id: "00000000-0000-4000-8000-000000000426", event_kind: "deleted", source_row: {
        instagram_username: "sample.creator", created_at: "2026-12-17T00:00:00Z"
      } }], error: null }).then(resolve, reject);
    } };
  } };
  assert.equal(await findCreatorByInstagramUsername(db, "sample.creator"), null);
});

test("findCreatorByInstagramUsername source has no direct influencers base-table read", () => {
  const source = require("fs").readFileSync(require.resolve("../services/influencerCore"), "utf8");
  const start = source.indexOf("async function findCreatorByInstagramUsername(");
  const end = source.indexOf("\nfunction creatorHistoryVideoCount(", start);
  assert.ok(start >= 0 && end > start);
  assert.match(source.slice(start, end), /creator_legacy_latest_source_snapshot/);
  assert.doesNotMatch(source.slice(start, end), /\.from\(["']influencers["']\)/);
});

test("creator payment history enrichment no longer queries the influencers base table", () => {
  const source = require("fs").readFileSync(require.resolve("../services/influencerCore"), "utf8");
  const start = source.indexOf("async function addCreatorPaymentHistory(");
  const end = source.indexOf("\nasync function getCreator(", start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(source.slice(start, end), /\.from\(["']influencers["']\)/);
});

test("dispatch products return unique non-empty component names", async () => {
  const { listDispatchProducts } = require("../services/influencerCore");
  const db = {
    from(table) {
      assert.equal(table, "product_map_items");
      return {
        select(columns) {
          assert.equal(columns, "component_name, db_price");
          return Promise.resolve({
            data: [
              { component_name: "Glass Bottle", db_price: "100.00" },
              { component_name: " glass bottle ", db_price: "100.00" },
              { component_name: "Serum", db_price: "250.50" },
              { component_name: "", db_price: "0.00" },
              { component_name: null, db_price: "0.00" }
            ],
            error: null
          });
        }
      };
    }
  };
  assert.deepEqual(await listDispatchProducts(db), [
    { component_name: "Glass Bottle", db_price: "100.00" },
    { component_name: "Serum", db_price: "250.50" }
  ]);
});



test("creating a saved creator then creating work uses separate profile storage and the atomic work RPC", async () => {
  const profileId = "00000000-0000-4000-8000-000000000020";
  const workId = "00000000-0000-4000-8000-000000000021";
  let insertedProfile;
  let rpcCall;
  const db = {
    from(table) {
      if (table === "employee_users") return {
        select() { return this; }, in() { return Promise.resolve({ data: [
          { id: "00000000-0000-4000-8000-000000000022", is_active: true },
          { id: "00000000-0000-4000-8000-000000000023", is_active: true }
        ], error: null }); }
      };
      assert.equal(table, "creator_profiles");
      return {
        select() { return this; },
        eq() { return this; },
        is() { return this; },
        async maybeSingle() { return { data: null, error: null }; },
        insert(payload) { insertedProfile = payload; return this; },
        async single() { return { data: { id: profileId, ...insertedProfile }, error: null }; }
      };
    },
    async rpc(name, params) {
      rpcCall = { name, params };
      return { data: { id: workId, creator_profile_id: params.p_creator_profile_id, title: params.p_title, work_status: "not_started" }, error: null };
    }
  };
  const profile = await createCreatorProfile(db, { name: "Zara Creator", instagram_username: "zara_creator", creator_team: "SOCIAL", followers_count: 1000, found_by_employee_id: "00000000-0000-4000-8000-000000000023" }, "00000000-0000-4000-8000-000000000022");
  const work = await createCreatorWork(db, profile.id, { title: "Diwali Campaign", brief: "One short-form video" });
  assert.equal(insertedProfile.name, "Zara Creator");
  assert.equal(profile.relationship_status, "not_worked_yet");
  assert.deepEqual(rpcCall, { name: "create_creator_work_native", params: { p_creator_profile_id: profileId, p_title: "Diwali Campaign", p_brief: "One short-form video", p_created_by: null } });
  assert.equal(work.id, workId);
});

test("reusing a handle ignores archived and merged profile aliases", async () => {
  const recorderId = "00000000-0000-4000-8000-000000000022";
  const finderId = "00000000-0000-4000-8000-000000000023";
  const existingProfiles = [
    { id: "archived-profile", instagram_username: "reuse_me", archived_at: "2026-12-01T00:00:00Z", merged_into_creator_profile_id: null },
    { id: "merged-profile", instagram_username: "reuse_me", archived_at: null, merged_into_creator_profile_id: "canonical-profile" }
  ];
  const filtersUsed = [];
  let inserted;
  const db = {
    from(table) {
      if (table === "employee_users") return {
        select() { return this; },
        in() { return Promise.resolve({ data: [{ id: recorderId, is_active: true }, { id: finderId, is_active: true }], error: null }); }
      };
      assert.equal(table, "creator_profiles");
      const filters = [];
      return {
        select() { return this; },
        eq(column, value) { filters.push(row => row[column] === value); return this; },
        is(column, value) {
          filtersUsed.push({ column, value });
          filters.push(row => row[column] === value);
          return this;
        },
        maybeSingle() {
          return Promise.resolve({ data: existingProfiles.filter(row => filters.every(filter => filter(row)))[0] || null, error: null });
        },
        insert(value) { inserted = value; return this; },
        single() { return Promise.resolve({ data: { id: "new-profile", ...inserted }, error: null }); }
      };
    }
  };

  const profile = await createCreatorProfile(db, {
    instagram_username: "reuse_me", followers_count: 0, found_by_employee_id: finderId
  }, recorderId);
  assert.equal(profile.id, "new-profile");
  assert.equal(inserted.instagram_username, "reuse_me");
  assert.deepEqual(filtersUsed, [
    { column: "archived_at", value: null },
    { column: "merged_into_creator_profile_id", value: null }
  ]);
});

test("creating a profile still rejects a handle owned by an active canonical profile", async () => {
  const recorderId = "00000000-0000-4000-8000-000000000024";
  const finderId = "00000000-0000-4000-8000-000000000025";
  let inserts = 0;
  const db = {
    from(table) {
      if (table === "employee_users") return {
        select() { return this; },
        in() { return Promise.resolve({ data: [{ id: recorderId, is_active: true }, { id: finderId, is_active: true }], error: null }); }
      };
      return {
        select() { return this; }, eq() { return this; }, is() { return this; },
        async maybeSingle() { return { data: { id: "active-owner", name: "Existing Creator", instagram_username: "active_handle" }, error: null }; },
        insert() { inserts++; return this; }
      };
    }
  };
  await assert.rejects(createCreatorProfile(db, {
    instagram_username: "active_handle", followers_count: 0, found_by_employee_id: finderId
  }, recorderId), error => error instanceof CreatorError && error.status === 409 && /existing creator.*@active_handle/i.test(error.message));
  assert.equal(inserts, 0);
});

test("profile edits and account additions reject archived or merged profiles", async () => {
  for (const profile of [
    { id: "00000000-0000-4000-8000-000000000071", archived_at: "2026-12-01T00:00:00Z", merged_into_creator_profile_id: null },
    { id: "00000000-0000-4000-8000-000000000072", archived_at: null, merged_into_creator_profile_id: "canonical" }
  ]) {
    let writes = 0;
    const db = {
      from(table) {
        assert.equal(table, "creator_profiles");
        return {
          select() { return this; }, eq() { return this; },
          async maybeSingle() { return { data: profile, error: null }; },
          update() { writes++; return this; }, insert() { writes++; return this; }
        };
      }
    };
    await assert.rejects(updateCreatorProfile(db, profile.id, { instagram_username: "new_handle" }), error => error instanceof CreatorError && error.status === 409);
    await assert.rejects(addCreatorAccount(db, profile.id, { instagram_username: "secondary_handle" }), error => error instanceof CreatorError && error.status === 409);
    assert.equal(writes, 0);
  }
});

test("account duplicate recovery ignores released historical rows and preserves current collisions", async () => {
  const profileId = "00000000-0000-4000-8000-000000000070";
  const currentAccount = { id: "current-account", creator_profile_id: profileId, instagram_username: "reclaimed.handle", is_primary: false, released_at: null };
  const recoveryFilters = [];
  const db = {
    from(table) {
      if (table === "creator_profiles") return {
        select() { return this; }, eq() { return this; },
        async maybeSingle() { return { data: { id: profileId, archived_at: null, merged_into_creator_profile_id: null }, error: null }; }
      };
      assert.equal(table, "creator_accounts");
      return {
        insert() { return this; }, select() { return this; },
        single() { return Promise.resolve({ data: null, error: { code: "23505" } }); },
        eq(column, value) { recoveryFilters.push({ method: "eq", column, value }); return this; },
        is(column, value) { recoveryFilters.push({ method: "is", column, value }); return this; },
        maybeSingle() { return Promise.resolve({ data: currentAccount, error: null }); }
      };
    }
  };
  const recovered = await addCreatorAccount(db, profileId, { instagram_username: "@Reclaimed.Handle" });
  assert.equal(recovered.id, currentAccount.id);
  assert.deepEqual(recoveryFilters, [
    { method: "eq", column: "instagram_username", value: "reclaimed.handle" },
    { method: "is", column: "released_at", value: null }
  ]);

  const otherOwner = { ...currentAccount, creator_profile_id: "other-profile" };
  db.from = table => table === "creator_profiles"
    ? { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: { id: profileId, archived_at: null, merged_into_creator_profile_id: null }, error: null }; } }
    : { insert() { return this; }, select() { return this; }, single() { return Promise.resolve({ data: null, error: { code: "23505" } }); }, eq() { return this; }, is() { return this; }, async maybeSingle() { return { data: otherOwner, error: null }; } };
  await assert.rejects(addCreatorAccount(db, profileId, { instagram_username: "reclaimed.handle" }), error => error instanceof CreatorError && error.status === 409);
});

test("Founder decisions require a pending normalized approval request", async () => {
  const workId = "00000000-0000-4000-8000-000000000010";
  const legacyId = "00000000-0000-4000-8000-000000000011";
  const actorId = "00000000-0000-4000-8000-000000000012";
  const updates = [];
  const work = {
    id: workId, legacy_influencer_id: legacyId, founder_decision: "pending",
    founder_decision_type: "initial_quote", team_counter_price: null
  };
  const db = {
    from(table) {
      let payload = null;
      return {
        select() { return this; }, order() { return this; }, limit() { return this; }, in() { return this; },
        eq() { return this; },
        update(value) { payload = value; updates.push({ table, payload }); return this; },
        async maybeSingle() {
          if (table === "creator_approval_requests") return { data: null, error: null };
          if (payload) return { data: { id: table === "creator_works" ? workId : legacyId }, error: null };
          return { data: table === "creator_works" ? work : null, error: null };
        }
      };
    }
  };

  await assert.rejects(decideCreatorWork(db, workId, { action: "renegotiate", price: "9000" }, actorId), /No pending normalized Founder approval/);
  assert.deepEqual(updates, []);
});

test("Founder rejection refuses to write historical legacy creator rows", async () => {
  const workId = "00000000-0000-4000-8000-000000000040";
  const legacyId = "00000000-0000-4000-8000-000000000041";
  const actorId = "00000000-0000-4000-8000-000000000042";
  const savedUpdates = [];
  const work = { id: workId, legacy_influencer_id: legacyId, founder_decision: "pending" };
  const db = {
    from(table) {
      let payload = null;
      return {
        select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; }, in() { return this; },
        update(value) { payload = value; savedUpdates.push({ table, payload }); return this; },
        async maybeSingle() {
          if (table === "creator_approval_requests") return { data: null, error: null };
          return { data: payload ? { id: legacyId } : table === "creator_works" ? work : null, error: null };
        }
      };
    }
  };

  await assert.rejects(decideCreatorWork(db, workId, { action: "reject" }, actorId), /No pending normalized Founder approval/);
  await assert.rejects(decideCreatorWork(db, workId, { action: "reject", reason: "Terms do not fit" }, actorId), /No pending normalized Founder approval/);
  assert.deepEqual(savedUpdates, []);
});

test("team counter refuses to mutate work when normalized offer history is absent", async () => {
  const workId = "00000000-0000-4000-8000-000000000030";
  const legacyId = "00000000-0000-4000-8000-000000000031";
  const actorId = "00000000-0000-4000-8000-000000000032";
  let work = { id: workId, legacy_influencer_id: legacyId, founder_decision: "approved", founder_offer_price: "10000", team_response_status: "pending" };
  const updates = [];
  const responseDb = {
    from(table) {
      let payload = null;
      return {
        select() { return this; }, eq() { return this; }, in() { return this; }, limit() { return this; },
        update(value) { payload = value; updates.push({ table, payload }); return this; },
        async maybeSingle() {
          if (!payload) return { data: work, error: null };
          work = { ...work, ...payload };
          return { data: { id: workId }, error: null };
        },
        then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); }
      };
    }
  };
  await assert.rejects(respondToCreatorWorkOffer(responseDb, workId, { action: "renegotiate", price: "9500", note: "Creator needs this rate" }, actorId), /normalized offer history/);
  assert.deepEqual(updates, []);
});

test("invoice associations deduplicate identical bytes within an owner and recover unique races", async () => {
  const actorId = "00000000-0000-4000-8000-000000000901";
  const payableA = "00000000-0000-4000-8000-000000000902";
  const payableB = "00000000-0000-4000-8000-000000000903";
  const payableRace = "00000000-0000-4000-8000-000000000904";
  const records = [];
  let nextId = 1;
  let simulateRaceFor = null;
  let insertCount = 0;
  const db = {
    from(table) {
      const filters = {};
      let payload = null;
      const query = {
        select() { return this; },
        eq(column, value) { filters[column] = value; return this; },
        is(column, value) { filters[column] = value; return this; },
        maybeSingle() {
          if (table === "creator_payables") return Promise.resolve({ data: { id: filters.id, status: "draft" }, error: null });
          return this;
        },
        insert(rows) { payload = rows; return this; },
        then(resolve, reject) {
          if (!payload) {
            const data = records.filter(row => row.payable_id === filters.payable_id && row.deleted_at == null);
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          }
          insertCount += 1;
          if (simulateRaceFor && payload.some(row => row.payable_id === simulateRaceFor)) {
            const row = { id: `race-${nextId++}`, ...payload[0], file_name: "concurrent-first.pdf" };
            records.push(row);
            simulateRaceFor = null;
            return Promise.resolve({ data: null, error: { code: "23505", message: "concurrent owner/path insert" } }).then(resolve, reject);
          }
          const inserted = payload.map(row => ({ id: `invoice-${nextId++}`, ...row }));
          records.push(...inserted);
          return Promise.resolve({ data: inserted, error: null }).then(resolve, reject);
        }
      };
      assert.ok(["creator_payables", "creator_payable_invoice_files"].includes(table));
      return query;
    }
  };
  const bytesRef = { storage_bucket: "creator-private-documents", storage_path: "content-addressed/aa/" + "a".repeat(64),
    content_type: "application/pdf", file_size_bytes: 5 };
  const sameOwnerBatch = await addCreatorPayableInvoiceFiles(db, payableA, [
    { ...bytesRef, file_name: "first.pdf" }, { ...bytesRef, file_name: "duplicate-name.pdf" }
  ], actorId);
  assert.equal(sameOwnerBatch.length, 1);
  assert.equal(sameOwnerBatch[0].file_name, "first.pdf");
  const repeated = await addCreatorPayableInvoiceFiles(db, payableA, [{ ...bytesRef, file_name: "later-name.pdf" }], actorId);
  assert.equal(repeated.length, 1);
  assert.equal(repeated[0].id, sameOwnerBatch[0].id);
  assert.equal(repeated[0].file_name, "first.pdf");
  const otherOwner = await addCreatorPayableInvoiceFiles(db, payableB, [{ ...bytesRef, file_name: "same-bytes-other-payable.pdf" }], actorId);
  assert.equal(otherOwner.length, 1);
  assert.notEqual(otherOwner[0].id, sameOwnerBatch[0].id);

  simulateRaceFor = payableRace;
  const raced = await addCreatorPayableInvoiceFiles(db, payableRace, [{ ...bytesRef, file_name: "raced.pdf" }], actorId);
  assert.equal(raced.length, 1);
  assert.equal(raced[0].file_name, "concurrent-first.pdf");
  assert.equal(records.filter(row => row.payable_id === payableRace).length, 1);
  assert.equal(insertCount, 3, "duplicate retries load the winning row instead of issuing another insert");
});

test("AD Rights invoice-set lock race reloads a concurrent identical attachment only before approval", async () => {
  const purchaseId = "00000000-0000-4000-8000-000000000911";
  const actorId = "00000000-0000-4000-8000-000000000912";
  const file = { rights_purchase_id: purchaseId, storage_bucket: "creator-private-documents",
    storage_path: "content-addressed/bb/" + "b".repeat(64), file_name: "invoice.pdf",
    content_type: "application/pdf", file_size_bytes: 6, uploaded_by: actorId };
  const existing = [];
  let insertAttempts = 0;
  const db = {
    from(table) {
      const filters = {};
      let insertRows = null;
      const query = {
        select() { return this; },
        eq(column, value) { filters[column] = value; return this; },
        is(column, value) { filters[column] = value; return this; },
        maybeSingle() { return Promise.resolve({ data: { id: purchaseId, status: "pending" }, error: null }); },
        insert(rows) { insertRows = rows; return this; },
        then(resolve, reject) {
          if (table === "creator_rights_purchases") return Promise.resolve({ data: [], error: null }).then(resolve, reject);
          if (!insertRows) return Promise.resolve({ data: existing.filter(row => !row.deleted_at), error: null }).then(resolve, reject);
          insertAttempts += 1;
          existing.push({ id: "concurrent-rights-file", ...insertRows[0], file_name: "winner.pdf" });
          return Promise.resolve({ data: null, error: { code: "23514", message: "invoice set locked by concurrent first insert" } }).then(resolve, reject);
        }
      };
      return query;
    }
  };
  const result = await addCreatorRightsPurchaseInvoiceFiles(db, purchaseId, [file], actorId);
  assert.equal(insertAttempts, 1);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "concurrent-rights-file");
  assert.equal(result[0].file_name, "winner.pdf");
});
