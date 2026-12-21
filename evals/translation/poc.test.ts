import { describe, expect, it } from 'vitest'
import {
  emojiVerdict,
  summarizeLatencies,
  timingCases,
  type TimingCase,
} from './poc.ts'

const cases = (count: number): TimingCase[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `c${index + 1}`,
    message: `mensaje ${index + 1}`,
  }))

describe('Prueba de concepto de Opus-MT (T025a)', () => {
  describe('timingCases', () => {
    it('reparte la selección por todo el conjunto', () => {
      const selected = timingCases(cases(10), 5)
      expect(selected.map((c) => c.id)).toEqual(['c1', 'c3', 'c5', 'c7', 'c9'])
    })

    it('descarta los textos sin letras', () => {
      const fixtures = [
        { id: 'a', message: '🙃' },
        { id: 'b', message: 'Vale 🙃' },
        { id: 'c', message: '😤🤙' },
        { id: 'd', message: 'Tú sabrás' },
      ]
      expect(timingCases(fixtures, 5).map((c) => c.id)).toEqual(['b', 'd'])
    })
  })

  describe('summarizeLatencies', () => {
    it('da la mediana y el máximo', () => {
      expect(summarizeLatencies([30, 10, 20])).toEqual({
        count: 3,
        medianMs: 20,
        maxMs: 30,
      })
    })

    it('con un número par de medidas, la mediana es la media de las dos centrales', () => {
      expect(summarizeLatencies([40, 10, 20, 30]).medianMs).toBe(25)
    })

    it('sin medidas lanza un error en vez de inventar un número', () => {
      expect(() => summarizeLatencies([])).toThrow()
    })
  })

  describe('emojiVerdict', () => {
    it('pasa si ningún texto pierde, añade o altera emojis', () => {
      const verdict = emojiVerdict([
        { id: 'a', sameEmojis: true },
        { id: 'b', sameEmojis: true },
      ])
      expect(verdict).toEqual({
        texts: 2,
        failures: [],
        failureShare: 0,
        passes: true,
      })
    })

    it('no pasa si los fallos superan el 2 % de los textos', () => {
      const checks = [
        { id: 'a', sameEmojis: false },
        ...Array.from({ length: 27 }, (_, i) => ({
          id: `ok${i}`,
          sameEmojis: true,
        })),
      ]
      const verdict = emojiVerdict(checks)
      expect(verdict.failures).toEqual(['a'])
      expect(verdict.passes).toBe(false)
    })

    it('pasa con un fallo justo en el 2 %', () => {
      const checks = [
        { id: 'a', sameEmojis: false },
        ...Array.from({ length: 49 }, (_, i) => ({
          id: `ok${i}`,
          sameEmojis: true,
        })),
      ]
      expect(emojiVerdict(checks).passes).toBe(true)
    })

    it('sin textos no da veredicto', () => {
      expect(() => emojiVerdict([])).toThrow()
    })
  })
})
