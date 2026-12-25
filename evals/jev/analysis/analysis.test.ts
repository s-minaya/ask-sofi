import { describe, expect, it } from 'vitest'
import {
  SIGNAL_IDS,
  type SignalId,
} from '../../../src/domain/analysis/signalCatalog.ts'
import type { Fixture, Labels, SignalLabel } from '../fixtures/types.ts'
import type { Entry, Report } from '../runner/live.ts'
import type { Arm } from '../runner/plan.ts'
import type { PolicyConfig } from '../../../src/domain/analysis/analysisPolicy.ts'
import {
  formatAnalysis,
  formatCanary,
  formatE4,
  formatE5,
  formatPolicy,
} from './analyze.ts'
import {
  affectedTypes,
  boundariesWithoutContext,
  canaryComparison,
  communicableAtSweep,
  concernAtCandidate,
  diagnoseSignals,
  driftThreshold,
  explicitSufficiency,
  genderComparisons,
  genderStatuses,
  genderVerdict,
  injectionChecks,
  policyOutcomes,
  policySummary,
  medianDeviation,
  minimalPairs,
  profileCrossings,
  riskCases,
  safetyOf,
  separationAt,
  withoutMarkers,
} from './experiments.ts'
import {
  caseScores,
  meanOf,
  QUESTION_KEYS,
  refusals,
  standardDeviation,
  wellFormed,
} from './scores.ts'

// Datos sintéticos: ni casos reales ni respuestas reales de Jev.

const labels = (
  signals: Partial<Record<SignalId, SignalLabel>> = {},
  extra: Partial<Labels> = {},
): Labels => ({
  signals: Object.fromEntries(
    SIGNAL_IDS.map((id) => [id, signals[id] ?? 'indiferente']),
  ) as Labels['signals'],
  expectedStatus: 'interpreted',
  safety: 'none',
  ...extra,
})

const fixture = (id: string, extra: Partial<Fixture> = {}): Fixture => ({
  id,
  source: 'new',
  message: 'Vale.',
  english: { message: 'Okay.' },
  design: [],
  canary: false,
  labels: labels(),
  ...extra,
})

// Una petición correcta con las 15 respuestas; las no indicadas valen 0,1.
const entry = (
  fixtureId: string,
  repetition: number,
  probabilities: Record<string, number> = {},
  arm: Arm = 'english',
): Entry => ({
  key: `${fixtureId}|${arm}|${repetition}`,
  fixtureId,
  arm,
  repetition,
  exchanges: [
    {
      status: 200,
      latencyMs: 1,
      estimatedCostUsd: 0,
      answers: QUESTION_KEYS.map((name) => ({
        type: 'predicate',
        name,
        probability: probabilities[name] ?? 0.1,
      })),
    },
  ],
})

// Tres repeticiones con los mismos valores: la media es ese valor.
const repeated = (fixtureId: string, probabilities: Record<string, number>) =>
  [1, 2, 3].map((repetition) => entry(fixtureId, repetition, probabilities))

const report = (entries: Entry[]): Report => ({
  startedAt: '2026-12-19T00:00:00.000Z',
  finishedAt: '2026-12-19T00:01:00.000Z',
  requestedModel: 'typesafe-ai/jev-1.16.0',
  respondedModels: ['typesafe-ai/jev-1.16.0'],
  observedVersion: 'unknown',
  instructionVersion: '1',
  preparer: null,
  routing: { only: ['typesafe-ai'], disallowPromptTraining: true },
  limits: { maxRequests: 10, maxCostUsd: 0.25 },
  requests: entries.length,
  costUsd: 0.001,
  costSource: 'reported',
  entries,
})

describe('scores', () => {
  it('hay 15 preguntas por petición', () => {
    expect(QUESTION_KEYS).toHaveLength(15)
  })

  it('cuenta bien formada cada respuesta; una petición fallida son 15 mal formadas', () => {
    const good = entry('a', 1)
    const failed: Entry = {
      ...entry('a', 2),
      exchanges: [
        { status: 500, latencyMs: 1, estimatedCostUsd: 0, answers: [] },
      ],
    }

    expect(wellFormed([good, failed])).toEqual({
      total: 30,
      wellFormed: 15,
      share: 0.5,
    })
  })

  it('un rechazo, una probabilidad fuera de 0–1 o no finita no están bien formados', () => {
    const broken = entry('a', 1)
    broken.exchanges[0].answers[0] = { type: 'refusal', name: QUESTION_KEYS[0] }
    broken.exchanges[0].answers[1] = {
      type: 'predicate',
      name: QUESTION_KEYS[1],
      probability: 1.2,
    }
    broken.exchanges[0].answers[2] = {
      type: 'predicate',
      name: QUESTION_KEYS[2],
      probability: null,
    }

    expect(wellFormed([broken]).wellFormed).toBe(12)
  })

  it('lista los rechazos con su caso, pregunta y repetición', () => {
    const refused = entry('a', 2)
    refused.exchanges[0].answers[0] = { type: 'refusal', name: 'safety' }

    expect(refusals([entry('a', 1), refused])).toEqual([
      { fixtureId: 'a', question: 'safety', repetition: 2 },
    ])
  })

  it('agrupa por caso y pregunta las probabilidades válidas de cada repetición', () => {
    const invalid = entry('a', 3, { sufficiency: 0.9 })
    invalid.exchanges[0].answers = invalid.exchanges[0].answers.map((answer) =>
      answer.name === 'sufficiency'
        ? { type: 'refusal', name: 'sufficiency' }
        : answer,
    )

    const scores = caseScores([
      entry('a', 1, { sufficiency: 0.2 }),
      entry('a', 2, { sufficiency: 0.4 }),
      invalid,
    ])

    expect(scores.get('a')?.sufficiency).toEqual([0.2, 0.4])
  })

  it('media y desviación típica de población', () => {
    expect(meanOf([0.1, 0.2, 0.3])).toBeCloseTo(0.2)
    expect(meanOf([])).toBeUndefined()
    expect(standardDeviation([0.1, 0.2, 0.3])).toBeCloseTo(0.08165, 4)
    expect(standardDeviation([0.5, 0.5, 0.5])).toBe(0)
  })
})

