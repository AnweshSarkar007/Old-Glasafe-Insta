-- Apply D6 payment-date semantics and keep linked work state consistent when legacy approval decisions resolve.
begin;

update public.creator_works w
set work_data = to_jsonb(i),
    work_status = case
      when i.quotation_status = 'declined' then 'rejected'
      when i.payment_done_at is not null then 'payment_complete'
      when coalesce(i.payment_invoice_path, '') <> '' then 'payment_pending'
      when i.execution_saved_at is not null then 'execution_complete'
      when coalesce(i.negotiation_completed, false) then 'negotiation_complete'
      when coalesce(i.approach_completed, false) then 'approach_complete'
      else 'not_started'
    end,
    updated_at = now()
from public.influencers i
where w.legacy_influencer_id = i.id;

create or replace function public.sync_creator_work_from_legacy_influencer()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.quotation_status = 'declined' and new.rejected_by is not null then
    perform pg_catalog.set_config('app.creator_actor_id', new.rejected_by::text, true);
  end if;
  update public.creator_works w
  set work_data = to_jsonb(new),
      work_status = case
        when new.quotation_status = 'declined' then 'rejected'
        when new.payment_done_at is not null then 'payment_complete'
        when coalesce(new.payment_invoice_path, '') <> '' then 'payment_pending'
        when new.execution_saved_at is not null then 'execution_complete'
        when coalesce(new.negotiation_completed, false) then 'negotiation_complete'
        when coalesce(new.approach_completed, false) then 'approach_complete'
        else 'not_started'
      end,
      founder_decision = case
        when new.quotation_status = 'declined' then 'rejected'
        when new.negotiation_decision = 'awaiting_founder_confirmation'
          or (new.negotiation_decision = 'above_closing_rate' and new.negotiation_next_action = 'send_request_to_anshul') then 'pending'
        when new.negotiation_decision in ('founder_confirmed', 'team_accepted') then 'approved'
        else w.founder_decision
      end,
      founder_decision_type = case
        when new.quotation_status = 'declined' then w.founder_decision_type
        when new.negotiation_decision = 'awaiting_founder_confirmation'
          or (new.negotiation_decision = 'above_closing_rate' and new.negotiation_next_action = 'send_request_to_anshul') then 'team_counter'
        else w.founder_decision_type
      end,
      founder_decision_by = case when new.quotation_status = 'declined' then new.rejected_by
        when new.negotiation_decision = 'founder_confirmed' then new.founder_confirmed_by else w.founder_decision_by end,
      founder_decision_at = coalesce(new.rejected_at, new.founder_confirmed_at, w.founder_decision_at),
      founder_rejection_reason = coalesce(new.rejection_reason, w.founder_rejection_reason),
      team_response_status = case when new.quotation_status = 'declined' then null else w.team_response_status end,
      team_response_by = case when new.quotation_status = 'declined' then null else w.team_response_by end,
      team_response_at = case when new.quotation_status = 'declined' then null else w.team_response_at end,
      team_response_note = case when new.quotation_status = 'declined' then null else w.team_response_note end,
      team_counter_price = case when new.quotation_status = 'declined' then null else w.team_counter_price end,
      accepted_offer_id = case when new.quotation_status = 'declined' then null else w.accepted_offer_id end,
      negotiation_started = case when new.quotation_status = 'declined' then true else w.negotiation_started end,
      updated_at = now()
  where w.legacy_influencer_id = new.id;

  update public.creator_profiles p
  set relationship_status = case when exists (
        select 1 from public.creator_works active_work
        where active_work.creator_profile_id = p.id
          and active_work.work_status not in ('payment_complete', 'cancelled', 'rejected')
      ) then 'currently_working' else 'previously_worked' end,
      updated_at = now()
  where p.id = (select creator_profile_id from public.creator_works where legacy_influencer_id = new.id);
  return new;
end;
$$;

revoke all on function public.sync_creator_work_from_legacy_influencer() from public, anon, authenticated;

update public.creator_profiles p
set relationship_status = case when exists (
      select 1 from public.creator_works w
      where w.creator_profile_id = p.id
        and w.work_status not in ('payment_complete', 'cancelled', 'rejected')
    ) then 'currently_working' else 'previously_worked' end,
    updated_at = now();

commit;
