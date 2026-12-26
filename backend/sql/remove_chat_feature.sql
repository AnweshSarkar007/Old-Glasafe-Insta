-- Permanently removes the global Chat feature's stored data and schema.
-- Apply manually in Supabase only after the app release that removes Chat
-- routes is deployed. This does not touch GlaTask tables, RPCs, roles, events,
-- or notifications.
--
-- Chat attachment files are stored in Supabase Storage under
-- `chat-attachments/` in the shared GlasafeOPS bucket (or the configured
-- CHAT_ATTACHMENT_BUCKET). Delete those through the Storage API separately;
-- do not delete storage.objects rows or drop the shared bucket.
--
-- This is destructive and irreversible: it permanently deletes Chat messages,
-- task assignments, completed-task history, conversations, and memberships.

begin;

drop function if exists public.send_chat_message(uuid, uuid, text);
drop function if exists public.get_chat_unread_counts(uuid);
drop function if exists public.complete_chat_task(uuid, uuid);
drop function if exists public.complete_chat_task(uuid, uuid, text);
drop function if exists public.acknowledge_chat_task(uuid, uuid);

drop table if exists public.chat_messages cascade;
drop table if exists public.chat_hidden_conversations cascade;
drop table if exists public.chat_completed_tasks cascade;
drop table if exists public.chat_conversation_members cascade;
drop table if exists public.chat_conversations cascade;

commit;
