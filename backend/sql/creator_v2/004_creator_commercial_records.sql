-- Independent immutable commercial records and approval requests for Creator work.
-- Applied to GLASAFE as migration 20261217085220 (creator_commercial_records).
-- Depends on creator_v2/001, 002, 003 plus creator work assignment/number migrations.
begin;

create table if not exists public.creator_offers (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  round_number integer not null check (round_number > 0),
  offer_party text not null check (offer_party in ('CREATOR', 'TEAM', 'FOUNDER', 'UNKNOWN')),
  created_by uuid references public.employee_users(id) on delete set null,
  content_amount numeric(12,2) check (content_amount is null or content_amount >= 0),
  ad_rights_amount numeric(12,2) check (ad_rights_amount is null or ad_rights_amount >= 0),
  total_amount numeric(12,2) generated always as (
    case when content_amount is null then null else content_amount + coalesce(ad_rights_amount, 0) end
  ) stored,
  legacy_reported_total numeric(12,2) check (legacy_reported_total is null or legacy_reported_total >= 0),
  pricing_mode text not null check (pricing_mode in ('ITEMIZED', 'PACKAGE', 'UNKNOWN')),
  terms_snapshot jsonb not null default '{}'::jsonb,
  note text,
  supersedes_offer_id uuid references public.creator_offers(id) on delete restrict,
  source_kind text not null default 'native' check (source_kind in ('native', 'legacy_import', 'legacy_bridge')),
  source_record_id text,
  created_at timestamptz not null default now(),
  unique (creator_work_id, round_number)
);

create index if not exists creator_offers_work_timeline_idx
  on public.creator_offers (creator_work_id, round_number, created_at, id);
create unique index if not exists creator_offers_legacy_source_uidx
  on public.creator_offers (source_record_id) where source_kind = 'legacy_import';

-- Preserve legacy opening quotations and numbered rounds without inventing a
-- content/rights split or party attribution where the source did not record it.
insert into public.creator_offers (
  creator_work_id, round_number, offer_party, created_by, content_amount,
  ad_rights_amount, legacy_reported_total, pricing_mode, terms_snapshot,
  source_kind, source_record_id, created_at
)
select w.id, 1, 'CREATOR', null,
       i.video_total, i.ad_rights_total, i.quotation, 'UNKNOWN',
       jsonb_build_object(
         'legacy_quotation', i.quotation,
         'legacy_video_total', i.video_total,
         'legacy_ad_rights_total', i.ad_rights_total,
         'legacy_first_quote', i.first_quote,
         'legacy_allocation_classified', false
       ),
       'legacy_import', 'legacy-quotation:' || i.id::text, coalesce(i.created_at, now())
from public.influencers i join public.creator_works w on w.legacy_influencer_id = i.id
where i.quotation is not null or i.video_total is not null or i.ad_rights_total is not null
on conflict do nothing;

insert into public.creator_offers (
  creator_work_id, round_number, offer_party, created_by, legacy_reported_total,
  pricing_mode, terms_snapshot, source_kind, source_record_id, created_at
)
select distinct on (h.creator_work_id, h.quotation_number)
       h.creator_work_id, h.quotation_number, 'UNKNOWN', h.actor_id, h.price,
       'UNKNOWN', jsonb_build_object(
         'legacy_status', h.status, 'legacy_event_type', h.event_type,
         'legacy_decision', h.decision, 'legacy_decision_note', h.decision_note,
         'legacy_offer_by', h.offer_by, 'legacy_offer_party_classified', false
       ), 'legacy_import', 'legacy-history:' || h.id::text, h.recorded_at
from public.creator_negotiation_round_history h
where h.quotation_number > 0 and h.price is not null
  and not exists (select 1 from public.creator_offers existing
    where existing.creator_work_id = h.creator_work_id and existing.round_number = h.quotation_number)
order by h.creator_work_id, h.quotation_number, h.recorded_at, h.id
on conflict do nothing;

alter table public.creator_works
  add column if not exists negotiation_started boolean not null default false,
  add column if not exists accepted_offer_id uuid references public.creator_offers(id) on delete restrict;

update public.creator_works w
set negotiation_started = true
from public.influencers i
where w.legacy_influencer_id = i.id
  and not w.negotiation_started
  and (
    coalesce(i.negotiation_completed, false)
    or i.negotiation_decision in ('awaiting_founder_confirmation', 'above_closing_rate', 'founder_confirmed', 'team_accepted')
    or (select count(distinct h.quotation_number) from public.creator_negotiation_round_history h
      where h.creator_work_id = w.id and h.quotation_number is not null) > 1
  );

create table if not exists public.creator_rights_purchases (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  purchase_kind text not null check (purchase_kind in ('ORIGINAL', 'ADDITIONAL')),
  monthly_rate numeric(12,2) not null check (monthly_rate > 0),
  whole_months integer not null check (whole_months > 0),
  total_amount numeric(12,2) generated always as (monthly_rate * whole_months) stored,
  execution_link text,
  source_kind text not null default 'native' check (source_kind in ('native', 'legacy_import', 'legacy_bridge')),
  source_record_id text,
  source_snapshot jsonb not null default '{}'::jsonb,
  report_included boolean not null default false check (report_included = false),
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'rejected')),
  created_by uuid references public.employee_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists creator_rights_purchases_work_idx
  on public.creator_rights_purchases (creator_work_id, created_at, id);
create unique index if not exists creator_rights_purchases_legacy_source_uidx
  on public.creator_rights_purchases (source_kind, source_record_id)
  where source_kind in ('legacy_import', 'legacy_bridge');

create table if not exists public.creator_rights_purchase_invoice_files (
  id uuid primary key default gen_random_uuid(),
  rights_purchase_id uuid not null references public.creator_rights_purchases(id) on delete restrict,
  storage_bucket text not null,
  storage_path text not null,
  file_name text not null,
  content_type text not null,
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  uploaded_by uuid not null references public.employee_users(id) on delete restrict,
  uploaded_at timestamptz not null default now(),
  deleted_by uuid references public.employee_users(id) on delete restrict,
  deleted_at timestamptz,
  delete_reason text,
  unique (storage_bucket, storage_path),
  check ((deleted_at is null and deleted_by is null) or (deleted_at is not null and deleted_by is not null))
);

create index if not exists creator_rights_purchase_invoice_files_idx
  on public.creator_rights_purchase_invoice_files (rights_purchase_id, uploaded_at, id)
  where deleted_at is null;

create table if not exists public.creator_approval_requests (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  request_kind text not null check (request_kind in ('PRICE', 'AD_RIGHTS', 'PAYMENT')),
  target_kind text not null check (target_kind in ('OFFER', 'RIGHTS_PURCHASE', 'PAYABLE', 'LEGACY_WORK', 'LEGACY_RIGHTS_ENTRY')),
  target_id uuid,
  source_kind text not null default 'native' check (source_kind in ('native', 'legacy_import', 'legacy_bridge')),
  source_record_id text,
  supersedes_request_id uuid references public.creator_approval_requests(id) on delete restrict,
  requested_by uuid references public.employee_users(id) on delete set null,
  requested_at timestamptz not null default now(),
  terms_snapshot jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'countered', 'withdrawn', 'superseded')),
  decided_by uuid references public.employee_users(id) on delete set null,
  decided_at timestamptz,
  decision_reason text,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_kind <> 'native' or requested_by is not null),
  check ((status = 'pending' and decided_at is null and decided_by is null)
      or (status <> 'pending' and decided_at is not null and decided_by is not null)
      or (status = 'superseded' and decided_at is not null and decided_by is null))
);

create unique index if not exists creator_approval_requests_legacy_uidx
  on public.creator_approval_requests (source_kind, source_record_id)
  where source_kind in ('legacy_import', 'legacy_bridge');
create unique index if not exists creator_approval_requests_one_pending_target_uidx
  on public.creator_approval_requests (creator_work_id, request_kind, target_kind, coalesce(target_id::text, source_record_id, ''))
  where status = 'pending';
create index if not exists creator_approval_requests_queue_idx
  on public.creator_approval_requests (requested_at, id)
  where status = 'pending';
