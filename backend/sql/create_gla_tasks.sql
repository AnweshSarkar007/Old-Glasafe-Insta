-- GlaTask schema for a fresh installation. For existing installations, apply
-- migrations/20261207_gla_task_workflow.sql instead; never rerun this file there.
-- All writes go through service_role-only functions after API authorization.

begin;

alter table public.employee_users
  add column if not exists gla_task_role text,
  add column if not exists gla_task_categories text[] not null default '{}',
  add column if not exists gla_task_display_name text;

alter table public.employee_users drop constraint if exists employee_users_gla_task_role_check;
alter table public.employee_users add constraint employee_users_gla_task_role_check
  check (gla_task_role in ('EMPLOYEE', 'MANAGER', 'ADMIN'));
alter table public.employee_users drop constraint if exists employee_users_gla_task_categories_check;
alter table public.employee_users add constraint employee_users_gla_task_categories_check
  check (gla_task_categories <@ array['E-Commerce','Performance','Socials','Operations','Technology','Founders Office']::text[]);

create table if not exists public.gla_task_manager_memberships (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references public.employee_users(id),
  employee_id uuid not null references public.employee_users(id),
  team_key text not null check (team_key ~ '^[a-z0-9_]+$'),
  source_division text not null,
  source_team text not null,
  category text check (category is null or category in ('E-Commerce','Performance','Socials','Operations','Technology')),
  is_active boolean not null default true,
  source_sheet text,
  source_row integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gla_task_membership_not_self check (manager_id <> employee_id),
  constraint gla_task_membership_unique unique (manager_id, employee_id, team_key)
);
create index if not exists gla_task_memberships_employee_idx
  on public.gla_task_manager_memberships (employee_id, category) where is_active;
create index if not exists gla_task_memberships_manager_idx
  on public.gla_task_manager_memberships (manager_id, category, employee_id) where is_active;

create table if not exists public.gla_tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  task_giver_id uuid not null references public.employee_users(id),
  assigned_to uuid not null references public.employee_users(id),
  approver_id uuid references public.employee_users(id),
  assignment_membership_id uuid references public.gla_task_manager_memberships(id),
  category text check (category is null or category in ('E-Commerce','Performance','Socials','Operations','Technology')),
  task_name text not null check (length(trim(task_name)) between 1 and 50),
  task_link text,
  submission_deadline timestamptz,
  original_deadline_at timestamptz,
  time_needed_minutes integer check (time_needed_minutes is null or time_needed_minutes between 1 and 7200),
  original_time_needed_minutes integer check (original_time_needed_minutes is null or original_time_needed_minutes between 1 and 7200),
  status text not null default 'not_started' check (status in ('not_started','in_progress','waiting_approval','needs_changes','completed','cancelled')),
  submitted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  version integer not null default 1 check (version > 0),
  legacy_review_required boolean not null default false,
  creation_request_id uuid,
  constraint gla_tasks_creation_request_unique unique (task_giver_id, creation_request_id)
);
create index if not exists gla_tasks_assignee_created_idx
  on public.gla_tasks (assigned_to, created_at desc);
create index if not exists gla_tasks_category_deadline_idx
  on public.gla_tasks (category, submission_deadline);
create index if not exists gla_tasks_approver_idx
  on public.gla_tasks (approver_id, status, updated_at desc);

