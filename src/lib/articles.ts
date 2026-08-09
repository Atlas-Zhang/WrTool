import type {
  ActivityEventType,
  Article,
  ArticleImage,
  ArticleStatus,
  DraftFolder,
  DraftSnapshot,
  GalleryImage,
  Json,
  WritingActivity,
} from './types'
import { supabase } from './supabase'

export const emptyDoc = ''

export async function listArticles(status: ArticleStatus = 'draft'): Promise<Article[]> {
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('status', status)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })

  if (error) throw error
  return data as Article[]
}

export async function listFolders(): Promise<DraftFolder[]> {
  const { data, error } = await supabase
    .from('draft_folders')
    .select('*')
    .order('updated_at', { ascending: false })

  if (error) throw error
  return data as DraftFolder[]
}

export async function createFolder(userId: string, name: string, parentId: string | null = null): Promise<DraftFolder> {
  const { data, error } = await supabase
    .from('draft_folders')
    .insert({ user_id: userId, parent_id: parentId, name: name.trim() || 'Untitled folder' })
    .select('*')
    .single()

  if (error) throw error
  return data as DraftFolder
}

export async function deleteFolder(folderId: string) {
  const { error } = await supabase.from('draft_folders').delete().eq('id', folderId)
  if (error) throw error
  await writeAudit('folder_deleted', 'draft_folder', folderId)
}

export async function updateFolderName(folderId: string, name: string): Promise<DraftFolder> {
  const { data, error } = await supabase
    .from('draft_folders')
    .update({ name: name.trim() || 'Untitled folder', updated_at: new Date().toISOString() })
    .eq('id', folderId)
    .select('*')
    .single()

  if (error) throw error
  await writeAudit('folder_renamed', 'draft_folder', folderId)
  return data as DraftFolder
}

export async function moveArticleToFolder(articleId: string, folderId: string | null): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({ folder_id: folderId, updated_at: new Date().toISOString() })
    .eq('id', articleId)
    .select('*')
    .single()

  if (error) throw error
  return data as Article
}

export async function getArticle(id: string): Promise<Article> {
  const { data, error } = await supabase.from('articles').select('*').eq('id', id).single()
  if (error) throw error
  return data as Article
}

export async function createArticle(userId: string, folderId: string | null = null): Promise<Article> {
  const article = {
    user_id: userId,
    folder_id: folderId,
    title: 'Untitled',
    content: emptyDoc,
    status: 'draft' as const,
    word_count: 0,
    image_count: 0,
  }

  const { data, error } = await supabase.from('articles').insert(article).select('*').single()
  if (error) throw error
  await recordActivity({
    article_id: data.id,
    event_type: 'article_created',
    word_delta: 0,
    image_delta: 0,
    article_delta: 1,
  })
  await writeAudit('article_created', 'article', data.id)
  return data as Article
}

export async function saveArticle(article: Pick<Article, 'id' | 'title' | 'content'>): Promise<Article> {
  const stats = getContentStats(article.content)
  const previous = await getArticle(article.id)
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
  const wordDelta = stats.wordCount - (previous.word_count ?? 0)
  const imageDelta = stats.imageCount - (previous.image_count ?? 0)
  const contentChanged = previous.content !== article.content || previous.title !== article.title
  if (contentChanged || wordDelta !== 0 || imageDelta !== 0) {
    await recordActivity({
      article_id: data.id,
      event_type: 'article_updated',
      word_delta: wordDelta,
      image_delta: imageDelta,
      article_delta: 1,
    })
  }
  await writeAudit('article_updated', 'article', data.id)
  return data as Article
}

export async function renameArticleTitle(articleId: string, title: string): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({ title: title.trim() || 'Untitled', updated_at: new Date().toISOString() })
    .eq('id', articleId)
    .select('*')
    .single()

  if (error) throw error
  await writeAudit('article_updated', 'article', articleId, { field: 'title' })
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
  await recordActivity({
    article_id: id,
    event_type: 'article_archived',
    word_delta: 0,
    image_delta: 0,
    article_delta: 1,
  })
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
  await recordActivity({
    article_id: id,
    event_type: 'article_restored',
    word_delta: 0,
    image_delta: 0,
    article_delta: 1,
  })
  await writeAudit('article_restored', 'article', id)
  return data as Article
}

export async function deleteDraftArticle(id: string) {
  const { error } = await supabase
    .from('articles')
    .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'draft')
    .is('deleted_at', null)
  if (error) throw error
  await writeAudit('article_deleted', 'article', id)
}

export async function listDeletedArticles(): Promise<Article[]> {
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false })

  if (error) throw error
  return data as Article[]
}

