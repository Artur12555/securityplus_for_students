export type OptState = 'idle' | 'picked' | 'right' | 'wrong' | 'missed'
export function optState(i: number, chosen: number[] | null | undefined, correct: number[] | undefined): OptState {
  const picked = Boolean(chosen && chosen.includes(i))
  if (!correct) return picked ? 'picked' : 'idle'
  if (correct.includes(i)) return picked ? 'right' : chosen ? 'missed' : 'right'
  return picked ? 'wrong' : 'idle'
}
