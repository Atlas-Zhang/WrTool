import type { Article, ArticleImage, ArticleStatus, DraftSnapshot, Json } from './types'
import { supabase } from './supabase'

export const emptyDoc = ''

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
    word_count: 0,
    image_count: 0,
  }

  const { data, error } = await supabase.from('articles').insert(article).select('*').single()
  if (error) throw error
  await writeAudit('article_created', 'article', data.id)
  return data as Article
}

export async function saveArticle(article: Pick<Article, 'id' | 'title' | 'content'>): Promise<Article> {
  const stats = getContentStats(article.content)
  const { data, error } = await supabase
    .from('articles')
    .update({
      title: article.title,
      content: article.content,
      word_count: stats.wordCount,
      image_count: stats.imageCount,
      updated_at: new Date().toISOString(),
    })
    .eq('id', article.id)
    .select('*')
    .single()

  if (error) throw error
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

export async function listSnapshots(articleId: string): Promise<DraftSnapshot[]> {
  const { data, error } = await supabase
    .from('draft_snapshots')
    .select('*')
    .eq('article_id', articleId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data as DraftSnapshot[]
}

export async function getArticleStats(): Promise<
  Array<Pick<Article, 'id' | 'created_at' | 'updated_at' | 'status' | 'word_count' | 'image_count'>>
> {
  const { data, error } = await supabase
    .from('articles')
    .select('id, created_at, updated_at, status, word_count, image_count')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data as Array<Pick<Article, 'id' | 'created_at' | 'updated_at' | 'status' | 'word_count' | 'image_count'>>
}

export async function createDraftSnapshot(article: Article): Promise<DraftSnapshot> {
  const { data, error } = await supabase
    .from('draft_snapshots')
    .insert({
      article_id: article.id,
      user_id: article.user_id,
      title: article.title,
      content: article.content,
      word_count: article.word_count,
      image_count: article.image_count,
    })
    .select('*')
    .single()
  if (error) throw error
  await writeAudit('draft_snapshotted', 'article', article.id)
  return data as DraftSnapshot
}

export async function uploadArticleImage(article: Article, file: File): Promise<ArticleImage> {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'bin'
  const path = `${article.user_id}/${article.id}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await supabase.storage.from('article-images').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
  })
  if (uploadError) throw uploadError

  const { data: publicData } = supabase.storage.from('article-images').getPublicUrl(path)
  const { data, error } = await supabase
    .from('article_images')
    .insert({
      article_id: article.id,
      user_id: article.user_id,
      storage_path: path,
      public_url: publicData.publicUrl,
      alt_text: file.name.replace(/\.[^.]+$/, ''),
    })
    .select('*')
    .single()
  if (error) throw error
  await writeAudit('image_uploaded', 'article', article.id, { storage_path: path })
  return data as ArticleImage
}

export function getContentStats(content: string) {
  const imageCount = (content.match(/!\[[^\]]*]\([^)]+\)/g) ?? []).length
  const withoutMarkdown = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*]\([^)]+\)/g, ' ')
    .replace(/\[[^\]]+]\([^)]+\)/g, ' ')
    .replace(/[#>*_`~|=-]/g, ' ')
  const cjkCount = (withoutMarkdown.match(/[\u4e00-\u9fff]/g) ?? []).length
  const wordCount = (withoutMarkdown.match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) ?? []).length + cjkCount
  return { wordCount, imageCount }
}

export async function writeAudit(
  action:
    | 'article_created'
    | 'article_updated'
    | 'article_archived'
    | 'article_restored'
    | 'draft_snapshotted'
    | 'image_uploaded'
    | 'theme_updated'
    | 'markdown_template_saved'
    | 'font_uploaded'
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
