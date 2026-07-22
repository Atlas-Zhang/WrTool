import type { Article, ArticleStatus, ArticleVersion, Json } from './types'
import { supabase } from './supabase'

export const emptyDoc: Json = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
}

export async function listArticles(status: ArticleStatus = 'draft'): Promise<Article[]> {
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('status', status)
    .order('updated_at', { ascending: false })

  if (error) throw error
  return data as Article[]
}

export async function getArticle(id: string): Promise<Article> {
  const { data, error } = await supabase.from('articles').select('*').eq('id', id).single()
  if (error) throw error
  return data as Article
}

export async function createArticle(userId: string): Promise<Article> {
  const article = {
    user_id: userId,
    title: 'Untitled',
    content: emptyDoc,
    status: 'draft' as const,
  }

  const { data, error } = await supabase.from('articles').insert(article).select('*').single()
  if (error) throw error
  await writeAudit('article_created', 'article', data.id)
  return data as Article
}

export async function saveArticle(article: Pick<Article, 'id' | 'title' | 'content'>): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({
      title: article.title,
      content: article.content,
      updated_at: new Date().toISOString(),
    })
    .eq('id', article.id)
    .select('*')
    .single()

  if (error) throw error
  await createVersion(data)
  await writeAudit('article_updated', 'article', data.id)
  return data as Article
}

export async function archiveArticle(id: string): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({ status: 'archived', updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()

  if (error) throw error
  await writeAudit('article_archived', 'article', id)
  return data as Article
}

export async function restoreArticle(id: string): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({ status: 'draft', updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()

  if (error) throw error
  await writeAudit('article_restored', 'article', id)
  return data as Article
}

export async function listVersions(articleId: string): Promise<ArticleVersion[]> {
  const { data, error } = await supabase
    .from('article_versions')
    .select('*')
    .eq('article_id', articleId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data as ArticleVersion[]
}

export async function rollbackToVersion(version: ArticleVersion): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({
      title: version.title,
      content: version.content,
      updated_at: new Date().toISOString(),
    })
    .eq('id', version.article_id)
    .select('*')
    .single()

  if (error) throw error
  await createVersion(data)
  await writeAudit('article_rolled_back', 'article', version.article_id, { version_id: version.id })
  return data as Article
}

export async function getArticleStats(): Promise<Array<Pick<Article, 'id' | 'created_at' | 'updated_at' | 'status'>>> {
  const { data, error } = await supabase
    .from('articles')
    .select('id, created_at, updated_at, status')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data as Array<Pick<Article, 'id' | 'created_at' | 'updated_at' | 'status'>>
}

async function createVersion(article: Article) {
  const { error } = await supabase.from('article_versions').insert({
    article_id: article.id,
    user_id: article.user_id,
    title: article.title,
    content: article.content,
  })
  if (error) throw error
}

export async function writeAudit(
  action:
    | 'article_created'
    | 'article_updated'
    | 'article_archived'
    | 'article_restored'
    | 'article_rolled_back'
    | 'theme_updated'
    | 'signed_in',
  entityType: string,
  entityId: string | null,
  metadata: Json = {},
) {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) return

  if (import.meta.env.VITE_AUDIT_LOG_VIA_FUNCTION === 'true') {
    const { error: functionError } = await supabase.functions.invoke('audit-log', {
      body: {
        action,
        entity_type: entityType,
        entity_id: entityId,
        metadata,
      },
    })
    if (!functionError) return
  }

  const { error } = await supabase.from('audit_logs').insert({
    user_id: authData.user.id,
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata,
  })
  if (error) console.warn('Failed to write audit log', error)
}
