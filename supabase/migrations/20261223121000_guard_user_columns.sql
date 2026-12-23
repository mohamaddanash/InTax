-- Signed-in users may update their own row in public.users (policy users_update),
-- so through the Data API they could also change their own role, firm, firm role,
-- token limit or points. This trigger stops that: outside admins and the server
-- (service role), only name, display_name and locale can change.
-- The API already makes those other changes with the service role, or as an admin.

create or replace function public.guard_user_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and not coalesce(public.is_admin(), false) then
    if new.id is distinct from old.id
      or new.email is distinct from old.email
      or new.role is distinct from old.role
      or new.firm_id is distinct from old.firm_id
      or new.firm_role is distinct from old.firm_role
      or new.monthly_token_limit is distinct from old.monthly_token_limit
      or new.used_points is distinct from old.used_points
      or new.created_at is distinct from old.created_at
    then
      raise exception 'You can only change your name, display name and language.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_user_columns on public.users;
create trigger guard_user_columns
  before update on public.users
  for each row execute function public.guard_user_columns();
