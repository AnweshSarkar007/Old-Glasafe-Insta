-- Complete automatic negotiation history for creator works.
-- Apply manually after creator_negotiation_round_history.sql and
-- creator_founder_decision_workflow.sql, before deploying matching app code.
begin;

alter table public.creator_negotiation_round_history
  add column if not exists sender_type text,
  add column if not exists recipient_type text,
  add column if not exists recipient_employee_id uuid,
  add column if not exists recipient_name text;

alter table public.influencers
  add column if not exists negotiation_updated_by uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'creator_negotiation_sender_type_check') then
    alter table public.creator_negotiation_round_history add constraint creator_negotiation_sender_type_check
      check (sender_type is null or sender_type in ('creator', 'employee', 'founder', 'system', 'unknown'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'creator_negotiation_recipient_type_check') then
    alter table public.creator_negotiation_round_history add constraint creator_negotiation_recipient_type_check
      check (recipient_type is null or recipient_type in ('creator', 'employee', 'founder', 'system'));
  end if;
end;
$$;

-- Keep existing events useful. Historical rows with an explicit display label
-- retain it; older rows receive only the attribution that can be inferred.
update public.creator_negotiation_round_history h
set sender_type = coalesce(h.sender_type,
      case
        when h.offer_by ilike 'creator%' then 'creator'
        when h.event_type = 'founder_offer' then 'founder'
        when h.event_type = 'saved' and h.quotation_number = 1 then 'creator'
        when h.actor_id is not null then 'employee'
        else 'unknown'
      end),
    recipient_type = coalesce(h.recipient_type,
      case
        when h.offer_by ilike '%to creator%' then 'creator'
        when h.offer_by ilike '%to founder%' then 'founder'
        when h.offer_by ilike '%to %' or h.event_type = 'founder_offer' then 'employee'
        when h.quotation_number = 1 then 'employee'
        else null
      end),
    recipient_name = coalesce(h.recipient_name,
      case
        when h.offer_by ilike '%to creator%' then 'Creator'
        when h.offer_by ilike '%to founder%' then 'Founder'
        when h.offer_by ilike '%to anjali%' then 'Anjali'
        when h.quotation_number = 1 then 'Assigned employee'
        else null
      end);

-- Replace the previous overlapping/ambiguous trigger pair with one decision
-- trigger. Each event takes its amount from the field that changed, never from
-- coalesce(team_counter_price, founder_offer_price), which could be stale.
drop trigger if exists creator_negotiation_decision_history on public.creator_works;
drop trigger if exists creator_works_record_negotiation_decision_history on public.creator_works;
drop trigger if exists creator_works_record_negotiation_decision_history_insert on public.creator_works;
drop trigger if exists creator_works_record_negotiation_decision_history_update on public.creator_works;

create or replace function public.record_creator_negotiation_decision_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  work_changed boolean;
  amount numeric(12,2);
  event_name text;
  sender_kind text;
  recipient_kind text;
  recipient_id uuid;
  recipient_label text;
  actor uuid;
  actor_label text;
  details text;
begin
  if new.legacy_influencer_id is null then return new; end if;
  work_changed := tg_op = 'INSERT'
    or (new.founder_decision, new.founder_decision_type, new.founder_offer_price,
        new.team_response_status, new.team_counter_price)
       is distinct from
       (old.founder_decision, old.founder_decision_type, old.founder_offer_price,
        old.team_response_status, old.team_counter_price);
  if not work_changed then return new; end if;

  if new.team_response_status = 'countered'
     and new.team_counter_price is not null
     and (tg_op = 'INSERT' or new.team_counter_price is distinct from old.team_counter_price
       or old.team_response_status is distinct from 'countered') then
    event_name := 'creator_counter';
    amount := new.team_counter_price;
    sender_kind := 'creator';
    recipient_kind := 'founder';
    recipient_id := null;
    recipient_label := 'Founder';
    actor := coalesce(new.team_response_by, nullif(current_setting('request.jwt.claim.sub', true), '')::uuid);
    actor_label := 'Creator';
  elsif new.team_response_status = 'pending' and new.founder_offer_price is not null
     and (tg_op = 'INSERT' or new.founder_offer_price is distinct from old.founder_offer_price
       or new.founder_decision is distinct from old.founder_decision) then
    event_name := 'founder_offer';
    amount := new.founder_offer_price;
    sender_kind := 'founder';
    recipient_kind := 'employee';
    recipient_id := new.assigned_team_member_id;
    select employee_name into recipient_label from employee_users where id = recipient_id;
    actor := coalesce(new.founder_decision_by, nullif(current_setting('request.jwt.claim.sub', true), '')::uuid);
    select employee_name into actor_label from employee_users where id = actor;
    actor_label := case when coalesce(actor_label, '') ilike '%anshul%' then 'Founder/Anshul' else coalesce(actor_label, 'Founder') end;
  else
    return new;
  end if;

  details := coalesce(new.founder_renegotiation_reason, new.team_response_note, new.founder_decision_note);
  insert into creator_negotiation_round_history
    (creator_work_id, legacy_influencer_id, price, event_type, decision, decision_note,
     offer_by, actor_id, recorded_at, sender_type, recipient_type, recipient_employee_id, recipient_name)
  values
    (new.id, new.legacy_influencer_id, amount, event_name,
     concat_ws(' / ', new.founder_decision_type, new.founder_decision, new.team_response_status), details,
     actor_label, actor, now(), sender_kind, recipient_kind, recipient_id, recipient_label);
  return new;
end;
$$;

create trigger creator_works_record_negotiation_decision_history_insert
  after insert on public.creator_works
  for each row execute function public.record_creator_negotiation_decision_history();

create trigger creator_works_record_negotiation_decision_history_update
  after update of founder_decision, founder_decision_type, founder_offer_price,
    founder_decision_by, founder_renegotiation_reason, founder_decision_note,
    assigned_team_member_id, team_response_status, team_counter_price, team_response_by,
    team_response_note
  on public.creator_works
  for each row execute function public.record_creator_negotiation_decision_history();

-- Capture Approach's Creator quote, each changed Creator quotation round, and
-- employee-entered Our Quotation changes. The application supplies the signed-in
-- employee ID in negotiation_updated_by; the DB trigger writes the ledger row
-- in the same transaction as the mutable workflow update.
create or replace function public.record_creator_negotiation_round_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  work_id uuid;
  assigned_id uuid;
  assigned_name text;
  actor uuid;
  actor_name text;
  entry jsonb;
  previous_entry jsonb;
  qno integer;
  rate_logged boolean := false;
begin
  select id, assigned_team_member_id into work_id, assigned_id
    from creator_works where legacy_influencer_id = new.id;
  if work_id is null then return new; end if;
  select employee_name into assigned_name from employee_users where id = assigned_id;
  actor := coalesce(new.negotiation_updated_by, nullif(current_setting('request.jwt.claim.sub', true), '')::uuid);
  select employee_name into actor_name from employee_users where id = actor;

  if new.quotation is not null and (tg_op = 'INSERT' or new.quotation is distinct from old.quotation) then
    if not exists (select 1 from creator_negotiation_round_history h
      where h.creator_work_id = work_id and h.quotation_number = 1 and h.price = new.quotation) then
      insert into creator_negotiation_round_history
        (creator_work_id, legacy_influencer_id, quotation_number, price, status, event_type,
         offer_by, recorded_at, sender_type, recipient_type, recipient_employee_id, recipient_name)
      values (work_id, new.id, 1, new.quotation, 'pending', 'saved', 'Creator', now(),
        'creator', 'employee', assigned_id, coalesce(assigned_name, 'Assigned employee'));
    end if;
  end if;

  for entry in select value from jsonb_array_elements(
    case when jsonb_typeof(new.negotiation_rounds) = 'array' then new.negotiation_rounds else '[]'::jsonb end)
  loop
    if coalesce(entry->>'quotation_number', '') !~ '^[0-9]+$' then continue; end if;
    qno := (entry->>'quotation_number')::integer;
    previous_entry := null;
    if tg_op = 'UPDATE' then
      select value into previous_entry from jsonb_array_elements(
        case when jsonb_typeof(old.negotiation_rounds) = 'array' then old.negotiation_rounds else '[]'::jsonb end)
      where value->>'quotation_number' = qno::text limit 1;
    end if;
    if previous_entry is null or nullif(entry->>'price', '') is distinct from nullif(previous_entry->>'price', '') then
      insert into creator_negotiation_round_history
        (creator_work_id, legacy_influencer_id, quotation_number, price, status, event_type,
         offer_by, actor_id, recorded_at, sender_type, recipient_type, recipient_employee_id, recipient_name)
      values (work_id, new.id, qno, nullif(entry->>'price', '')::numeric(12,2), entry->>'status', 'saved',
        'Creator', coalesce(nullif(entry->>'actor_id', '')::uuid, actor), now(),
        'creator', 'employee', assigned_id, coalesce(assigned_name, 'Assigned employee'));
      if nullif(entry->>'price', '')::numeric(12,2) is not distinct from new.negotiated_rate then rate_logged := true; end if;
    end if;
  end loop;

  if new.negotiated_rate is not null
     and (tg_op = 'INSERT' or new.negotiated_rate is distinct from old.negotiated_rate)
     and not rate_logged
     and new.negotiated_rate is distinct from new.accepted_quotation_price then
    insert into creator_negotiation_round_history
      (creator_work_id, legacy_influencer_id, price, event_type, offer_by, actor_id, recorded_at,
       sender_type, recipient_type, recipient_name)
    values (work_id, new.id, new.negotiated_rate, 'employee_offer', coalesce(actor_name, 'Employee'),
      actor, now(), 'employee', 'creator', 'Creator');
  end if;

  return new;
end;
$$;

drop trigger if exists influencers_record_negotiation_round_history on public.influencers;
drop trigger if exists influencers_record_negotiation_round_history_insert on public.influencers;
drop trigger if exists influencers_record_negotiation_round_history_update on public.influencers;
create trigger influencers_record_negotiation_round_history_insert
  after insert on public.influencers
  for each row execute function public.record_creator_negotiation_round_history();

create trigger influencers_record_negotiation_round_history_update
  after update of quotation, negotiation_rounds, negotiated_rate, negotiation_updated_by
  on public.influencers
  for each row execute function public.record_creator_negotiation_round_history();

-- Best-effort, idempotent backfill from the current JSON and work snapshots.
-- Do not invent missing historical turns; preserve manually corrected rows.
insert into creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, price, event_type, decision, decision_note,
   offer_by, actor_id, recorded_at, sender_type, recipient_type, recipient_employee_id, recipient_name)
