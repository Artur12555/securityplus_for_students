import { Check, CheckCircle2, X, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import type { OptState } from '@/lib/options'

export function Option({ letter, text, state, onClick, disabled, big, tight }: { letter: string; text: string; state: OptState; onClick?: () => void; disabled?: boolean; big?: boolean; tight?: boolean }) {
  return (
    <button
      type="button"
      data-option={letter}
      data-state={state}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'test-option flex w-full items-start gap-3 rounded-xl border-2 bg-card text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        big
          ? tight
            ? 'px-4 py-[clamp(.25rem,.8vh,.6rem)] text-[clamp(.95rem,2.1vh,1.3rem)] leading-snug'
            : 'px-5 py-[clamp(.4rem,1.3vh,1rem)] text-[clamp(1rem,2.7vh,1.6rem)] leading-snug'
          : 'min-h-14 px-4 py-3 text-base',
        !disabled && 'hover:border-primary/50 hover:bg-muted/50',
        disabled && 'cursor-default',
        state === 'picked' && 'border-primary bg-primary/10',
        state === 'right' && 'border-emerald-600 bg-emerald-500/15',
        state === 'wrong' && 'border-destructive bg-destructive/10',
        state === 'missed' && 'border-emerald-600 bg-emerald-500/10',
        state === 'idle' && 'border-border',
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg border font-semibold',
          big ? (tight ? 'size-7 text-sm' : 'size-9 text-base') : 'size-8 text-sm',
          state === 'picked' && 'border-primary bg-primary text-primary-foreground',
          (state === 'right' || state === 'missed') && 'border-emerald-600 bg-emerald-600 text-white',
          state === 'wrong' && 'border-destructive bg-destructive text-white',
        )}
      >
        {state === 'right' || state === 'missed' ? <Check className="size-4" /> : state === 'wrong' ? <X className="size-4" /> : letter}
      </span>
      <span className="min-w-0 flex-1 pt-0.5 break-words">{text}</span>
    </button>
  )
}
export function Justification({ ok, text, multi, big, lang = 'pl' }: { ok?: boolean; text: string; multi?: boolean; big?: boolean; lang?: 'pl' | 'en' }) {
  return (
    <div data-justification="" className={cn('rounded-xl border leading-relaxed', big ? 'p-[clamp(.6rem,1.5vh,1.2rem)] text-[clamp(.95rem,2.15vh,1.35rem)]' : 'p-4 text-sm', ok === undefined ? 'bg-muted/40' : ok ? 'border-emerald-600/40 bg-emerald-500/10' : 'border-destructive/40 bg-destructive/5')}>
      {ok !== undefined && (
        <p className={cn('mb-1.5 flex items-center gap-1.5 font-semibold', ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive')}>
          {ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
          {lang === 'en' ? (ok ? 'Correct' : multi ? 'Incorrect (both correct answers must be selected)' : 'Incorrect') : ok ? 'Dobrze' : multi ? 'Źle (trzeba zaznaczyć obie poprawne)' : 'Źle'}
        </p>
      )}
      <p>{text}</p>
    </div>
  )
}

export function Choice<V extends string | number | null>({ value, options, onChange, name }: { value: V; options: { v: V; label: string; hint?: string; disabled?: boolean }[]; onChange: (v: V) => void; name: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={name} data-choice={name}>
      {options.map((o) => (
        <Button
          key={String(o.v)}
          type="button"
          role="radio"
          data-value={String(o.v)}
          aria-checked={value === o.v}
          disabled={o.disabled}
          variant={value === o.v ? 'default' : 'outline'}
          className="h-auto min-h-9 flex-col items-start gap-0 py-1.5 whitespace-normal"
          onClick={() => onChange(o.v)}
        >
          <span>{o.label}</span>
          {o.hint && <span className="text-[11px] font-normal opacity-75">{o.hint}</span>}
        </Button>
      ))}
    </div>
  )
}