export async function restoreDeletedArticle(id: string): Promise<Article> {
  const { data, error } = await supabase
    .from('articles')
    .update({ deleted_at: null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .not('deleted_at', 'is', null)
    .select('*')
    .single()

  if (error) throw error
  return data as Article
}

export async function permanentlyDeleteArticle(id: string) {
  const { data: images, error: imagesError } = await supabase
    .from('article_images')
    .select('storage_path')
    .eq('article_id', id)
  if (imagesError) throw imagesError

  if (images?.length) {
    const { error: objectError } = await supabase.storage
      .from('article-images')
      .remove(images.map((image) => image.storage_path))
    if (objectError) throw objectError
  }

  const { error } = await supabase
    .from('articles')
    .delete()
    .eq('id', id)
    .eq('status', 'draft')
    .not('deleted_at', 'is', null)
  if (error) throw error
  await writeAudit('article_deleted', 'article', id, { permanent: true })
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

export async function getWritingActivity(): Promise<WritingActivity[]> {
  const { data, error } = await supabase
    .from('writing_activity')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data as WritingActivity[]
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
  const image = await uploadGalleryImage(file, article.user_id, article.id)
  await linkImageToArticle(image.id, article.id)
  return image
}

export async function uploadStandaloneImage(file: File, userId: string): Promise<ArticleImage> {
  return uploadGalleryImage(file, userId)
}

async function uploadGalleryImage(file: File, userId: string, articleId?: string): Promise<ArticleImage> {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'bin'
  const path = articleId
    ? `${userId}/${articleId}/${crypto.randomUUID()}.${extension}`
    : `${userId}/gallery/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await supabase.storage.from('article-images').upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
  })
  if (uploadError) throw uploadError

  const { data: publicData } = supabase.storage.from('article-images').getPublicUrl(path)
  const { data, error } = await supabase
    .from('article_images')
    .insert({
      article_id: articleId ?? null,
      user_id: userId,
      storage_path: path,
      public_url: publicData.publicUrl,
      alt_text: file.name.replace(/\.[^.]+$/, ''),
    })
    .select('*')
    .single()
  if (error) throw error
  await writeAudit('image_uploaded', articleId ? 'article' : 'gallery_image', articleId ?? data.id, { storage_path: path })
  return data as ArticleImage
}

export async function linkImageToArticle(imageId: string, articleId: string) {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) throw authError ?? new Error('Missing authenticated user')

  const { error } = await supabase.from('article_image_links').upsert(
    {
      image_id: imageId,
      article_id: articleId,
      user_id: authData.user.id,
    },
    { onConflict: 'image_id,article_id' },
  )
  if (error) throw error
}

export async function listGalleryImages(): Promise<GalleryImage[]> {
  const { data: images, error: imageError } = await supabase
    .from('article_images')
    .select('*')
    .order('created_at', { ascending: false })

  if (imageError) throw imageError
  if (!images?.length) return []

  const imageIds = images.map((image) => image.id)
  const { data: links, error: linkError } = await supabase
    .from('article_image_links')
    .select('image_id, articles(id, title, updated_at, deleted_at)')
    .in('image_id', imageIds)

  if (linkError) throw linkError

  const articlesByImage = new Map<string, GalleryImage['articles']>()
  for (const link of links ?? []) {
    const article = Array.isArray(link.articles) ? link.articles[0] : link.articles
    if (!article || article.deleted_at) continue
    const rows = articlesByImage.get(link.image_id) ?? []
    rows.push(article as GalleryImage['articles'][number])
    articlesByImage.set(link.image_id, rows)
  }

  return images.map((image) => ({
    ...(image as ArticleImage),
    articles: articlesByImage.get(image.id) ?? [],
  }))
}

export async function deleteUnlinkedImage(image: GalleryImage) {
  if (image.articles.length > 0) throw new Error('Only unlinked images can be deleted.')
  const { error: objectError } = await supabase.storage.from('article-images').remove([image.storage_path])
  if (objectError) throw objectError

  const { error } = await supabase.from('article_images').delete().eq('id', image.id)
  if (error) throw error
  await writeAudit('image_deleted', 'gallery_image', image.id, { storage_path: image.storage_path })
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

async function recordActivity(event: {
  article_id: string | null
  event_type: ActivityEventType
  word_delta: number
  image_delta: number
  article_delta: number
}) {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError || !authData.user) return

  const { error } = await supabase.from('writing_activity').insert({
    user_id: authData.user.id,
    ...event,
  })
  if (error) console.warn('Failed to record writing activity', error)
}

export async function writeAudit(
  action:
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
