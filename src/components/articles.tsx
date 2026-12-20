import { useEffect, useState } from 'react'
import { ArrowLeft, BookOpen, ChevronRight, CircleCheck, Clock, Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@/lib/utils'
import { article as fetchArticle, articlePdfUrl, articles as fetchArticles, setArticleRead, type Article, type ArticlePage } from '@/lib/api'
import { ARTICLES_PATH, go } from '@/lib/nav'

// The article body is our own HTML from content/articles/<id>/article.html (trusted, from the repo), with inline SVG
// diagrams. The diagrams are drawn for a white page, so in dark mode each figure keeps a white card of its own.
const PROSE =
  'prose prose-sm max-w-none sm:prose-base dark:prose-invert prose-headings:tracking-tight prose-h2:mt-10 prose-h2:border-t prose-h2:pt-6 ' +
  'prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:font-normal prose-code:before:content-none prose-code:after:content-none prose-code:break-words ' +
  'prose-pre:bg-muted prose-pre:text-foreground ' +
  'prose-blockquote:not-italic prose-blockquote:font-normal prose-blockquote:rounded-r-md prose-blockquote:bg-sky-500/10 prose-blockquote:py-1 prose-blockquote:border-l-sky-500/70 [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none ' +
  '[&_.lead]:text-base sm:[&_.lead]:text-lg [&_.lead]:text-foreground ' +
  '[&_.tldr]:my-6 [&_.tldr]:rounded-xl [&_.tldr]:border [&_.tldr]:border-indigo-300/60 [&_.tldr]:bg-indigo-500/10 [&_.tldr]:px-5 [&_.tldr]:py-2 ' +
  '[&_figure]:my-8 [&_figure]:rounded-xl [&_figure]:border [&_figure]:bg-white [&_figure]:p-3 sm:[&_figure]:p-4 [&_figure_svg]:block [&_figure_svg]:h-auto [&_figure_svg]:w-full ' +
  '[&_figcaption]:mt-2 [&_figcaption]:text-center [&_figcaption]:text-[13px] [&_figcaption]:text-slate-600 ' +
  'prose-table:block prose-table:overflow-x-auto prose-th:bg-muted prose-th:px-2 prose-td:px-2'

function Back({ to, label }: { to: string; label: string }) {
  return (
    <Button variant="ghost" size="sm" className="w-fit" onClick={() => go(to)}>
      <ArrowLeft />
      {label}
    </Button>
  )
}

function Meta({ a }: { a: Article }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      {a.read && <span className="flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400"><CircleCheck className="size-3.5" />Przeczytano</span>}
      {a.module && <span className="rounded-md border px-1.5 py-0.5">{a.module}</span>}
      {a.minutes && (
        <span className="flex items-center gap-1">
          <Clock className="size-3" />
          ok. {a.minutes} min czytania
        </span>
      )}
    </div>
  )
}

function PdfButton({ a, className }: { a: Article; className?: string }) {
  if (!a.pdf) return null
  return (
    <a href={articlePdfUrl(a.id)} download className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), className)} data-article-pdf="">
      <Download />
      Pobierz PDF
    </a>
  )
}

/** /artykuly: the list of articles, newest content first as given in content/articles/articles.json. */
export function ArticlesList() {
  const [list, setList] = useState<Article[] | null | undefined>(undefined)
  useEffect(() => {
    document.title = 'Artykuły'
    void fetchArticles().then(setList)
  }, [])
  if (list === undefined) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-muted-foreground" aria-label="Ładowanie" />
  if (list === null) return <p className="mt-16 text-center text-sm text-muted-foreground">Nie udało się wczytać listy artykułów.</p>
  const done = list.filter((a) => a.read).length
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="size-5 text-indigo-600 dark:text-indigo-400" />
          <h1 className="text-xl font-semibold tracking-tight">Artykuły</h1>
          <span className="ml-auto text-xs font-medium tabular-nums text-muted-foreground" aria-live="polite">Przeczytano {done} z {list.length}</span>
        </div>
        <p className="text-sm text-muted-foreground">Podstawy Security+ po polsku. Każdy artykuł zawiera schematy i wersję PDF do pobrania.</p>
        <div className="mt-1 flex gap-1" aria-hidden="true">
          {list.map((a, i) => <span key={a.id} className={cn('h-1 flex-1 rounded-full', i < done ? 'bg-emerald-600' : 'bg-muted')} />)}
        </div>
      </header>
      {list.length === 0 && <p className="text-sm text-muted-foreground">Na razie nie ma tu żadnych artykułów.</p>}
      <ul className="flex flex-col gap-3">
        {list.map((a) => (
          <li key={a.id} data-article={a.id} className="rounded-2xl border bg-card shadow-sm transition-colors hover:bg-muted/40">
            <button type="button" onClick={() => go(`${ARTICLES_PATH}/${a.id}`)} className="flex w-full items-start gap-3 p-4 text-left">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="font-semibold tracking-tight">{a.title}</span>
                <span className="text-sm text-muted-foreground">{a.description}</span>
                <Meta a={a} />
              </div>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** /artykuly/<id>: one article with its diagrams and the PDF download. */
export function ArticleView({ id }: { id: string }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const [page, setPage] = useState<ArticlePage | null | undefined>(undefined)
  useEffect(() => {
    void fetchArticle(id).then((p) => {
      setPage(p)
      document.title = p ? p.article.title : 'Artykuły'
    })
  }, [id])
  if (page === undefined) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-muted-foreground" aria-label="Ładowanie" />
  if (page === null)
    return (
      <div className="flex flex-col gap-4">
        <Back to={ARTICLES_PATH} label="Artykuły" />
        <p className="text-sm text-muted-foreground">Nie ma takiego artykułu.</p>
      </div>
    )
  const a = page.article
  const toggle = async () => {
    setSaving(true)
    setError(false)
    const result = await setArticleRead(a.id, !a.read)
    if (result) setPage({ ...page, article: { ...a, read: result.read } })
    else setError(true)
    setSaving(false)
  }
  const markRead = (
    <div className="flex flex-col items-start gap-1">
      <Button variant={a.read ? 'secondary' : 'default'} size="sm" disabled={saving} aria-pressed={a.read} onClick={toggle} data-read="">
        <CircleCheck />{a.read ? 'Cofnij oznaczenie' : 'Oznacz jako przeczytany'}
      </Button>
      {error && <span role="alert" className="text-sm text-destructive">Nie udało się zapisać. Spróbuj ponownie.</span>}
    </div>
  )
  return (
    <div className="flex flex-col gap-6">
      <Back to={ARTICLES_PATH} label="Artykuły" />
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{a.title}</h1>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Meta a={a} />
          <div className="flex flex-wrap items-center gap-2">
            <PdfButton a={a} />
            {markRead}
          </div>
        </div>
      </header>
      <article className="article-body rounded-2xl border bg-card p-5 shadow-sm wrap-anywhere md:p-8">
        <div className={PROSE} dangerouslySetInnerHTML={{ __html: page.html }} />
      </article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Back to={ARTICLES_PATH} label="Wszystkie artykuły" />
        {markRead}
      </div>
    </div>
  )
}
