-- Work-scoped Approach drafts and immutable first-quote submission.
-- Apply manually after creator_v2/008_creator_approach_channels.sql.
begin;

create table if not exists public.creator_work_approaches (
  creator_work_id uuid primary key references public.creator_works(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  approach_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(approach_payload) = 'object'),
  communication_files jsonb not null default '[]'::jsonb check (jsonb_typeof(communication_files) = 'array'),
  creator_quote_content_amount numeric(12,2) not null default 0 check (creator_quote_content_amount >= 0),
  creator_quote_ad_rights_amount numeric(12,2) not null default 0 check (creator_quote_ad_rights_amount >= 0),
  revision integer not null default 1 check (revision > 0),
  saved_by uuid references public.employee_users(id) on delete set null,
  saved_at timestamptz not null default now(),
  submitted_by uuid references public.employee_users(id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'draft' and submitted_by is null and submitted_at is null)
      or (status = 'submitted' and submitted_at is not null))
);

alter table public.creator_work_approaches enable row level security;
revoke all on public.creator_work_approaches from public, anon, authenticated;
grant select, insert, update on public.creator_work_approaches to service_role;

-- Preserve completed legacy Approaches without changing their work or offer IDs.
insert into public.creator_work_approaches (
  creator_work_id, status, approach_payload, communication_files,
  creator_quote_content_amount, creator_quote_ad_rights_amount,
  revision, saved_by, saved_at, submitted_by, submitted_at,
  created_at, updated_at
)
select w.id, case when i.approach_completed is true then 'submitted' else 'draft' end,
  jsonb_build_object(
    'concept_idea', i.approach_concept_idea,
    'concept_link', i.approach_concept_link,
    'script_link', i.approach_script_link,
    'remarks', i.approach_remarks,
    'approach_date', i.approach_date,
    'approached_via', coalesce(i.approach_channels, case when i.approached_via is null then '{}'::text[] else array[i.approached_via] end),
    'quote', coalesce(i.first_quote, '{}'::jsonb)
  ),
  case when jsonb_typeof(i.approach_communication_files) = 'array' then i.approach_communication_files else '[]'::jsonb end,
  coalesce(i.video_total, 0), coalesce(i.ad_rights_total, 0), 1,
  null, coalesce(i.approach_saved_at, i.created_at, now()),
  null, case when i.approach_completed is true then coalesce(i.approach_saved_at, i.created_at, now()) else null end,
  coalesce(i.created_at, now()), coalesce(i.approach_saved_at, i.created_at, now())
from public.creator_works w
join public.influencers i on i.id = w.legacy_influencer_id
where i.approach_completed is true
   or i.approach_concept_idea is not null or i.approach_concept_link is not null
   or i.approach_script_link is not null or i.approach_date is not null
   or i.first_quote is not null or i.video_total is not null or i.ad_rights_total is not null
   or coalesce(i.approach_communication_files, '[]'::jsonb) <> '[]'::jsonb
on conflict (creator_work_id) do nothing;

create or replace function public.guard_creator_work_approach_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.status = 'submitted' then
    raise exception using errcode = '23514', message = 'Submitted Approach and opening quote are immutable';
  end if;
  if new.creator_work_id <> old.creator_work_id
     or new.created_at <> old.created_at
     or new.revision <> old.revision + 1
     or new.status not in ('draft', 'submitted') then
    raise exception using errcode = '23514', message = 'Invalid Approach draft revision';
  end if;
  if new.status = 'submitted' and row(
      new.approach_payload, new.communication_files, new.creator_quote_content_amount,
      new.creator_quote_ad_rights_amount, new.saved_by, new.saved_at
    ) is distinct from row(
      old.approach_payload, old.communication_files, old.creator_quote_content_amount,
      old.creator_quote_ad_rights_amount, old.saved_by, old.saved_at
    ) then
    raise exception using errcode = '23514', message = 'Submit the saved Approach draft without changing its terms';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_work_approach_update_guard on public.creator_work_approaches;
