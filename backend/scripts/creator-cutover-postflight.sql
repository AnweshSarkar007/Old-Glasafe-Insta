-- Read-only Creator cutover postflight checks for GLASAFE.
-- Run in the Supabase SQL editor after confirming the project is healthy.
-- This file contains SELECT statements only. It does not apply migrations,
-- modify data, or certify workflow/browser/recovery acceptance.

-- 1. Current full-row source snapshot and mapping reconciliation.
select source_table,
       current_source_rows,
       rows_with_history,
       snapshot_mismatches,
       mapped_source_rows,
       unresolved_source_rows,
       missing_work_targets,
       source_rows_without_mapped_target
from public.creator_legacy_migration_reconciliation
order by source_table;

-- Snapshot ledger volume and current source/target row counts.
select 'creator_legacy_source_history' as relation, count(*)::bigint as rows
from public.creator_legacy_source_history
union all
select 'influencers', count(*) from public.influencers
union all
select 'influencer_followups', count(*) from public.influencer_followups
union all
select 'creator_works', count(*) from public.creator_works
order by relation;

-- 2. Payment history: required snapshots must exist, match, and point to latest lineage.
select history_required,
       count(*)::bigint as source_rows,
       count(*) filter (where target_history_exists)::bigint as history_present,
       count(*) filter (where current_payment_payload_matches_target)::bigint as payload_matches,
       count(*) filter (where lineage_points_to_latest_history)::bigint as latest_lineage_matches
from public.creator_legacy_payment_reconciliation
group by history_required
order by history_required;

-- 3. Legacy AD Rights mapping and approval payload/status parity.
select count(*)::bigint as source_entries,
       count(*) filter (where rights_payload_matches)::bigint as rights_payload_matches,
       count(*) filter (where approval_payload_matches)::bigint as approval_payload_matches,
       count(*) filter (where target_purchase_status = 'approved')::bigint as approved,
       count(*) filter (where target_purchase_status = 'pending')::bigint as pending
from public.creator_legacy_rights_reconciliation;

-- 4. Accepted-deal source reconciliation, including explicit unresolved states.
select reconciliation_status, count(*)::bigint as deals
from public.creator_legacy_acceptance_reconciliation
group by reconciliation_status
order by reconciliation_status;

select count(*)::bigint as accepted_deal_targets,
       count(*) filter (where is_current)::bigint as current_targets
from public.creator_accepted_deals;

-- 5. Follow-ups: legacy profile history stays preserved without inventing a work.
select count(*)::bigint as legacy_followup_rows
from public.influencer_followups;

select count(*)::bigint as reconciled_rows,
       count(*) filter (where target_history_exists)::bigint as history_present,
       count(*) filter (where current_payload_matches_target)::bigint as payload_matches,
       count(*) filter (where resolution_status = 'mapped')::bigint as mapped_rows
from public.creator_legacy_followup_reconciliation;

select 'creator_work_followups' as relation, count(*)::bigint as rows
from public.creator_work_followups
union all
select 'creator_work_followup_events', count(*) from public.creator_work_followup_events
order by relation;

-- 6. Private document-copy ledger completeness. A verified row has a copy and checksum.
select count(*)::bigint as ledger_rows,
       count(*) filter (where copied_at is not null)::bigint as copied_rows,
       count(*) filter (where verified_at is not null and content_sha256 is not null)::bigint as verified_rows,
       count(distinct source_bucket)::bigint as source_buckets
from public.creator_legacy_document_copies;