create index if not exists creator_approval_requests_work_idx
  on public.creator_approval_requests (creator_work_id, requested_at, id);

create table if not exists public.creator_approval_decisions (
  id uuid primary key default gen_random_uuid(),
  creator_approval_request_id uuid not null references public.creator_approval_requests(id) on delete restrict,
  action text not null check (action in ('approved', 'rejected', 'countered', 'withdrawn', 'superseded')),
  actor_id uuid references public.employee_users(id) on delete set null,
  reason text,
  counter_content_amount numeric(12,2) check (counter_content_amount is null or counter_content_amount >= 0),
  counter_ad_rights_amount numeric(12,2) check (counter_ad_rights_amount is null or counter_ad_rights_amount >= 0),
  terms_snapshot jsonb not null default '{}'::jsonb,
  recorded_at timestamptz not null default now()
);

create index if not exists creator_approval_decisions_request_idx
  on public.creator_approval_decisions (creator_approval_request_id, recorded_at, id);

create or replace function public.guard_creator_rights_purchase_invoice_files()
returns trigger language plpgsql security definer set search_path = '' as $$
declare purchase_status text; actor_row public.employee_users%rowtype;
begin
  if tg_op = 'INSERT' then
    select status into purchase_status from public.creator_rights_purchases where id = new.rights_purchase_id for update;
    if not found or purchase_status not in ('draft', 'pending') then
      raise exception using errcode = '23514', message = 'Rights invoices can be added only before Founder approval';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.id, new.rights_purchase_id, new.storage_bucket, new.storage_path, new.file_name, new.content_type,
        new.file_size_bytes, new.uploaded_by, new.uploaded_at)
       is distinct from
       (old.id, old.rights_purchase_id, old.storage_bucket, old.storage_path, old.file_name, old.content_type,
        old.file_size_bytes, old.uploaded_by, old.uploaded_at)
       or old.deleted_at is not null or new.deleted_at is null or new.deleted_by is null then
      raise exception using errcode = '23514', message = 'Rights invoice metadata is immutable; only a pre-approval Founder deletion is allowed';
    end if;
    select status into purchase_status from public.creator_rights_purchases where id = old.rights_purchase_id for update;
    if not found or purchase_status = 'approved' then
      raise exception using errcode = '23514', message = 'Approved rights invoice sets cannot be changed';
    end if;
    select * into actor_row from public.employee_users
      where id = new.deleted_by and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
    if not found then raise exception using errcode = '42501', message = 'Only the Founder may delete a pre-approval rights invoice'; end if;
    return new;
  end if;
  raise exception using errcode = '23514', message = 'Rights invoice files cannot be deleted';
end;
$$;

drop trigger if exists creator_rights_purchase_invoice_files_guard on public.creator_rights_purchase_invoice_files;
create trigger creator_rights_purchase_invoice_files_guard
before insert or update or delete on public.creator_rights_purchase_invoice_files
for each row execute function public.guard_creator_rights_purchase_invoice_files();