select w.id, w.legacy_influencer_id, w.team_counter_price, 'creator_counter',
       concat_ws(' / ', w.founder_decision_type, w.founder_decision, w.team_response_status),
       w.team_response_note, 'Creator', w.team_response_by, now(), 'creator', 'founder', null, 'Founder'
from creator_works w
where w.legacy_influencer_id is not null and w.team_response_status = 'countered'
  and w.team_counter_price is not null
  and not exists (select 1 from creator_negotiation_round_history h
    where h.creator_work_id = w.id and h.price = w.team_counter_price
      and (h.event_type = 'creator_counter' or h.offer_by ilike 'Creator%to Founder%'));

insert into creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, price, event_type, decision, decision_note,
   offer_by, actor_id, recorded_at, sender_type, recipient_type, recipient_employee_id, recipient_name)
select w.id, w.legacy_influencer_id, w.founder_offer_price, 'founder_offer',
       concat_ws(' / ', w.founder_decision_type, w.founder_decision, w.team_response_status),
       coalesce(w.founder_renegotiation_reason, w.founder_decision_note), 'Founder', w.founder_decision_by,
       now(), 'founder', 'employee', w.assigned_team_member_id, e.employee_name
from creator_works w left join employee_users e on e.id = w.assigned_team_member_id
where w.legacy_influencer_id is not null and w.team_response_status = 'pending'
  and w.founder_offer_price is not null
  and not exists (select 1 from creator_negotiation_round_history h
    where h.creator_work_id = w.id and h.price = w.founder_offer_price
      and (h.event_type = 'founder_offer' or h.offer_by ilike 'Founder%'));

