const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transitionCreatorWorkHold, CreatorError } = require("../services/influencerCore");

const migration = fs.readFileSync(path.join(__dirname, "../sql/creator_v2/042_creator_assigned_handler_hold.sql"), "utf8");
const workId = "00000000-0000-4000-8000-000000000101";
const actorId = "00000000-0000-4000-8000-000000000102";

test("assigned-handler hold migration keeps lifecycle status separate and writes actor-attributed history", () => {
  assert.match(migration, /add column if not exists is_on_hold boolean not null default false/);
  assert.match(migration, /hold_set_at timestamptz[\s\S]*hold_set_by uuid[\s\S]*hold_released_at timestamptz[\s\S]*hold_released_by uuid/);
  assert.match(migration, /work_row\.assigned_team_member_id is distinct from p_actor_id/);
  assert.match(migration, /where id = p_actor_id and is_active = true/);
  assert.match(migration, /clock_timestamp\(\)/);
  assert.match(migration, /set_config\('app\.creator_actor_id', p_actor_id::text, true\)/);
  assert.match(migration, /update public\.creator_works set[\s\S]*is_on_hold = true/);
  assert.match(migration, /update public\.creator_works set[\s\S]*is_on_hold = false/);
  assert.match(migration, /revoke all on function public\.transition_creator_work_hold\(uuid, text, uuid\) from public, anon, authenticated, service_role/);
  assert.match(migration, /grant execute on function public\.transition_creator_work_hold\(uuid, text, uuid\) to service_role/);
  assert.match(fs.readFileSync(path.join(__dirname, "../server.js"), "utf8"), /app\.post\("\/api\/creator-works\/:id\/hold", requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin/);
});

test("hold service sends only validated transitions with the authenticated actor", async () => {
  const calls = [];
  const db = { async rpc(name, args) { calls.push({ name, args }); return { data: { id: workId, is_on_hold: args.p_action === "hold" }, error: null }; } };
  assert.deepEqual(await transitionCreatorWorkHold(db, workId, "release", actorId), { id: workId, is_on_hold: false });
  assert.deepEqual(calls, [{ name: "transition_creator_work_hold", args: { p_creator_work_id: workId, p_action: "release", p_actor_id: actorId } }]);
  await assert.rejects(transitionCreatorWorkHold(db, workId, "cancel", actorId), /Choose hold or release/);
  await assert.rejects(transitionCreatorWorkHold(db, workId, "hold", null), /Assigned handler identity is required/);
});

test("hold service maps non-assigned actor rejection to forbidden", async () => {
  const db = { async rpc() { return { data: null, error: { code: "42501", message: "Only the current assigned handler may change this work hold" } }; } };
  await assert.rejects(transitionCreatorWorkHold(db, workId, "release", actorId), error => error instanceof CreatorError && error.status === 403);
});
