create extension if not exists pgcrypto;

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled',
  content text not null default '',
  status text not null default 'draft' check (status in ('draft', 'archived')),
  word_count integer not null default 0,
  image_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.draft_snapshots (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null,
  word_count integer not null default 0,
  image_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.article_images (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  public_url text not null,
  alt_text text not null default '',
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
  markdown_css text not null default '',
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

create table if not exists public.markdown_style_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  css text not null default '',
  font_family text,
  font_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists articles_user_status_updated_idx on public.articles(user_id, status, updated_at desc);
create index if not exists draft_snapshots_article_created_idx on public.draft_snapshots(article_id, created_at desc);
create index if not exists article_images_article_created_idx on public.article_images(article_id, created_at desc);
create index if not exists audit_logs_user_created_idx on public.audit_logs(user_id, created_at desc);
create index if not exists markdown_style_templates_user_updated_idx on public.markdown_style_templates(user_id, updated_at desc);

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

drop trigger if exists markdown_style_templates_set_updated_at on public.markdown_style_templates;
create trigger markdown_style_templates_set_updated_at
before update on public.markdown_style_templates
for each row execute function public.set_updated_at();

alter table public.articles enable row level security;
alter table public.draft_snapshots enable row level security;
alter table public.article_images enable row level security;
alter table public.themes enable row level security;
alter table public.audit_logs enable row level security;
alter table public.markdown_style_templates enable row level security;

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

create policy "Users can select own draft snapshots"
on public.draft_snapshots for select
using (auth.uid() = user_id);

create policy "Users can insert own draft snapshots"
on public.draft_snapshots for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.articles
    where articles.id = draft_snapshots.article_id
      and articles.user_id = auth.uid()
  )
);

create policy "Users can select own article images"
on public.article_images for select
using (auth.uid() = user_id);

create policy "Users can insert own article images"
on public.article_images for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.articles
    where articles.id = article_images.article_id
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

create policy "Users can select own markdown style templates"
on public.markdown_style_templates for select
using (auth.uid() = user_id);

create policy "Users can insert own markdown style templates"
on public.markdown_style_templates for insert
with check (auth.uid() = user_id);

create policy "Users can update own markdown style templates"
on public.markdown_style_templates for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('article-images', 'article-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('theme-fonts', 'theme-fonts', true)
on conflict (id) do nothing;

create policy "Users can upload own article images"
on storage.objects for insert
with check (
  bucket_id = 'article-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users can read own article images"
on storage.objects for select
using (
  bucket_id = 'article-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users can upload own theme fonts"
on storage.objects for insert
with check (
  bucket_id = 'theme-fonts'
  and auth.uid()::text = (storage.foldername(name))[1]
);

create policy "Users can read own theme fonts"
on storage.objects for select
using (
  bucket_id = 'theme-fonts'
  and auth.uid()::text = (storage.foldername(name))[1]
);
