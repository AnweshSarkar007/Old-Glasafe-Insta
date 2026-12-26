const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sql = fs.readFileSync(path.join(__dirname, "../sql/creator_v2/047_creator_profile_merge_reassign.sql"), "utf8");
const cutoverSql = fs.readFileSync(path.join(__dirname, "../sql/creator_v2/056_creator_legacy_sources_read_only.sql"), "utf8");

test("creator profile event reassignment is the only merge-authorized audit update", () => {
  const start = sql.indexOf("create or replace function public.guard_creator_work_events()");
  const end = sql.indexOf("create or replace function public.prevent_creator_work_owner_replacement()", start);
  assert.ok(start >= 0 && end > start, "merge migration replaces the shared audit guard");
  const guard = sql.slice(start, end);
  assert.match(guard, /tg_table_name\s*=\s*'creator_profile_events'/i);
  assert.match(guard, /tg_op\s*=\s*'UPDATE'/i);
  assert.match(guard, /\(to_jsonb\(new\)\s*-\s*'creator_profile_id'\)\s+is not distinct from\s+\(to_jsonb\(old\)\s*-\s*'creator_profile_id'\)/i);
  assert.match(guard, /a\.transaction_id\s*=\s*txid_current\(\)/i);
  assert.match(guard, /a\.source_creator_profile_id\s*=\s*old\.creator_profile_id/i);
  assert.match(guard, /a\.target_creator_profile_id\s*=\s*new\.creator_profile_id/i);
  assert.match(guard, /Creator audit history is append-only/i);
  assert.match(sql, /update public\.creator_profile_events set creator_profile_id=p_target_creator_profile_id where creator_profile_id=p_source_creator_profile_id/i);
});

test("merge-only owner reassignment updates work owner and deduplicated account together", () => {
  const match = sql.match(/update public\.creator_works\s+set creator_profile_id\s*=\s*p_target_creator_profile_id,\s*creator_account_id\s*=\s*survivor_account_id\s+where creator_account_id\s*=\s*account_row\.id/i);
  assert.ok(match, "the immutable owner trigger sees the authorized source-to-target pair in one row update");
});

test("merge fails closed when source account ownership is inconsistent with work ownership", () => {
  assert.match(sql, /join public\.creator_accounts a on a\.id = w\.creator_account_id[\s\S]*?a\.creator_profile_id = p_source_creator_profile_id[\s\S]*?w\.creator_profile_id is distinct from p_source_creator_profile_id[\s\S]*?reconcile that work first/i);
});

test("merge marker writes are reachable only through the service-role merge RPC", () => {
  assert.match(sql, /revoke all on public\.creator_profile_merge_audit from public, anon, authenticated/i);
  assert.match(sql, /grant select on public\.creator_profile_merge_audit to service_role/i);
  assert.match(sql, /revoke all on function public\.merge_creator_profiles\(uuid,uuid,uuid\) from public,anon,authenticated/i);
  assert.match(sql, /grant execute on function public\.merge_creator_profiles\(uuid,uuid,uuid\) to service_role/i);
});

test("merge reassigns only real profile references and leaves legacy source keys intact", () => {
  const merge = cutoverSql.match(/create or replace function public\.merge_creator_profiles\([\s\S]*?\nend \$\$;/i)?.[0];
  assert.ok(merge, "the latest merge RPC is present");
  assert.match(merge, /update public\.creator_legacy_followup_history set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(merge, /update public\.creator_legacy_payment_history set creator_profile_id=p_target_creator_profile_id/i);
  assert.doesNotMatch(merge, /public\.influencers|public\.influencer_followups/);
});

test("legacy source tables become read-only while merge moves normalized history", () => {
  const merge = cutoverSql.match(/create or replace function public\.merge_creator_profiles\([\s\S]*?\nend \$\$;/i)?.[0];
  assert.ok(merge, "latest merge RPC is present");
  assert.doesNotMatch(merge, /public\.influencers|public\.influencer_followups/);
  assert.match(merge, /update public\.creator_legacy_followup_history set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(cutoverSql, /drop constraint if exists influencer_followups_creator_profile_id_fkey/i);
  assert.match(cutoverSql, /revoke insert, update, delete, truncate on public\.influencers, public\.influencer_followups[\s\S]*?from public, anon, authenticated, service_role/i);
  assert.match(cutoverSql, /before insert or update or delete on public\.influencers/i);
  assert.match(cutoverSql, /before insert or update or delete on public\.influencer_followups/i);
  assert.match(cutoverSql, /revoke all on function public\.create_influencer_with_followup\(jsonb, jsonb\)[\s\S]*?service_role/i);
});

test("current merge RPC transfers every active creator-profile foreign-key reference", () => {
  const merge = cutoverSql.match(/create or replace function public\.merge_creator_profiles\([\s\S]*?\nend \$\$;/i)?.[0];
  assert.ok(merge, "latest merge RPC is present");
  assert.match(merge, /update public\.creator_accounts set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(merge, /update public\.creator_works set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(merge, /update public\.creator_profile_events set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(merge, /update public\.creator_legacy_followup_history set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(merge, /update public\.creator_legacy_payment_history set creator_profile_id=p_target_creator_profile_id/i);
  assert.match(merge, /creator_profiles where merged_into_creator_profile_id=p_source_creator_profile_id/i,
    "a source with inbound merge-alias references is rejected before deletion");
  assert.match(merge, /delete from public\.creator_profiles where id=p_source_creator_profile_id/i);
  assert.doesNotMatch(merge, /delete from public\.creator_works|set creator_work_id\s*=/i,
    "work IDs and their accepted deal, payable, rights, follow-up, invoice, and document associations remain stable");
  assert.doesNotMatch(merge, /public\.influencers|public\.influencer_followups/,
    "read-only source backup rows are not mutated during merge");
});