create table if not exists public.gla_task_time_sessions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.gla_tasks(id),
  worker_id uuid not null references public.employee_users(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  correction_reason text,
  corrected_by uuid references public.employee_users(id),
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create unique index if not exists gla_task_one_open_session_per_employee
  on public.gla_task_time_sessions (worker_id) where ended_at is null;
create index if not exists gla_task_sessions_task_worker_idx
  on public.gla_task_time_sessions (task_id, worker_id, started_at);

create table if not exists public.gla_task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.gla_tasks(id),
  version integer not null check (version > 0),
  execution_link text,
  proof_text text,
  proof_links jsonb not null default '[]'::jsonb,
  attachment_path text,
  attachment_name text,
  attachment_content_type text,
  attachment_size bigint,
  deadline_at_submission timestamptz,
  request_id uuid not null,
  submitted_by uuid not null references public.employee_users(id),
  submitted_at timestamptz not null default now(),
  decision text check (decision is null or decision in ('approved','changes_requested','superseded')),
  reviewed_by uuid references public.employee_users(id),
  reviewed_at timestamptz,
  feedback text,
  created_at timestamptz not null default now(),
  unique (task_id, version),
  unique (task_id, request_id)
);
alter table public.gla_task_submissions alter column execution_link drop not null;
alter table public.gla_task_submissions add column if not exists proof_text text;
alter table public.gla_task_submissions add column if not exists proof_links jsonb not null default '[]'::jsonb;
alter table public.gla_task_submissions add column if not exists attachment_path text;
alter table public.gla_task_submissions add column if not exists attachment_name text;
alter table public.gla_task_submissions add column if not exists attachment_content_type text;
alter table public.gla_task_submissions add column if not exists attachment_size bigint;
create index if not exists gla_task_submissions_review_idx
  on public.gla_task_submissions (reviewed_by, decision, submitted_at desc);

create table if not exists public.gla_task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references public.gla_tasks(id),
  subject_type text,
  subject_id uuid,
  actor_id uuid not null references public.employee_users(id),
  event_type text not null,
  reason text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  constraint gla_task_event_subject_check check (task_id is not null or subject_id is not null)
);
create index if not exists gla_task_events_task_created_idx
  on public.gla_task_events (task_id, created_at desc);

create table if not exists public.gla_task_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.employee_users(id),
  task_id uuid not null references public.gla_tasks(id),
  notification_type text not null check (notification_type in ('assignment','submission','rework','approval','approval_delegation','reassignment','reopened','planning_change','cancellation','change_request','cancellation_request','comment','deadline_soon','overdue')),
  details jsonb not null default '{}',
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  tab_seen_at timestamptz
);
create index if not exists gla_task_notifications_recipient_idx
  on public.gla_task_notifications (recipient_id, created_at desc);
create index if not exists gla_task_notifications_unread_idx
  on public.gla_task_notifications (recipient_id, created_at desc) where read_at is null;

alter table public.gla_task_manager_memberships enable row level security;
alter table public.gla_tasks enable row level security;
alter table public.gla_task_time_sessions enable row level security;
alter table public.gla_task_submissions enable row level security;
alter table public.gla_task_events enable row level security;
alter table public.gla_task_notifications enable row level security;
revoke all on public.gla_task_manager_memberships, public.gla_tasks,
  public.gla_task_time_sessions, public.gla_task_submissions, public.gla_task_events, public.gla_task_notifications
  from public, anon, authenticated;
revoke all on public.gla_task_manager_memberships, public.gla_tasks,
  public.gla_task_time_sessions, public.gla_task_submissions, public.gla_task_events, public.gla_task_notifications
  from service_role;
grant select on public.gla_task_manager_memberships, public.gla_tasks,
  public.gla_task_time_sessions, public.gla_task_submissions, public.gla_task_events, public.gla_task_notifications
  to service_role;

-- Bootstrap the primary database-configured Admin and record the bootstrap.
do $$
declare v_user public.employee_users%rowtype;
begin
  select * into v_user from public.employee_users
  where id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and lower(email)='anshul@glasafe.com' for update;
  if found and (v_user.gla_task_role is distinct from 'ADMIN' or v_user.gla_task_display_name is distinct from 'Anshul Choukhany') then
    update public.employee_users set gla_task_role='ADMIN',gla_task_categories='{}',gla_task_display_name='Anshul Choukhany' where id=v_user.id;
    insert into public.gla_task_events(subject_type,subject_id,actor_id,event_type,reason,details)
    values('employee',v_user.id,v_user.id,'admin_config_role_bootstrap','Bootstrap the verified primary GlaTask Admin before the audited configuration RPC is available',jsonb_build_object('before',jsonb_build_object('role',v_user.gla_task_role,'display_name',v_user.gla_task_display_name),'after',jsonb_build_object('role','ADMIN','display_name','Anshul Choukhany')));
  end if;
end;
$$;

commit;