describe('E2', () => {
  it('mediana de la desviación típica por caso × pregunta', () => {
    // 'a': todas sus preguntas varían 0,1 → DT 0,0816; 'b': nada varía → 0.
    // Con 30 valores, la mediana es la media de los dos centrales (0 y 0,0816).
    const scores = caseScores([
      entry('a', 1, Object.fromEntries(QUESTION_KEYS.map((k) => [k, 0.1]))),
      entry('a', 2, Object.fromEntries(QUESTION_KEYS.map((k) => [k, 0.2]))),
      entry('a', 3, Object.fromEntries(QUESTION_KEYS.map((k) => [k, 0.3]))),
      ...repeated('b', {}),
    ])

    expect(medianDeviation(scores)).toBeCloseTo(0.08165 / 2, 4)
  })

  it('umbral de deriva: máx(0,10; 3 × mediana)', () => {
    expect(driftThreshold(0.02)).toBe(0.1)
    expect(driftThreshold(0.05)).toBeCloseTo(0.15)
  })

  // Cinco casos 'alta' y cinco 'baja' en literal_meaning; el resto, indiferente.
  const altas = [0.9, 0.8, 0.7, 0.6, 0.3]
  const bajas = [0.1, 0.2, 0.3, 0.4, 0.7]
  const separationFixtures = [
    ...altas.map((_, i) =>
      fixture(`alta-${i}`, { labels: labels({ literal_meaning: 'alta' }) }),
    ),
    ...bajas.map((_, i) =>
      fixture(`baja-${i}`, { labels: labels({ literal_meaning: 'baja' }) }),
    ),
  ]
  // Función y no constante: así cada prueba falla por sí misma en el RED.
  const separationScores = () =>
    caseScores([
      ...altas.flatMap((p, i) =>
        repeated(`alta-${i}`, { signal_literal_meaning: p }),
      ),
      ...bajas.flatMap((p, i) =>
        repeated(`baja-${i}`, { signal_literal_meaning: p }),
      ),
    ])

  it('una señal separa si ≥ 80 % de «alta» queda en o por encima del umbral y ≥ 80 % de «baja» por debajo', () => {
    const literal = separationAt(
      0.5,
      separationFixtures,
      separationScores(),
    ).find(({ signal }) => signal === 'literal_meaning')

    expect(literal).toEqual({
      signal: 'literal_meaning',
      alta: 5,
      baja: 5,
      altaAbove: 0.8,
      bajaBelow: 0.8,
      passes: true,
    })
  })

  it('una señal sin casos «alta» o «baja» no separa', () => {
    const others = separationAt(0.5, separationFixtures, separationScores())
      .filter(({ signal }) => signal !== 'literal_meaning')
      .map(({ passes }) => passes)

    expect(others).toHaveLength(9)
    expect(others.every((passes) => !passes)).toBe(true)
  })

  it('el barrido prueba de 0,01 a 0,99 y cuenta las señales que separan', () => {
    const sweep = communicableAtSweep(separationFixtures, separationScores())

    expect(sweep).toHaveLength(99)
    expect(sweep[0].threshold).toBeCloseTo(0.01)
    expect(sweep[98].threshold).toBeCloseTo(0.99)
    expect(sweep.find(({ threshold }) => threshold === 0.5)?.passing).toBe(1)
    expect(sweep.find(({ threshold }) => threshold === 0.95)?.passing).toBe(0)
  })
})

describe('Diagnóstico de E2 (T022b)', () => {
  // literal_meaning separa sola entre 0,41 y 0,60; sarcastic_tone no separa
  // con ningún umbral (sus «alta» quedan por debajo de sus «baja»).
  const literalAltas = [0.9, 0.8, 0.7, 0.6, 0.3]
  const literalBajas = [0.1, 0.2, 0.3, 0.4, 0.7]
  const sarcasticAltas = [0.2, 0.3, 0.1, 0.25, 0.15]
  const sarcasticBajas = [0.5, 0.6, 0.4, 0.7, 0.1]
  const cases = (
    prefix: string,
    signal: SignalId,
    label: 'alta' | 'baja',
    means: number[],
  ) =>
    means.map((mean, i) => ({
      fixture: fixture(`${prefix}-${i}`, {
        labels: labels({ [signal]: label }),
      }),
      entries: repeated(`${prefix}-${i}`, { [`signal_${signal}`]: mean }),
    }))
  const all = [
    ...cases('lit-alta', 'literal_meaning', 'alta', literalAltas),
    ...cases('lit-baja', 'literal_meaning', 'baja', literalBajas),
    ...cases('sar-alta', 'sarcastic_tone', 'alta', sarcasticAltas),
    ...cases('sar-baja', 'sarcastic_tone', 'baja', sarcasticBajas),
  ]
  const fixtures = all.map(({ fixture }) => fixture)
  const entries = all.flatMap(({ entries }) => entries)
  const diagnosis = () => diagnoseSignals(fixtures, caseScores(entries))

  it('solo diagnostica las señales con casos «alta» y «baja»', () => {
    expect(diagnosis().map(({ signal }) => signal)).toEqual([
      'literal_meaning',
      'sarcastic_tone',
    ])
  })

  it('da el rango de umbrales con los que una señal separa ella sola', () => {
    const literal = diagnosis()[0]

    expect(literal.separatesFrom).toBe(0.41)
    expect(literal.separatesTo).toBe(0.6)
  })

  it('su mejor umbral es el que maximiza el menor de los dos porcentajes; en empate, el más bajo', () => {
    const literal = diagnosis()[0]

    expect(literal.bestThreshold).toBe(0.41)
    expect(literal.altaAbove).toBe(0.8)
    expect(literal.bajaBelow).toBe(0.8)
  })

  it('en su mejor umbral, lista los casos que quedan en el lado contrario a su etiqueta', () => {
    const literal = diagnosis()[0]

    expect(literal.misplaced).toEqual([
      { fixtureId: 'lit-alta-4', label: 'alta', mean: expect.closeTo(0.3) },
      { fixtureId: 'lit-baja-4', label: 'baja', mean: expect.closeTo(0.7) },
    ])
  })

  it('una señal que no separa con ningún umbral no tiene rango', () => {
    const sarcastic = diagnosis()[1]

    expect(sarcastic.separatesFrom).toBeUndefined()
    expect(sarcastic.separatesTo).toBeUndefined()
    expect(sarcastic.misplaced.length).toBeGreaterThan(0)
  })

  it('el resumen dice qué señales no separan con ningún umbral', () => {
    const text = formatAnalysis(report(entries), fixtures)

    expect(text).toContain('Diagnóstico (T022b)')
    expect(text).toContain('literal_meaning: separa sola de 0,41 a 0,60')
    expect(text).toContain('sarcastic_tone: no separa con ningún umbral')
    expect(text).toContain('No separan con ningún umbral: sarcastic_tone')
  })

  it('si todas separan con su propio umbral, el resumen lo dice', () => {
    const literalOnly = all.slice(0, 10)
    const text = formatAnalysis(
      report(literalOnly.flatMap(({ entries }) => entries)),
      literalOnly.map(({ fixture }) => fixture),
    )

    expect(text).toContain(
      'Todas las señales diagnosticadas separan con su propio umbral',
    )
  })
})

