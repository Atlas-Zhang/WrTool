alter table public.articles
  add column if not exists deleted_at timestamptz;

create index if not exists articles_user_deleted_idx on public.articles(user_id, deleted_at);

drop policy if exists "Users can delete own draft articles" on public.articles;
create policy "Users can permanently delete own soft-deleted drafts"
on public.articles for delete
using (auth.uid() = user_id and status = 'draft' and deleted_at is not null);
