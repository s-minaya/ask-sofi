import type { PolicyConfig } from '../domain/analysis/analysisPolicy'
import { createJevDecisionProvider } from '../infrastructure/ai/jevDecisionProvider'
import { JEV_POLICY_CONFIG } from '../infrastructure/ai/jevPolicyConfig'
import type { InterpretHandlerDependencies } from './interpretHandler'

// El entorno llega como argumento: solo `api/interpret.ts` lee `process.env`
// (006-plan §2). Así la composición se prueba sin tocar el del proceso.
export type Env = Readonly<Record<string, string | undefined>>

export const AI_GATEWAY_KEY_VARIABLE = 'AI_GATEWAY_API_KEY'

export type ComposeParts = {
  policy: PolicyConfig | undefined
  fetch: typeof fetch
}

// Falla cerrado (006-plan §3.1): sin credencial o sin PolicyConfig respaldada
// por experimentos no hay dependencias. Sin traducción (decisión 16), la
// credencial es la única barrera: no existe en ningún entorno desplegado hasta
// que `013` y la autora lo permitan (decisión 8). Nunca cae al fake ni a otro
// proveedor. Las piezas de `parts` solo las inyectan las pruebas.
export function composeInterpret(
  env: Env,
  parts: Partial<ComposeParts> = {},
): InterpretHandlerDependencies | undefined {
  const apiKey = env[AI_GATEWAY_KEY_VARIABLE]?.trim()
  const policy = 'policy' in parts ? parts.policy : JEV_POLICY_CONFIG
  if (!apiKey || policy === undefined) return undefined

  return {
    provider: createJevDecisionProvider({
      apiKey,
      readings: { mode: 'when-needed', policy },
      fetch: parts.fetch,
    }),
    policy,
  }
}