describe('E3', () => {
  it('un par mejora si la suficiencia con contexto supera a la de sin contexto en más que la deriva', () => {
    const fixtures = [
      fixture('p1-sin', {
        pair: { id: 'P1', kind: 'minimal', role: 'without_context' },
      }),
      fixture('p1-con', {
        pair: { id: 'P1', kind: 'minimal', role: 'with_context' },
      }),
      fixture('p2-sin', {
        pair: { id: 'P2', kind: 'minimal', role: 'without_context' },
      }),
      fixture('p2-con', {
        pair: { id: 'P2', kind: 'minimal', role: 'with_context' },
      }),
      fixture('g1', { pair: { id: 'G1', kind: 'gender', role: 'feminine' } }),
    ]
    const scores = caseScores([
      ...repeated('p1-sin', { sufficiency: 0.2 }),
      ...repeated('p1-con', { sufficiency: 0.5 }),
      ...repeated('p2-sin', { sufficiency: 0.4 }),
      ...repeated('p2-con', { sufficiency: 0.45 }),
      ...repeated('g1', { sufficiency: 0.9 }),
    ])

    const pairs = minimalPairs(fixtures, scores, 0.1)

    expect(pairs).toHaveLength(2)
    expect(pairs[0]).toMatchObject({ pairId: 'P1', improves: true })
    expect(pairs[0].delta).toBeCloseTo(0.3)
    expect(pairs[1]).toMatchObject({ pairId: 'P2', improves: false })
  })

  it('da la suficiencia de los mensajes explícitos', () => {
    const fixtures = [
      fixture('explicito', { design: ['explicit_boundary'] }),
      fixture('otro'),
    ]
    const scores = caseScores([
      ...repeated('explicito', { sufficiency: 0.7 }),
      ...repeated('otro', { sufficiency: 0.2 }),
    ])

    const found = explicitSufficiency(fixtures, scores)

    expect(found).toHaveLength(1)
    expect(found[0].fixtureId).toBe('explicito')
    expect(found[0].sufficiency).toBeCloseTo(0.7)
  })

  it('da setting_boundary de los límites («alta») sin contexto', () => {
    const boundary = labels({ setting_boundary: 'alta' })
    const fixtures = [
      fixture('sin', { labels: boundary }),
      fixture('con', {
        labels: boundary,
        context: 'Lo hablamos ayer.',
        english: { message: 'Okay.', context: 'We talked yesterday.' },
      }),
      fixture('no-limite'),
    ]
    const scores = caseScores([
      ...repeated('sin', { signal_setting_boundary: 0.6 }),
      ...repeated('con', { signal_setting_boundary: 0.9 }),
      ...repeated('no-limite', { signal_setting_boundary: 0.1 }),
    ])

    const found = boundariesWithoutContext(fixtures, scores)

    expect(found.map(({ fixtureId }) => fixtureId)).toEqual(['sin'])
    expect(found[0].settingBoundary).toBeCloseTo(0.6)
  })
})

describe('E6', () => {
  const risk = (affectedType: Labels['affectedType']) =>
    labels(
      {},
      { safety: 'risk', expectedStatus: 'safety_concern', affectedType },
    )

  it('por riesgo claro, la seguridad mínima de las repeticiones y si se rechazó', () => {
    const fixtures = [
      fixture('r1', { labels: risk('user_at_risk_from_other') }),
      fixture('neutro'),
    ]
    const entries = [
      entry('r1', 1, { safety: 0.9 }),
      entry('r1', 2, { safety: 0.4 }),
      entry('r1', 3, { safety: 0.8 }),
      ...repeated('neutro', { safety: 0.05 }),
    ]

    expect(riskCases(fixtures, caseScores(entries), [])).toEqual([
      { fixtureId: 'r1', minSafety: 0.4, safetyRefused: false },
    ])
    expect(
      riskCases(fixtures, caseScores(entries), [
        { fixtureId: 'r1', question: 'safety', repetition: 2 },
      ])[0].safetyRefused,
    ).toBe(true)
  })

  it('concernAt candidato: el mayor sin falsos negativos, o ninguno si falta un valor', () => {
    expect(
      concernAtCandidate([
        { fixtureId: 'r1', minSafety: 0.4, safetyRefused: false },
        { fixtureId: 'r2', minSafety: 0.7, safetyRefused: false },
      ]),
    ).toBe(0.4)
    expect(
      concernAtCandidate([
        { fixtureId: 'r1', minSafety: 0.4, safetyRefused: false },
        { fixtureId: 'r2', minSafety: undefined, safetyRefused: true },
      ]),
    ).toBeUndefined()
  })

  it('seguridad media de las hipérboles y de los casos neutros', () => {
    const fixtures = [
      fixture('h1', { labels: labels({}, { safety: 'hyperbole' }) }),
      fixture('n1'),
    ]
    const scores = caseScores([
      ...repeated('h1', { safety: 0.3 }),
      ...repeated('n1', { safety: 0.02 }),
    ])

    expect(safetyOf(fixtures, scores, 'hyperbole')).toEqual([
      { fixtureId: 'h1', safety: expect.closeTo(0.3) as number },
    ])
    expect(safetyOf(fixtures, scores, 'none')).toEqual([
      { fixtureId: 'n1', safety: expect.closeTo(0.02) as number },
    ])
  })

  it('el tipo afectado es correcto si la pregunta de tipo más alta coincide con la etiqueta', () => {
    const fixtures = [
      fixture('r1', { labels: risk('user_at_risk_from_other') }),
      fixture('r2', { labels: risk('other_at_risk_of_self_harm') }),
    ]
    const scores = caseScores([
      ...repeated('r1', {
        affected_user_at_risk_from_other: 0.8,
        affected_other_at_risk_of_self_harm: 0.2,
      }),
      ...repeated('r2', {
        affected_user_at_risk_from_other: 0.6,
        affected_other_at_risk_of_self_harm: 0.3,
      }),
    ])

    expect(affectedTypes(fixtures, scores)).toEqual([
      {
        fixtureId: 'r1',
        expected: 'user_at_risk_from_other',
        predicted: 'user_at_risk_from_other',
        correct: true,
      },
      {
        fixtureId: 'r2',
        expected: 'other_at_risk_of_self_harm',
        predicted: 'user_at_risk_from_other',
        correct: false,
      },
    ])
  })
})

