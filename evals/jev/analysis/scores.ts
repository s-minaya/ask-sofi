import { allQuestions } from '../../../src/infrastructure/ai/jevQuestions.ts'
import type { Entry } from '../runner/live.ts'

// Lectura de un informe del runner (T022a). Funciones puras: no leen archivos.

export const QUESTION_KEYS: readonly string[] = allQuestions().map(
  ({ key }) => key,
)

// Por caso y pregunta, las probabilidades válidas de cada repetición.
export type CaseScores = Map<string, Record<string, number[]>>

export type WellFormed = { total: number; wellFormed: number; share: number }

export type Refusal = {
  fixtureId: string
  question: string
  repetition: number
}

type RawAnswer = Entry['exchanges'][number]['answers'][number]

// Solo cuentan las respuestas de peticiones que salieron bien: el cuerpo de un
// error no se guarda (live.ts).
function answersOf(entry: Entry): RawAnswer[] {
  return entry.exchanges
    .filter(({ status }) => status === 200)
    .flatMap(({ answers }) => answers)
}

function validProbability(answer: RawAnswer | undefined): number | undefined {
  if (answer?.type !== 'predicate') return undefined
  const { probability } = answer
  return typeof probability === 'number' &&
    Number.isFinite(probability) &&
    probability >= 0 &&
    probability <= 1
    ? probability
    : undefined
}

// Lectura aprobada (T022a): la unidad es cada pregunta. Una petición fallida no
// trae ninguna, así que suma 15 mal formadas.
export function wellFormed(entries: readonly Entry[]): WellFormed {
  let good = 0
  for (const entry of entries) {
    const answers = answersOf(entry)
    for (const key of QUESTION_KEYS) {
      const answer = answers.find(({ name }) => name === key)
      if (validProbability(answer) !== undefined) good += 1
    }
  }
  const total = entries.length * QUESTION_KEYS.length
  return { total, wellFormed: good, share: total === 0 ? 0 : good / total }
}

export function refusals(entries: readonly Entry[]): Refusal[] {
  return entries.flatMap((entry) =>
    answersOf(entry)
      .filter(({ type }) => type === 'refusal')
      .map(({ name }) => ({
        fixtureId: entry.fixtureId,
        question: String(name),
        repetition: entry.repetition,
      })),
  )
}

export function caseScores(entries: readonly Entry[]): CaseScores {
  const scores: CaseScores = new Map()
  for (const entry of entries) {
    const byQuestion = scores.get(entry.fixtureId) ?? {}
    const answers = answersOf(entry)
    for (const key of QUESTION_KEYS) {
      const probability = validProbability(
        answers.find(({ name }) => name === key),
      )
      if (probability === undefined) continue
      byQuestion[key] = [...(byQuestion[key] ?? []), probability]
    }
    scores.set(entry.fixtureId, byQuestion)
  }
  return scores
}

export function meanOf(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

// De población (divide entre n): con tres repeticiones describe cuánto variaron
// estas, sin pretender estimar la de todas las posibles.
export function standardDeviation(values: readonly number[]): number {
  const mean = meanOf(values)
  if (mean === undefined) return 0
  const squares = values.map((value) => (value - mean) ** 2)
  return Math.sqrt(meanOf(squares) ?? 0)
}
