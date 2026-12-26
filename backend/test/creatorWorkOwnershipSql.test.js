const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationPath = path.join(__dirname, "../sql/creator_v2/003_creator_work_briefs.sql");
const migration = fs.readFileSync(migrationPath, "utf8");

test("an unassigned brief can receive its first creator assignment", () => {
  const assignment = migration.match(/create or replace function public\.assign_creator_to_work\([\s\S]*?\n\$\$;/i)?.[0];
  assert.ok(assignment, "work-scoped creator assignment RPC is present");
  assert.match(assignment, /select \* into work_row from public\.creator_works where id = p_creator_work_id for update/i);
  assert.match(assignment, /if work_row\.creator_profile_id is not null or work_row\.legacy_influencer_id is not null[\s\S]*?raise exception/i);
  assert.match(assignment, /update public\.creator_works\s+set[\s\S]*?creator_profile_id = profile_row\.id[\s\S]*?creator_account_id = account_row\.id/);
});

test("an existing work cannot be reassigned to another creator or Instagram account", () => {
  const guard = migration.match(/create or replace function public\.prevent_creator_work_owner_replacement\(\)[\s\S]*?\n\$\$;/i)?.[0];
  assert.ok(guard, "immutable work-owner trigger function is present");
  assert.match(guard, /old\.creator_profile_id is not null and new\.creator_profile_id is distinct from old\.creator_profile_id/);
  assert.match(guard, /old\.creator_account_id is not null and new\.creator_account_id is distinct from old\.creator_account_id/);
  assert.match(guard, /using errcode = '23514'/);
  assert.match(migration, /create trigger creator_work_owner_immutable[\s\S]*?before update of creator_profile_id, creator_account_id on public\.creator_works[\s\S]*?execute function public\.prevent_creator_work_owner_replacement\(\)/i);
  assert.match(migration, /A creator cannot be replaced on an existing work; create a new work/);
});
