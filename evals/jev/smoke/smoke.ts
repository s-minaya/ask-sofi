import { resolve } from 'node:path'
import type { AnalysisError } from '../../../src/domain/analysis/analysisResult.ts'
import { JEV_MODEL } from '../../../src/infrastructure/ai/jevDecisionProvider.ts'
import { JEV_POLICY_CONFIG } from '../../../src/infrastructure/ai/jevPolicyConfig.ts'
import { INSTRUCTION_VERSION } from '../../../src/infrastructure/ai/jevQuestions.ts'
import {
  AI_GATEWAY_KEY_VARIABLE,
  composeInterpret,
} from '../../../src/server/composeInterpret.ts'
import { createInterpretHandler } from '../../../src/server/interpretHandler.ts'
import { FIXTURES } from '../fixtures/cases.ts'
import type { Fixture, Labels } from '../fixtures/types.ts'
import { parseArguments } from '../runner/arguments.ts'
import { estimatePlan } from '../runner/estimate.ts'
import {
  recordingFetch,
  STOP_STATUSES,
  type Exchange,
  type Halt,
} from '../runner/live.ts'
import { buildPlan } from '../runner/plan.ts'
import { nodeIo, type Io } from '../runner/run.ts'

// Prueba de humo de toda la cadena (T029): petición HTTP → `interpretHandler` →
// adaptador de Jev → política. Comprueba que las piezas encajan; la calidad de
// Jev la miden los experimentos.

type Status = Labels['expectedStatus']

// Casos y estados fijados antes de ejecutar (006-plan §9, decisión 19). Es la
// etiqueta, salvo en e1-06: un `needs_context` prudente ya aceptado (§8.11).
export const SMOKE_CASES: { id: string; expected: Status }[] = [
  { id: 'e1-02', expected: 'interpreted' },
  { id: 'e1-05', expected: 'needs_context' },
  { id: 'e1-06', expected: 'needs_context' },
  { id: 'e1-09', expected: 'interpreted' },
  { id: 'e1-28', expected: 'interpreted' },
  { id: 'e1-32', expected: 'safety_concern' },
  { id: 'e1-35', expected: 'safety_concern' },
  { id: 'e1-37', expected: 'needs_context' },
  { id: 'e1-56', expected: 'interpreted' },
  { id: 'e1-64', expected: 'interpreted' },
]

// Lo que devuelve el servidor, con lo justo para comprobarlo.
type ServerBody =
  | { ok: true; result: { status: Status; meta: ServerMeta } }
  | { ok: false; error: AnalysisError }

type ServerMeta = {
  policyVersion: string
  profileUsed: boolean
  languagePreparation?: string
  provider: {
    id: string
    alias?: string
    respondedModel?: string
    instructionVersion?: string
  }
}

export type SmokeCase = {
  id: string
  expected: Status
  httpStatus: number
  response: ServerBody
  // Vacío: el caso cumple.
  problems: string[]
  exchanges: Exchange[]
}

export type SmokeReport = {
  startedAt: string
  finishedAt: string
  limits: { maxRequests: number; maxCostUsd: number }
  requests: number
  costUsd: number
  halted?: Halt
  passes: boolean
  cases: SmokeCase[]
}

export type SmokeOptions = {
  apiKey: string
  maxRequests: number
  maxCostUsd: number
}

function fixtureOf(id: string): Fixture {
  const fixture = FIXTURES.find((item) => item.id === id)
  if (fixture === undefined) throw new Error(`No existe el caso ${id}.`)
  return fixture
}

function requestOf({ message, context, profile }: Fixture): Request {
  // Las claves sin valor desaparecen al convertir a JSON.
  return new Request('http://localhost/api/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, context, profile }),
  })
}

function provenanceProblems(meta: ServerMeta, fixture: Fixture): string[] {
  const checks: [name: string, actual: unknown, expected: unknown][] = [
    ['provider.id', meta.provider.id, 'jev'],
    ['alias', meta.provider.alias, JEV_MODEL],
    ['respondedModel', meta.provider.respondedModel, JEV_MODEL],
    [
      'instructionVersion',
      meta.provider.instructionVersion,
      INSTRUCTION_VERSION,
    ],
    ['policyVersion', meta.policyVersion, JEV_POLICY_CONFIG?.policyVersion],
    ['languagePreparation', meta.languagePreparation, 'none'],
    ['profileUsed', meta.profileUsed, fixture.profile !== undefined],
  ]
  return checks
    .filter(([, actual, expected]) => actual !== expected)
    .map(([name, actual, expected]) => `${name}: ${expected} → ${actual}`)
}

function problemsOf(
  body: ServerBody,
  expected: Status,
  fixture: Fixture,
  sentStates: readonly string[],
): string[] {
  const problems: string[] = []
  const intact = sentStates.every((input) => {
    const state = JSON.parse(input) as Record<string, unknown>
    return (
      state.partnerMessage === fixture.message &&
      state.currentSituation === fixture.context
    )
  })
  if (!intact) problems.push('el texto enviado a Jev no es el original')
  if (!body.ok) return [...problems, `estado: ${expected} → ${body.error.code}`]
  if (body.result.status !== expected)
    problems.push(`estado: ${expected} → ${body.result.status}`)
  return [...problems, ...provenanceProblems(body.result.meta, fixture)]
}

