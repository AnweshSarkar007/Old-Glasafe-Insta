-- Append after creator_v2/013_creator_work_deadline.sql.
-- Historical status-entry times are unknown unless a later real transition occurs.

alter table public.creator_works
  add column if not exists status_changed_at timestamptz;

create or replace function public.track_creator_work_status_age()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status_changed_at := now();
  elsif new.work_status is distinct from old.work_status
     or new.founder_decision is distinct from old.founder_decision
     or new.team_response_status is distinct from old.team_response_status
     or (new.work_data ->> 'payment_invoice_path') is distinct from (old.work_data ->> 'payment_invoice_path')
     or (new.work_data ->> 'payment_done_at') is distinct from (old.work_data ->> 'payment_done_at') then
    new.status_changed_at := now();
  else
    -- Status age is system maintained and ordinary edits cannot reset it.
    new.status_changed_at := old.status_changed_at;
  end if;
  return new;
end;
$$;

drop trigger if exists creator_works_track_status_age on public.creator_works;
create trigger creator_works_track_status_age
before insert or update on public.creator_works
for each row execute function public.track_creator_work_status_age();

revoke all on function public.track_creator_work_status_age() from public, anon, authenticated, service_role;