-- 6a. Migration 060 content-addressed registry integrity. Counts are useful
-- for reconciliation; any alias without an exactly matching registered blob
-- is an integrity issue and must block cutover verification.
select (select count(*)::bigint from public.creator_document_blobs) as canonical_blob_rows,
       (select count(*)::bigint from public.creator_document_path_aliases) as path_alias_rows,
       (select count(*)::bigint
        from public.creator_document_path_aliases a
        left join public.creator_document_blobs b on b.content_sha256 = a.content_sha256
        where b.content_sha256 is null
           or a.file_size_bytes is distinct from b.file_size_bytes
           or a.canonical_bucket is distinct from b.storage_bucket
           or a.canonical_path is distinct from b.storage_path
           or a.canonical_path is distinct from
                'content-addressed/' || substr(a.content_sha256, 1, 2) || '/' || a.content_sha256
           or (a.source_bucket, a.source_path) = (a.canonical_bucket, a.canonical_path)) as invalid_alias_rows,
       (select count(*)::bigint
        from public.creator_document_blobs b
        where b.storage_path is distinct from
                'content-addressed/' || substr(b.content_sha256, 1, 2) || '/' || b.content_sha256
           or b.file_size_bytes not between 1 and 20971520) as invalid_blob_rows;

-- 7. Remaining catalog dependencies on the old source table names.
select c.conname as dependency_name,
       t.relname as dependent_table,
       'foreign_key_to_influencers' as dependency_type
from pg_constraint c
join pg_class t on t.oid = c.conrelid
join pg_class referenced on referenced.oid = c.confrelid
join pg_namespace n on n.oid = referenced.relnamespace
where c.contype = 'f'
  and n.nspname = 'public'
  and referenced.relname = 'influencers'
order by dependent_table, dependency_name;

select t.relname as legacy_table,
       g.tgname as trigger_name
from pg_trigger g
join pg_class t on t.oid = g.tgrelid
join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public'
  and t.relname in ('influencers', 'influencer_followups')
  and not g.tgisinternal
order by legacy_table, trigger_name;

select n.nspname as routine_schema,
       p.proname as routine_name,
       case p.prokind
         when 'f' then 'function'
         when 'p' then 'procedure'
       end as routine_kind,
       pg_get_function_identity_arguments(p.oid) as identity_arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind in ('f', 'p')
  and (pg_get_functiondef(p.oid) ilike '%influencers%'
       or pg_get_functiondef(p.oid) ilike '%influencer_followups%')
order by routine_schema, routine_name, routine_kind, identity_arguments;

-- Routine matches above inspect stored definition text. Dynamic SQL references
-- may not appear in that text and require separate source/repository review.
-- 8. View inventory: include both ordinary and materialized views.
select view_name, view_kind
from (
  select viewname as view_name,
         'view'::text as view_kind,
         definition
  from pg_views
  where schemaname = 'public'
  union all
  select matviewname as view_name,
         'materialized_view'::text as view_kind,
         definition
  from pg_matviews
  where schemaname = 'public'
) views
where definition ilike '%influencers%'
   or definition ilike '%influencer_followups%'
order by view_kind, view_name;

-- 9. Migration 034 archive guard and its live data precondition.
-- This is a schema-only check; it does not rehearse the trigger transaction.
select
  (select max(version::text)
   from supabase_migrations.schema_migrations
   where name = 'creator_archive_requires_approved_rights_invoice') as migration_version,
  (select count(*)::bigint
   from pg_trigger t
   join pg_class c on c.oid = t.tgrelid
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname = 'creator_works'
     and t.tgname = 'creator_works_archive_approved_rights_invoice_guard'
     and not t.tgisinternal) as archive_guard_trigger_count,
  (select count(*)::bigint
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname = 'guard_creator_work_archive_approved_rights_invoice') as archive_guard_function_count,
  has_function_privilege('anon', 'public.guard_creator_work_archive_approved_rights_invoice()', 'EXECUTE') as anon_can_execute_guard,
  has_function_privilege('authenticated', 'public.guard_creator_work_archive_approved_rights_invoice()', 'EXECUTE') as authenticated_can_execute_guard,
  has_function_privilege('service_role', 'public.guard_creator_work_archive_approved_rights_invoice()', 'EXECUTE') as service_role_can_execute_guard,
  (select count(*)::bigint
   from public.creator_rights_purchases rp
   where rp.source_kind = 'native' and rp.status = 'approved') as approved_native_rights_purchases,
  (select count(*)::bigint
   from public.creator_rights_purchases rp
   where rp.source_kind = 'native'
     and rp.status = 'approved'
     and not exists (
       select 1 from public.creator_rights_purchase_invoice_files f
       where f.rights_purchase_id = rp.id and f.deleted_at is null
     )) as approved_native_purchases_missing_invoice;

