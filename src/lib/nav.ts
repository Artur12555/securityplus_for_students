export const ARTICLES_PATH = '/artykuly'
export const PRACTICE_PATH = '/cwiczenia'

export function go(path: string) {
  if (window.location.pathname !== path) window.history.pushState(null, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo(0, 0)
}
