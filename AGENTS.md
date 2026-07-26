# AGENTS.md

## Project Goal

Build a private writing website deployed as a static Vue app on GitHub Pages, with Supabase providing Auth, PostgreSQL persistence, Row Level Security, and Edge Functions.

## Architecture Decisions

- Frontend: Vite, Vue 3, TypeScript.
- Styling: CSS variables and component-scoped styles.
- Editor: lightweight live Markdown editor; the active line shows source text while inactive lines render Markdown/allowed HTML. Full source mode remains available.
- Theme settings include user-provided Markdown CSS scoped to rendered Markdown content.
- Theme settings support saved Markdown style templates and uploaded fonts through Supabase Storage.
- Markdown CSS editing should remain lightweight, with line numbers, formatting, and basic highlighting rather than a large editor dependency.
- HTML rendering is limited to a safe tag and attribute subset; never allow scripts or event handler attributes.
- Auth: Supabase OAuth only, with GitHub and Google providers enabled.
- Persistence: Supabase Postgres with RLS. Users can only read and write their own records.
- Server-side logic: Supabase Edge Functions where protected logic or secrets are required.
- Logging: persist audit events in a Supabase `audit_logs` table, scoped per user.
- Deployment: GitHub Pages for the static frontend; GitHub Actions for CI/deploy.

## Security Rules

- Never expose database URLs, passwords, service-role keys, or direct Postgres credentials in frontend code.
- Frontend may use only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Sensitive values belong in GitHub repository secrets or Supabase function secrets.
- Database authorization must be enforced through Supabase RLS policies, not only frontend checks.

## Git Workflow

- The repository must be initialized before implementation work.
- Commit after every coherent change that updates code, static assets, schema, or documentation.
- Do not combine unrelated feature work in the same commit.

## Current Product Scope

- Private authenticated notes/articles.
- Every logged-in user can read and write only their own content.
- Article states: `draft` and `archived`.
- Article list, archive list, image gallery, live Markdown editor, outline, focus/typewriter modes, Markdown source mode, daily/monthly/yearly statistics, year-filtered heatmap, and theme settings.
- Image insertion supports local files, camera capture, gallery reuse, and clipboard paste uploads.
- Writing statistics use immutable `writing_activity` rows; heatmap days must not be recomputed from mutable article `updated_at`.
- Draft folders are nested and shown as a file tree for draft/archive organization; drafts can be deleted, archived articles remain editable/restorable, and articles can be moved by drag-and-drop.
- Automatic debounced draft persistence with low-frequency background snapshots.
- Active edits are buffered immediately in `localStorage`; remote autosave must not overwrite local title/content while the user is still typing.

## Out of Scope for the First Version

- Public article publishing.
- Password login.
- Comments.
- Multi-user collaboration on one document.
- Full-text search.