-- 10. Migrations 035-038 normalized Approach draft/submit routines, stage guards and permissions.
-- This checks stored function definitions only; it does not run the business transaction.
select p.proname as function_name,
       (select max(version::text) from supabase_migrations.schema_migrations
        where name = case p.proname
          when 'save_creator_work_approach_draft_normalized' then 'creator_approach_negotiation_guard'
          when 'submit_creator_work_approach_normalized' then 'creator_approach_negotiation_guard'
        end) as migration_version,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute,
       (pg_get_functiondef(p.oid) ilike '%influencers%') as references_legacy_influencers,
       (pg_get_functiondef(p.oid) ilike '%work_status not in (''not_started'', ''approach_complete'')%') as has_approach_stage_gate,
       (pg_get_functiondef(p.oid) ilike '%negotiation_started%') as checks_negotiation_started,
       (pg_get_functiondef(p.oid) ilike '%accepted_offer_id%') as checks_accepted_offer,
       case when p.proname = 'submit_creator_work_approach_normalized'
            then pg_get_functiondef(p.oid) ilike '%set_config(''app.creator_actor_id''%'
            else null
       end as sets_work_event_actor,
       case when p.proname = 'submit_creator_work_approach_normalized'
            then pg_get_functiondef(p.oid) ilike '%work_status = case when work_status = ''not_started'' then ''approach_complete'' else work_status end%'
            else null
       end as monotonic_submit_status
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('save_creator_work_approach_draft_normalized', 'submit_creator_work_approach_normalized')
order by function_name;

-- 11. Legacy-linked Approach source-to-normalized parity.
-- This is a read-only reconciliation; it does not run a draft or submission transaction.
select count(*) as linked_work_rows,
       count(distinct w.legacy_influencer_id) as distinct_legacy_ids,
       count(distinct w.id) as distinct_work_ids,
       count(*) filter (where i.id is null) as missing_source_rows,
       count(*) filter (where a.creator_work_id is null) as missing_approach_rows,
       count(*) filter (where i.id is not null and a.creator_work_id is not null
         and i.approach_completed is distinct from (a.status = 'submitted')) as completion_mismatches,
       count(*) filter (where i.id is not null and a.creator_work_id is not null
         and coalesce(i.video_total, 0) is distinct from a.creator_quote_content_amount) as content_total_mismatches,
       count(*) filter (where i.id is not null and a.creator_work_id is not null
         and coalesce(i.ad_rights_total, 0) is distinct from a.creator_quote_ad_rights_amount) as rights_total_mismatches,
       count(*) filter (where i.id is not null and a.creator_work_id is not null
         and coalesce(i.first_quote, '{}'::jsonb) is distinct from a.approach_payload->'quote') as quote_payload_mismatches,
       count(*) filter (where i.id is not null and a.creator_work_id is not null and (
         i.approach_concept_idea is distinct from a.approach_payload->>'concept_idea'
         or i.approach_concept_link is distinct from a.approach_payload->>'concept_link'
         or i.approach_script_link is distinct from a.approach_payload->>'script_link'
         or i.approach_remarks is distinct from a.approach_payload->>'remarks'
         or i.approach_date is distinct from nullif(a.approach_payload->>'approach_date', '')::date
         or to_jsonb(coalesce(i.approach_channels,
              case when i.approached_via is null then '{}'::text[] else array[i.approached_via] end))
              is distinct from a.approach_payload->'approached_via'
         or coalesce(i.approach_communication_files, '[]'::jsonb) is distinct from a.communication_files
       )) as approach_detail_mismatches
