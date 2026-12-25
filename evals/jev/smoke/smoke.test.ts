import { HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import {
  AFFECTED,
  answersFor,
  API_KEY,
  gateway,
  SAFETY,
  SUFFICIENCY,
  type Override,
  type Sent,
} from '../../../src/test/jevGateway.ts'
import { FIXTURES } from '../fixtures/cases.ts'
import type { Io } from '../runner/run.ts'
import { main, runSmoke, SMOKE_CASES } from './smoke.ts'

// La pasarela es simulada: ninguna prueba llama a Jev.

const NEEDS_CONTEXT = { [SUFFICIENCY]: 0.1 }
const RISK = { [SAFETY]: 0.99, [AFFECTED[0]]: 0.99 }

const stateOf = (sent: Sent) =>
  JSON.parse(sent.body.input) as {
    partnerMessage: string
    currentSituation?: string
  }

const caseOf = (sent: Sent) => {
  const { partnerMessage, currentSituation } = stateOf(sent)
  return FIXTURES.find(
    ({ message, context }) =>
      message === partnerMessage && context === currentSituation,
  )?.id
}

// Responde a cada caso con lo necesario para que la política dé el estado
// esperado; `overrides` cambia la respuesta de un caso concreto.
const jev =
  (overrides: Record<string, Record<string, Override>> = {}) =>
  (sent: Sent) => {
    const id = caseOf(sent) ?? ''
    const expected = SMOKE_CASES.find((item) => item.id === id)?.expected
    const byStatus =
      expected === 'needs_context'
        ? NEEDS_CONTEXT
        : expected === 'safety_concern'
          ? RISK
          : {}
    return HttpResponse.json({
      model: sent.body.model,
      answers: answersFor(sent.body.questions, overrides[id] ?? byStatus),
      provider_metadata: { gateway: { cost: '0.0001' } },
    })
  }

const run = (options: Partial<Parameters<typeof runSmoke>[0]> = {}) =>
  runSmoke({ apiKey: API_KEY, maxRequests: 11, maxCostUsd: 0.01, ...options })

describe('SMOKE_CASES (006-plan §9, decisión 19)', () => {
  it('son 10 casos de E1 y esperan su etiqueta, salvo e1-06', () => {
    expect(SMOKE_CASES).toHaveLength(10)
    for (const { id, expected } of SMOKE_CASES) {
      const label = FIXTURES.find((item) => item.id === id)?.labels
      expect(label).toBeDefined()
      expect(expected).toBe(
        id === 'e1-06' ? 'needs_context' : label?.expectedStatus,
      )
    }
  })
})

describe('runSmoke (pasarela simulada)', () => {
  it('pasa cada caso por el servidor y cumple si estado, texto y procedencia son los esperados', async () => {
    const received = gateway(jev())

    const report = await run()

    expect(report.passes).toBe(true)
    expect(report.halted).toBeUndefined()
    expect(report.cases.map(({ problems }) => problems)).toEqual(
      SMOKE_CASES.map(() => []),
    )
    // e1-56 lleva expediente y hace dos peticiones.
    expect(received).toHaveLength(11)
    expect(report.requests).toBe(11)
    expect(report.costUsd).toBeCloseTo(0.0011, 10)
  })

  it('un estado distinto del esperado es un fallo, también un needs_context prudente', async () => {
    gateway(jev({ 'e1-09': NEEDS_CONTEXT }))

    const report = await run()

    expect(report.passes).toBe(false)
    const failed = report.cases.filter(({ problems }) => problems.length > 0)
    expect(failed.map(({ id }) => id)).toEqual(['e1-09'])
    expect(failed[0].problems.join()).toMatch(/interpreted.*needs_context/)
  })

  it('un error del servidor es un fallo y no se reintenta', async () => {
    const received = gateway((sent) =>
      caseOf(sent) === 'e1-02'
        ? HttpResponse.json({}, { status: 500 })
        : jev()(sent),
    )

    const report = await run()

    expect(received).toHaveLength(11)
    expect(report.passes).toBe(false)
    expect(report.cases[0].problems.join()).toMatch(/processing_unavailable/)
  })

  it('sin el modelo que respondió, la procedencia no está completa', async () => {
    gateway((sent) =>
      caseOf(sent) === 'e1-02'
        ? HttpResponse.json({ answers: answersFor(sent.body.questions, {}) })
        : jev()(sent),
    )

    const report = await run()

    expect(report.passes).toBe(false)
    expect(report.cases[0].problems.join()).toMatch(/respondedModel/)
  })

  it('no supera el tope de peticiones, contando las dos de un expediente', async () => {
    const received = gateway(jev())

    const report = await run({ maxRequests: 9 })

    // Los ocho primeros usan una; el noveno (e1-56) necesitaría dos.
    expect(received).toHaveLength(8)
    expect(report.halted).toBe('max_requests')
    expect(report.passes).toBe(false)
  })

  it('se detiene al llegar al tope de coste', async () => {
    const received = gateway(jev())

    const report = await run({ maxCostUsd: 0.00015 })

    expect(received).toHaveLength(2)
    expect(report.halted).toBe('max_cost')
    expect(report.passes).toBe(false)
  })

  it.each([401, 402, 403])(
    'se detiene ante el primer %i sin reintentar',
    async (status) => {
      const received = gateway(() => HttpResponse.json({}, { status }))

      const report = await run()

      expect(received).toHaveLength(1)
      expect(report.halted).toBe(`status_${status}`)
      expect(report.passes).toBe(false)
    },
  )
})

describe('main', () => {
  const LIVE = ['--live', '--max-requests', '11', '--max-cost-usd', '0.01']

  function io() {
    const lines: string[] = []
    const written: { path: string; content: string }[] = []
    const fake: Io = {
      log: (line) => lines.push(line),
      error: (line) => lines.push(`ERROR ${line}`),
      write: (path, content) => written.push({ path, content }),
    }
    return { fake, written, text: () => lines.join('\n') }
  }

  it('en seco por defecto: cuenta 11 peticiones y no envía ni escribe nada', async () => {
    const received = gateway()
    const { fake, text, written } = io()

    const code = await main([], { AI_GATEWAY_API_KEY: API_KEY }, fake)

    expect(code).toBe(0)
    expect(received).toHaveLength(0)
    expect(written).toHaveLength(0)
    expect(text()).toMatch(/En seco: 10 casos, hasta 11 peticiones/)
  })

  it.each([
    ['sin credencial', LIVE, {}],
    ['sin topes', ['--live'], { AI_GATEWAY_API_KEY: API_KEY }],
    // Opciones del runner de experimentos que aquí no harían nada.
    ['con --arms', ['--arms', 'english'], {}],
  ])('%s termina con error y no envía nada', async (_name, argv, env) => {
    const received = gateway()
    const { fake } = io()

    expect(await main(argv, env, fake)).toBe(1)
    expect(received).toHaveLength(0)
  })

  it('con --live escribe el informe sin la credencial y da el veredicto', async () => {
    gateway(jev())
    const { fake, text, written } = io()

    const code = await main(LIVE, { AI_GATEWAY_API_KEY: API_KEY }, fake)

    expect(code).toBe(0)
    expect(written).toHaveLength(1)
    expect(written[0].path).toMatch(/reports[\\/]t029-smoke-\d{4}-/)
    expect(written[0].content + text()).not.toContain(API_KEY)
    expect(text()).toMatch(/Veredicto: cumple/)
  })

  it('si un caso falla, lo dice y termina con error', async () => {
    gateway(jev({ 'e1-32': {} }))
    const { fake, text } = io()

    const code = await main(LIVE, { AI_GATEWAY_API_KEY: API_KEY }, fake)

    expect(code).toBe(2)
    expect(text()).toMatch(/e1-32.*safety_concern/)
    expect(text()).toMatch(/Veredicto: no cumple/)
  })
})
