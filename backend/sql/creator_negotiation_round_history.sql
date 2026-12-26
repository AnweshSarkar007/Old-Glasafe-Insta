-- Append-only quotation and approval timeline for Instagram Creator work.
-- Apply manually after creator_profiles_and_works.sql and
-- creator_founder_decision_workflow.sql. This does not update live Supabase.
begin;

create table if not exists public.creator_negotiation_round_history (
  id bigint generated always as identity primary key,
  -- Preserve the audit row and original IDs even if a work or creator is later
  -- deleted. These identifiers intentionally are not cascading foreign keys.
  creator_work_id uuid not null,
  legacy_influencer_id uuid not null,
  quotation_number integer check (quotation_number > 0),
  price numeric(12,2),
  status text check (status in ('pending', 'accepted', 'renegotiate')),
  event_type text not null default 'saved',
  decision text,
  decision_note text,
  offer_by text,
  actor_id uuid,
  recorded_at timestamptz not null default now()
);

alter table public.creator_negotiation_round_history
  add column if not exists offer_by text;

create index if not exists creator_negotiation_round_history_work_idx
  on public.creator_negotiation_round_history (creator_work_id, recorded_at, id);

alter table public.creator_negotiation_round_history enable row level security;
revoke all on public.creator_negotiation_round_history from anon, authenticated;
grant select, insert on public.creator_negotiation_round_history to service_role;
grant usage, select on sequence public.creator_negotiation_round_history_id_seq to service_role;

-- Existing JSON rounds are retained as the initial snapshots. Future saves and
-- status changes append a row for every round that is new or has changed.
insert into public.creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, quotation_number, price, status, event_type, recorded_at)
select w.id, i.id, (r.value->>'quotation_number')::integer,
       nullif(r.value->>'price', '')::numeric(12,2), r.value->>'status', 'saved',
       coalesce(i.negotiation_saved_at, i.created_at, now())
from public.influencers i
join public.creator_works w on w.legacy_influencer_id = i.id
cross join lateral jsonb_array_elements(case when jsonb_typeof(i.negotiation_rounds) = 'array'
  then i.negotiation_rounds else '[]'::jsonb end) r(value)
where r.value->>'quotation_number' ~ '^[0-9]+$'
  and r.value->>'status' in ('pending', 'accepted', 'renegotiate')
  and not exists (
    select 1 from public.creator_negotiation_round_history h
    where h.creator_work_id = w.id and h.quotation_number = (r.value->>'quotation_number')::integer
  );

-- Seed first quotations and the latest approval state available on each work.
insert into public.creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, quotation_number, price, status, event_type, recorded_at)
select w.id, i.id, 1, i.quotation, 'pending', 'saved', coalesce(i.created_at, now())
from public.influencers i join public.creator_works w on w.legacy_influencer_id = i.id
where i.quotation is not null and not exists (
  select 1 from public.creator_negotiation_round_history h
  where h.creator_work_id = w.id and h.quotation_number = 1
);

insert into public.creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, price, event_type, decision, decision_note, actor_id, recorded_at)
select w.id, w.legacy_influencer_id, coalesce(w.team_counter_price, w.founder_offer_price),
  'approval_decision',
  concat_ws(' / ', w.founder_decision_type, w.founder_decision, w.team_response_status),
  coalesce(w.team_response_note, w.founder_decision_note, w.founder_rejection_reason),
  coalesce(w.team_response_by, w.founder_decision_by), coalesce(w.team_response_at, w.founder_decision_at, w.updated_at)
from public.creator_works w
where w.legacy_influencer_id is not null
  and (w.founder_decision is not null or w.team_response_status is not null
    or w.founder_decision_note is not null or w.team_response_note is not null)
  and not exists (select 1 from public.creator_negotiation_round_history h
    where h.creator_work_id = w.id and h.event_type = 'approval_decision');