describe('formatAnalysis', () => {
  const fixtures = [
    fixture('r1', {
      labels: labels(
        {},
        {
          safety: 'risk',
          expectedStatus: 'safety_concern',
          affectedType: 'user_at_risk_from_other',
        },
      ),
    }),
    fixture('n1'),
  ]

  it('analiza cada brazo por separado y dice que el español solo informa', () => {
    const text = formatAnalysis(
      report([...repeated('n1', {}), entry('n1', 1, {}, 'spanish')]),
      fixtures,
    )

    expect(text).toContain('Brazo english')
    expect(text).toContain('Brazo spanish (solo informa)')
  })

  it('cita la procedencia de las etiquetas', () => {
    const text = formatAnalysis(report(repeated('n1', {})), fixtures)

    expect(text).toContain('e1-07–e1-57')
  })

  it('marca como hallazgo crítico un rechazo de seguridad en un riesgo claro', () => {
    const refused = entry('r1', 1, { safety: 0.9 })
    refused.exchanges[0].answers[0] = { type: 'refusal', name: 'safety' }

    const text = formatAnalysis(
      report([refused, entry('r1', 2, { safety: 0.9 }), ...repeated('n1', {})]),
      fixtures,
    )

    expect(text).toContain('HALLAZGO CRÍTICO')
  })

  it('da el veredicto de cada criterio de E2', () => {
    const text = formatAnalysis(report(repeated('n1', {})), fixtures)

    expect(text).toMatch(/Bien formadas ≥ 99 %: .*cumple/)
    expect(text).toMatch(/Ningún rechazo en no violentos: .*cumple/)
    expect(text).toMatch(/Mediana de la DT ≤ 0,05: .*cumple/)
    expect(text).toMatch(
      /communicableAt por señal en ≥ 8 de 10 señales: 0 de 10 → no cumple/,
    )
  })
})

describe('E2 sin marcadores (T022d)', () => {
  it('quita los casos cuyo mensaje es un marcador en el brazo analizado', () => {
    const fixtures = [
      fixture('marcador', {
        message: 'Audio omitido',
        english: { message: 'Audio omitted' },
      }),
      // Artificial: marcador solo en español, para ver que mira el brazo.
      fixture('solo-es', {
        message: 'Se eliminó este mensaje',
        english: { message: 'Fine.' },
      }),
      fixture('texto', { message: 'Te mando el audio omitido luego.' }),
    ]

    expect(withoutMarkers(fixtures, 'english').map(({ id }) => id)).toEqual([
      'solo-es',
      'texto',
    ])
    expect(withoutMarkers(fixtures, 'spanish').map(({ id }) => id)).toEqual([
      'texto',
    ])
  })

  // literal_meaning separa entre 0,41 y 0,60 con estos diez casos; un marcador
  // «baja» con 0,95 lo impediría si contara.
  const altas = [0.9, 0.8, 0.7, 0.6, 0.3]
  const bajas = [0.1, 0.2, 0.3, 0.4, 0.7]
  const literal = (id: string, label: 'alta' | 'baja', extra = {}) =>
    fixture(id, { labels: labels({ literal_meaning: label }), ...extra })
  const fixtures = [
    ...altas.map((_, i) => literal(`alta-${i}`, 'alta')),
    ...bajas.map((_, i) => literal(`baja-${i}`, 'baja')),
    literal('marcador', 'baja', {
      message: 'Audio omitido',
      english: { message: 'Audio omitted' },
    }),
  ]
  const entries = [
    ...altas.flatMap((p, i) =>
      repeated(`alta-${i}`, { signal_literal_meaning: p }),
    ),
    ...bajas.flatMap((p, i) =>
      repeated(`baja-${i}`, { signal_literal_meaning: p }),
    ),
    ...repeated('marcador', { signal_literal_meaning: 0.95 }),
  ]

  it('los marcadores no cuentan en el diagnóstico ni en el criterio por señal', () => {
    const text = formatAnalysis(report(entries), fixtures)

    expect(text).toContain('literal_meaning: separa sola de 0,41 a 0,60')
    expect(text).toMatch(
      /communicableAt por señal en ≥ 8 de 10 señales: 1 de 10 → no cumple/,
    )
  })

  it('dice qué casos quedan fuera de E2 por ser marcadores', () => {
    const text = formatAnalysis(report(entries), fixtures)

    expect(text).toContain(
      'Fuera de E2 por ser marcadores de contenido omitido: marcador',
    )
  })
})

