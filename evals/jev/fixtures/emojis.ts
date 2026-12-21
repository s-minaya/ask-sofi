// Comparación de emojis entre un texto en español y su inglés de referencia en
// E1. Venía de la preparación lingüística, que se quitó con la decisión 16
// (006-plan §9); se conserva aquí para la revisión mecánica de los fixtures.

const KEYCAP = /^[0-9#*]️?⃣$/u
const PICTOGRAPH = /\p{Extended_Pictographic}/u
const FLAG = /^\p{Regional_Indicator}{2}$/u
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

// Los emojis se comparan como grafemas completos (tono, ZWJ, selector de
// variante incluidos), ordenados: traducir puede reordenar, no cambiar emojis.
function emojiGraphemes(text: string): string[] {
  const found: string[] = []
  for (const { segment } of segmenter.segment(text))
    if (PICTOGRAPH.test(segment) || FLAG.test(segment) || KEYCAP.test(segment))
      found.push(segment)
  return found.sort()
}

export const sameEmojis = (original: string, translated: string) => {
  const before = emojiGraphemes(original)
  const after = emojiGraphemes(translated)
  return (
    before.length === after.length &&
    before.every((emoji, index) => emoji === after[index])
  )
}
