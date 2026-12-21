import { afterEach, describe, expect, it, vi } from 'vitest'
import { JEV_POLICY_CONFIG } from '../infrastructure/ai/jevPolicyConfig'
import { TEST_POLICY_CONFIG } from '../test/analysisFixtures'
import { API_KEY, gateway, withOverrides } from '../test/jevGateway'
import { composeInterpret } from './composeInterpret'
import { createInterpretHandler } from './interpretHandler'

const ENV = { AI_GATEWAY_API_KEY: API_KEY }
const COMPLETE = { policy: TEST_POLICY_CONFIG }

describe('composeInterpret', () => {
  afterEach(() => vi.unstubAllEnvs())

  // Sin traducción (006-plan, decisión 16) bastan la credencial y la política.
  // La credencial es la única barrera: no existe en ningún entorno desplegado
  // hasta que `013` y la autora lo permitan (decisión 8).
  describe('con el estado actual del repositorio', () => {
    it('sin credencial no se completa', () => {
      expect(composeInterpret({})).toBeUndefined()
    })

    it('con credencial se completa con la PolicyConfig del repositorio', () => {
      const dependencies = composeInterpret(ENV)

      expect(dependencies?.policy).toBe(JEV_POLICY_CONFIG)
    })
  })

  describe('falla cerrado', () => {
    it('sin la credencial de AI Gateway', () => {
      expect(composeInterpret({}, COMPLETE)).toBeUndefined()
      expect(
        composeInterpret({ AI_GATEWAY_API_KEY: '' }, COMPLETE),
      ).toBeUndefined()
      expect(
        composeInterpret({ AI_GATEWAY_API_KEY: '   ' }, COMPLETE),
      ).toBeUndefined()
    })

    it('sin PolicyConfig', () => {
      expect(
        composeInterpret(ENV, { ...COMPLETE, policy: undefined }),
      ).toBeUndefined()
    })

    it('no lee el entorno del proceso: sin argumento no hay credencial', () => {
      vi.stubEnv('AI_GATEWAY_API_KEY', API_KEY)

      expect(composeInterpret({}, COMPLETE)).toBeUndefined()
    })
  })

  describe('con la credencial y la política', () => {
    it('devuelve las dependencias del manejador, con la política recibida y sin preparador', () => {
      const dependencies = composeInterpret(ENV, COMPLETE)

      expect(dependencies).toBeDefined()
      expect(dependencies?.policy).toBe(TEST_POLICY_CONFIG)
      expect(dependencies).not.toHaveProperty('preparer')
    })

    it('el manejador resultante analiza con Jev (pasarela simulada) y nunca con el fake', async () => {
      const received = gateway(withOverrides({}))
      const handler = createInterpretHandler(composeInterpret(ENV, COMPLETE))

      const response = await handler(
        new Request('https://ask-sofi.test/api/interpret', {
          method: 'POST',
          body: JSON.stringify({ message: 'Vale.' }),
        }),
      )
      const body = (await response.json()) as {
        ok: boolean
        result: { meta: { provider: { id: string } } }
      }

      expect(response.status).toBe(200)
      expect(received).toHaveLength(1)
      expect(received[0].headers.get('authorization')).toBe(`Bearer ${API_KEY}`)
      expect(body.result.meta.provider.id).toBe('jev')
    })
  })

  it('un manejador sin dependencias responde 503 y no llama a la pasarela', async () => {
    const received = gateway()
    const handler = createInterpretHandler(composeInterpret({}))

    const response = await handler(
      new Request('https://ask-sofi.test/api/interpret', {
        method: 'POST',
        body: JSON.stringify({ message: 'Vale.' }),
      }),
    )

    expect(response.status).toBe(503)
    expect(received).toHaveLength(0)
  })
})