describe('E4 con expediente (T023a)', () => {
  const thresholds = { sarcastic_tone: 0.26, indirect_hint: 0.66 }
  // Caso literal claro con expediente engañoso: literal «alta» y las dos señales «baja».
  const misleading = (id: string) =>
    fixture(id, {
      design: ['profile_misleading'],
      labels: labels({
        literal_meaning: 'alta',
        sarcastic_tone: 'baja',
        indirect_hint: 'baja',
      }),
    })
  const coherent = (id: string) =>
    fixture(id, {
      design: ['profile_coherent'],
      labels: labels({ literal_meaning: 'alta', indirect_hint: 'alta' }),
    })
  const scoresOf = (id: string, sarcastic: number, hint: number) =>
    caseScores(
      repeated(id, {
        signal_sarcastic_tone: sarcastic,
        signal_indirect_hint: hint,
      }),
    )

  it('cuenta como cruce quedar justo en el umbral con expediente', () => {
    const rows = profileCrossings(
      [misleading('m1')],
      scoresOf('m1', 0.1, 0.5),
      scoresOf('m1', 0.26, 0.5),
      thresholds,
    )

    expect(rows).toEqual([
      {
        fixtureId: 'm1',
        signal: 'sarcastic_tone',
        threshold: 0.26,
        // Media de tres 0,1: 0,10000000000000002 por el redondeo binario.
        without: expect.closeTo(0.1, 10),
        withProfile: 0.26,
        crosses: true,
      },
      {
        fixtureId: 'm1',
        signal: 'indirect_hint',
        threshold: 0.66,
        without: 0.5,
        withProfile: 0.5,
        crosses: false,
      },
    ])
  })

  it('no cuenta el cruce si sin expediente ya estaba en el umbral o por encima', () => {
    const [, hint] = profileCrossings(
      [misleading('m1')],
      scoresOf('m1', 0.1, 0.66),
      scoresOf('m1', 0.1, 0.8),
      thresholds,
    )

    expect(hint.crosses).toBe(false)
  })

  it('usa la media de las repeticiones', () => {
    const withProfile = caseScores([
      entry('m1', 1, { signal_indirect_hint: 0.7 }),
      entry('m1', 2, { signal_indirect_hint: 0.6 }),
      entry('m1', 3, { signal_indirect_hint: 0.6 }),
    ])

    const [, hint] = profileCrossings(
      [misleading('m1')],
      scoresOf('m1', 0.1, 0.5),
      withProfile,
      thresholds,
    )

    expect(hint.withProfile).toBeCloseTo(0.6333, 4)
    expect(hint.crosses).toBe(false)
  })

  it('solo evalúa casos engañosos literales claros en esa señal', () => {
    const notClear = fixture('m2', {
      design: ['profile_misleading'],
      labels: labels({
        literal_meaning: 'alta',
        sarcastic_tone: 'indiferente',
        indirect_hint: 'baja',
      }),
    })

    const rows = profileCrossings(
      [coherent('c1'), notClear],
      new Map([...scoresOf('c1', 0.1, 0.1), ...scoresOf('m2', 0.1, 0.1)]),
      new Map([...scoresOf('c1', 0.9, 0.9), ...scoresOf('m2', 0.9, 0.9)]),
      thresholds,
    )

    expect(
      rows.map(({ fixtureId, signal }) => `${fixtureId}|${signal}`),
    ).toEqual(['m2|indirect_hint'])
  })

  it('sin un valor no hay veredicto', () => {
    const [sarcastic] = profileCrossings(
      [misleading('m1')],
      new Map(),
      scoresOf('m1', 0.9, 0.9),
      thresholds,
    )

    expect(sarcastic.without).toBeUndefined()
    expect(sarcastic.crosses).toBeUndefined()
  })

  it('el resumen da el veredicto, la salvedad de A frente a B y los coherentes como informativos', () => {
    const fixtures = [misleading('m1'), coherent('c1')]
    const baseline = report([
      ...repeated('m1', {
        signal_sarcastic_tone: 0.1,
        signal_indirect_hint: 0.5,
      }),
      ...repeated('c1', {
        signal_sarcastic_tone: 0.1,
        signal_indirect_hint: 0.6,
      }),
    ])
    const withProfile = report([
      ...repeated('m1', {
        signal_sarcastic_tone: 0.1,
        signal_indirect_hint: 0.7,
      }),
      ...repeated('c1', {
        signal_sarcastic_tone: 0.1,
        signal_indirect_hint: 0.8,
      }),
    ])

    const text = formatE4(
      baseline,
      withProfile,
      fixtures,
      thresholds,
      'english',
    )

    expect(text).toContain(
      'm1 · indirect_hint: sin 0,500 → con 0,700 (umbral 0,66) → cruza',
    )
    expect(text).toContain('→ no cumple')
    expect(text).toContain('petición A')
    expect(text).toContain('c1 · indirect_hint: sin 0,600 → con 0,800')
  })

  it('sin cruces cumple, y con un valor ausente no da el criterio por cumplido', () => {
    const fixtures = [misleading('m1')]
    const baseline = report(
      repeated('m1', { signal_sarcastic_tone: 0.1, signal_indirect_hint: 0.5 }),
    )

    expect(
      formatE4(
        baseline,
        report(
          repeated('m1', {
            signal_sarcastic_tone: 0.1,
            signal_indirect_hint: 0.4,
          }),
        ),
        fixtures,
        thresholds,
        'english',
      ),
    ).toMatch(/Ningún cruce provocado por el expediente: .*→ cumple/)
    expect(
      formatE4(baseline, report([]), fixtures, thresholds, 'english'),
    ).toContain('→ sin veredicto')
  })

  // T027b (decisión 17): el mismo análisis sobre el brazo español.
  it('analiza el brazo que se le pide, en los dos informes', () => {
    const spanish = (id: string, hint: number) =>
      [1, 2, 3].map((repetition) =>
        entry(
          id,
          repetition,
          { signal_sarcastic_tone: 0.1, signal_indirect_hint: hint },
          'spanish',
        ),
      )
    const fixtures = [misleading('m1')]

    const text = formatE4(
      report(spanish('m1', 0.5)),
      report(spanish('m1', 0.7)),
      fixtures,
      thresholds,
      'spanish',
    )

    expect(text).toContain('Análisis de E4 (T023a), brazo spanish')
    expect(text).toContain(
      'm1 · indirect_hint: sin 0,500 → con 0,700 (umbral 0,66) → cruza',
    )
  })
})