insert into creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, quotation_number, price, status, event_type,
   offer_by, actor_id, recorded_at, sender_type, recipient_type, recipient_employee_id, recipient_name)
select w.id, i.id, (r.value->>'quotation_number')::integer,
       nullif(r.value->>'price', '')::numeric(12,2), r.value->>'status', 'saved',
       'Creator', nullif(r.value->>'actor_id', '')::uuid, now(), 'creator', 'employee',
       w.assigned_team_member_id, e.employee_name
from influencers i join creator_works w on w.legacy_influencer_id = i.id
cross join lateral jsonb_array_elements(case when jsonb_typeof(i.negotiation_rounds) = 'array'
  then i.negotiation_rounds else '[]'::jsonb end) r(value)
left join employee_users e on e.id = w.assigned_team_member_id
where r.value->>'quotation_number' ~ '^[0-9]+$'
  and not exists (select 1 from creator_negotiation_round_history h
    where h.creator_work_id = w.id and h.quotation_number = (r.value->>'quotation_number')::integer
      and h.price is not distinct from nullif(r.value->>'price', '')::numeric(12,2));

insert into creator_negotiation_round_history
  (creator_work_id, legacy_influencer_id, price, event_type, offer_by, recorded_at,
   sender_type, recipient_type, recipient_name)
select w.id, i.id, i.negotiated_rate, 'legacy_current_rate', 'Previously recorded rate', now(),
       'unknown', 'creator', 'Creator'
from influencers i join creator_works w on w.legacy_influencer_id = i.id
where i.negotiated_rate is not null
  and i.negotiated_rate is distinct from i.accepted_quotation_price
  and not exists (select 1 from creator_negotiation_round_history h
    where h.creator_work_id = w.id and h.price = i.negotiated_rate
      and h.event_type in ('employee_offer', 'legacy_current_rate'));

commit;
