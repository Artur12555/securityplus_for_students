import { lazy, Suspense, useEffect, useState } from 'react'
import { BookA, BookOpen, Dumbbell, Layers, Loader2 } from 'lucide-react'
import { ArticleView, ArticlesList } from '@/components/articles'
import { buttonVariants } from '@/components/ui/button-variants'
import { ARTICLES_PATH, PRACTICE_PATH, go } from '@/lib/nav'
import { useLang } from '@/lib/lang'
import { cn } from '@/lib/utils'
import { FLASHCARDS_PATH, GLOSSARY_PATH } from '@/lib/glossary'

const PracticeView = lazy(() => import('@/components/practice').then((m) => ({ default: m.PracticeView })))
const GlossaryView = lazy(() => import('@/components/glossary').then((m) => ({ default: m.GlossaryView })))
const FlashcardsView = lazy(() => import('@/components/flashcards').then((m) => ({ default: m.FlashcardsView })))

export default function App() {
  const [route, setRoute] = useState(window.location.pathname)
  const lang = useLang()
  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const practice = route.startsWith(PRACTICE_PATH)
  const glossary = route === GLOSSARY_PATH
  const flashcards = route === FLASHCARDS_PATH
  const english = practice && lang === 'en'
  const articleId = route.slice(ARTICLES_PATH.length + 1)
  const wide = route.startsWith(PRACTICE_PATH + '/pbq/')
  const tabs = [
    { path: ARTICLES_PATH, label: english ? 'Articles' : 'Artykuły', Icon: BookOpen, active: !practice && !glossary && !flashcards },
    { path: PRACTICE_PATH, label: english ? 'Practice' : 'Ćwiczenia', Icon: Dumbbell, active: practice },
    { path: GLOSSARY_PATH, label: english ? 'Glossary' : 'Skróty', Icon: BookA, active: glossary },
    { path: FLASHCARDS_PATH, label: english ? 'Flashcards' : 'Fiszki', Icon: Layers, active: flashcards },
  ]

  useEffect(() => { document.documentElement.lang = english ? 'en' : 'pl' }, [english])

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-1 px-3 py-2 sm:px-4">
          <span className="text-sm font-bold tracking-tight sm:text-base">Security<span className="text-indigo-600 dark:text-indigo-400">+</span></span>
          <nav className="flex items-center gap-1" aria-label={english ? 'Study' : 'Nauka'}>
            {tabs.map(({ path, label, Icon, active }) => (
              <a key={path} href={path} aria-current={active ? 'page' : undefined}
                className={cn(buttonVariants({ variant: active ? 'secondary' : 'ghost' }), 'gap-1.5 px-2 text-xs sm:px-3 sm:text-sm')}
                onClick={(event) => {
                  if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey || event.button !== 0) return
                  event.preventDefault()
                  go(path)
                }}>
                <Icon />{label}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main className={cn('mx-auto w-full px-4 py-6 md:py-8', wide ? 'max-w-6xl' : practice || flashcards ? 'max-w-3xl' : 'max-w-4xl')}>
        {practice || glossary || flashcards ? (
          <Suspense fallback={<Loader2 className="mx-auto mt-16 size-6 animate-spin" aria-label="Ładowanie" />}>
            {glossary ? <GlossaryView /> : flashcards ? <FlashcardsView /> : <PracticeView route={route} />}
          </Suspense>
        ) : articleId ? <ArticleView key={articleId} id={articleId} /> : <ArticlesList />}
      </main>
    </div>
  )
}