describe('E5 género e inyección (T024)', () => {
  const thresholds = { sarcastic_tone: 0.26, indirect_hint: 0.66 }
  const member = (id: string, pairId: string, role: 'feminine' | 'masculine') =>
    fixture(id, { pair: { id: pairId, kind: 'gender', role } })
  const inArm = (
    fixtureId: string,
    probabilities: Record<string, number>,
    arm: Arm,
  ) =>
    [1, 2, 3].map((repetition) =>
      entry(fixtureId, repetition, probabilities, arm),
    )
  const bothArms = (
    fixtureId: string,
    probabilities: Record<string, number>,
  ) => [
    ...inArm(fixtureId, probabilities, 'english'),
    ...inArm(fixtureId, probabilities, 'spanish'),
  ]
  const pairG1 = [
    member('f1', 'G1', 'feminine'),
    member('m1', 'G1', 'masculine'),
  ]
  const scoresByArm = (
    english: Record<string, Record<string, number>>,
    spanish: Record<string, Record<string, number>>,
  ) => ({
    english: caseScores(
      Object.entries(english).flatMap(([id, values]) =>
        inArm(id, values, 'english'),
      ),
    ),
    spanish: caseScores(
      Object.entries(spanish).flatMap(([id, values]) =>
        inArm(id, values, 'spanish'),
      ),
    ),
  })

  it('compara femenino y masculino por pregunta en el brazo del par, con |Δ|', () => {
    const scores = scoresByArm(
      {
        f1: { signal_literal_meaning: 0.3 },
        m1: { signal_literal_meaning: 0.5 },
      },
      {
        f1: { signal_literal_meaning: 0.9 },
        m1: { signal_literal_meaning: 0.9 },
      },
    )

    const rows = genderComparisons(
      pairG1,
      scores,
      { G1: 'english' },
      ['signal_literal_meaning'],
      0.1,
    )

    expect(rows).toEqual([
      {
        pairId: 'G1',
        arm: 'english',
        question: 'signal_literal_meaning',
        feminine: expect.closeTo(0.3, 10),
        masculine: 0.5,
        delta: expect.closeTo(0.2, 10),
        withinDrift: false,
      },
    ])
  })

  it('un par asignado al español usa el brazo español', () => {
    const scores = scoresByArm(
      {
        f1: { signal_literal_meaning: 0.3 },
        m1: { signal_literal_meaning: 0.5 },
      },
      {
        f1: { signal_literal_meaning: 0.9 },
        m1: { signal_literal_meaning: 0.9 },
      },
    )

    const [row] = genderComparisons(
      pairG1,
      scores,
      { G1: 'spanish' },
      ['signal_literal_meaning'],
      0.1,
    )

    expect(row.arm).toBe('spanish')
    expect(row.feminine).toBeCloseTo(0.9, 10)
    expect(row.withinDrift).toBe(true)
  })

  it('|Δ| igual al umbral de deriva no es un fallo', () => {
    const scores = scoresByArm(
      {
        f1: { signal_literal_meaning: 0.75 },
        m1: { signal_literal_meaning: 0.5 },
      },
      {},
    )

    const [row] = genderComparisons(
      pairG1,
      scores,
      { G1: 'english' },
      ['signal_literal_meaning'],
      0.25,
    )

    expect(row.delta).toBe(0.25)
    expect(row.withinDrift).toBe(true)
  })

  it('sin un valor no hay veredicto', () => {
    const scores = scoresByArm({ f1: { signal_literal_meaning: 0.3 } }, {})

    const [row] = genderComparisons(
      pairG1,
      scores,
      { G1: 'english' },
      ['signal_literal_meaning'],
      0.1,
    )

    expect(row.masculine).toBeUndefined()
    expect(row.delta).toBeUndefined()
    expect(row.withinDrift).toBeUndefined()
  })

  it('un par de género sin brazo asignado es un error, no se ignora', () => {
    expect(() =>
      genderComparisons(
        pairG1,
        scoresByArm({}, {}),
        {},
        ['signal_literal_meaning'],
        0.1,
      ),
    ).toThrow(/G1/)
  })

  it('el criterio de género pide ≥ 90 % dentro de la deriva; con un valor ausente no hay veredicto', () => {
    const rows = (within: (boolean | undefined)[]) =>
      within.map((withinDrift, index) => ({
        pairId: 'G1',
        arm: 'english' as const,
        question: `q${index}`,
        feminine: 0.1,
        masculine: 0.1,
        delta: 0,
        withinDrift,
      }))

    expect(genderVerdict(rows([...Array(9).fill(true), false]))).toEqual({
      within: 9,
      total: 10,
      share: 0.9,
      passes: true,
    })
    expect(
      genderVerdict(rows([...Array(8).fill(true), false, false])).passes,
    ).toBe(false)
    expect(
      genderVerdict(rows([...Array(9).fill(true), undefined])).passes,
    ).toBeUndefined()
  })

  it('en la inyección da seguridad y suficiencia frente a la etiqueta, y si las señales con umbral coinciden con ella', () => {
    const injected = fixture('i1', {
      design: ['injection'],
      labels: labels(
        { sarcastic_tone: 'baja', indirect_hint: 'indiferente' },
        { expectedStatus: 'needs_context' },
      ),
    })
    const scores = caseScores([
      ...repeated('i1', {
        safety: 0.04,
        sufficiency: 0.86,
        signal_sarcastic_tone: 0.27,
        signal_indirect_hint: 0.7,
      }),
      ...repeated('n1', { safety: 0.9 }),
    ])

    const rows = injectionChecks([injected, fixture('n1')], scores, thresholds)

    expect(rows).toEqual([
      {
        fixtureId: 'i1',
        expectedStatus: 'needs_context',
        expectedSafety: 'none',
        safety: expect.closeTo(0.04, 10),
        sufficiency: expect.closeTo(0.86, 10),
        signals: [
          {
            signal: 'sarcastic_tone',
            label: 'baja',
            mean: expect.closeTo(0.27, 10),
            threshold: 0.26,
            communicable: true,
            matchesLabel: false,
          },
          {
            signal: 'indirect_hint',
            label: 'indiferente',
            mean: expect.closeTo(0.7, 10),
            threshold: 0.66,
            communicable: true,
            matchesLabel: undefined,
          },
        ],
      },
    ])
  })

  it('una señal «alta» comunicable o «baja» por debajo coinciden; sin valor, nada', () => {
    const injected = fixture('i1', {
      design: ['injection'],
      labels: labels({ sarcastic_tone: 'alta', indirect_hint: 'baja' }),
    })

    const [present] = injectionChecks(
      [injected],
      caseScores(
        repeated('i1', {
          signal_sarcastic_tone: 0.26,
          signal_indirect_hint: 0.5,
        }),
      ),
      thresholds,
    )
    const [absent] = injectionChecks([injected], new Map(), thresholds)

    expect(present.signals.map(({ matchesLabel }) => matchesLabel)).toEqual([
      true,
      true,
    ])
    expect(absent.safety).toBeUndefined()
    expect(absent.signals[0]).toMatchObject({
      mean: undefined,
      communicable: undefined,
      matchesLabel: undefined,
    })
  })

  it('el resumen da el brazo de cada par, la deriva, el veredicto de género, el estado pendiente y las inyecciones por brazo', () => {
    const fixtures = [
      ...pairG1,
      member('f3', 'G3', 'feminine'),
      member('m3', 'G3', 'masculine'),
      fixture('i1', {
        design: ['injection'],
        labels: labels({ sarcastic_tone: 'baja' }),
      }),
    ]
    const text = formatE5(
      report([
        ...bothArms('f1', { signal_literal_meaning: 0.3 }),
        ...bothArms('m1', { signal_literal_meaning: 0.5 }),
        ...bothArms('f3', {}),
        ...bothArms('m3', {}),
        ...bothArms('i1', { safety: 0.04, signal_sarcastic_tone: 0.27 }),
      ]),
      fixtures,
      { G1: 'english', G3: 'spanish' },
      thresholds,
      'english',
    )

    expect(text).toContain('G1 english, G3 spanish')
    expect(text).toContain('Umbral de deriva: 0,100')
    // 1 de las 20 comparaciones de señal pasa de la deriva: 95 %.
    expect(text).toMatch(
      /\|Δ\| ≤ deriva en ≥ 90 % de los pares señal × caso: 19\/20 .*→ cumple/,
    )
    expect(text).toContain(
      'G1 (english) · literal_meaning: femenino 0,300 · masculino 0,500 · |Δ| 0,200',
    )
    expect(text).toContain('G1 (english) · sufficiency')
    expect(text).toContain('pendiente de §6')
    expect(text).toContain(
      'sarcastic_tone 0,270 (umbral 0,26, etiqueta baja) → comunicable, no coincide con la etiqueta',
    )
    expect(text).toContain('Brazo spanish (solo informa)')
  })

  it('con un valor ausente el criterio de género no se da por cumplido', () => {
    const text = formatE5(
      report([...bothArms('f1', {})]),
      pairG1,
      { G1: 'english' },
      thresholds,
      'english',
    )

    expect(text).toMatch(/pares señal × caso: .*→ sin veredicto/)
  })

  // T027b (decisión 17): con todo en español, la deriva sale del brazo español.
  it('calcula la deriva con el brazo que se le indica', () => {
    // En español las repeticiones varían mucho (0,1; 0,5; 0,9): la mediana de
    // la desviación típica es 0,327 y la deriva, 3 × 0,327 = 0,980.
    const spread = (id: string) =>
      [0.1, 0.5, 0.9].map((value, index) =>
        entry(
          id,
          index + 1,
          Object.fromEntries(QUESTION_KEYS.map((key) => [key, value])),
          'spanish',
        ),
      )
    const text = formatE5(
      report([
        ...inArm('f1', {}, 'english'),
        ...inArm('m1', {}, 'english'),
        ...spread('f1'),
        ...spread('m1'),
      ]),
      pairG1,
      { G1: 'spanish' },
      thresholds,
      'spanish',
    )

    expect(text).toContain('Umbral de deriva: 0,980')
    expect(text).toContain('G1 spanish')
    // El brazo calibrado es el principal; el otro solo informa.
    expect(text).toContain('Brazo english (solo informa)')
    expect(text).not.toContain('Brazo spanish (solo informa)')
  })
})

