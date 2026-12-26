-- These SECURITY DEFINER routines are trigger handlers only. Keep trigger
-- execution intact while removing direct RPC execution by exposed API roles.
revoke execute on function public.record_creator_negotiation_decision_history()
  from public, anon, authenticated;

revoke execute on function public.record_creator_negotiation_round_history()
  from public, anon, authenticated;
