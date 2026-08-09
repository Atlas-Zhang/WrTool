export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type ArticleStatus = 'draft' | 'archived'
export type AuditAction =
  | 'article_created'
  | 'article_updated'
  | 'article_archived'
  | 'article_restored'
  | 'article_deleted'
  | 'draft_snapshotted'
  | 'image_uploaded'
  | 'image_deleted'
  | 'folder_deleted'
  | 'folder_renamed'
  | 'theme_updated'
  | 'markdown_template_saved'
  | 'font_uploaded'
  | 'signed_in'

export type ActivityEventType = 'article_created' | 'article_updated' | 'article_archived' | 'article_restored'

export interface Article {
  id: string
  user_id: string
  folder_id: string | null
  title: string
  content: string
  status: ArticleStatus
  word_count: number
  image_count: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface DraftFolder {
  id: string
  user_id: string
  parent_id: string | null
  name: string
  created_at: string
  updated_at: string
}

export interface WritingActivity {
  id: string
  user_id: string
  article_id: string | null
  event_type: ActivityEventType
  word_delta: number
  image_delta: number
  article_delta: number
  created_at: string
}

export interface DraftSnapshot {
  id: string
  article_id: string
  user_id: string
  title: string
  content: string
  word_count: number
  image_count: number
  created_at: string
}

export interface ArticleImage {
  id: string
  article_id: string | null
  user_id: string
  storage_path: string
  public_url: string
  alt_text: string
  created_at: string
}

export interface ArticleImageLink {
  image_id: string
  article_id: string
  user_id: string
  created_at: string
}

export interface GalleryImage extends ArticleImage {
  articles: Array<Pick<Article, 'id' | 'title' | 'updated_at'>>
}

export interface ThemeSettings {
  id: string
  user_id: string
  mode: 'light' | 'dark' | 'reader'
  accent: string
  font_family: string
  font_size: number
  reading_width: number
  markdown_css: string
  updated_at: string
}

export interface MarkdownStyleTemplate {
  id: string
  user_id: string
  name: string
  css: string
  font_family: string | null
  font_url: string | null
  created_at: string
  updated_at: string
}

export interface AuditLog {
  id: string
  user_id: string
  action: AuditAction
  entity_type: string
  entity_id: string | null
  metadata: Json
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      articles: {
        Row: Article
        Insert: Omit<Article, 'id' | 'created_at' | 'updated_at' | 'deleted_at'> & {
          id?: string
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: Partial<Omit<Article, 'id' | 'user_id' | 'created_at'>>
      }
      draft_folders: {
        Row: DraftFolder
        Insert: Omit<DraftFolder, 'id' | 'created_at' | 'updated_at'> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Omit<DraftFolder, 'id' | 'user_id' | 'created_at'>>
      }
      writing_activity: {
        Row: WritingActivity
        Insert: Omit<WritingActivity, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: never
      }
      draft_snapshots: {
        Row: DraftSnapshot
        Insert: Omit<DraftSnapshot, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: never
      }
      article_images: {
        Row: ArticleImage
        Insert: Omit<ArticleImage, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: never
      }
      article_image_links: {
        Row: ArticleImageLink
        Insert: Omit<ArticleImageLink, 'created_at'> & { created_at?: string }
        Update: never
      }
      themes: {
        Row: ThemeSettings
        Insert: Omit<ThemeSettings, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
        Update: Partial<Omit<ThemeSettings, 'id' | 'user_id'>>
      }
      markdown_style_templates: {
        Row: MarkdownStyleTemplate
        Insert: Omit<MarkdownStyleTemplate, 'id' | 'created_at' | 'updated_at'> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Omit<MarkdownStyleTemplate, 'id' | 'user_id' | 'created_at'>>
      }
      audit_logs: {
        Row: AuditLog
        Insert: Omit<AuditLog, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: never
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