create trigger creator_work_approach_update_guard
before update on public.creator_work_approaches
for each row execute function public.guard_creator_work_approach_update();
revoke all on function public.guard_creator_work_approach_update() from public, anon, authenticated;

create or replace function public.save_creator_work_approach_draft(
  p_creator_work_id uuid,
  p_actor_id uuid,
  p_expected_revision integer,
  p_approach_payload jsonb,
  p_communication_files jsonb,
  p_content_amount numeric,
  p_ad_rights_amount numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  current_row public.creator_work_approaches%rowtype;
  actor_exists boolean;
  recorded_at timestamptz := now();
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null or work_row.legacy_influencer_id is null then
    raise exception using errcode = '23514', message = 'Assign a creator before saving Approach';
  end if;
  if work_row.archived_at is not null or work_row.work_status in ('rejected', 'cancelled', 'payment_complete') then
    raise exception using errcode = '23514', message = 'This work cannot be changed';
  end if;
  if jsonb_typeof(p_approach_payload) <> 'object' or jsonb_typeof(p_communication_files) <> 'array'
     or p_content_amount is null or p_content_amount < 0
     or p_ad_rights_amount is null or p_ad_rights_amount < 0 then
    raise exception using errcode = '22023', message = 'Invalid Approach draft';
  end if;
  select exists(select 1 from public.employee_users where id = p_actor_id and is_active) into actor_exists;
  if not actor_exists then raise exception using errcode = '42501', message = 'Active employee required'; end if;

  select * into current_row from public.creator_work_approaches
  where creator_work_id = p_creator_work_id for update;
  if found then
    if current_row.status <> 'draft' then
      raise exception using errcode = '23514', message = 'Submitted Approach and opening quote are immutable';
    end if;
    if p_expected_revision is distinct from current_row.revision then
      raise exception using errcode = '40001', message = 'Approach draft changed; reload before saving';
    end if;
    update public.creator_work_approaches set
      approach_payload = p_approach_payload,
      communication_files = p_communication_files,
      creator_quote_content_amount = p_content_amount,
      creator_quote_ad_rights_amount = p_ad_rights_amount,
      revision = revision + 1, saved_by = p_actor_id, saved_at = recorded_at, updated_at = recorded_at
    where creator_work_id = p_creator_work_id returning * into current_row;
  else
    if coalesce(p_expected_revision, 0) <> 0 then
      raise exception using errcode = '40001', message = 'Approach draft changed; reload before saving';
    end if;
    insert into public.creator_work_approaches (
      creator_work_id, approach_payload, communication_files,
      creator_quote_content_amount, creator_quote_ad_rights_amount,
      saved_by, saved_at, created_at, updated_at
    ) values (
      p_creator_work_id, p_approach_payload, p_communication_files,
      p_content_amount, p_ad_rights_amount, p_actor_id, recorded_at, recorded_at, recorded_at
    ) returning * into current_row;
  end if;
  return pg_catalog.to_jsonb(current_row);
end;
$$;

create or replace function public.submit_creator_work_approach(
  p_creator_work_id uuid,
  p_actor_id uuid,
  p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  approach_row public.creator_work_approaches%rowtype;
  opening_offer public.creator_offers%rowtype;
  offer_result jsonb;
  legacy_rows_updated integer;
  submitted_at timestamptz := now();
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null or work_row.legacy_influencer_id is null then
    raise exception using errcode = '23514', message = 'Assign a creator before submitting Approach';
  end if;
  if work_row.archived_at is not null or work_row.work_status in ('rejected', 'cancelled', 'payment_complete') then
    raise exception using errcode = '23514', message = 'This work cannot be changed';
  end if;
  select * into approach_row from public.creator_work_approaches
  where creator_work_id = p_creator_work_id for update;
  if not found or approach_row.status <> 'draft' then
    raise exception using errcode = '23514', message = 'Approach draft is missing or already submitted';
  end if;
  if p_expected_revision is distinct from approach_row.revision then
    raise exception using errcode = '40001', message = 'Approach draft changed; reload before submitting';
  end if;
  if p_actor_id is null or not exists(select 1 from public.employee_users where id = p_actor_id and is_active) then
    raise exception using errcode = '42501', message = 'Active employee required';
  end if;
  if approach_row.creator_quote_content_amount + approach_row.creator_quote_ad_rights_amount <= 0 then
    raise exception using errcode = '23514', message = 'Creator quote must be greater than zero';
  end if;
  select * into opening_offer from public.creator_offers
  where creator_work_id = p_creator_work_id and offer_party = 'CREATOR'
  order by round_number, created_at, id limit 1 for update;
  if found then
    if not (
      (opening_offer.content_amount is not null
       and opening_offer.content_amount = approach_row.creator_quote_content_amount
       and coalesce(opening_offer.ad_rights_amount, 0) = approach_row.creator_quote_ad_rights_amount)
      or (opening_offer.legacy_reported_total is not null
       and opening_offer.legacy_reported_total = approach_row.creator_quote_content_amount + approach_row.creator_quote_ad_rights_amount)
    ) then
      raise exception using errcode = '23514', message = 'The saved creator opening quote differs from the immutable legacy offer';
    end if;
    offer_result := jsonb_build_object('offer', pg_catalog.to_jsonb(opening_offer), 'reused_legacy_opening', true);
  else
    offer_result := public.submit_creator_offer(
      p_creator_work_id, 'CREATOR', approach_row.creator_quote_content_amount,
      nullif(approach_row.creator_quote_ad_rights_amount, 0), 'ITEMIZED',
      jsonb_build_object('approach_quote', approach_row.approach_payload->'quote'),
      approach_row.approach_payload->>'remarks', p_actor_id
    );
  end if;
  update public.creator_work_approaches set
    status = 'submitted', submitted_by = p_actor_id, submitted_at = submitted_at,
    revision = revision + 1, updated_at = submitted_at
  where creator_work_id = p_creator_work_id returning * into approach_row;
  update public.influencers set
    approach_concept_idea = approach_row.approach_payload->>'concept_idea',
    approach_concept_link = approach_row.approach_payload->>'concept_link',
    approach_script_link = approach_row.approach_payload->>'script_link',
    approach_remarks = approach_row.approach_payload->>'remarks',
    approach_date = nullif(approach_row.approach_payload->>'approach_date', '')::date,
    approached_via = (array(select jsonb_array_elements_text(approach_row.approach_payload->'approached_via')))[1],
    approach_channels = array(select jsonb_array_elements_text(approach_row.approach_payload->'approached_via')),
    approach_communication_files = approach_row.communication_files,
    first_quote = approach_row.approach_payload->'quote',
    video_total = approach_row.creator_quote_content_amount,
    ad_rights_total = approach_row.creator_quote_ad_rights_amount,
    quotation = approach_row.creator_quote_content_amount + approach_row.creator_quote_ad_rights_amount,
    approach_saved_at = submitted_at,
    approach_completed = true
  where id = work_row.legacy_influencer_id and not coalesce(approach_completed, false);
  get diagnostics legacy_rows_updated = row_count;
  if legacy_rows_updated <> 1 then
    raise exception using errcode = '23514', message = 'Legacy work projection is missing or already submitted';
  end if;
  update public.creator_works set work_status = 'approach_complete', updated_at = submitted_at
  where id = p_creator_work_id;

  return jsonb_build_object('approach', pg_catalog.to_jsonb(approach_row), 'offer_result', offer_result);
end;
$$;

revoke all on function public.save_creator_work_approach_draft(uuid, uuid, integer, jsonb, jsonb, numeric, numeric) from public, anon, authenticated;
revoke all on function public.submit_creator_work_approach(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.save_creator_work_approach_draft(uuid, uuid, integer, jsonb, jsonb, numeric, numeric) to service_role;
grant execute on function public.submit_creator_work_approach(uuid, uuid, integer) to service_role;

comment on table public.creator_work_approaches is
  'Work-scoped Approach draft and immutable submitted opening quote. The quote offer is recorded atomically on submission.';

commit;
