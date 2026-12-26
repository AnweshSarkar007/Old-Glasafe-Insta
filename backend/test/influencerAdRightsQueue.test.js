const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { listAdRightsApprovals } = require("../services/influencerCore");

test("AD Rights approval queue reads live legacy snapshots and preserves timestamp and entry order", async () => {
  const snapshots = [
    {
      source_id: "creator-a", event_kind: "updated", source_row: {
        name: "A", execution_link: "https://example.test/a", created_at: "2026-03-05T12:00:00.000002+05:30",
        payment_ad_rights_approval: [
          { entry_id: "a-first", status: "pending", rate: "10.00" },
          { entry_id: "a-approved", status: "approved" },
          { entry_id: "a-second", status: "pending", rate: "20.00" }
        ]
      }
    },
    {
      source_id: "creator-b", event_kind: "updated", source_row: {
        name: "B", created_at: "2026-03-05T06:30:00.000001Z",
        payment_ad_rights_approval: [{ entry_id: "b-pending", status: "pending" }]
      }
    },
    {
      source_id: "creator-c", event_kind: "updated", source_row: {
        name: "C", created_at: "2026-03-05T01:30:00.000003-05:00",
        payment_ad_rights_approval: [{ entry_id: "c-pending", status: "pending" }]
      }
    },
    {
      source_id: "creator-a-tie", event_kind: "updated", source_row: {
        name: "A tie", created_at: "2026-03-05T06:30:00.000002Z",
        payment_ad_rights_approval: [{ entry_id: "a-tie-pending", status: "pending" }]
      }
    },
    {
      source_id: "creator-deleted", event_kind: "deleted", source_row: {
        name: "Deleted", created_at: "2026-03-05T23:00:00Z",
        payment_ad_rights_approval: [{ entry_id: "deleted-pending", status: "pending" }]
      }
    }
  ];
  const calls = [];
  const db = {
    from(table) {
      calls.push({ table });
      assert.equal(table, "creator_legacy_latest_source_snapshot");
      const filters = {};
      return {
        select(columns) { calls[0].columns = columns; return this; },
        eq(column, value) { filters[column] = value; calls[0].filters = { ...filters }; return this; },
        then(resolve, reject) { return Promise.resolve({ data: snapshots, error: null }).then(resolve, reject); }
      };
    }
  };

  const approvals = await listAdRightsApprovals(db);
  assert.deepEqual(approvals.map(entry => entry.entry_id), [
    "c-pending", "a-first", "a-second", "a-tie-pending", "b-pending"
  ]);
  assert.deepEqual(approvals[1], {
    entry_id: "a-first", status: "pending", rate: "10.00", creator_id: "creator-a",
    creator_name: "A", execution_link: "https://example.test/a"
  });
  assert.equal(approvals.at(-1).execution_link, null);
  assert.deepEqual(calls, [{
    table: "creator_legacy_latest_source_snapshot",
    columns: "source_id, event_kind, source_row",
    filters: { source_table: "influencers" }
  }]);
});

test("AD Rights queue implementation has no direct influencers base-table read", () => {
  const source = fs.readFileSync(path.join(__dirname, "../services/influencerCore.js"), "utf8");
  const start = source.indexOf("async function listAdRightsApprovals(db) {");
  const end = source.indexOf("\nasync function decideAdRightsApproval", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const implementation = source.slice(start, end);
  assert.doesNotMatch(implementation, /\.from\(["']influencers["']\)/);
  assert.match(implementation, /creator_legacy_latest_source_snapshot/);
});