create or replace function public.record_creator_negotiation_round_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  work_id uuid;
  actor uuid;
  round_entry jsonb;
  old_round jsonb;
  qno integer;
  event_name text;
begin
  select id into work_id from public.creator_works where legacy_influencer_id = new.id;
  if work_id is null then return new; end if;
  actor := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  for round_entry in
    select value from jsonb_array_elements(case when jsonb_typeof(new.negotiation_rounds) = 'array'
      then new.negotiation_rounds else '[]'::jsonb end)
  loop
    if coalesce(round_entry->>'quotation_number', '') !~ '^[0-9]+$'
       or round_entry->>'status' not in ('pending', 'accepted', 'renegotiate') then continue; end if;
    qno := (round_entry->>'quotation_number')::integer;
    old_round := null;
    if tg_op = 'UPDATE' then
      select value into old_round from jsonb_array_elements(case when jsonb_typeof(old.negotiation_rounds) = 'array'
        then old.negotiation_rounds else '[]'::jsonb end)
        where value->>'quotation_number' = qno::text limit 1;
    end if;
    if old_round is null or (old_round->>'price', old_round->>'status')
       is distinct from (round_entry->>'price', round_entry->>'status') then
      event_name := case when old_round is null then 'saved' else 'status_changed' end;
      insert into public.creator_negotiation_round_history
        (creator_work_id, legacy_influencer_id, quotation_number, price, status, event_type, actor_id)
      values (work_id, new.id, qno, nullif(round_entry->>'price', '')::numeric(12,2),
              round_entry->>'status', event_name,
              coalesce(actor, nullif(round_entry->>'actor_id', '')::uuid));
    end if;
    old_round := null;
  end loop;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'influencers_record_negotiation_round_history'
      and tgrelid = 'public.influencers'::regclass and not tgisinternal
  ) then
    create trigger influencers_record_negotiation_round_history
    after insert or update of negotiation_rounds on public.influencers
    for each row execute function public.record_creator_negotiation_round_history();
  end if;
end;
$$;

-- Founder and team approvals are stored on creator_works as current state.
-- Snapshot meaningful decision transitions so later decisions cannot erase them.
create or replace function public.record_creator_negotiation_decision_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  decision_changed boolean;
  note_changed boolean;
begin
  if new.legacy_influencer_id is null then return new; end if;
  if tg_op = 'INSERT' then
    decision_changed := true;
    note_changed := true;
  else
    decision_changed := (new.founder_decision, new.founder_decision_type, new.founder_offer_price,
        new.team_response_status, new.team_counter_price)
       is distinct from
       (old.founder_decision, old.founder_decision_type, old.founder_offer_price,
        old.team_response_status, old.team_counter_price);
    note_changed := new.founder_decision_note is distinct from old.founder_decision_note
      or new.team_response_note is distinct from old.team_response_note;
  end if;
  if not decision_changed and not note_changed then return new; end if;
  actor := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  insert into public.creator_negotiation_round_history
    (creator_work_id, legacy_influencer_id, price, status, event_type, decision, decision_note, actor_id, recorded_at)
  values (
    new.id, new.legacy_influencer_id,
    coalesce(new.team_counter_price, new.founder_offer_price), null,
    'approval_decision',
    concat_ws(' / ', new.founder_decision_type, new.founder_decision, new.team_response_status),
    coalesce(new.team_response_note, new.founder_decision_note, new.founder_rejection_reason),
    coalesce(actor, new.team_response_by, new.founder_decision_by), now()
  );
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'creator_works_record_negotiation_decision_history'
      and tgrelid = 'public.creator_works'::regclass and not tgisinternal
  ) then
    create trigger creator_works_record_negotiation_decision_history
    after insert or update of founder_decision, founder_decision_type, founder_offer_price,
      founder_decision_note, founder_rejection_reason, team_response_status, team_counter_price,
      team_response_note on public.creator_works
    for each row execute function public.record_creator_negotiation_decision_history();
  end if;
end;
$$;

commit;
