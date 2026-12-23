-- Private storage buckets used by the API. NOT applied yet: review, then run it
-- in the Supabase SQL editor (or `supabase db push`).
-- Only the server touches these buckets, with the service role, so no storage
-- policies are needed: signed-in users can't read them directly.

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('uploads', 'uploads', false, 10485760),      -- files users attach to questions (10 MB)
  ('documents', 'documents', false, 52428800)   -- tax laws, circulars and forms (50 MB)
on conflict (id) do nothing;
