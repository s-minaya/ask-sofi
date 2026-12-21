// Prueba de concepto de Opus-MT es-en en local (T025a, 006-tasks). Sin gasto.
//   node --experimental-strip-types evals/translation/start.ts download
//     Descarga el modelo de Hugging Face (sin enviar textos) y fija su revisión.
//   node --experimental-strip-types evals/translation/start.ts measure
//     Mide sin red: si algo intenta descargar, falla y lo cuenta.
// De los casos de E1 solo se guardan tiempos y si los emojis sobreviven, nunca
// la traducción: la autora la valora a ciegas en L1 (T025).
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { env, pipeline } from '@huggingface/transformers'
import { sameEmojis } from '../../src/infrastructure/language/englishPreparation.ts'
import { FIXTURES } from '../jev/fixtures/cases.ts'
import { EMOJI_CASES } from './emojiCases.ts'
import { emojiVerdict, summarizeLatencies, timingCases } from './poc.ts'

const MODEL = 'Xenova/opus-mt-es-en'
const DTYPE = 'q8'
const TIMING_CASES = 20

const here = fileURLToPath(new URL('.', import.meta.url))
const MODELS_DIR = join(here, 'models')
const REVISION_FILE = join(MODELS_DIR, 'revision.json')
const ROOT = join(here, '..', '..')
const ADDED_PACKAGES = [
  'node_modules/@huggingface',
  'node_modules/onnxruntime-node',
  'node_modules/onnxruntime-web',
  'node_modules/onnxruntime-common',
]

type Revision = {
  model: string
  revision: string
  dtype: string
  downloadedAt: string
}

function sizeOf(path: string): number {
  const stats = statSync(path)
  if (!stats.isDirectory()) return stats.size
  return readdirSync(path).reduce(
    (total, name) => total + sizeOf(join(path, name)),
    0,
  )
}

const megabytes = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10

async function download() {
  env.cacheDir = MODELS_DIR
  const response = await fetch(`https://huggingface.co/api/models/${MODEL}`)
  if (!response.ok)
    throw new Error(`No se pudo consultar ${MODEL}: ${response.status}`)
  const { sha } = (await response.json()) as { sha: string }
  await pipeline('translation', MODEL, { revision: sha, dtype: DTYPE })
  const revision: Revision = {
    model: MODEL,
    revision: sha,
    dtype: DTYPE,
    downloadedAt: new Date().toISOString(),
  }
  writeFileSync(REVISION_FILE, `${JSON.stringify(revision, null, 2)}\n`)
  console.log(`Modelo ${MODEL} (${DTYPE}), revisión ${sha}`)
  console.log(`En disco: ${megabytes(sizeOf(MODELS_DIR))} MB en ${MODELS_DIR}`)
}

async function measure() {
  const revision = JSON.parse(readFileSync(REVISION_FILE, 'utf8')) as Revision

  // Sin red: cualquier intento de descarga cuenta y falla.
  let fetchCalls = 0
  const blocked = async () => {
    fetchCalls += 1
    throw new Error('Red bloqueada durante la medición.')
  }
  globalThis.fetch = blocked
  env.fetch = blocked
  env.allowRemoteModels = false
  // La carpeta de la revisión fijada se carga como modelo local. Con el ID y
  // `revision`, la 4.3.2 busca el tokenizador sin esas opciones (rama `main`,
  // `get_tokenizer_files`) y sin red lo pierde.
  env.allowLocalModels = true
  env.localModelPath = `${join(MODELS_DIR, revision.model)}/`

  const loadStart = performance.now()
  const translator = await pipeline('translation', revision.revision, {
    dtype: revision.dtype as typeof DTYPE,
    local_files_only: true,
  })
  const loadMs = Math.round(performance.now() - loadStart)

  const translate = async (text: string) => {
    const output = (await translator(text)) as { translation_text: string }[]
    return output[0].translation_text
  }

  const latencies: number[] = []
  const checks: { id: string; sameEmojis: boolean }[] = []
  for (const fixture of timingCases(FIXTURES, TIMING_CASES)) {
    const start = performance.now()
    const english = await translate(fixture.message)
    latencies.push(Math.round(performance.now() - start))
    checks.push({
      id: fixture.id,
      sameEmojis: sameEmojis(fixture.message, english),
    })
  }

  const emojiOutputs = []
  for (const emojiCase of EMOJI_CASES) {
    const english = await translate(emojiCase.message)
    const same = sameEmojis(emojiCase.message, english)
    checks.push({ id: emojiCase.id, sameEmojis: same })
    emojiOutputs.push({
      id: emojiCase.id,
      message: emojiCase.message,
      english,
      sameEmojis: same,
      unknownToken: english.includes('<unk>'),
    })
  }

  const report = {
    task: 'T025a',
    measuredAt: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: process.platform,
      cpu: cpus()[0]?.model,
    },
    model: revision,
    eliminatory: {
      loadsAndTranslates: true,
      fetchCalls,
      emojis: emojiVerdict(checks),
    },
    informative: {
      modelOnDiskMb: megabytes(sizeOf(MODELS_DIR)),
      addedPackagesMb: Object.fromEntries(
        ADDED_PACKAGES.map((path) => [
          path,
          megabytes(sizeOf(join(ROOT, path))),
        ]),
      ),
      peakMemoryMb: megabytes(process.resourceUsage().maxRSS * 1024),
      loadMs,
      firstTranslationMs: latencies[0],
      latency: summarizeLatencies(latencies),
    },
    emojiOutputs,
  }

  mkdirSync(join(here, 'reports'), { recursive: true })
  const file = join(
    here,
    'reports',
    `opus-mt-poc-${report.measuredAt.replaceAll(':', '-')}.json`,
  )
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`)
  console.log(JSON.stringify({ ...report, emojiOutputs: undefined }, null, 2))
  for (const output of emojiOutputs)
    console.log(
      `${output.sameEmojis ? 'OK   ' : 'FALLA'} ${output.id}: ${output.message} → ${output.english}`,
    )
  console.log(`Informe: ${file}`)
}

const command = process.argv[2]
if (command === 'download') await download()
else if (command === 'measure') await measure()
else {
  console.error('Uso: start.ts download | measure')
  process.exitCode = 1
}
