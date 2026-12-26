-- Apply manually in GLASAFE Supabase after creator_negotiation_round_history.sql.
-- Remove the obsolete overlapping trigger found in production, then align the
-- remaining decision-history trigger function with the history table contract.
begin;

drop trigger if exists creator_negotiation_decision_history on public.creator_works;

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

commit;
