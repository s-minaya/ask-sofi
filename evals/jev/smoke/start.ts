// Punto de entrada de la prueba de humo (T029):
//   node --experimental-strip-types evals/jev/smoke/start.ts            en seco: no envía nada
//   node --env-file=.env --experimental-strip-types evals/jev/smoke/start.ts --live --max-requests N --max-cost-usd N
// Como el runner, carga el código con Vite porque `src` importa sin extensión.
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true },
})
try {
  const { main } = (await server.ssrLoadModule(
    '/evals/jev/smoke/smoke.ts',
  )) as typeof import('./smoke.ts')
  process.exitCode = await main(process.argv.slice(2), process.env)
} finally {
  await server.close()
}
