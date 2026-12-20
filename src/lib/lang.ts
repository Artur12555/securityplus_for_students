// The language of /cwiczenia: Polish or English, one flag switch, remembered in localStorage.
import { useEffect, useState } from 'react'

export type Lang = 'pl' | 'en'
const KEY = 'sp-lang'
const OLD_KEY = 'sp-pbq-lang' // the old PBQ-only switch
const EVENT = 'sp-lang'

export function getLang(): Lang {
  try {
    let v = localStorage.getItem(KEY)
    if (v !== 'pl' && v !== 'en') {
      const old = localStorage.getItem(OLD_KEY)
      v = old === 'en' ? 'en' : 'pl'
      localStorage.setItem(KEY, v)
      localStorage.removeItem(OLD_KEY)
    }
    return v as Lang
  } catch {
    return 'pl'
  }
}

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* private mode: only this page */
  }
  window.dispatchEvent(new CustomEvent<Lang>(EVENT, { detail: l }))
}

/** The current language; re-renders on a change (this tab: custom event, other tabs: storage event). */
export function useLang(): Lang {
  const [lang, set] = useState<Lang>(getLang)
  useEffect(() => {
    const on = () => set(getLang())
    const onStorage = (e: StorageEvent) => (e.key === KEY || e.key === null) && on()
    window.addEventListener(EVENT, on)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(EVENT, on)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return lang
}

/** Picks the text for the language. */
export const t = (lang: Lang, pl: string, en: string) => (lang === 'en' ? en : pl)

/** Appends lang=<current> to an /api/practice/ path (keeps its query string). */
export const withLang = (path: string) => path + (path.includes('?') ? '&' : '?') + 'lang=' + getLang()
