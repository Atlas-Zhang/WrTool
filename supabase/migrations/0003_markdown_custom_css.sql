alter table public.themes
  add column if not exists markdown_css text not null default '';
