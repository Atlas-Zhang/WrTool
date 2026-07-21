export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type ArticleStatus = 'draft' | 'archived'
export type AuditAction =
  | 'article_created'
  | 'article_updated'
  | 'article_archived'
  | 'article_restored'
  | 'article_rolled_back'
  | 'theme_updated'
  | 'signed_in'

export interface EditorDoc {
  type: 'doc'
  content?: Json[]
}

export interface Article {
  id: string
  user_id: string
  title: string
  content: Json
  status: ArticleStatus
  created_at: string
  updated_at: string
}

export interface ArticleVersion {
  id: string
  article_id: string
  user_id: string
  title: string
  content: Json
  created_at: string
}

export interface ThemeSettings {
  id: string
  user_id: string
  mode: 'light' | 'dark' | 'reader'
  accent: string
  font_family: string
  font_size: number
  reading_width: number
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
        Insert: Omit<Article, 'id' | 'created_at' | 'updated_at'> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Omit<Article, 'id' | 'user_id' | 'created_at'>>
      }
      article_versions: {
        Row: ArticleVersion
        Insert: Omit<ArticleVersion, 'id' | 'created_at'> & { id?: string; created_at?: string }
        Update: never
      }
      themes: {
        Row: ThemeSettings
        Insert: Omit<ThemeSettings, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
        Update: Partial<Omit<ThemeSettings, 'id' | 'user_id'>>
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