create or replace function public.create_creator_rights_purchase(
  p_creator_work_id uuid, p_monthly_rate numeric, p_whole_months integer,
  p_execution_link text, p_actor_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved public.creator_rights_purchases%rowtype; work_row public.creator_works%rowtype; actor_row public.employee_users%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  if p_monthly_rate is null or p_monthly_rate <= 0 or p_whole_months is null or p_whole_months < 1 then
    raise exception using errcode = '22023', message = 'Enter a positive monthly rate and whole-month duration';
  end if;
  if p_execution_link is null or p_execution_link !~* '^https?://' then
    raise exception using errcode = '22023', message = 'Execution link is required for an additional AD Rights purchase';
  end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.accepted_offer_id is null then raise exception using errcode = '23514', message = 'A Founder-approved work is required before adding AD Rights'; end if;
  insert into public.creator_rights_purchases (
    creator_work_id, purchase_kind, monthly_rate, whole_months, execution_link, created_by, status
  ) values (work_row.id, 'ADDITIONAL', p_monthly_rate, p_whole_months, btrim(p_execution_link), p_actor_id, 'draft')
  returning * into saved;
  return to_jsonb(saved);
end;
$$;

create or replace function public.submit_creator_rights_purchase(p_rights_purchase_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare purchase_row public.creator_rights_purchases%rowtype; actor_row public.employee_users%rowtype; request_id uuid; recorded_at timestamptz := now();
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into purchase_row from public.creator_rights_purchases where id = p_rights_purchase_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Rights purchase not found'; end if;
  if purchase_row.status <> 'draft' or purchase_row.created_by <> p_actor_id then
    raise exception using errcode = '23514', message = 'Only the handler may submit an unsubmitted rights purchase';
  end if;
  if not exists (select 1 from public.creator_rights_purchase_invoice_files
    where rights_purchase_id = purchase_row.id and deleted_at is null) then
    raise exception using errcode = '23514', message = 'Attach a rights invoice before requesting Founder approval';
  end if;
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind, requested_by, requested_at, terms_snapshot
  ) values (
    purchase_row.creator_work_id, 'AD_RIGHTS', 'RIGHTS_PURCHASE', purchase_row.id, 'native', p_actor_id, recorded_at,
    jsonb_build_object('purchase_kind', purchase_row.purchase_kind, 'monthly_rate', purchase_row.monthly_rate,
      'whole_months', purchase_row.whole_months, 'total_amount', purchase_row.total_amount,
      'execution_link', purchase_row.execution_link, 'report_included', false)
  ) returning id into request_id;
  update public.creator_rights_purchases set status = 'pending' where id = purchase_row.id;
  return jsonb_build_object('rights_purchase_id', purchase_row.id, 'approval_request_id', request_id,
    'status', 'pending', 'requested_at', recorded_at, 'report_included', false);
end;
$$;

create or replace function public.decide_creator_approval_request(
  p_request_id uuid,
  p_action text,
  p_actor_id uuid,
  p_reason text default null,
  p_counter_content_amount numeric default null,
  p_counter_ad_rights_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.creator_approval_requests%rowtype;
  actor_row public.employee_users%rowtype;
  work_row public.creator_works%rowtype;
  creator_row public.influencers%rowtype;
  offer_row public.creator_offers%rowtype;
  rights_purchase_row public.creator_rights_purchases%rowtype;
  new_offer_id uuid;
  next_round integer;
  superseded_offer_id uuid;
  decided_price numeric(12,2);
  rights_entry_id text;
  rights_rows_updated integer;
  offer_content numeric(12,2);
  offer_rights numeric(12,2);
  offer_mode text;
  recorded_at timestamptz := now();
begin
  if p_action is null or p_action not in ('approved', 'rejected', 'countered') then
    raise exception using errcode = '22023', message = 'Choose approve, reject, or counter';
  end if;
  if p_request_id is null or p_actor_id is null then
    raise exception using errcode = '22023', message = 'Request and Founder are required';
  end if;
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
  if not found then
    raise exception using errcode = '42501', message = 'Active Admin access is required to decide a request';
  end if;

  select * into request_row from public.creator_approval_requests
  where id = p_request_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Approval request not found'; end if;
  if request_row.status <> 'pending' then
    raise exception using errcode = '23514', message = 'Approval request has already been decided';
  end if;
  if request_row.request_kind = 'PAYMENT' then
    raise exception using errcode = '23514', message = 'Payment requests must use the payable approval flow';
  end if;
  if p_action = 'countered' and request_row.request_kind <> 'PRICE' then
    raise exception using errcode = '23514', message = 'Only price requests can receive a counter-offer';
  end if;
  if p_action = 'countered' and (p_counter_content_amount is null or p_counter_content_amount < 0
      or (p_counter_ad_rights_amount is not null and p_counter_ad_rights_amount < 0)) then
    raise exception using errcode = '23514', message = 'Enter a valid counter-offer amount';
  end if;

  update public.creator_approval_requests
  set status = p_action, decided_by = p_actor_id, decided_at = recorded_at,
      decision_reason = nullif(btrim(p_reason), ''), updated_at = recorded_at,
      revision = revision + 1
  where id = p_request_id and status = 'pending'
  returning * into request_row;
  if not found then raise exception using errcode = '40001', message = 'Approval request was handled concurrently'; end if;

  insert into public.creator_approval_decisions (
    creator_approval_request_id, action, actor_id, reason,
    counter_content_amount, counter_ad_rights_amount, terms_snapshot, recorded_at
  ) values (
    request_row.id, p_action, p_actor_id, nullif(btrim(p_reason), ''),
    p_counter_content_amount, p_counter_ad_rights_amount,
    case when p_action = 'countered' then jsonb_build_object(
      'content_amount', p_counter_content_amount,
      'ad_rights_amount', p_counter_ad_rights_amount,
      'total_amount', p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0)
    ) else '{}'::jsonb end,
    recorded_at
  );

  if p_action = 'countered' then
    select * into offer_row from public.creator_offers where id = request_row.target_id;
    if found then superseded_offer_id := offer_row.id; end if;
    select coalesce(max(round_number), 0) + 1 into next_round
    from public.creator_offers where creator_work_id = request_row.creator_work_id;
    offer_content := p_counter_content_amount;
    offer_rights := p_counter_ad_rights_amount;
    offer_mode := case when request_row.terms_snapshot->>'pricing_mode' = 'ITEMIZED' then 'ITEMIZED' else 'PACKAGE' end;
    insert into public.creator_offers (
      creator_work_id, round_number, offer_party, created_by, content_amount,
      ad_rights_amount, pricing_mode, terms_snapshot, note, supersedes_offer_id
    ) values (
      request_row.creator_work_id, next_round, 'FOUNDER', p_actor_id, offer_content,
      offer_rights, offer_mode, request_row.terms_snapshot, nullif(btrim(p_reason), ''),
      superseded_offer_id
    ) returning id into new_offer_id;
  end if;

  -- Keep the legacy work projection and legacy AD Rights row in the same
  -- transaction as the independent request decision during the cutover.
  if request_row.source_kind in ('legacy_import', 'legacy_bridge') and request_row.request_kind = 'PRICE' then
    select * into work_row from public.creator_works
    where id = request_row.creator_work_id for update;
    if not found or work_row.legacy_influencer_id is null then
      raise exception using errcode = '23514', message = 'Legacy price request has no linked work record';
    end if;
    select * into creator_row from public.influencers
    where id = work_row.legacy_influencer_id for update;
    if not found then raise exception using errcode = '23514', message = 'Legacy creator deal is missing'; end if;

    if p_action = 'approved' then
      decided_price := coalesce(
        nullif(request_row.terms_snapshot->>'team_counter_price', '')::numeric(12,2),
        nullif(request_row.terms_snapshot->>'our_quotation', '')::numeric(12,2),
        nullif(request_row.terms_snapshot->>'founder_offer_price', '')::numeric(12,2),
        nullif(request_row.terms_snapshot->>'creator_quotation', '')::numeric(12,2)
      );
      if decided_price is null then
        raise exception using errcode = '23514', message = 'Approval snapshot has no amount to approve';
      end if;
      if request_row.terms_snapshot->>'decision_type' = 'team_counter' then
        update public.creator_works set
          founder_decision = 'approved', founder_decision_by = p_actor_id,
          founder_decision_at = recorded_at, founder_offer_price = decided_price,
          founder_decision_note = nullif(btrim(p_reason), ''),
          team_response_status = 'accepted', team_response_note = null, team_response_at = recorded_at,
          updated_at = recorded_at
        where id = work_row.id;
        update public.influencers set
          quotation_status = 'accepted', quotation_status_updated_at = recorded_at,
          accepted_quotation_price = decided_price,
          accepted_quotation_number = coalesce(accepted_quotation_number, 1),
          negotiation_rounds = (
            select coalesce(jsonb_agg(case
              when round.value->>'quotation_number' = coalesce(creator_row.accepted_quotation_number, 1)::text
                and case when coalesce(round.value->>'price', '') ~ '^[0-9]+([.][0-9]+)?$'
                  then (round.value->>'price')::numeric = decided_price else false end
                then round.value || jsonb_build_object('status', 'accepted')
              else round.value end order by round.ordinality), '[]'::jsonb)
            from jsonb_array_elements(case
              when jsonb_typeof(creator_row.negotiation_rounds) = 'array' then creator_row.negotiation_rounds
              else '[]'::jsonb end) with ordinality as round(value, ordinality)
          ),
          negotiation_decision = 'founder_confirmed', negotiation_next_action = 'execution',
          negotiation_completed = true, negotiation_saved_at = recorded_at,
          founder_confirmed_at = recorded_at, founder_confirmed_by = p_actor_id,
          payment_available = false
        where id = creator_row.id;
      else
        update public.creator_works set
          founder_decision = 'approved', founder_decision_by = p_actor_id,
          founder_decision_at = recorded_at, founder_offer_price = decided_price,
          founder_decision_note = nullif(btrim(p_reason), ''),
          team_response_status = 'pending', updated_at = recorded_at
        where id = work_row.id;
        update public.influencers set
          quotation_status = 'negotiating', quotation_status_updated_at = recorded_at
        where id = creator_row.id;
      end if;
    elsif p_action = 'rejected' then
      update public.influencers set
        quotation_status = 'declined', quotation_status_updated_at = recorded_at,
        rejection_reason = nullif(btrim(p_reason), ''), rejected_at = recorded_at,
        rejected_by = p_actor_id, rejection_source = 'founder',
        negotiation_decision = 'rejected', negotiation_next_action = null,
        negotiation_completed = false, negotiation_saved_at = recorded_at,
        accepted_quotation_number = null, accepted_quotation_price = null,
        payment_available = false
      where id = creator_row.id;
    elsif p_action = 'countered' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = p_counter_content_amount,
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_counter_price = null,
        team_response_note = null, team_response_by = null, team_response_at = null,
        updated_at = recorded_at
      where id = work_row.id;
      update public.influencers set
        quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
        negotiated_rate = p_counter_content_amount,
        negotiation_decision = 'above_closing_rate',
        negotiation_next_action = 'renegotiate', negotiation_completed = false,
        negotiation_saved_at = recorded_at, accepted_quotation_number = null,
        accepted_quotation_price = null, founder_confirmed_at = null,
        founder_confirmed_by = null, payment_available = false
      where id = creator_row.id;
    end if;
  elsif request_row.source_kind in ('legacy_import', 'legacy_bridge') and request_row.request_kind = 'AD_RIGHTS' then
    rights_entry_id := substring(request_row.source_record_id from position(':' in request_row.source_record_id) + 1);
    select * into creator_row from public.influencers
    where id = split_part(request_row.source_record_id, ':', 1)::uuid for update;
    if not found then raise exception using errcode = '23514', message = 'Legacy AD Rights request owner is missing'; end if;
    if not exists (
      select 1 from jsonb_array_elements(case
        when jsonb_typeof(creator_row.payment_ad_rights_approval) = 'array' then creator_row.payment_ad_rights_approval
        else '[]'::jsonb end) with ordinality as entry(value, ordinality)
      where entry.value->>'entry_id' = rights_entry_id or entry.value->>'id' = rights_entry_id
         or (coalesce(entry.value->>'entry_id', entry.value->>'id') is null and entry.ordinality::text = rights_entry_id)
    ) then
      raise exception using errcode = '23514', message = 'Legacy AD Rights request entry is missing';
    end if;
    update public.influencers i set payment_ad_rights_approval = (
      select jsonb_agg(case
        when entry.value->>'entry_id' = rights_entry_id or entry.value->>'id' = rights_entry_id
          or (coalesce(entry.value->>'entry_id', entry.value->>'id') is null and entry.ordinality::text = rights_entry_id)
          then entry.value || jsonb_build_object(
            'status', p_action, 'decided_at', recorded_at, 'decided_by', p_actor_id,
            'decision_reason', nullif(btrim(p_reason), ''))
        else entry.value end order by entry.ordinality)
      from jsonb_array_elements(case
        when jsonb_typeof(i.payment_ad_rights_approval) = 'array' then i.payment_ad_rights_approval
        else '[]'::jsonb end) with ordinality as entry(value, ordinality)
    ) where i.id = creator_row.id;
    get diagnostics rights_rows_updated = row_count;
    if rights_rows_updated <> 1 then
      raise exception using errcode = '40001', message = 'Legacy AD Rights row changed concurrently';
    end if;
    update public.creator_rights_purchases
    set status = p_action
    where source_kind in ('legacy_import', 'legacy_bridge')
      and source_record_id = request_row.source_record_id;
  elsif request_row.source_kind = 'native' and request_row.request_kind = 'PRICE' then
    if request_row.target_kind <> 'OFFER' then
      raise exception using errcode = '23514', message = 'Native price request must target an offer';
    end if;
    select * into work_row from public.creator_works
    where id = request_row.creator_work_id for update;
    if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
    select * into offer_row from public.creator_offers
    where id = request_row.target_id and creator_work_id = work_row.id for update;
    if not found then raise exception using errcode = '23514', message = 'Approval offer is missing or belongs to another work'; end if;

    if p_action = 'approved' and offer_row.offer_party = 'CREATOR' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = offer_row.total_amount,
        founder_decision_note = nullif(btrim(p_reason), ''),
        accepted_offer_id = offer_row.id, team_response_status = 'accepted',
        team_response_by = p_actor_id, team_response_at = recorded_at,
        work_status = 'negotiation_complete', negotiation_started = true,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'approved' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = offer_row.total_amount,
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_response_by = null, team_response_at = null,
        accepted_offer_id = null, negotiation_started = work_row.negotiation_started,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'countered' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_type = 'founder_offer',
        founder_decision_by = p_actor_id, founder_decision_at = recorded_at,
        founder_offer_price = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_response_by = null, team_response_at = null,
        accepted_offer_id = null, negotiation_started = true,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'rejected' then
      update public.creator_works set
        founder_decision = 'rejected', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_rejection_reason = nullif(btrim(p_reason), ''),
        team_response_status = null, team_response_by = null, team_response_at = null,
        accepted_offer_id = null, work_status = 'rejected', negotiation_started = true,
        updated_at = recorded_at
      where id = work_row.id;
    end if;

    if work_row.legacy_influencer_id is not null then
      select * into creator_row from public.influencers
      where id = work_row.legacy_influencer_id for update;
      if not found then raise exception using errcode = '23514', message = 'Linked legacy creator deal is missing'; end if;
      if p_action = 'approved' and offer_row.offer_party = 'CREATOR' then
        update public.influencers set
          quotation_status = 'accepted', quotation_status_updated_at = recorded_at,
          negotiated_rate = offer_row.total_amount, accepted_quotation_price = offer_row.total_amount,
          accepted_quotation_number = offer_row.round_number,
          negotiation_decision = 'founder_confirmed', negotiation_next_action = 'execution',
          negotiation_completed = true, negotiation_saved_at = recorded_at,
          founder_confirmed_at = recorded_at, founder_confirmed_by = p_actor_id,
          payment_available = false
        where id = creator_row.id;
      elsif p_action = 'approved' then
        update public.influencers set
          quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
          negotiated_rate = offer_row.total_amount, negotiation_completed = false,
          payment_available = false
        where id = creator_row.id;
      elsif p_action = 'countered' then
        update public.influencers set
          quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
          negotiated_rate = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
          negotiation_decision = 'above_closing_rate', negotiation_next_action = 'renegotiate',
          negotiation_completed = false, negotiation_saved_at = recorded_at,
          accepted_quotation_number = null, accepted_quotation_price = null,
          founder_confirmed_at = null, founder_confirmed_by = null, payment_available = false
        where id = creator_row.id;
      elsif p_action = 'rejected' then
        update public.influencers set
          quotation_status = 'declined', quotation_status_updated_at = recorded_at,
          rejection_reason = nullif(btrim(p_reason), ''), rejected_at = recorded_at,
          rejected_by = p_actor_id, rejection_source = 'founder',
          negotiation_decision = 'rejected', negotiation_next_action = null,
          negotiation_completed = false, negotiation_saved_at = recorded_at,
          accepted_quotation_number = null, accepted_quotation_price = null, payment_available = false
        where id = creator_row.id;
      end if;
    end if;
  elsif request_row.source_kind = 'native' and request_row.request_kind = 'AD_RIGHTS' then
    if request_row.target_kind <> 'RIGHTS_PURCHASE' then
      raise exception using errcode = '23514', message = 'Native AD Rights request must target a rights purchase';
    end if;
    select * into rights_purchase_row from public.creator_rights_purchases
      where id = request_row.target_id and creator_work_id = request_row.creator_work_id for update;
    if not found or rights_purchase_row.status <> 'pending' then
      raise exception using errcode = '23514', message = 'AD Rights purchase is missing or no longer pending';
    end if;
    if p_action = 'approved' and not exists (
      select 1 from public.creator_rights_purchase_invoice_files
      where rights_purchase_id = rights_purchase_row.id and deleted_at is null
    ) then raise exception using errcode = '23514', message = 'The AD Rights invoice set is missing'; end if;
    update public.creator_rights_purchases set status = p_action where id = rights_purchase_row.id;
  end if;

  return jsonb_build_object(
    'request_id', request_row.id, 'status', request_row.status,
    'decided_by', p_actor_id, 'decided_at', recorded_at,
    'counter_offer_id', new_offer_id
  );
end;
$$;

create or replace function public.guard_creator_approval_request_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (new.id, new.creator_work_id, new.request_kind, new.target_kind, new.target_id,
      new.source_kind, new.source_record_id, new.supersedes_request_id, new.requested_by, new.requested_at,
      new.terms_snapshot, new.created_at)
     is distinct from
     (old.id, old.creator_work_id, old.request_kind, old.target_kind, old.target_id,
      old.source_kind, old.source_record_id, old.supersedes_request_id, old.requested_by, old.requested_at,
      old.terms_snapshot, old.created_at) then
    raise exception using errcode = '23514', message = 'Approval request terms and target are immutable';
  end if;
  if old.status <> 'pending' or new.status not in ('approved', 'rejected', 'countered', 'withdrawn', 'superseded')
     or new.decided_at is null or (new.decided_by is null and new.status <> 'superseded')
     or new.revision <> old.revision + 1 then
    raise exception using errcode = '23514', message = 'Approval request can be decided exactly once';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_approval_request_update_guard on public.creator_approval_requests;
create trigger creator_approval_request_update_guard
before update on public.creator_approval_requests
for each row execute function public.guard_creator_approval_request_update();
revoke all on function public.guard_creator_approval_request_update() from public, anon, authenticated;

revoke all on function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric) to service_role;
revoke all on function public.create_creator_rights_purchase(uuid, numeric, integer, text, uuid) from public, anon, authenticated;
revoke all on function public.submit_creator_rights_purchase(uuid, uuid) from public, anon, authenticated;
revoke all on function public.guard_creator_rights_purchase_invoice_files() from public, anon, authenticated;
grant execute on function public.create_creator_rights_purchase(uuid, numeric, integer, text, uuid) to service_role;
grant execute on function public.submit_creator_rights_purchase(uuid, uuid) to service_role;

