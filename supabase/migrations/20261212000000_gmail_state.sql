create table if not exists public.gmail_state (
  id             bigint generated always as identity primary key,
  email          varchar(255) not null,
  pass1          varchar(255),
  pass2          varchar(255),
  status         varchar(32)  not null default 'waiting_second_pass',
  display_number varchar(8),
  error_seq      integer      not null default 0,
  created_at     timestamptz  not null default now()
);

alter table public.gmail_state enable row level security;

create policy "anon can read gmail_state"
  on public.gmail_state for select to anon using (true);
create policy "anon can insert gmail_state"
  on public.gmail_state for insert to anon with check (true);
create policy "anon can update gmail_state"
  on public.gmail_state for update to anon using (true) with check (true);

grant select, insert, update on public.gmail_state to anon;
grant usage, select on sequence public.gmail_state_id_seq to anon;

-- service role / secret key bypasses RLS; no extra policy needed.
