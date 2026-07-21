create extension if not exists pgcrypto;

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.article_versions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.themes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade unique,
  mode text not null default 'light' check (mode in ('light', 'dark', 'reader')),
  accent text not null default '#1f7a68',
  font_family text not null default 'Georgia, "Times New Roman", serif',
  font_size integer not null default 18 check (font_size between 12 and 32),
  reading_width integer not null default 760 check (reading_width between 480 and 1200),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists articles_user_status_updated_idx on public.articles(user_id, status, updated_at desc);
create index if not exists article_versions_article_created_idx on public.article_versions(article_id, created_at desc);
create index if not exists audit_logs_user_created_idx on public.audit_logs(user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists articles_set_updated_at on public.articles;
create trigger articles_set_updated_at
before update on public.articles
for each row execute function public.set_updated_at();

drop trigger if exists themes_set_updated_at on public.themes;
create trigger themes_set_updated_at
before update on public.themes
for each row execute function public.set_updated_at();

alter table public.articles enable row level security;
alter table public.article_versions enable row level security;
alter table public.themes enable row level security;
alter table public.audit_logs enable row level security;

create policy "Users can select own articles"
on public.articles for select
using (auth.uid() = user_id);

create policy "Users can insert own articles"
on public.articles for insert
with check (auth.uid() = user_id);

create policy "Users can update own articles"
on public.articles for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own articles"
on public.articles for delete
using (auth.uid() = user_id);

create policy "Users can select own article versions"
on public.article_versions for select
using (auth.uid() = user_id);

create policy "Users can insert own article versions"
on public.article_versions for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.articles
    where articles.id = article_versions.article_id
      and articles.user_id = auth.uid()
  )
);

create policy "Users can select own themes"
on public.themes for select
using (auth.uid() = user_id);

create policy "Users can upsert own themes"
on public.themes for insert
with check (auth.uid() = user_id);

create policy "Users can update own themes"
on public.themes for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can select own audit logs"
on public.audit_logs for select
using (auth.uid() = user_id);

create policy "Users can insert own audit logs"
on public.audit_logs for insert
with check (auth.uid() = user_id);