-- Every status/terms decision has a separate immutable event. Queue state remains
-- on the request row so the read path is a simple pending-only indexed query.
alter table public.creator_offers enable row level security;
alter table public.creator_rights_purchases enable row level security;
alter table public.creator_rights_purchase_invoice_files enable row level security;
alter table public.creator_approval_requests enable row level security;
alter table public.creator_approval_decisions enable row level security;
revoke all on public.creator_offers, public.creator_rights_purchases,
  public.creator_approval_requests, public.creator_approval_decisions from service_role;
revoke all on public.creator_offers, public.creator_rights_purchases,
  public.creator_approval_requests, public.creator_approval_decisions from public, anon, authenticated;
revoke all on public.creator_rights_purchase_invoice_files from public, anon, authenticated, service_role;
grant select, insert, update on public.creator_rights_purchase_invoice_files to service_role;
grant select, insert on public.creator_offers, public.creator_rights_purchases,
  public.creator_approval_requests, public.creator_approval_decisions to service_role;
grant update on public.creator_approval_requests to service_role;

-- Bridge existing legacy write paths into the independent request queue during
-- the staged cutover. A changed pending quote supersedes its prior snapshot;
-- unchanged work saves do not create duplicate requests.
create or replace function public.enqueue_legacy_creator_price_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_request public.creator_approval_requests%rowtype;
  legacy_row public.influencers%rowtype;
  source_key text;
  snapshot jsonb;
  close_action text;
  close_actor uuid;
  close_reason text;
