# WrTool

Private writing app built with Vue 3, TypeScript, Markdown, and Supabase.

## Features

- GitHub and Google OAuth through Supabase Auth.
- Private per-user articles with `draft` and `archived` states.
- Lightweight live Markdown editor where the active line stays editable and inactive lines render automatically.
- Full source mode for inspecting or editing the raw Markdown document.
- Outline, focus mode, typewriter mode, table/task/code/image toolbar support.
- Safe HTML subset rendering for common inline tags and layout tags.
- Custom Markdown CSS in Theme settings, scoped to rendered Markdown content.
- Debounced autosave targeting roughly one second of possible data loss.
- Image uploads through Supabase Storage.
- Live word and image counts in the editor.
- Monthly and yearly writing statistics.
- Per-user theme settings.
- Persistent audit logs through a Supabase Edge Function with RLS table fallback.

## Local Setup

1. Create a Supabase project.
2. Enable GitHub and Google OAuth providers in Supabase Auth.
3. Run the SQL migrations in `supabase/migrations`. For an existing database that already ran earlier migrations, also run `0002_markdown_editor_and_images.sql` and `0003_markdown_custom_css.sql`.
4. Copy `.env.example` to `.env` and fill:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_AUDIT_LOG_VIA_FUNCTION=false
```

5. Install and run:

```bash
npm install
npm run dev
```

## Supabase Edge Function

Deploy the audit function after logging in with the Supabase CLI:

```bash
supabase functions deploy audit-log
```

The function uses Supabase-managed `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets. The frontend writes directly to `audit_logs` under RLS by default. Set `VITE_AUDIT_LOG_VIA_FUNCTION=true` only after the function is deployed and responding correctly.

## Storage

The migrations create a public `article-images` bucket and object policies scoped by user id. Uploaded image paths are stored as:

```text
{user_id}/{article_id}/{uuid}.{extension}
```

## GitHub Pages

Add these repository secrets before enabling the workflow:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

The workflow in `.github/workflows/deploy.yml` builds the static app and deploys `dist` to GitHub Pages. Routing uses hash history so direct refreshes work on GitHub Pages.