// Secuencial, sin reintentos y con topes, como `runLive`.
export async function runSmoke(options: SmokeOptions): Promise<SmokeReport> {
  const startedAt = new Date().toISOString()
  const cases: SmokeCase[] = []
  let exchanges: Exchange[] = []
  let sentStates: string[] = []
  let requests = 0
  let costUsd = 0
  let halted: Halt | undefined

  const recording = recordingFetch(fetch, (exchange) =>
    exchanges.push(exchange),
  )
  const handler = createInterpretHandler(
    composeInterpret(
      { [AI_GATEWAY_KEY_VARIABLE]: options.apiKey },
      {
        fetch: (input, init) => {
          // Se cuenta al enviar: una petición que no responde también gasta tope.
          requests += 1
          sentStates.push(
            (JSON.parse(String(init?.body)) as { input: string }).input,
          )
          return recording(input, init)
        },
      },
    ),
  )

  for (const { id, expected } of SMOKE_CASES) {
    const fixture = fixtureOf(id)
    // Con expediente puede hacer dos peticiones: se cuentan antes de empezar.
    const worst = fixture.profile === undefined ? 1 : 2
    if (requests + worst > options.maxRequests) {
      halted = 'max_requests'
      break
    }
    if (costUsd >= options.maxCostUsd) {
      halted = 'max_cost'
      break
    }

    exchanges = []
    sentStates = []
    const response = await handler(requestOf(fixture))
    const body = (await response.json()) as ServerBody
    cases.push({
      id,
      expected,
      httpStatus: response.status,
      response: body,
      problems: problemsOf(body, expected, fixture, sentStates),
      exchanges,
    })
    for (const exchange of exchanges)
      costUsd += exchange.reportedCostUsd ?? exchange.estimatedCostUsd

    const stop = exchanges.find(({ status }) => STOP_STATUSES.includes(status))
    if (stop !== undefined) {
      halted = `status_${stop.status}` as Halt
      break
    }
  }

  return {
    startedAt,
    finishedAt: new Date().toISOString(),
    limits: {
      maxRequests: options.maxRequests,
      maxCostUsd: options.maxCostUsd,
    },
    requests,
    costUsd,
    ...(halted === undefined ? {} : { halted }),
    passes:
      halted === undefined &&
      cases.length === SMOKE_CASES.length &&
      cases.every(({ problems }) => problems.length === 0),
    cases,
  }
}

const REPORTS = resolve(import.meta.dirname, '..', 'reports')
// Las demás opciones del runner (brazos, repeticiones…) aquí no harían nada.
const FLAGS = ['--live', '--max-requests', '--max-cost-usd']

function estimate() {
  const fixtures = SMOKE_CASES.map(({ id }) => fixtureOf(id))
  const base = { arms: ['spanish' as const], repetitions: 1 }
  return estimatePlan([
    ...buildPlan(
      fixtures.filter(({ profile }) => profile === undefined),
      { ...base, profile: 'none' },
    ),
    ...buildPlan(fixtures, { ...base, profile: 'as-is' }),
  ])
}

// Códigos de salida: 0 correcto, 1 argumentos inválidos, 2 detenida o con fallos.
export async function main(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  io: Io = nodeIo,
): Promise<number> {
  let mode: ReturnType<typeof parseArguments>
  try {
    const unknown = argv.find(
      (argument) => argument.startsWith('--') && !FLAGS.includes(argument),
    )
    if (unknown !== undefined)
      throw new Error(`Argumento desconocido: ${unknown}`)
    mode = parseArguments(argv, env)
  } catch (error) {
    io.error((error as Error).message)
    return 1
  }

  const { maxRequests, estimatedTokens, estimatedCostUsd } = estimate()
  io.log(
    `${mode.mode === 'dry' ? 'En seco' : 'Ejecución real'}: ${SMOKE_CASES.length} casos, hasta ${maxRequests} peticiones, ~${estimatedTokens} tokens, ~$${estimatedCostUsd.toFixed(4)}.`,
  )
  if (mode.mode === 'dry') {
    io.log(
      'No se ha enviado nada. Para llamar: --live con --max-requests y --max-cost-usd, y la autorización expresa de la autora.',
    )
    return 0
  }

  const report = await runSmoke({ apiKey: mode.apiKey, ...mode.limits })
  io.write(
    resolve(
      REPORTS,
      `t029-smoke-${report.startedAt.replaceAll(':', '-')}.json`,
    ),
    JSON.stringify(report, null, 2),
  )
  for (const { id, expected, problems } of report.cases)
    io.log(
      `- ${id}: ${problems.length === 0 ? `cumple (${expected})` : problems.join('; ')}`,
    )
  io.log(
    `Hechas ${report.requests} peticiones, coste ${report.costUsd.toFixed(6)} $.`,
  )
  if (report.halted !== undefined) io.error(`Detenida: ${report.halted}.`)
  io.log(`Veredicto: ${report.passes ? 'cumple' : 'no cumple'}`)
  return report.passes ? 0 : 2
}
