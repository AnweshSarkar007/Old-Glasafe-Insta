-- Avoid duplicate Founder-counter cues and capture accepted Founder offers,
-- which update creator_works without inserting another offer row.
begin;

create or replace function public.capture_creator_offer_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.offer_party <> 'FOUNDER' then
    perform public.record_creator_work_update(new.creator_work_id, 'offer', new.id, new.created_by);
  end if;
  return new;
end;
$$;

create or replace function public.capture_creator_work_acceptance_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.team_response_status is distinct from new.team_response_status
     and new.team_response_status = 'accepted' then
    perform public.record_creator_work_update(new.id, 'team_acceptance', new.id, new.team_response_by);
  end if;
  return new;
end;
$$;
drop trigger if exists creator_work_acceptance_update on public.creator_works;
create trigger creator_work_acceptance_update after update on public.creator_works
for each row execute function public.capture_creator_work_acceptance_update();

commit;
