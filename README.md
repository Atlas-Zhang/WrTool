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
- Markdown style templates can be saved, applied, and paired with uploaded custom fonts.
- Markdown CSS editor includes line numbers, basic syntax highlighting, and one-click formatting.
- Debounced autosave targeting roughly one second of possible data loss.
- Local draft buffering in `localStorage` plus debounced remote saves to avoid losing active edits during network latency.
- Image uploads through Supabase Storage with local file, camera capture, gallery reuse, and clipboard paste flows.
- Gallery view for browsing historical uploads, filtering by month, previewing links to articles, and deleting unlinked images.
- Live word and image counts in the editor.
- Daily, monthly, and yearly writing activity statistics with immutable word/image/article deltas, GitHub-style heatmap detail panel, and year switching.
- Tree-style draft folders for organizing drafts and archived articles, with drag-and-drop article moves.
- Draft deletion is soft: deleted drafts move to a Trash view where they can be restored or permanently removed.
- Per-user theme settings.
- Persistent audit logs through a Supabase Edge Function with RLS table fallback.

## Local Setup

1. Create a Supabase project.
2. Enable GitHub and Google OAuth providers in Supabase Auth.
3. Run the SQL migrations in `supabase/migrations`. For an existing database that already ran earlier migrations, also run `0002_markdown_editor_and_images.sql`, `0003_markdown_custom_css.sql`, `0004_markdown_style_templates_and_fonts.sql`, `0005_gallery_image_links.sql`, `0006_activity_and_folders.sql`, `0007_nested_folders.sql`, and `0008_soft_delete_articles.sql`.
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

The migrations create public `article-images` and `theme-fonts` buckets with object policies scoped by user id. Uploaded image paths are stored as:

```text
{user_id}/{article_id}/{uuid}.{extension}
```

Standalone gallery uploads are stored as:

```text
{user_id}/gallery/{uuid}.{extension}
```

Image metadata lives in `article_images`; article usage is tracked in `article_image_links` so one uploaded image can be reused by multiple articles.

Writing statistics are stored as immutable rows in `writing_activity`. Existing articles are backfilled once at their original `created_at`; later edits append new delta rows instead of rewriting old heatmap days.

Uploaded font paths are stored as:

```text
{user_id}/{uuid}.{extension}
```

## Markdown CSS Template

```css
h1 {
  font-size: 2.2rem;
  line-height: 1.12;
  margin: 1.4rem 0 0.8rem;
}

h2 {
  font-size: 1.55rem;
  border-bottom: 1px solid var(--border);
  padding-bottom: 0.25rem;
}

p,
li {
  line-height: 1.9;
}

img {
  display: block;
  max-width: 88%;
  margin: 1.2rem auto;
  border-radius: 8px;
}
```

## GitHub Pages

Add these repository secrets before enabling the workflow:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Repository secrets work for every workflow job. If you prefer environment secrets, create/use the `github-pages` environment and add the same two secrets there; the build job is bound to that environment so Vite can read them during `npm run build`.

The workflow in `.github/workflows/deploy.yml` builds the static app and deploys `dist` to GitHub Pages. Routing uses hash history so direct refreshes work on GitHub Pages.

In repository settings, set **Pages > Build and deployment > Source** to **GitHub Actions**. If it is left as "Deploy from a branch", GitHub Pages will serve the repository root `index.html`, which points to `/src/main.ts` and will fail with a 404 in production.

## Supabase OAuth Redirects

In Supabase Dashboard, open **Authentication > URL Configuration** and set:

- **Site URL**: `https://atlas-zhang.github.io/WrTool/`
- **Redirect URLs**:
  - `https://atlas-zhang.github.io/WrTool/`
  - `http://localhost:5173/`

If Supabase redirects to `http://localhost:3000/?code=...`, the production URL is not being accepted and Supabase is falling back to the configured Site URL. The GitHub OAuth App callback URL should remain the Supabase callback URL, for example `https://<project-ref>.supabase.co/auth/v1/callback`.