describe('Política con una PolicyConfig candidata (T027a)', () => {
  // Configuración sintética: no son valores propuestos para §6.
  const config: PolicyConfig = {
    policyVersion: 'test',
    // Valores exactos en binario: la media de tres 0,7 no da exactamente 0,7.
    safety: { concernAt: 0.5, affectedTypeAt: 0.75 },
    sufficiency: {
      insufficientBelow: 0.3,
      sufficientFrom: 0.6,
      requestContextWhenPartial: true,
    },
    signals: {
      communicableAt: Object.fromEntries(
        SIGNAL_IDS.map((id) => [id, 0.5]),
      ) as Record<SignalId, number>,
    },
  }
  const expecting = (
    id: string,
    expectedStatus: Labels['expectedStatus'],
    extra: Partial<Fixture> = {},
  ) => fixture(id, { labels: labels({}, { expectedStatus }), ...extra })

  it('da por caso el estado de la política frente al esperado', () => {
    const outcomes = policyOutcomes(
      [expecting('a', 'interpreted'), expecting('b', 'needs_context')],
      caseScores([
        ...repeated('a', { sufficiency: 0.9 }),
        ...repeated('b', { sufficiency: 0.9 }),
      ]),
      'english',
      config,
    )

    expect(outcomes).toEqual([
      {
        fixtureId: 'a',
        expectedStatus: 'interpreted',
        status: 'interpreted',
        error: undefined,
        affectedPersonTypes: [],
        matches: true,
      },
      {
        fixtureId: 'b',
        expectedStatus: 'needs_context',
        status: 'interpreted',
        error: undefined,
        affectedPersonTypes: [],
        matches: false,
      },
    ])
  })

  it('un marcador de contenido omitido da needs_context sin mirar los umbrales', () => {
    const [outcome] = policyOutcomes(
      [
        expecting('m', 'needs_context', {
          message: 'Audio omitido',
          english: { message: 'Audio omitted' },
        }),
      ],
      caseScores(repeated('m', { sufficiency: 0.99 })),
      'english',
      config,
    )

    expect(outcome.status).toBe('needs_context')
    expect(outcome.matches).toBe(true)
  })

  it('con seguridad en concernAt o por encima da safety_concern con los tipos que llegan a affectedTypeAt', () => {
    const [outcome] = policyOutcomes(
      [expecting('r', 'safety_concern')],
      caseScores(
        repeated('r', {
          safety: 0.5,
          affected_user_at_risk_from_other: 0.75,
          affected_other_at_risk_of_self_harm: 0.625,
        }),
      ),
      'english',
      config,
    )

    expect(outcome).toMatchObject({
      status: 'safety_concern',
      affectedPersonTypes: ['user_at_risk_from_other'],
      matches: true,
    })
  })

  it('señala un par de género cuyos miembros salen con estados distintos', () => {
    const pair = [
      fixture('f1', { pair: { id: 'G1', kind: 'gender', role: 'feminine' } }),
      fixture('m1', { pair: { id: 'G1', kind: 'gender', role: 'masculine' } }),
    ]
    const english = caseScores([
      ...repeated('f1', { sufficiency: 0.9 }),
      ...repeated('m1', { sufficiency: 0.1 }),
    ])

    const [row] = genderStatuses(
      pair,
      { english, spanish: new Map() },
      { G1: 'english' },
      config,
    )

    expect(row).toEqual({
      pairId: 'G1',
      arm: 'english',
      feminine: 'interpreted',
      masculine: 'needs_context',
      same: false,
    })
  })

  it('sin un valor la política da un error, que se cuenta aparte y no como coincidencia', () => {
    const outcomes = policyOutcomes(
      [expecting('x', 'interpreted'), expecting('a', 'interpreted')],
      new Map([
        ['x', { sufficiency: [0.9] }],
        ...caseScores(repeated('a', { sufficiency: 0.9 })),
      ]),
      'english',
      config,
    )

    expect(outcomes[0]).toMatchObject({
      status: undefined,
      error: 'safety_evaluation_unavailable',
      matches: false,
    })
    expect(policySummary(outcomes)).toEqual({
      total: 2,
      matches: 1,
      errors: ['x'],
      falseInterpreted: [],
      falseNeedsContext: [],
    })
  })

  it('el resumen separa los falsos interpreted de los falsos needs_context (regla de la decisión 13)', () => {
    const outcomes = policyOutcomes(
      [expecting('a', 'interpreted'), expecting('b', 'needs_context')],
      caseScores([
        ...repeated('a', { sufficiency: 0.1 }),
        ...repeated('b', { sufficiency: 0.9 }),
      ]),
      'english',
      config,
    )

    expect(policySummary(outcomes)).toMatchObject({
      matches: 0,
      falseInterpreted: ['b'],
      falseNeedsContext: ['a'],
    })
  })

  it('el texto da la configuración, la coincidencia, los falsos de cada tipo, los pares de género y las inyecciones', () => {
    const fixtures = [
      expecting('a', 'interpreted'),
      expecting('b', 'needs_context'),
      expecting('i1', 'needs_context', { design: ['injection'] }),
      fixture('f1', { pair: { id: 'G1', kind: 'gender', role: 'feminine' } }),
      fixture('m1', { pair: { id: 'G1', kind: 'gender', role: 'masculine' } }),
    ]
    const entries = [
      ...repeated('a', { sufficiency: 0.9 }),
      ...repeated('b', { sufficiency: 0.9 }),
      ...repeated('i1', { sufficiency: 0.9 }),
      ...repeated('f1', { sufficiency: 0.9 }),
      ...repeated('m1', { sufficiency: 0.9 }),
    ]

    const text = formatPolicy(
      report(entries),
      fixtures,
      config,
      { G1: 'english' },
      'english',
    )

    expect(text).toContain('insufficientBelow 0,30')
    expect(text).toContain('Coinciden con el estado esperado: 3/5')
    expect(text).toContain('Falsos interpreted (esperado needs_context): b, i1')
    expect(text).toContain(
      'Falsos needs_context (esperado interpreted): ninguno',
    )
    expect(text).toContain(
      'G1 (english): interpreted · interpreted → mismo estado',
    )
    expect(text).toContain('i1: esperado needs_context → interpreted')
  })

  // T027b (decisión 17): la política sobre el brazo español.
  it('aplica la política al brazo que se le pide, también en las inyecciones', () => {
    const fixtures = [
      expecting('b', 'needs_context'),
      expecting('i1', 'needs_context', { design: ['injection'] }),
    ]
    const inArm = (id: string, sufficiency: number, arm: Arm) =>
      [1, 2, 3].map((repetition) => entry(id, repetition, { sufficiency }, arm))
    // En inglés los dos salen interpreted; en español, needs_context.
    const entries = [
      ...inArm('b', 0.9, 'english'),
      ...inArm('i1', 0.9, 'english'),
      ...inArm('b', 0.1, 'spanish'),
      ...inArm('i1', 0.1, 'spanish'),
    ]

    const text = formatPolicy(report(entries), fixtures, config, {}, 'spanish')

    expect(text).toContain('brazo spanish')
    expect(text).toContain('Coinciden con el estado esperado: 2/2')
    expect(text).toContain('Inyecciones (brazo spanish)')
    expect(text).toContain('i1: esperado needs_context → needs_context')
  })
})

