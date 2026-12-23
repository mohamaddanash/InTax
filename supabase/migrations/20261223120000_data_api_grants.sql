-- Lets the app read and write the public tables through Supabase's Data API.
--
-- The tables were created without grants for the API roles, so every request
-- from the app (even with the service role key) got "permission denied" (HTTP 403).
-- Row-level security stays on for every table, so signed-in users still only
-- see the rows their policies allow. anon gets nothing: public endpoints use
-- the service role on the server.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.chunks, public.citations, public.conversations, public.eval_questions,
  public.feedback, public.firms, public.invitations, public.messages,
  public.packages, public.purchases, public.source_documents, public.staff,
  public.token_ledger, public.uploads, public.usage_events, public.users
  to authenticated, service_role;

-- A security_invoker view, so token_ledger's row-level security still applies.
grant select on public.token_balances to authenticated, service_role;

-- Tables created later get the same access.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