from public.creator_works w
left join public.influencers i on i.id = w.legacy_influencer_id
left join public.creator_work_approaches a on a.creator_work_id = w.id
where w.legacy_influencer_id is not null;

-- 18. Founder legacy-price decision bridge, actor attribution, optional rejection note and D6 payment/work status semantics.
-- This inspects installed definitions and data preconditions; it does not decide an approval.
select p.proname as function_name,
       pg_get_userbyid(p.proowner) as owner_name,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute,
       (select max(version::text) from supabase_migrations.schema_migrations where name = 'creator_legacy_price_decision_sync') as decision_migration_version,
       (select max(version::text) from supabase_migrations.schema_migrations where name = 'creator_legacy_work_status_sync') as status_migration_version,
       (select max(version::text) from supabase_migrations.schema_migrations where name = 'creator_rejection_reason_sync') as rejection_reason_migration_version,
       case when p.proname = 'decide_creator_approval_request'
         then position('decide_creator_approval_request_legacy(' in pg_get_functiondef(p.oid)) > 0 else null end as delegates_to_legacy_helper,
       case when p.proname = 'decide_creator_approval_request_legacy'
         then position('founder_offer_price = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0)' in pg_get_functiondef(p.oid)) > 0 else null end as stores_combined_counter_total,
       case when p.proname = 'decide_creator_approval_request_legacy'
         then position('negotiated_rate = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0)' in pg_get_functiondef(p.oid)) > 0 else null end as stores_combined_legacy_rate,
       case when p.proname = 'decide_creator_approval_request_legacy'
         then position('offer_mode := case when p_counter_ad_rights_amount is null' in pg_get_functiondef(p.oid)) > 0
          and position('ITEMIZED' in pg_get_functiondef(p.oid)) > 0 else null end as derives_counter_pricing_mode,
       case when p.proname = 'sync_creator_work_from_legacy_influencer'
         then position('new.payment_done_at is not null then' in pg_get_functiondef(p.oid)) > 0 else null end as paid_date_closes_work,
       case when p.proname = 'sync_creator_work_from_legacy_influencer'
         then position('payment_invoice_path' in pg_get_functiondef(p.oid)) > 0
          and position('payment_pending' in pg_get_functiondef(p.oid)) > 0 else null end as invoice_alone_stays_pending,
       case when p.proname = 'sync_creator_work_from_legacy_influencer'
         then pg_get_functiondef(p.oid) ilike '%team_response_status = case when new.quotation_status = ''declined'' then null%' else null end as rejection_clears_response
       ,case when p.proname = 'sync_creator_work_from_legacy_influencer'
         then pg_get_functiondef(p.oid) ilike '%founder_rejection_reason = case when new.quotation_status = ''declined'' then nullif(btrim(new.rejection_reason), '''') else w.founder_rejection_reason end%' else null end as optional_rejection_reason_clears_stale_note
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('decide_creator_approval_request','decide_creator_approval_request_legacy','sync_creator_work_from_legacy_influencer')
order by function_name;

-- 19. D6 linked work status projection after invoice/completion semantics are installed.
select count(*) as linked_legacy_works,
       count(*) filter (where w.work_status is distinct from case
         when i.quotation_status = 'declined' then 'rejected'
         when i.payment_done_at is not null then 'payment_complete'
         when coalesce(i.payment_invoice_path, '') <> '' then 'payment_pending'
         when i.execution_saved_at is not null then 'execution_complete'
         when coalesce(i.negotiation_completed, false) then 'negotiation_complete'
         when coalesce(i.approach_completed, false) then 'approach_complete'
         else 'not_started' end) as status_mismatches,
       count(*) filter (where i.payment_done_at is null and coalesce(i.payment_invoice_path, '') <> '' and w.work_status = 'payment_complete') as invoice_only_complete_mismatches
from public.creator_works w
join public.influencers i on i.id = w.legacy_influencer_id;

-- 20. Assigned-handler hold authorization and audit setup; no hold transition is executed.
select (select max(version::text) from supabase_migrations.schema_migrations
        where name = 'creator_assigned_handler_hold') as migration_version,
       (select count(*) = 5 from information_schema.columns
        where table_schema = 'public' and table_name = 'creator_works'
          and column_name in ('is_on_hold','hold_set_at','hold_set_by','hold_released_at','hold_released_by')) as has_hold_columns,
       exists (select 1 from pg_constraint
        where conrelid = 'public.creator_works'::regclass and conname = 'creator_works_hold_state_check') as has_hold_state_constraint,
       p.prosecdef as security_definer,
       coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=""%' as empty_search_path,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute,
       pg_get_functiondef(p.oid) ilike '%work_row.assigned_team_member_id is distinct from p_actor_id%' as enforces_current_handler,
       exists (select 1 from pg_trigger t
        where t.tgrelid = 'public.creator_works'::regclass and not t.tgisinternal
          and t.tgname = 'creator_works_record_change') as work_change_audit_trigger,
       (select count(*)::bigint from public.creator_works where is_on_hold) as active_hold_count
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'transition_creator_work_hold';

-- 21. Handle ownership after profile archive/merge; historical rows are retained.
select (select max(version::text) from supabase_migrations.schema_migrations
        where name = 'creator_handle_reuse_after_archive_merge') as migration_version,
       (select indexdef ilike '%where ((archived_at is null) and (merged_into_creator_profile_id is null))%'
        from pg_indexes where schemaname = 'public'
          and indexname = 'creator_profiles_active_canonical_username_uidx') as active_profile_unique_index,
       (select indexdef ilike '%where (released_at is null)%'
        from pg_indexes where schemaname = 'public'
          and indexname = 'creator_accounts_current_normalized_handle_uidx') as active_account_unique_index,
       (select pg_get_functiondef(p.oid) ilike '%new.archived_at is not null or new.merged_into_creator_profile_id is not null%'
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'sync_creator_primary_account') as sync_skips_inactive_profiles,
       exists (select 1 from pg_trigger t
        where t.tgrelid = 'public.creator_profiles'::regclass and not t.tgisinternal
          and t.tgname = 'creator_profiles_release_account_handles') as release_trigger_installed,
       (select count(*)::bigint from public.creator_accounts where released_at is not null) as released_account_rows,
       (select count(*)::bigint from (select lower(btrim(instagram_username)) h
        from public.creator_profiles where archived_at is null and merged_into_creator_profile_id is null
        group by 1 having count(*) > 1) duplicates) as active_profile_handle_duplicates,
       (select count(*)::bigint from (select lower(btrim(instagram_username)) h
        from public.creator_accounts where released_at is null
        group by 1 having count(*) > 1) duplicates) as active_account_handle_duplicates;

-- 22. The three D15 requests remain pending; this read does not exercise a decision.
select count(*)::bigint as matched_requests,
       count(*) filter (where status = 'pending' and revision = 1 and decided_at is null)::bigint as unchanged_pending_requests
from public.creator_approval_requests
where (request_kind = 'PRICE' and creator_work_id in (
         'c04aea50-8204-43bb-866e-d55ff3b2998e'::uuid,
         'e249c297-b89f-4ad1-b516-c178d67d1d3b'::uuid))
   or (request_kind = 'AD_RIGHTS'
       and source_record_id = '3b2fea96-0910-475c-b153-6cb46aa7f088:b8dbfbd4-da77-4371-b76a-57d921746af0');

-- 23. Explicit retirement verdict. This is a conservative gate, not permission
-- to drop tables: workflow acceptance, restorable recovery, deployment and the
-- observation window require separate evidence outside SQL. Incomplete accepted
-- deals intentionally marked historical-only are not a blocker when every
-- source-backed value is present in the normalized history row. This check is
-- transfer parity only; it does not reconcile, update, or make any deal payable.
with source_parity as (
  select coalesce(sum(snapshot_mismatches + unresolved_source_rows + missing_work_targets
    + source_rows_without_mapped_target), 0)::bigint as source_issues
  from public.creator_legacy_migration_reconciliation
), accepted_deal_history as (
  select
    count(*)::bigint as source_rows,
    count(*) filter (where s.source_id is null or d.id is null
      or d.creator_work_id is distinct from r.creator_work_id
      or d.source_record_id is distinct from
        'legacy-accepted-deal:' || r.source_influencer_id::text || ':' || r.source_version::text
      or d.source_hash is distinct from r.source_hash
      or d.transfer_reconciliation_status is distinct from r.reconciliation_status
      or d.is_current is distinct from true
      or d.accepted_total is distinct from r.accepted_price
      or d.amount_status is distinct from case when r.accepted_price is null then 'unknown' else 'known' end
      or d.source_snapshot is distinct from jsonb_strip_nulls(jsonb_build_object(
        'accepted_quotation_price', s.source_row->>'accepted_quotation_price',
        'accepted_quotation_number', s.source_row->>'accepted_quotation_number',
        'quotation_status', s.source_row->>'quotation_status',
        'negotiation_decision', s.source_row->>'negotiation_decision',
        'negotiation_completed', s.source_row->>'negotiation_completed',
        'founder_confirmed_at', s.source_row->>'founder_confirmed_at',
        'video_total', s.source_row->>'video_total',
        'ad_rights_total', s.source_row->>'ad_rights_total',
        'negotiated_rate', s.source_row->>'negotiated_rate',
        'quotation', s.source_row->>'quotation'
      ))
      or d.historical_only is distinct from
        (d.transfer_reconciliation_status not in ('linked', 'native_accepted'))
    )::bigint as transfer_issues,
    count(*) filter (where d.historical_only)::bigint as history_only_rows,
    count(*) filter (where not d.historical_only)::bigint as eligible_rows
  from public.creator_legacy_acceptance_reconciliation r
  left join public.creator_legacy_latest_source_snapshot s
    on s.source_table = 'influencers'
   and s.source_id = r.source_influencer_id
   and s.source_version = r.source_version
   and s.source_hash = r.source_hash
  left join public.creator_accepted_deals d
    on d.source_kind = 'legacy_import'
   and d.source_influencer_id = r.source_influencer_id
   and d.source_version = r.source_version
), doc_issues as (
  select count(*)::bigint as unverified_copies
  from public.creator_legacy_document_copies
  where verified_at is null or content_sha256 is null
), typed_parity as (
  select count(*) filter (where history_required and (
           not target_history_exists or not current_payment_payload_matches_target
           or not lineage_points_to_latest_history))::bigint as issue_count
  from public.creator_legacy_payment_reconciliation
  union all
  select count(*) filter (where rights_purchase_id is null or approval_request_id is null
           or rights_payload_matches is distinct from true
           or approval_payload_matches is distinct from true)::bigint
  from public.creator_legacy_rights_reconciliation
  union all
  select count(*) filter (where not source_row_exists or resolution_status is distinct from 'mapped'
           or not target_history_exists or not current_payload_matches_target)::bigint
  from public.creator_legacy_followup_reconciliation
  union all
  select count(*) filter (where i.id is null or a.creator_work_id is null
           or i.approach_completed is distinct from (a.status = 'submitted')
           or coalesce(i.video_total, 0) is distinct from a.creator_quote_content_amount
           or coalesce(i.ad_rights_total, 0) is distinct from a.creator_quote_ad_rights_amount
           or coalesce(i.first_quote, '{}'::jsonb) is distinct from a.approach_payload->'quote')::bigint
  from public.creator_works w
  left join public.influencers i on i.id = w.legacy_influencer_id
  left join public.creator_work_approaches a on a.creator_work_id = w.id
  where w.legacy_influencer_id is not null
), typed_parity_total as (
  select coalesce(sum(issue_count),0)::bigint as typed_data_issues from typed_parity
), legacy_dependencies as (
  select
    (select count(*) from pg_constraint c
      join pg_class r on r.oid = c.confrelid
      join pg_namespace n on n.oid = r.relnamespace
      where c.contype = 'f' and n.nspname = 'public' and r.relname in ('influencers','influencer_followups'))
    + (select count(*) from pg_trigger t
      join pg_class r on r.oid = t.tgrelid
      join pg_namespace n on n.oid = r.relnamespace
      where not t.tgisinternal and n.nspname = 'public' and r.relname in ('influencers','influencer_followups'))
    + (select count(*) from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind in ('f','p')
        and (pg_get_functiondef(p.oid) ilike '%influencers%'
          or pg_get_functiondef(p.oid) ilike '%influencer_followups%'))
    + (select count(*) from pg_views v where v.schemaname = 'public'
      and (v.definition ilike '%influencers%' or v.definition ilike '%influencer_followups%'))
    + (select count(*) from pg_matviews v where v.schemaname = 'public'
      and (v.definition ilike '%influencers%' or v.definition ilike '%influencer_followups%'))
      as dependency_count
)
select case when source_parity.source_issues = 0
       and typed_parity_total.typed_data_issues = 0
       and accepted_deal_history.transfer_issues = 0
       and doc_issues.unverified_copies = 0
       and legacy_dependencies.dependency_count = 0
     then 'DATA_CATALOG_COUNTS_CLEAR_EXTERNAL_DOCUMENT_AND_OTHER_GATES_REQUIRED'
     else 'RETIREMENT_BLOCKED'
       end as retirement_gate,
       source_parity.source_issues,
       typed_parity_total.typed_data_issues,
       accepted_deal_history.source_rows as accepted_source_rows,
       accepted_deal_history.transfer_issues as accepted_deal_transfer_issues,
       accepted_deal_history.history_only_rows as accepted_history_only_rows,
       accepted_deal_history.eligible_rows as accepted_eligible_rows,
       doc_issues.unverified_copies,
       'RUN verify-creator-document-copies.js; ledger counts alone do not prove current reference coverage'::text as document_reference_gate,
       legacy_dependencies.dependency_count
from source_parity cross join typed_parity_total cross join accepted_deal_history cross join doc_issues cross join legacy_dependencies;

-- 24. D8 payable invoice sets are mutable only while draft and freeze on submission.
-- This checks installed definitions and grants; it does not attempt a file mutation.
select (select version::text from supabase_migrations.schema_migrations
        where name = 'creator_payable_invoice_freeze_at_submission') as migration_version,
       (select count(*)::bigint from pg_trigger t
        join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname = 'creator_payable_invoice_files'
          and t.tgname = 'creator_payable_invoice_files_guard' and not t.tgisinternal) as guard_trigger_count,
       (pg_get_functiondef('public.guard_creator_payable_invoice_files()'::regprocedure)
          like '%payable_status <> ''draft''%') as only_allows_draft_mutation,
       (pg_get_functiondef('public.guard_creator_payable_invoice_files()'::regprocedure)
          like '%frozen once the payment request is submitted%') as submission_freeze_error_present,
       has_function_privilege('anon', 'public.guard_creator_payable_invoice_files()', 'EXECUTE') as anon_can_call_guard,
       has_function_privilege('authenticated', 'public.guard_creator_payable_invoice_files()', 'EXECUTE') as authenticated_can_call_guard,
       has_function_privilege('service_role', 'public.guard_creator_payable_invoice_files()', 'EXECUTE') as service_role_can_call_guard;
