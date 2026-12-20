// The PL / EN switch of /cwiczenia. Flags are inline SVG: flag emoji show as plain letters on Windows.
import { Button } from '@/components/ui/button'
import { setLang, useLang, type Lang } from '@/lib/lang'

const PL = () => (
  <svg viewBox="0 0 16 10" className="h-2.5 w-4 shrink-0 rounded-[2px] ring-1 ring-foreground/15" aria-hidden="true">
    <rect width="16" height="5" fill="#fff" />
    <rect y="5" width="16" height="5" fill="#dc143c" />
  </svg>
)
const GB = () => (
  <svg viewBox="0 0 60 30" className="h-2.5 w-5 shrink-0 rounded-[2px] ring-1 ring-foreground/15" aria-hidden="true">
    <rect width="60" height="30" fill="#012169" />
    <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
    <path d="M0,0 L60,30 M60,0 L0,30" stroke="#c8102e" strokeWidth="2" />
    <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
    <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
  </svg>
)

/** Two buttons, PL and EN. `pbq` keeps the old data-pbq-lang attribute on the PBQ pages (tests look for it). */
export function LangSwitch({ pbq }: { pbq?: boolean }) {
  const lang = useLang()
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={lang === 'en' ? 'Language' : 'Język'} data-lang-switch="">
      {(['pl', 'en'] as Lang[]).map((l) => (
        <Button
          key={l}
          size="sm"
          variant={lang === l ? 'secondary' : 'ghost'}
          aria-pressed={lang === l}
          data-lang={l}
          data-pbq-lang={pbq ? l : undefined}
          title={l === 'pl' ? 'Polski' : 'English'}
          onClick={() => setLang(l)}
        >
          {l === 'pl' ? <PL /> : <GB />}
          {l.toUpperCase()}
        </Button>
      ))}
    </div>
  )
}
