import { describe, expect, it } from 'vitest'
import { sameEmojis } from './emojis.ts'

// Casos que antes protegían la validación del preparador (decisión 16).
describe('sameEmojis', () => {
  it.each([
    ['un modificador de tono', '👍🏽'],
    ['una secuencia ZWJ con género', '🤷‍♀️'],
    ['una secuencia ZWJ de familia', '👨‍👩‍👧'],
    ['una bandera', '🇪🇸'],
    ['una tecla', '1️⃣'],
    ['un emoji con selector de variante', '❤️'],
  ])('conserva %s', (_, emoji) => {
    expect(
      sameEmojis(`Claro, lo que tú digas ${emoji}`, `Sure, whatever ${emoji}`),
    ).toBe(true)
  })

  it('admite que la traducción reordene los emojis', () => {
    expect(sameEmojis('Claro 👍🏽 🇪🇸', '🇪🇸 Sure 👍🏽')).toBe(true)
  })

  it('un texto sin emojis los conserva', () => {
    expect(sameEmojis('Vale.', 'Fine.')).toBe(true)
  })

  it.each([
    ['perdido', '👍🏽', 'Sure.'],
    ['añadido', '👍🏽', 'Sure 👍🏽 🙃'],
    ['repetido de menos', '👍🏽👍🏽', 'Sure 👍🏽'],
    ['sin su modificador de tono', '👍🏽', 'Sure 👍'],
    ['sin su secuencia ZWJ', '🤷‍♀️', 'Sure 🤷'],
    ['sin su selector de variante', '❤️', 'Sure ❤'],
    ['con otra bandera', '🇪🇸', 'Sure 🇫🇷'],
    ['con otra tecla', '1️⃣', 'Sure 2️⃣'],
  ])('detecta un emoji %s', (_, original, translated) => {
    expect(sameEmojis(`Claro ${original}`, translated)).toBe(false)
  })
})
