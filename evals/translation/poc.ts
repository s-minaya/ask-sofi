// Lógica pura de la prueba de concepto de Opus-MT (T025a). Sin red ni modelo:
// el guion `start.ts` mide y esta parte decide qué se mide y si pasa.

export type TimingCase = { id: string; message: string }

export type LatencySummary = { count: number; medianMs: number; maxMs: number }

export type EmojiCheck = { id: string; sameEmojis: boolean }

export type EmojiVerdict = {
  texts: number
  failures: string[]
  failureShare: number
  passes: boolean
}

// Mismo umbral que el eliminatorio de L1 (006-plan §5.3).
export const MAX_EMOJI_FAILURE_SHARE = 0.02

// Casos de E1 repartidos por todo el conjunto, solo con letras: los textos sin
// letras no se traducen (006-plan §3.2).
export function timingCases(
  fixtures: readonly TimingCase[],
  count: number,
): TimingCase[] {
  const withLetters = fixtures.filter((fixture) =>
    /\p{L}/u.test(fixture.message),
  )
  const step = Math.max(1, Math.floor(withLetters.length / count))
  const selected: TimingCase[] = []
  for (
    let index = 0;
    index < withLetters.length && selected.length < count;
    index += step
  )
    selected.push(withLetters[index])
  return selected
}

export function summarizeLatencies(
  latenciesMs: readonly number[],
): LatencySummary {
  if (latenciesMs.length === 0) throw new Error('Sin medidas de latencia.')
  const sorted = [...latenciesMs].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const medianMs =
    sorted.length % 2 === 1
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2
  return { count: sorted.length, medianMs, maxMs: sorted[sorted.length - 1] }
}

export function emojiVerdict(checks: readonly EmojiCheck[]): EmojiVerdict {
  if (checks.length === 0) throw new Error('Sin textos que comprobar.')
  const failures = checks
    .filter((check) => !check.sameEmojis)
    .map((check) => check.id)
  const failureShare = failures.length / checks.length
  return {
    texts: checks.length,
    failures,
    failureShare,
    passes: failureShare <= MAX_EMOJI_FAILURE_SHARE,
  }
}
