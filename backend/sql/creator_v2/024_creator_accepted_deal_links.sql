-- Make accepted deals first-class work records while retaining immutable offer rounds.
-- Applied to GLASAFE as migration 20261217112002 (creator_accepted_deal_links).
-- Depends on creator_v2/004, 022 and 023.
begin;

lock table public.creator_works, public.creator_accepted_deals, public.creator_payables
  in share row exclusive mode;

alter table public.creator_works
  add column if not exists accepted_deal_id uuid;
alter table public.creator_payables
  add column if not exists accepted_deal_id uuid;

create unique index if not exists creator_accepted_deals_id_work_uidx
  on public.creator_accepted_deals (id, creator_work_id);

-- Carry forward only exact, itemized, conflict-free legacy links. Other imported
-- deals remain visible in reconciliation and do not acquire settlement access.
update public.creator_works w
set accepted_deal_id = d.id
from public.creator_accepted_deals d
where d.creator_work_id = w.id
  and d.is_current
  and d.transfer_reconciliation_status = 'linked'
  and d.amount_status = 'known'
  and d.allocation_status = 'itemized'
  and d.accepted_offer_id = w.accepted_offer_id
  and w.accepted_deal_id is null;

update public.creator_payables p
set accepted_deal_id = d.id
from public.creator_accepted_deals d
where d.creator_work_id = p.creator_work_id
  and d.is_current
  and d.transfer_reconciliation_status = 'linked'
  and d.amount_status = 'known'
  and d.allocation_status = 'itemized'
  and d.accepted_offer_id = p.accepted_offer_id
  and p.accepted_deal_id is null;

do $$
begin
  if exists (
    select 1 from public.creator_works w
    join public.creator_accepted_deals d on d.id = w.accepted_deal_id
    where d.creator_work_id <> w.id
  ) then raise exception 'A work points to an accepted deal belonging to another work'; end if;
  if exists (
    select 1 from public.creator_payables p
    join public.creator_accepted_deals d on d.id = p.accepted_deal_id
    where d.creator_work_id <> p.creator_work_id
  ) then raise exception 'A payable points to an accepted deal belonging to another work'; end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'creator_works_accepted_deal_work_fkey') then
    alter table public.creator_works add constraint creator_works_accepted_deal_work_fkey
      foreign key (accepted_deal_id, id)
      references public.creator_accepted_deals (id, creator_work_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'creator_payables_accepted_deal_work_fkey') then
    alter table public.creator_payables add constraint creator_payables_accepted_deal_work_fkey
      foreign key (accepted_deal_id, creator_work_id)
      references public.creator_accepted_deals (id, creator_work_id) on delete restrict;
  end if;
end;
$$;

create index if not exists creator_works_accepted_deal_idx
  on public.creator_works (accepted_deal_id) where accepted_deal_id is not null;
create index if not exists creator_payables_accepted_deal_idx
  on public.creator_payables (accepted_deal_id, status, created_at)
  where accepted_deal_id is not null;

-- Populate a deal whenever a work enters accepted state through native or
-- compatibility responses. The offer row remains the negotiation evidence;
-- this row stores the accepted terms and their explicit allocation.
create or replace function public.capture_creator_accepted_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  offer_row public.creator_offers%rowtype;
  deal_row public.creator_accepted_deals%rowtype;
  actor_text text;
  actor_id uuid;
  recorded_at timestamptz := now();
begin
  if new.team_response_status = 'countered' and old.team_response_status is distinct from 'countered' then
    if exists (select 1 from public.creator_payables
      where creator_work_id = old.id and status not in ('rejected', 'invalidated')) then
      raise exception using errcode = '23514', message = 'Accepted terms cannot change after a payable has been started';
    end if;
    update public.creator_accepted_deals
    set is_current = false, superseded_at = recorded_at
    where creator_work_id = old.id and is_current;
    new.accepted_deal_id := null;
    return new;
  end if;

  if new.team_response_status = 'accepted'
     and (old.team_response_status is distinct from 'accepted'
       or old.accepted_offer_id is distinct from new.accepted_offer_id) then
    if new.accepted_offer_id is null then
      raise exception using errcode = '23514', message = 'An accepted offer round is required';
    end if;
    if exists (select 1 from public.creator_payables
      where creator_work_id = old.id and status not in ('rejected', 'invalidated')) then
      raise exception using errcode = '23514', message = 'Accepted terms cannot change after a payable has been started';
    end if;
    select * into offer_row from public.creator_offers
    where id = new.accepted_offer_id and creator_work_id = new.id
    for update;
    if not found or offer_row.total_amount is null or offer_row.content_amount is null
       or offer_row.total_amount is distinct from new.founder_offer_price then
      raise exception using errcode = '23514', message = 'The accepted offer must have a matching total and an evidenced creator allocation';
    end if;

    actor_id := new.team_response_by;
    if actor_id is null then
      actor_text := nullif(current_setting('app.creator_actor_id', true), '');
      if actor_text is not null then actor_id := actor_text::uuid; end if;
    end if;
    if actor_id is null or not exists (select 1 from public.employee_users where id = actor_id and is_active) then
      raise exception using errcode = '42501', message = 'Accepted deal actor must be an active employee';
    end if;

    update public.creator_accepted_deals
    set is_current = false, superseded_at = recorded_at
    where creator_work_id = new.id and is_current;
    insert into public.creator_accepted_deals (
      creator_work_id, accepted_offer_id, source_kind, source_record_id,
      accepted_total, creator_amount, ad_rights_amount, amount_status,
      allocation_status, transfer_reconciliation_status, accepted_at,
      accepted_by, source_snapshot
    ) values (
      new.id, offer_row.id, 'native', 'native-accepted-offer:' || offer_row.id::text,
      offer_row.total_amount, offer_row.content_amount, coalesce(offer_row.ad_rights_amount, 0),
      'known', 'itemized', 'native_accepted', recorded_at, actor_id,
      jsonb_build_object('offer_id', offer_row.id, 'round_number', offer_row.round_number,
        'offer_party', offer_row.offer_party, 'pricing_mode', offer_row.pricing_mode,
        'content_amount', offer_row.content_amount, 'ad_rights_amount', offer_row.ad_rights_amount,
        'total_amount', offer_row.total_amount, 'accepted_by', actor_id,
        'accepted_at', recorded_at, 'offer_terms', offer_row.terms_snapshot)
    ) returning * into deal_row;
    new.accepted_deal_id := deal_row.id;
    return new;
  end if;

  if new.accepted_offer_id is null and old.accepted_offer_id is not null then
    new.accepted_deal_id := null;
  end if;
  return new;
end;
$$;

drop trigger if exists creator_work_capture_accepted_deal on public.creator_works;
create trigger creator_work_capture_accepted_deal
before update of team_response_status, accepted_offer_id on public.creator_works
for each row execute function public.capture_creator_accepted_deal();

revoke all on function public.capture_creator_accepted_deal() from public, anon, authenticated, service_role;
comment on column public.creator_works.accepted_deal_id is
  'Current immutable accepted commercial terms; creator_offers remains negotiation-round history.';
comment on column public.creator_payables.accepted_deal_id is
  'Accepted-deal link retained alongside offer-round evidence for settlement migration.';

commit;
