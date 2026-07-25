alter table public.article_images
  alter column article_id drop not null;

create table if not exists public.article_image_links (
  image_id uuid not null references public.article_images(id) on delete cascade,
  article_id uuid not null references public.articles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (image_id, article_id)
);

insert into public.article_image_links (image_id, article_id, user_id, created_at)
select id, article_id, user_id, created_at
from public.article_images
where article_id is not null
on conflict do nothing;

create index if not exists article_images_user_created_idx on public.article_images(user_id, created_at desc);
create index if not exists article_image_links_user_created_idx on public.article_image_links(user_id, created_at desc);
create index if not exists article_image_links_article_idx on public.article_image_links(article_id);

alter table public.article_image_links enable row level security;

drop policy if exists "Users can insert own article images" on public.article_images;
create policy "Users can insert own article images"
on public.article_images for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can delete unlinked own article images" on public.article_images;
create policy "Users can delete unlinked own article images"
on public.article_images for delete
using (
  auth.uid() = user_id
  and not exists (
    select 1 from public.article_image_links
    where article_image_links.image_id = article_images.id
  )
);

drop policy if exists "Users can select own article image links" on public.article_image_links;
create policy "Users can select own article image links"
on public.article_image_links for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own article image links" on public.article_image_links;
create policy "Users can insert own article image links"
on public.article_image_links for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.article_images
    where article_images.id = article_image_links.image_id
      and article_images.user_id = auth.uid()
  )
  and exists (
    select 1 from public.articles
    where articles.id = article_image_links.article_id
      and articles.user_id = auth.uid()
  )
);

drop policy if exists "Users can delete own article image links" on public.article_image_links;
create policy "Users can delete own article image links"
on public.article_image_links for delete
using (auth.uid() = user_id);

drop policy if exists "Users can delete own article image objects" on storage.objects;
create policy "Users can delete own article image objects"
on storage.objects for delete
using (
  bucket_id = 'article-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);
