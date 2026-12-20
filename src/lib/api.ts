export type Article = {
  id: string
  title: string
  description: string
  module: string
  minutes: number | null
  pdf: boolean
  read: boolean
}
export type ArticlePage = { article: Article; html: string }

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch('/api/articles' + path, init)
    return response.ok ? (await response.json()) as T : null
  } catch {
    return null
  }
}

export const articles = async () => (await request<{ articles: Article[] }>(''))?.articles ?? null
export const article = (id: string) => request<ArticlePage>('/' + encodeURIComponent(id))
export const articlePdfUrl = (id: string) => '/api/articles/' + encodeURIComponent(id) + '/pdf'
export const setArticleRead = (id: string, read: boolean) =>
  request<{ read: boolean }>('/' + encodeURIComponent(id) + '/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ read }),
  })
