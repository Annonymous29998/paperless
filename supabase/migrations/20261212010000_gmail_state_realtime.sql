-- Stream public.gmail_state changes over Supabase Realtime.
alter table public.gmail_state replica identity full;
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'gmail_state'
  ) then
    alter publication supabase_realtime add table public.gmail_state;
  end if;
end $$;