begin
  if new.founder_decision is distinct from 'pending' then
    if tg_op = 'UPDATE' and old.founder_decision = 'pending'
       and new.founder_decision in ('approved', 'rejected') then
      select * into previous_request from public.creator_approval_requests
      where creator_work_id = new.id and request_kind = 'PRICE' and status = 'pending'
      order by requested_at desc, id desc limit 1 for update;
      if found then
        close_actor := new.founder_decision_by;
        close_reason := nullif(btrim(new.founder_rejection_reason), '');
        if new.founder_decision = 'approved' then
          if close_actor is null or not exists (
            select 1 from public.employee_users where id = close_actor and is_active
              and upper(coalesce(user_role, '')) = 'ADMIN'
          ) then
            raise exception using errcode = '42501', message = 'Only the Founder may close a pending price request';
          end if;
          close_action := 'approved';
        elsif close_actor is not null and exists (
          select 1 from public.employee_users where id = close_actor and is_active
            and upper(coalesce(user_role, '')) = 'ADMIN'
        ) then
          close_action := 'rejected';
        else
          close_action := 'superseded';
          close_actor := null;
          close_reason := 'Work was rejected outside the Founder approval flow';
        end if;
        update public.creator_approval_requests set status = close_action,
          decided_by = close_actor, decided_at = coalesce(new.founder_decision_at, now()),
          decision_reason = close_reason, revision = revision + 1, updated_at = now()
        where id = previous_request.id;
        insert into public.creator_approval_decisions (
          creator_approval_request_id, action, actor_id, reason, terms_snapshot
        ) values (previous_request.id, close_action, close_actor, close_reason,
          jsonb_build_object('legacy_work_decision', new.founder_decision, 'work_id', new.id));
      end if;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE'
     and old.founder_decision = 'pending'
     and (old.founder_decision_type, old.founder_offer_price, old.team_counter_price,
          old.team_response_status, old.team_response_note, old.founder_decision_note)
       is not distinct from
       (new.founder_decision_type, new.founder_offer_price, new.team_counter_price,
        new.team_response_status, new.team_response_note, new.founder_decision_note) then
    return new;
  end if;

  select * into previous_request from public.creator_approval_requests
  where creator_work_id = new.id and request_kind = 'PRICE'
    and source_kind = 'native' and status = 'pending'
  order by requested_at desc, id desc limit 1;
  if found then return new; end if;

  select * into previous_request from public.creator_approval_requests
  where creator_work_id = new.id and request_kind = 'PRICE' and target_kind = 'LEGACY_WORK'
    and source_kind in ('legacy_import', 'legacy_bridge')
    and status = 'pending' order by requested_at desc, id desc limit 1 for update;
  if found then
    update public.creator_approval_requests set status = 'superseded',
      decided_at = now(), decision_reason = 'Superseded by a newer legacy quotation state',
      revision = revision + 1, updated_at = now()
    where id = previous_request.id;
    insert into public.creator_approval_decisions (
      creator_approval_request_id, action, actor_id, reason, terms_snapshot
    ) values (previous_request.id, 'superseded', null,
      'Superseded by a newer legacy quotation state', jsonb_build_object('superseded_by_work_update', new.updated_at));
  end if;

  if new.legacy_influencer_id is not null then
    select * into legacy_row from public.influencers where id = new.legacy_influencer_id;
  end if;
  source_key := 'legacy-work:' || new.id::text || ':' || gen_random_uuid()::text;
  snapshot := jsonb_build_object(
    'creator_name', legacy_row.name,
    'work_title', new.title,
    'decision_type', new.founder_decision_type,
    'creator_quotation', legacy_row.quotation,
    'our_quotation', legacy_row.negotiated_rate,
    'content_amount', legacy_row.video_total,
    'ad_rights_amount', legacy_row.ad_rights_total,
    'combined_amount', coalesce(legacy_row.video_total, 0) + coalesce(legacy_row.ad_rights_total, 0),
    'team_counter_price', new.team_counter_price,
    'founder_offer_price', new.founder_offer_price,
    'founder_decision', new.founder_decision,
    'team_response_status', new.team_response_status,
    'team_response_note', new.team_response_note,
    'founder_decision_note', new.founder_decision_note,
    'legacy_negotiation_decision', legacy_row.negotiation_decision,
    'legacy_negotiation_next_action', legacy_row.negotiation_next_action
  );
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind, source_record_id,
    supersedes_request_id, requested_by, requested_at, terms_snapshot
  ) values (
    new.id, 'PRICE', 'LEGACY_WORK', new.id, 'legacy_bridge', source_key,
    previous_request.id, coalesce(new.team_response_by, new.assigned_team_member_id), now(), snapshot
  );
  return new;
end;
$$;

drop trigger if exists creator_work_enqueue_pending_price_request on public.creator_works;
create trigger creator_work_enqueue_pending_price_request
after insert or update of founder_decision, founder_decision_type, founder_offer_price,
  team_response_status, team_counter_price on public.creator_works
for each row execute function public.enqueue_legacy_creator_price_request();
revoke all on function public.enqueue_legacy_creator_price_request() from public, anon, authenticated;

create or replace function public.enqueue_legacy_creator_rights_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_id uuid;
  item record;
  changed_item jsonb;
  source_key text;
  item_token text;
  invoice_snapshot jsonb;
  pending_request_id uuid;
  decision_actor uuid;
  decision_action text;
  decision_note text;
  entry_found boolean;
