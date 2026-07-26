alter table public.draft_folders
  add column if not exists parent_id uuid references public.draft_folders(id) on delete cascade;

create index if not exists draft_folders_parent_idx on public.draft_folders(parent_id);

drop policy if exists "Users can insert own draft folders" on public.draft_folders;
create policy "Users can insert own draft folders"
on public.draft_folders for insert
with check (
  auth.uid() = user_id
  and (
    parent_id is null
    or exists (
      select 1 from public.draft_folders parent
      where parent.id = draft_folders.parent_id
        and parent.user_id = auth.uid()
    )
  )
);

drop policy if exists "Users can update own draft folders" on public.draft_folders;
create policy "Users can update own draft folders"
on public.draft_folders for update
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and (
    parent_id is null
    or exists (
      select 1 from public.draft_folders parent
      where parent.id = draft_folders.parent_id
        and parent.user_id = auth.uid()
    )
  )
);
