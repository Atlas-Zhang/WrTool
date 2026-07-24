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

create index if not exists markdown_style_templates_user_updated_idx
on public.markdown_style_templates(user_id, updated_at desc);

drop trigger if exists markdown_style_templates_set_updated_at on public.markdown_style_templates;
create trigger markdown_style_templates_set_updated_at
before update on public.markdown_style_templates
for each row execute function public.set_updated_at();

alter table public.markdown_style_templates enable row level security;

drop policy if exists "Users can select own markdown style templates" on public.markdown_style_templates;
create policy "Users can select own markdown style templates"
on public.markdown_style_templates for select
using (auth.uid() = user_id);

drop policy if exists "Users can insert own markdown style templates" on public.markdown_style_templates;
create policy "Users can insert own markdown style templates"
on public.markdown_style_templates for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own markdown style templates" on public.markdown_style_templates;
create policy "Users can update own markdown style templates"
on public.markdown_style_templates for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('theme-fonts', 'theme-fonts', true)
on conflict (id) do nothing;

drop policy if exists "Users can upload own theme fonts" on storage.objects;
create policy "Users can upload own theme fonts"
on storage.objects for insert
with check (
  bucket_id = 'theme-fonts'
  and auth.uid()::text = (storage.foldername(name))[1]
);

drop policy if exists "Users can read own theme fonts" on storage.objects;
create policy "Users can read own theme fonts"
on storage.objects for select
using (
  bucket_id = 'theme-fonts'
  and auth.uid()::text = (storage.foldername(name))[1]
);
