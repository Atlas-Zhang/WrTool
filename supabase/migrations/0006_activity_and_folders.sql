create table if not exists public.draft_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.articles
  add column if not exists folder_id uuid references public.draft_folders(id) on delete set null;

create table if not exists public.writing_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  article_id uuid references public.articles(id) on delete set null,
  event_type text not null check (event_type in ('article_created', 'article_updated', 'article_archived', 'article_restored')),
  word_delta integer not null default 0,
  image_delta integer not null default 0,
  article_delta integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.writing_activity (user_id, article_id, event_type, word_delta, image_delta, article_delta, created_at)
select user_id, id, 'article_created', word_count, image_count, 1, created_at
from public.articles
where not exists (
  select 1 from public.writing_activity
  where writing_activity.article_id = articles.id
    and writing_activity.event_type = 'article_created'
);

create index if not exists draft_folders_user_updated_idx on public.draft_folders(user_id, updated_at desc);
create index if not exists articles_folder_idx on public.articles(folder_id);
create index if not exists writing_activity_user_created_idx on public.writing_activity(user_id, created_at desc);
create index if not exists writing_activity_article_created_idx on public.writing_activity(article_id, created_at desc);

alter table public.draft_folders enable row level security;
alter table public.writing_activity enable row level security;

drop policy if exists "Users can select own draft folders" on public.draft_folders;
create policy "Users can select own draft folders"
on public.draft_folders for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own draft folders" on public.draft_folders;
create policy "Users can insert own draft folders"
on public.draft_folders for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own draft folders" on public.draft_folders;
create policy "Users can update own draft folders"
on public.draft_folders for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can delete own draft folders" on public.draft_folders;
create policy "Users can delete own draft folders"
on public.draft_folders for delete
using (auth.uid() = user_id);

drop policy if exists "Users can select own writing activity" on public.writing_activity;
create policy "Users can select own writing activity"
on public.writing_activity for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own writing activity" on public.writing_activity;
create policy "Users can insert own writing activity"
on public.writing_activity for insert
with check (
  auth.uid() = user_id
  and (
    article_id is null
    or exists (
      select 1 from public.articles
      where articles.id = writing_activity.article_id
        and articles.user_id = auth.uid()
    )
  )
);

drop policy if exists "Users can update own articles" on public.articles;
create policy "Users can update own articles"
on public.articles for update
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and (
    folder_id is null
    or exists (
      select 1 from public.draft_folders
      where draft_folders.id = articles.folder_id
        and draft_folders.user_id = auth.uid()
    )
  )
);

drop policy if exists "Users can delete own draft articles" on public.articles;
create policy "Users can delete own draft articles"
on public.articles for delete
using (auth.uid() = user_id and status = 'draft');
