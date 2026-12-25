// Punto de entrada del análisis (T022a). No envía nada ni gasta:
//   node --experimental-strip-types evals/jev/analysis/start.ts <informe.json>
//   node --experimental-strip-types evals/jev/analysis/start.ts e4 <sin expediente.json> <con expediente.json>
//   node --experimental-strip-types evals/jev/analysis/start.ts e5 <informe.json>
//   node --experimental-strip-types evals/jev/analysis/start.ts policy <informe.json> <configuración.json>
//   node --experimental-strip-types evals/jev/analysis/start.ts canary <línea base.json> <canario.json>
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
    '/evals/jev/analysis/analyze.ts',
  )) as typeof import('./analyze.ts')
  process.exitCode = main(process.argv.slice(2))
} finally {
  await server.close()
}