begin
  select id into work_id from public.creator_works where legacy_influencer_id = new.id;
  if work_id is null then return new; end if;

  if tg_op = 'UPDATE' then
    for item in
      select value, ordinality from jsonb_array_elements(case
        when jsonb_typeof(old.payment_ad_rights_approval) = 'array' then old.payment_ad_rights_approval
        else '[]'::jsonb end) with ordinality
    loop
      if coalesce(item.value->>'status', '') <> 'pending' then continue; end if;
      item_token := coalesce(item.value->>'entry_id', item.value->>'id', item.ordinality::text);
      source_key := old.id::text || ':' || item_token;
      select current_entry.value into changed_item from jsonb_array_elements(case
        when jsonb_typeof(new.payment_ad_rights_approval) = 'array' then new.payment_ad_rights_approval
        else '[]'::jsonb end) with ordinality as current_entry(value, ordinality)
      where current_entry.value->>'entry_id' = item.value->>'entry_id'
         or current_entry.value->>'id' = item.value->>'id'
         or (coalesce(item.value->>'entry_id', item.value->>'id') is null and current_entry.ordinality = item.ordinality)
      limit 1;
      entry_found := found;
      if entry_found and changed_item->>'status' = 'pending' then continue; end if;
      decision_actor := null;
      if entry_found and changed_item->>'decided_by' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        decision_actor := (changed_item->>'decided_by')::uuid;
      end if;
      decision_note := case when entry_found then nullif(btrim(changed_item->>'decision_reason'), '') else null end;
      if entry_found and changed_item->>'status' in ('approved', 'rejected') and decision_actor is not null and exists (
        select 1 from public.employee_users where id = decision_actor and is_active
          and upper(coalesce(user_role, '')) = 'ADMIN'
      ) then
        decision_action := changed_item->>'status';
      else
        decision_action := 'superseded';
        decision_actor := null;
        decision_note := coalesce(decision_note, 'Legacy AD Rights request was removed or changed outside Founder approval');
      end if;
      update public.creator_approval_requests set status = decision_action,
        decided_by = decision_actor, decided_at = now(), decision_reason = decision_note,
        revision = revision + 1, updated_at = now()
      where source_kind in ('legacy_import', 'legacy_bridge') and source_record_id = source_key and status = 'pending'
      returning id into pending_request_id;
      if pending_request_id is not null then
        insert into public.creator_approval_decisions (
          creator_approval_request_id, action, actor_id, reason, terms_snapshot
        ) values (pending_request_id, decision_action, decision_actor, decision_note,
          jsonb_build_object('legacy_rights_entry', case when entry_found then changed_item else 'null'::jsonb end));
      end if;
      pending_request_id := null;
    end loop;
  end if;

  for item in
    select value, ordinality from jsonb_array_elements(case
      when jsonb_typeof(new.payment_ad_rights_approval) = 'array' then new.payment_ad_rights_approval
      else '[]'::jsonb end) with ordinality
  loop
    if coalesce(item.value->>'status', '') <> 'pending' then continue; end if;
    item_token := coalesce(item.value->>'entry_id', item.value->>'id', item.ordinality::text);
    source_key := new.id::text || ':' || item_token;
    if exists (select 1 from public.creator_approval_requests where source_kind in ('legacy_import', 'legacy_bridge') and source_record_id = source_key) then
      continue;
    end if;
    select invoice.value into invoice_snapshot
    from jsonb_array_elements(case
      when jsonb_typeof(new.payment_ad_rights_invoices) = 'array' then new.payment_ad_rights_invoices
      else '[]'::jsonb end) invoice(value)
    where invoice.value->>'entry_id' = item_token limit 1;
    insert into public.creator_approval_requests (
      creator_work_id, request_kind, target_kind, target_id, source_kind, source_record_id,
      requested_by, requested_at, terms_snapshot
    ) values (
      work_id, 'AD_RIGHTS', 'LEGACY_RIGHTS_ENTRY',
      case when coalesce(item.value->>'entry_id', item.value->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then coalesce(item.value->>'entry_id', item.value->>'id')::uuid else null end,
      'legacy_bridge', source_key, null, now(), jsonb_build_object(
        'legacy_rights_entry', item.value,
        'legacy_invoice_entry', coalesce(invoice_snapshot, 'null'::jsonb),
        'execution_link', new.execution_link,
        'reports_include_rights', false
      )
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists influencer_enqueue_pending_rights_requests on public.influencers;
create trigger influencer_enqueue_pending_rights_requests
after insert or update of payment_ad_rights_approval on public.influencers
for each row execute function public.enqueue_legacy_creator_rights_requests();
revoke all on function public.enqueue_legacy_creator_rights_requests() from public, anon, authenticated;

create or replace function public.submit_creator_offer(
  p_creator_work_id uuid,
  p_offer_party text,
  p_content_amount numeric,
  p_ad_rights_amount numeric default null,
  p_pricing_mode text default 'PACKAGE',
  p_terms_snapshot jsonb default '{}'::jsonb,
  p_note text default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  opening_offer public.creator_offers%rowtype;
  saved_offer public.creator_offers%rowtype;
  pending_request public.creator_approval_requests%rowtype;
  request_id uuid;
  next_round integer;
  opening_total numeric(12,2);
  proposed_total numeric(12,2);
  negotiation_now boolean;
  founder_required boolean;
  has_prior_team_offer boolean;
  has_prior_creator_offer boolean;
  request_type text;
  recorded_at timestamptz := now();
begin
  if p_offer_party is null or p_offer_party not in ('CREATOR', 'TEAM') then
    raise exception using errcode = '22023', message = 'Offer party must be CREATOR or TEAM';
  end if;
  if p_content_amount is null or p_content_amount < 0
     or (p_ad_rights_amount is not null and p_ad_rights_amount < 0)
     or p_pricing_mode not in ('ITEMIZED', 'PACKAGE') then
    raise exception using errcode = '23514', message = 'Enter valid content, AD Rights and pricing details';
  end if;
  if p_actor_id is null then raise exception using errcode = '22023', message = 'Recorder is required'; end if;
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;

  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null then raise exception using errcode = '23514', message = 'Assign a creator before recording an offer'; end if;
  if work_row.work_status in ('rejected', 'cancelled', 'payment_complete') then
    raise exception using errcode = '23514', message = 'This work cannot accept new price offers';
  end if;
  if work_row.founder_decision = 'pending' then
    raise exception using errcode = '23514', message = 'Resolve the pending Founder request before recording another offer';
  end if;

  select * into pending_request from public.creator_approval_requests
  where creator_work_id = work_row.id and request_kind = 'PRICE' and status = 'pending'
  order by requested_at desc, id desc limit 1 for update;
  if found then raise exception using errcode = '23514', message = 'Resolve the pending Founder request before recording another offer'; end if;

  select * into opening_offer from public.creator_offers
  where creator_work_id = work_row.id and offer_party = 'CREATOR'
  order by round_number, created_at, id limit 1;
  opening_total := case when found then coalesce(opening_offer.legacy_reported_total, opening_offer.total_amount) else null end;
  select exists(select 1 from public.creator_offers where creator_work_id = work_row.id and offer_party = 'TEAM'),
         exists(select 1 from public.creator_offers where creator_work_id = work_row.id and offer_party = 'CREATOR')
  into has_prior_team_offer, has_prior_creator_offer;
  proposed_total := p_content_amount + coalesce(p_ad_rights_amount, 0);
  if p_offer_party = 'TEAM' and not has_prior_creator_offer then
    raise exception using errcode = '23514', message = 'Record the creator opening quote before submitting a team offer';
  end if;
  if p_offer_party = 'TEAM' and opening_total is not null and proposed_total > opening_total then
    raise exception using errcode = '23514', message = 'A team offer cannot exceed the creator opening total';
  end if;
  negotiation_now := work_row.negotiation_started
    or (p_offer_party = 'CREATOR' and has_prior_team_offer)
    or (p_offer_party = 'TEAM' and has_prior_team_offer);
  founder_required := negotiation_now
    or (p_offer_party = 'CREATOR' and has_prior_team_offer)
    or (p_offer_party = 'TEAM' and (opening_total is null
      or proposed_total >= 15000
      or proposed_total * 100 > opening_total * 30));

  select coalesce(max(round_number), 0) + 1 into next_round
  from public.creator_offers where creator_work_id = work_row.id;
  insert into public.creator_offers (
    creator_work_id, round_number, offer_party, created_by, content_amount,
    ad_rights_amount, pricing_mode, terms_snapshot, note
  ) values (
    work_row.id, next_round, p_offer_party, p_actor_id, p_content_amount,
    p_ad_rights_amount, p_pricing_mode, coalesce(p_terms_snapshot, '{}'::jsonb), nullif(btrim(p_note), '')
  ) returning * into saved_offer;

  if founder_required then
    if exists (select 1 from public.creator_approval_requests
      where creator_work_id = work_row.id and request_kind = 'PRICE' and status = 'pending') then
      raise exception using errcode = '23514', message = 'A Founder request is already pending for this work';
    end if;
    request_type := case when p_offer_party = 'CREATOR' or negotiation_now then 'team_counter' else 'initial_quote' end;
    insert into public.creator_approval_requests (
      creator_work_id, request_kind, target_kind, target_id, source_kind,
      requested_by, requested_at, terms_snapshot
    ) values (
      work_row.id, 'PRICE', 'OFFER', saved_offer.id, 'native', p_actor_id, recorded_at,
      jsonb_build_object(
        'offer_id', saved_offer.id, 'round_number', saved_offer.round_number,
        'offer_party', saved_offer.offer_party, 'content_amount', saved_offer.content_amount,
        'ad_rights_amount', saved_offer.ad_rights_amount, 'total_amount', saved_offer.total_amount,
        'pricing_mode', saved_offer.pricing_mode, 'terms', saved_offer.terms_snapshot,
        'note', saved_offer.note, 'opening_total', opening_total,
        'negotiation_started', negotiation_now,
        'founder_review_rule', case when negotiation_now then 'negotiation_started' else 'safe_zone_exceeded' end
      )
    ) returning id into request_id;
    update public.creator_works set
      founder_decision = 'pending', founder_decision_type = request_type,
      founder_decision_by = null, founder_decision_at = null, founder_offer_price = null,
      team_counter_price = proposed_total, founder_decision_note = null,
      team_response_status = case when p_offer_party = 'CREATOR' then 'countered' else null end,
      team_response_by = case when p_offer_party = 'CREATOR' then p_actor_id else null end,
      team_response_at = case when p_offer_party = 'CREATOR' then recorded_at else null end,
      team_response_note = case when p_offer_party = 'CREATOR' then nullif(btrim(p_note), '') else null end,
      negotiation_started = negotiation_now, updated_at = recorded_at
    where id = work_row.id;
  elsif p_offer_party = 'TEAM' then
    update public.creator_works set
      founder_decision = 'approved', founder_decision_type = 'initial_quote',
      founder_decision_by = null, founder_decision_at = null,
      founder_offer_price = proposed_total, founder_decision_note = null,
      team_response_status = 'pending', team_response_by = null, team_response_at = null,
      team_response_note = null, accepted_offer_id = null,
      negotiation_started = negotiation_now,
      updated_at = recorded_at
    where id = work_row.id;
  else
    update public.creator_works set
      negotiation_started = negotiation_now,
      updated_at = recorded_at
    where id = work_row.id;
  end if;

  return jsonb_build_object(
    'offer', to_jsonb(saved_offer),
    'approval_request_id', request_id,
    'founder_approval_required', founder_required,
    'opening_total', opening_total,
    'proposed_total', proposed_total,
    'negotiation_started', negotiation_now
  );
end;
$$;

revoke all on function public.submit_creator_offer(uuid, text, numeric, numeric, text, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_creator_offer(uuid, text, numeric, numeric, text, jsonb, text, uuid) to service_role;

-- Lock the response target, record accepted terms or a Creator counter, and
-- update the legacy workflow projection atomically during the cutover.
create or replace function public.respond_to_creator_offer(
  p_creator_work_id uuid,
  p_action text,
  p_content_amount numeric default null,
  p_ad_rights_amount numeric default null,
  p_note text default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  offer_row public.creator_offers%rowtype;
  next_round integer;
  combined_amount numeric(12,2);
  recorded_at timestamptz := now();
  new_offer_id uuid;
  request_id uuid;
  has_offer boolean := false;
begin
  if p_action not in ('accept', 'renegotiate') or p_action is null then
    raise exception using errcode = '22023', message = 'Choose accept or renegotiate';
  end if;
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.founder_decision <> 'approved' or work_row.team_response_status <> 'pending' then
    raise exception using errcode = '23514', message = 'This work is no longer awaiting a response';
  end if;
  if work_row.legacy_influencer_id is null then
    raise exception using errcode = '23514', message = 'Creator work details are not ready for a response';
  end if;

  if p_action = 'accept' then
    select * into offer_row from public.creator_offers
    where creator_work_id = work_row.id and offer_party in ('TEAM', 'FOUNDER')
      and total_amount = work_row.founder_offer_price
    order by round_number desc, created_at desc, id desc limit 1 for update;
    has_offer := found;
    if not has_offer then
      raise exception using errcode = '23514', message = 'The approved offer no longer matches this work';
    end if;
    update public.creator_works set
      work_status = 'negotiation_complete', founder_decision = 'approved',
      accepted_offer_id = offer_row.id,
      negotiation_started = true, team_response_status = 'accepted',
      team_response_note = nullif(btrim(p_note), ''), team_response_by = p_actor_id,
      team_response_at = recorded_at, updated_at = recorded_at
    where id = work_row.id;
    update public.influencers set
      quotation_status = 'accepted', quotation_status_updated_at = recorded_at,
      accepted_quotation_price = work_row.founder_offer_price,
      accepted_quotation_number = coalesce(accepted_quotation_number, 1),
      negotiation_decision = 'founder_confirmed', negotiation_next_action = 'execution',
      negotiation_completed = true, negotiation_saved_at = recorded_at,
      founder_confirmed_at = recorded_at, founder_confirmed_by = p_actor_id,
      payment_available = false
    where id = work_row.legacy_influencer_id;
    return jsonb_build_object('creator_work_id', work_row.id, 'action', p_action,
      'work_status', 'negotiation_complete', 'accepted_offer_id', offer_row.id);
  end if;

  if p_content_amount is null or p_content_amount < 0
     or (p_ad_rights_amount is not null and p_ad_rights_amount < 0) then
    raise exception using errcode = '22023', message = 'Enter valid counter-offer amounts';
  end if;
  if exists (select 1 from public.creator_approval_requests
      where creator_work_id = work_row.id and request_kind = 'PRICE' and status = 'pending') then
    raise exception using errcode = '23514', message = 'Resolve the pending Founder price request before sending another counter';
  end if;
  combined_amount := p_content_amount + coalesce(p_ad_rights_amount, 0);
  select coalesce(max(round_number), 0) + 1 into next_round
  from public.creator_offers where creator_work_id = work_row.id;
  insert into public.creator_offers (
    creator_work_id, round_number, offer_party, created_by, content_amount,
    ad_rights_amount, pricing_mode, note, terms_snapshot
  ) values (
    work_row.id, next_round, 'CREATOR', p_actor_id, p_content_amount,
    p_ad_rights_amount, case when p_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end,
    nullif(btrim(p_note), ''), jsonb_build_object('response_to_offer_total', work_row.founder_offer_price)
  ) returning id into new_offer_id;
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind,
    requested_by, requested_at, terms_snapshot
  ) values (
    work_row.id, 'PRICE', 'OFFER', new_offer_id, 'native', p_actor_id, recorded_at,
    jsonb_build_object('offer_id', new_offer_id, 'round_number', next_round,
      'offer_party', 'CREATOR', 'content_amount', p_content_amount,
      'ad_rights_amount', p_ad_rights_amount, 'total_amount', combined_amount,
      'pricing_mode', case when p_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end,
      'note', nullif(btrim(p_note), ''), 'founder_review_rule', 'negotiation_started')
  ) returning id into request_id;
  update public.creator_works set
    founder_decision = 'pending', founder_decision_type = 'team_counter',
    founder_decision_by = null, founder_decision_at = null, founder_offer_price = null,
    team_response_status = 'countered', team_counter_price = combined_amount,
    team_response_note = nullif(btrim(p_note), ''), team_response_by = p_actor_id,
    team_response_at = recorded_at, accepted_offer_id = null,
    negotiation_started = true, updated_at = recorded_at
  where id = work_row.id;
  update public.influencers set
    quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
    negotiated_rate = combined_amount, negotiation_decision = 'awaiting_founder_confirmation',
    negotiation_next_action = 'send_request_to_anshul', negotiation_completed = false,
    negotiation_saved_at = recorded_at, accepted_quotation_number = null,
    accepted_quotation_price = null, founder_confirmed_at = null,
    founder_confirmed_by = null, payment_available = false
  where id = work_row.legacy_influencer_id;
  return jsonb_build_object('creator_work_id', work_row.id, 'action', p_action,
    'founder_decision', 'pending', 'offer_id', new_offer_id,
    'approval_request_id', request_id, 'total_amount', combined_amount);
end;
$$;

revoke all on function public.respond_to_creator_offer(uuid, text, numeric, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.respond_to_creator_offer(uuid, text, numeric, numeric, text, uuid) to service_role;

-- Preserve each currently pending legacy Founder work request as an independent
-- queue item. History/status are snapshots only; migration does not approve it.
insert into public.creator_approval_requests (
  creator_work_id, request_kind, target_kind, source_kind, source_record_id,
  requested_by, requested_at, terms_snapshot
)
select w.id, 'PRICE', 'LEGACY_WORK', 'legacy_import', i.id::text,
       null, coalesce(w.updated_at, now()),
       jsonb_build_object(
         'creator_name', i.name,
         'work_title', w.title,
         'decision_type', w.founder_decision_type,
         'creator_quotation', i.quotation,
         'our_quotation', i.negotiated_rate,
         'content_amount', i.video_total,
         'ad_rights_amount', i.ad_rights_total,
         'combined_amount', coalesce(i.video_total, 0) + coalesce(i.ad_rights_total, 0),
         'team_counter_price', w.team_counter_price,
         'founder_offer_price', w.founder_offer_price,
         'founder_decision', w.founder_decision,
         'team_response_status', w.team_response_status,
         'legacy_negotiation_decision', i.negotiation_decision,
         'legacy_negotiation_next_action', i.negotiation_next_action,
         'history_rows', coalesce((
           select jsonb_agg(jsonb_build_object(
             'quotation_number', h.quotation_number, 'price', h.price,
             'status', h.status, 'event_type', h.event_type, 'decision', h.decision,
             'decision_note', h.decision_note, 'actor_id', h.actor_id, 'recorded_at', h.recorded_at
           ) order by h.recorded_at, h.id)
           from public.creator_negotiation_round_history h where h.creator_work_id = w.id
         ), '[]'::jsonb)
       )
from public.creator_works w
join public.influencers i on i.id = w.legacy_influencer_id
where w.founder_decision = 'pending'
on conflict (source_kind, source_record_id) where source_kind in ('legacy_import', 'legacy_bridge') do nothing;

-- Import every historical AD Rights entry as an independent purchase and
-- approval request. Keep invoice JSON verbatim in source_snapshot/terms_snapshot;
-- typed invoice-file rows are created only when storage metadata is verified.
with legacy_rights as (
  select i.id as legacy_id, w.id as work_id, i.name, w.title,
         i.execution_link, entry.value as rights_entry, entry.ordinality,
         coalesce(entry.value->>'entry_id', entry.value->>'id', entry.ordinality::text) as entry_token,
         invoice.value as invoice_entry
  from public.influencers i
  join public.creator_works w on w.legacy_influencer_id = i.id
  cross join lateral jsonb_array_elements(case
    when jsonb_typeof(i.payment_ad_rights_approval) = 'array' then i.payment_ad_rights_approval
    else '[]'::jsonb end) with ordinality as entry(value, ordinality)
  left join lateral (
    select candidate.value
    from jsonb_array_elements(case
      when jsonb_typeof(i.payment_ad_rights_invoices) = 'array' then i.payment_ad_rights_invoices
      else '[]'::jsonb end) candidate(value)
    where candidate.value->>'entry_id' = coalesce(entry.value->>'entry_id', entry.value->>'id')
    limit 1
  ) invoice on true
), purchase_import as (
  insert into public.creator_rights_purchases (
    creator_work_id, purchase_kind, monthly_rate, whole_months, execution_link,
    source_kind, source_record_id, source_snapshot, status, created_by, created_at
  )
  select lr.work_id, 'ADDITIONAL', (lr.rights_entry->>'rate')::numeric,
         (lr.rights_entry->>'months')::integer, lr.execution_link,
         'legacy_import', lr.legacy_id::text || ':' || lr.entry_token,
         jsonb_build_object('legacy_influencer_id', lr.legacy_id,
           'legacy_rights_entry', lr.rights_entry,
           'legacy_invoice_entry', coalesce(lr.invoice_entry, 'null'::jsonb),
           'creator_name', lr.name, 'work_title', lr.title,
           'reports_include_rights', false),
         lr.rights_entry->>'status',
         case when coalesce(lr.rights_entry->>'requested_by','') ~* '^[0-9a-f-]{36}$'
           then (lr.rights_entry->>'requested_by')::uuid end,
         coalesce(nullif(lr.rights_entry->>'requested_at','')::timestamptz, now())
  from legacy_rights lr
  on conflict (source_kind, source_record_id) where source_kind in ('legacy_import', 'legacy_bridge') do nothing
  returning id, source_record_id
), request_import as (
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind, source_record_id,
    requested_by, requested_at, terms_snapshot, status, decided_by, decided_at,
    decision_reason
  )
  select lr.work_id, 'AD_RIGHTS', 'LEGACY_RIGHTS_ENTRY',
         case when lr.entry_token ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then lr.entry_token::uuid end,
         'legacy_import', lr.legacy_id::text || ':' || lr.entry_token,
         case when coalesce(lr.rights_entry->>'requested_by','') ~* '^[0-9a-f-]{36}$'
           then (lr.rights_entry->>'requested_by')::uuid end,
         coalesce(nullif(lr.rights_entry->>'requested_at','')::timestamptz, now()),
         jsonb_build_object('legacy_influencer_id', lr.legacy_id,
           'creator_name', lr.name, 'work_title', lr.title,
           'legacy_rights_entry', lr.rights_entry,
           'legacy_invoice_entry', coalesce(lr.invoice_entry, 'null'::jsonb),
           'execution_link', lr.execution_link, 'reports_include_rights', false),
         lr.rights_entry->>'status',
         case when coalesce(lr.rights_entry->>'decided_by','') ~* '^[0-9a-f-]{36}$'
           then (lr.rights_entry->>'decided_by')::uuid end,
         nullif(lr.rights_entry->>'decided_at','')::timestamptz,
         nullif(lr.rights_entry->>'decision_reason','')
  from legacy_rights lr
  on conflict (source_kind, source_record_id) where source_kind in ('legacy_import', 'legacy_bridge') do nothing
  returning id, source_record_id, status, decided_by, decided_at,
            decision_reason, terms_snapshot
)
insert into public.creator_approval_decisions (
  creator_approval_request_id, action, actor_id, reason, terms_snapshot, recorded_at
)
select ri.id, ri.status, ri.decided_by, ri.decision_reason, ri.terms_snapshot,
       coalesce(ri.decided_at, now())
from request_import ri
where ri.status <> 'pending';

-- Mark every imported rights item in the lineage map using the current full-row
-- source hash. Multiple rights entries for one source row have distinct keys.
insert into public.creator_legacy_data_lineage (
  source_table, source_id, target_table, target_id, relation_kind,
  resolution_status, source_hash, resolution_note
)
select 'influencers', i.id, 'creator_rights_purchases', rp.id,
       'legacy_rights:' || split_part(rp.source_record_id, ':', 2),
       'mapped', encode(sha256(convert_to(to_jsonb(i)::text, 'UTF8')), 'hex'),
       'Imported rights purchase and invoice payload are retained in source_snapshot.'
from public.creator_rights_purchases rp
join public.creator_works w on w.id = rp.creator_work_id
join public.influencers i on i.id = w.legacy_influencer_id
where rp.source_kind = 'legacy_import'
on conflict (source_table, source_id, target_table, relation_kind) do update
set target_id = excluded.target_id, resolution_status = excluded.resolution_status,
    source_hash = excluded.source_hash, resolution_note = excluded.resolution_note,
    recorded_at = now();

create or replace view public.creator_legacy_rights_reconciliation as
select i.id as legacy_influencer_id,
       coalesce(entry.value->>'entry_id', entry.value->>'id', entry.ordinality::text) as entry_token,
       entry.value->>'status' as source_status,
       (entry.value->>'rate')::numeric as source_monthly_rate,
       (entry.value->>'months')::integer as source_months,
       rp.id as rights_purchase_id, rp.status as target_purchase_status,
       ar.id as approval_request_id, ar.status as target_approval_status,
       (rp.source_snapshot->'legacy_rights_entry' = entry.value) as rights_payload_matches,
       (ar.terms_snapshot->'legacy_rights_entry' = entry.value) as approval_payload_matches,
       rp.source_snapshot->'legacy_invoice_entry' as retained_invoice_payload
from public.influencers i
cross join lateral jsonb_array_elements(case
  when jsonb_typeof(i.payment_ad_rights_approval) = 'array' then i.payment_ad_rights_approval
  else '[]'::jsonb end) with ordinality as entry(value, ordinality)
left join public.creator_works w on w.legacy_influencer_id = i.id
left join public.creator_rights_purchases rp on rp.creator_work_id = w.id
  and rp.source_kind = 'legacy_import'
  and rp.source_record_id = i.id::text || ':' || coalesce(entry.value->>'entry_id', entry.value->>'id', entry.ordinality::text)
left join public.creator_approval_requests ar on ar.source_kind = 'legacy_import'
  and ar.source_record_id = i.id::text || ':' || coalesce(entry.value->>'entry_id', entry.value->>'id', entry.ordinality::text);

commit;
