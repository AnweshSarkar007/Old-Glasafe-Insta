-- Restrict the balance projection to the authenticated service-role boundary.
-- Applied to GLASAFE as migration creator_restrict_creator_payable_balances (20261217113056).
begin;

revoke all on public.creator_payable_balances from public, anon, authenticated, service_role;
grant select on public.creator_payable_balances to service_role;

commit;
