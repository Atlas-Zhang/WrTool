alter table public.articles
  alter column content type text using trim(both '"' from content::text),
  alter column content set default '',
  add column if not exists word_count integer not null default 0,
  add column if not exists image_count integer not null default 0;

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

create index if not exists draft_snapshots_article_created_idx on public.draft_snapshots(article_id, created_at desc);
create index if not exists article_images_article_created_idx on public.article_images(article_id, created_at desc);

alter table public.draft_snapshots enable row level security;
alter table public.article_images enable row level security;

drop policy if exists "Users can select own draft snapshots" on public.draft_snapshots;
create policy "Users can select own draft snapshots"
on public.draft_snapshots for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own draft snapshots" on public.draft_snapshots;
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

drop policy if exists "Users can select own article images" on public.article_images;
create policy "Users can select own article images"
on public.article_images for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own article images" on public.article_images;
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

insert into storage.buckets (id, name, public)
values ('article-images', 'article-images', true)
on conflict (id) do nothing;

drop policy if exists "Users can upload own article images" on storage.objects;
create policy "Users can upload own article images"
on storage.objects for insert
with check (
  bucket_id = 'article-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);

drop policy if exists "Users can read own article images" on storage.objects;
create policy "Users can read own article images"
on storage.objects for select
using (
  bucket_id = 'article-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);