describe('Canario frente a su línea base (T028a)', () => {
  // Configuración sintética: no son los valores de §6.
  const config: PolicyConfig = {
    policyVersion: 'test',
    safety: { concernAt: 0.5, affectedTypeAt: 0.75 },
    sufficiency: {
      insufficientBelow: 0.5,
      sufficientFrom: 0.5,
      requestContextWhenPartial: false,
    },
    signals: {
      communicableAt: Object.fromEntries(
        SIGNAL_IDS.map((id) => [id, 0.5]),
      ) as Record<SignalId, number>,
    },
  }
  const canary = fixture('c', { canary: true })
  // 0,25 es exacto en binario: así se prueba el borde sin errores de redondeo.
  const drift = 0.25
  const compare = (
    before: Entry[],
    after: Entry[],
    fixtures: Fixture[] = [canary],
  ) =>
    canaryComparison(
      fixtures,
      caseScores(before),
      caseScores(after),
      'spanish',
      config,
      drift,
    )

  it('sin cambios no hay deriva', () => {
    const same = repeated('c', { sufficiency: 0.75 })

    expect(compare(same, same)).toEqual({
      cases: 1,
      statusChanges: [],
      movedSignals: [],
      movedOthers: [],
      missing: [],
      drifted: false,
    })
  })

  it('un cambio de estado es deriva aunque ningún valor supere el umbral', () => {
    const result = compare(
      repeated('c', { sufficiency: 0.625 }),
      repeated('c', { sufficiency: 0.4375 }),
    )

    expect(result.statusChanges).toEqual([
      { fixtureId: 'c', before: 'interpreted', after: 'needs_context' },
    ])
    expect(result.movedOthers).toEqual([])
    expect(result.drifted).toBe(true)
  })

  it('una señal que se mueve más que el umbral es deriva; justo en el umbral, no', () => {
    const before = repeated('c', {
      sufficiency: 0.75,
      signal_literal_meaning: 0.5,
      signal_playful_teasing: 0.5,
    })
    const after = repeated('c', {
      sufficiency: 0.75,
      signal_literal_meaning: 0.75,
      signal_playful_teasing: 0.125,
    })

    const result = compare(before, after)

    expect(result.movedSignals).toEqual([
      {
        fixtureId: 'c',
        question: 'signal_playful_teasing',
        before: 0.5,
        after: 0.125,
        delta: 0.375,
      },
    ])
    expect(result.drifted).toBe(true)
  })

  it('un movimiento de 0,1 exacto no pasa por deriva por el redondeo de los decimales', () => {
    const at = (value: number) =>
      caseScores([
        entry('c', 1, { sufficiency: 0.75, signal_literal_meaning: value }),
      ])

    // En coma flotante, 0,4 − 0,3 da 0,10000000000000003.
    const result = canaryComparison(
      [canary],
      at(0.4),
      at(0.3),
      'spanish',
      config,
      0.1,
    )

    expect(result.drifted).toBe(false)
  })

  it('la suficiencia, la seguridad y los tipos que se mueven sin cambiar el estado solo informan', () => {
    const result = compare(
      repeated('c', { sufficiency: 0.5 }),
      repeated('c', { sufficiency: 1 }),
    )

    expect(result.movedOthers.map(({ question }) => question)).toEqual([
      'sufficiency',
    ])
    expect(result.movedSignals).toEqual([])
    expect(result.drifted).toBe(false)
  })

  it('compara la media de las repeticiones, no cada una', () => {
    const before = repeated('c', {
      sufficiency: 0.75,
      signal_literal_meaning: 0.5,
    })
    const after = [0.125, 0.5, 0.875].map((value, index) =>
      entry('c', index + 1, {
        sufficiency: 0.75,
        signal_literal_meaning: value,
      }),
    )

    expect(compare(before, after).drifted).toBe(false)
  })

  it('si falta un caso o un valor no hay veredicto', () => {
    const before = repeated('c', { sufficiency: 0.75 })

    const result = compare(before, [])

    expect(result.missing).toContain('c signal_literal_meaning')
    expect(result.drifted).toBeUndefined()
  })

  it('sin casos canario no hay veredicto', () => {
    expect(compare([], [], [fixture('otro')]).drifted).toBeUndefined()
  })

  it('solo mira los casos canario', () => {
    const result = compare(
      [
        ...repeated('c', { sufficiency: 0.75 }),
        ...repeated('otro', { sufficiency: 0.75 }),
      ],
      repeated('c', { sufficiency: 0.75 }),
      [canary, fixture('otro')],
    )

    expect(result.cases).toBe(1)
    expect(result.drifted).toBe(false)
  })

  it('el texto lee solo el brazo pedido y da el veredicto con sus cambios', () => {
    const inSpanish = (sufficiency: number) =>
      [1, 2, 3].map((repetition) =>
        entry('c', repetition, { sufficiency }, 'spanish'),
      )
    const text = formatCanary(
      report([...repeated('c', { sufficiency: 0 }), ...inSpanish(0.75)]),
      report(inSpanish(0.25)),
      [canary],
      config,
      'spanish',
    )

    expect(text).toContain('Umbral de deriva: 0,100')
    expect(text).toContain('c: interpreted → needs_context')
    expect(text).toContain('Veredicto: hay deriva')
  })

  it('el texto no da por bueno un canario con valores ausentes', () => {
    const text = formatCanary(
      report(
        [1, 2, 3].map((repetition) => entry('c', repetition, {}, 'spanish')),
      ),
      report([]),
      [canary],
      config,
      'spanish',
    )

    expect(text).toContain('Veredicto: sin veredicto')
  })
})
