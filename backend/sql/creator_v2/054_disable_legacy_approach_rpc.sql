-- The linked-work Approach flow uses submit_creator_work_approach_normalized.
-- Remove direct service-role execution of the older table-writing RPC.
revoke all on function public.submit_creator_work_approach(uuid, uuid, integer)
  from public, anon, authenticated, service_role;
