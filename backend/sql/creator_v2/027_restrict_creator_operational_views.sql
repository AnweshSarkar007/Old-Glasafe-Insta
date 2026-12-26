-- Restrict Creator operational and reconciliation views to the server service role.
-- Applied to GLASAFE as migration creator_restrict_creator_operational_views (20261217113143).
begin;

revoke all on public.creator_content_unit_status,
  public.creator_work_content_status,
  public.creator_legacy_rights_reconciliation
from public, anon, authenticated, service_role;

grant select on public.creator_content_unit_status,
  public.creator_work_content_status,
  public.creator_legacy_rights_reconciliation
to service_role;

commit;
