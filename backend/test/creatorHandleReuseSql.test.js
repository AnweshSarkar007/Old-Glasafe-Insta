const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationPath = path.join(__dirname, "../sql/creator_v2/043_creator_handle_reuse_after_archive_merge.sql");
const migration = fs.readFileSync(migrationPath, "utf8");

test("handle reuse migration keeps archived and merged identities while releasing ownership", () => {
  assert.match(migration, /apply after creator_v2 migration 042/i);
  assert.match(migration, /add column if not exists released_at timestamptz/i);
  assert.match(migration, /update public\.creator_accounts a[\s\S]*?p\.archived_at is not null or p\.merged_into_creator_profile_id is not null[\s\S]*?a\.released_at is null/i);
  assert.doesNotMatch(migration, /delete\s+from\s+public\.creator_(?:accounts|profiles)/i);

  assert.match(migration, /create unique index creator_profiles_active_canonical_username_uidx[\s\S]*?lower\(btrim\(instagram_username\)\)[\s\S]*?where archived_at is null and merged_into_creator_profile_id is null/i);
  assert.match(migration, /create unique index creator_accounts_current_normalized_handle_uidx[\s\S]*?lower\(btrim\(instagram_username\)\)[\s\S]*?where released_at is null/i);
  assert.match(migration, /after update of archived_at, merged_into_creator_profile_id[\s\S]*?execute function public\.release_creator_account_handles\(\)/i);
  assert.match(migration, /new\.archived_at is not null and old\.archived_at is null[\s\S]*?new\.merged_into_creator_profile_id is not null[\s\S]*?old\.merged_into_creator_profile_id is null/i);
  assert.match(migration, /update public\.creator_accounts[\s\S]*?where creator_profile_id = new\.id\s+and released_at is null/i);
});

test("primary account synchronization ignores released history and enforces current handle ownership", () => {
  const syncFunction = migration.match(/create or replace function public\.sync_creator_primary_account\(\)[\s\S]*?\$\$;/i)?.[0];
  assert.ok(syncFunction, "released-aware primary account sync function is present");
  assert.match(syncFunction, /if new\.archived_at is not null or new\.merged_into_creator_profile_id is not null then\s+return new;/i);
  assert.match(syncFunction, /and released_at is null/g);
  assert.match(syncFunction, /select creator_profile_id into account_owner[\s\S]*?and released_at is null/i);
  assert.match(syncFunction, /using errcode = '23505'/i);
  assert.match(syncFunction, /insert into public\.creator_accounts[\s\S]*?released_at[\s\S]*?on conflict do nothing/i);
  assert.match(migration, /create trigger creator_profiles_primary_account_sync[\s\S]*?execute function public\.sync_creator_primary_account\(\)/i);
});
