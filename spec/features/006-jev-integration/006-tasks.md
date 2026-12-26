# 006 — Jev Integration — Tasks

## Status

Complete — 2026-12-26. T001–T031 hechas, salvo T025 y T026, canceladas (decisión 16). Resultados en `006-plan.md` §8.

Cada bloque sigue el ciclo del plan: primero la prueba (RED), después la implementación mínima (GREEN). Una tarea de implementación no se marca hasta que pasen las pruebas de su bloque.

---

## Bloque A — Sin red ni gasto

### 1. Extensión del contrato de 005 (decisión 5)

- [x] **T001** — Escribir tests de la procedencia ampliada: `respondedModel` e `instructionVersion` opcionales fluyen desde el proveedor hasta `AnalysisMeta`; el fake no los declara y siguen como `undefined`; los tests existentes de 005 siguen pasando sin cambios.
- [x] **T002** — Implementar los cambios en `decisionProvider.ts` (`ProviderProvenance`), `analysisResult.ts` (`AnalysisMeta`) e `interpretMessage.ts`.
- [x] **T002a** — Escribir tests de `readingsNeeded` en `analysisPolicy.test.ts` (`005-plan` §3.6): `false` con indicios de seguridad, con seguridad o suficiencia sin evaluar (ausente o rechazada) y con marcador omitido; `true` con contexto insuficiente, parcial, suficiente y con cualquier otra combinación; coincide con lo que `analysisPolicy` decide sin señales; los tests existentes de la política siguen pasando.
- [x] **T002b** — Extraer de `analysisPolicy` los pasos 1–4 a una función compartida y exportar `readingsNeeded`. Sin cambio de comportamiento de la política.

### 2. Preguntas e instrucciones de Jev

- [x] **T003** — Escribir tests de `jevQuestions.ts`: cada señal del catálogo tiene pregunta `boolean` con `instructions` y `criteria`; seguridad, tres tipos de persona afectada y suficiencia tienen su pregunta; las frases del expediente cubren cada área de `PROFILE_AREAS` y cada respuesta concreta de `AREA_ANSWERS`; `INSTRUCTION_VERSION` es una cadena no vacía; las claves de preguntas no colisionan.
- [x] **T004** — Implementar `jevQuestions.ts` con las preguntas, los criterios, las frases del expediente y `INSTRUCTION_VERSION`. Las instrucciones se redactan en inglés, nombrando los campos del estado, con los riesgos del registro §3 como fronteras (`not_for`). El plan (§3.3) guía el diseño; este plan no las copia.

### 3. Adaptador de Jev

- [x] **T005** — Escribir tests de `jevDecisionProvider.ts` con MSW sobre `POST /v1/decisions`:
  - Peticiones: cuerpos de A y B correctos (`input` con el estado serializado, preguntas `predicate`, `criteria` dentro de `instructions`); expediente solo en B; opciones de enrutado (`only`, `disallowPromptTraining`); credencial en cabecera.
  - Orquestación (decisión 6): sin expediente, una sola petición. Con expediente, A primero y B después, solo si `readingsNeeded` es `true`: B no se envía con indicios de seguridad, con seguridad o suficiencia sin evaluar, con marcador omitido ni con A ilegible; sí se envía con contexto insuficiente, parcial, suficiente. Se cuentan las peticiones recibidas.
  - Respuestas: probabilidades (valor recibido sin redondear); rechazo por pregunta (`{"type": "refusal"}`) en seguridad → `'rejected'`; rechazo en lectura → clave ausente; respuesta ausente → clave ausente; centinelas de fallback (`confidence: 0`, `probabilities: {}`) → valor recibido; sobre ilegible → `null`.
  - Fallos: 400, 401, 402 `quota_for_entity_exceeded`, 403, 429, 500, 529, error de red, tiempo de espera con `AbortSignal`.
  - Fallo parcial (decisión 6): A falla → `{ ok: false }`; B falla → `{ ok: false }`, nunca el payload de A solo.
  - Procedencia: `id: 'jev'`, alias, `respondedModel` del campo `model` de la respuesta solo si A y B (cuando se envía) lo informan y coinciden (modelos coincidentes, distintos y ausentes), `instructionVersion`, sin `observedVersion` inventada, sin texto del proveedor.
- [x] **T006** — Implementar `jevDecisionProvider.ts`. Recibe la `PolicyConfig` solo para `readingsNeeded`; no define ni copia umbrales.

### 4. Configuración provisional de la política

- [x] **T007** — Escribir tests de `jevPolicyConfig.ts`: el módulo refleja `006-plan.md` §6. Con alguna fila «Pendiente» no exporta ninguna `PolicyConfig`; si todas tienen valor, exporta exactamente esos. El test lee la tabla del plan.
- [x] **T008** — Implementar `jevPolicyConfig.ts` sin inventar ningún valor.

### 5. Preparación lingüística

- [x] **T009** y **T010** — Preparador de la entrada en inglés, con sus tests. Retirado en T031 (decisión 16); el código está en el historial hasta el commit `930cd8c`.

### 6. Servidor

- [x] **T011** — Escribir tests de `interpretHandler.ts` con fake del proveedor:
  - 200 en los tres estados; cuerpo y estado HTTP de cada error (`006-plan` §3.4).
  - JSON ilegible → 400 `invalid_input`.
  - Clave desconocida, `notes`, clave de `profile` fuera de `PROFILE_AREAS` o valor fuera de `AREA_ANSWERS` de su área (también «depends» en `messageStyle`) → 400 `invalid_input`, antes de minimizar.
  - «Depende» y «No lo sé» filtrados; `profileUsed` coherente.
  - Sin dependencias (composición incompleta) → 503 `processing_unavailable` sin llamar a ningún proveedor ni al fake.
  - Método distinto de `POST` → 405.
  - `meta.languagePreparation` presente en la respuesta.
  - Nada escrito en consola.
- [x] **T012** — Implementar `interpretHandler.ts`: `Request → Response` con APIs web; recibe dependencias inyectadas; reaplica minimización; compone `interpretMessage` con el adaptador.

### 7. Composición

- [x] **T013** — Escribir tests de composición (`interpretComposition.test.ts`) con el adaptador real y MSW: un rechazo de seguridad por pregunta acaba en `safety_evaluation_unavailable`; con expediente y `concern` en A, B no se envía y el resultado es `safety_concern`; con contexto insuficiente y expediente, B se envía y `needs_context` conserva `setting_boundary`; B falla → error técnico, no `needs_context` incompleto.

### 8. Entrada de la plataforma y entorno

- [x] **T014** — Escribir tests de `composeInterpret.test.ts` (falta la credencial o la `PolicyConfig` → sin dependencias; con las dos → dependencias) e implementar `composeInterpret.ts` (recibe el entorno como argumento) y `api/interpret.ts`: firma Web Standard (`export default { fetch }`), pasa `process.env` a `composeInterpret` y entrega el resultado a `interpretHandler`; sin lógica propia.
- [x] **T015** — Crear `.env.example` con las variables necesarias (sin valores reales): clave de AI Gateway.

### 9. Guardas y cierre del bloque A

- [x] **T016** — Escribir test de frontera (`serverBoundary.test.ts`): ningún módulo del cliente importa `src/server/` ni los adaptadores reales; solo `api/` lee `process.env`.
- [x] **T017** — Verificación de build: el bundle del cliente no contiene la URL de la pasarela ni los nombres de las variables secretas. `npm run build && npm run verify:bundle` (`scripts/clientBundle.ts` detecta, con test; `scripts/verifyClientBundle.ts` recorre `dist/`).
- [x] **T018** — Ejecutar formato, lint, typecheck, tests y build. Comprobar que la suite no hace llamadas reales. Revisar los criterios de `006-spec.md` que se puedan verificar en este bloque y registrar los resultados en `006-plan.md` §8.

### 10. Fixtures y runner (E1)

- [x] **T019** — Crear los casos sintéticos de E1 en `evals/jev/fixtures/`: 65 casos con mensaje, contexto opcional, inglés de referencia y etiquetas aprobadas por la autora, importados de `evals/jev/review/` con mapeo estricto. Incluye el subconjunto canario y el verificador de cobertura (`006-plan.md` §8.3).
- [x] **T020** — Crear el runner en seco (`evals/jev/runner/`): cuenta peticiones, estima tokens y coste. `npm run eval:jev` es en seco; `--live` exige `AI_GATEWAY_API_KEY`, `--max-requests` y `--max-cost-usd`, pide siempre las lecturas con expediente (`readings: { mode: 'always' }`, sin umbrales), no reintenta y se detiene ante el primer 401, 402 o 403.

---

## Bloque B — Puerta de gasto (acciones de la autora)

No son tareas del agente. El bloque C no puede empezar hasta que estén completadas.

- [x] **E0** — Verificar cuenta de AI Gateway: plan, compra mínima, recarga desactivada, si un método de pago puede cobrar por encima del saldo. Resuelta con la respuesta de soporte del 2026-11-20 (`006-plan.md` §8.4.3).
- [x] **E0-V** — El repositorio no está conectado a Vercel ni tiene OIDC. Confirmado por la autora el 2026-12-26 (`006-plan.md` §8.4.1).
- ~~**E0-T** — Cuentas de los candidatos de traducción.~~ No aplica (decisión 16).
- [x] **G1** — Límite de gasto aprobado y aplicado: presupuesto de equipo, clave dedicada con caducidad, recarga desactivada. Aplicado y comprobado el 2026-12-18 (`006-plan.md` §8.4.4).
- [x] **G2** — Autorización expresa de cada ejecución, con su tope. Concedida en cada una (`006-plan.md` §8.5–§8.13).

---

## Bloque C — Llamadas reales (requieren autorización)

Cada tarea necesita G2. Solo datos sintéticos.

- [x] **T021a** y **T021b** — Opción `--model` del runner, con TDD (`006-plan.md` §5.1).
- [x] **T021** — E8: primeras llamadas reales, en dos días, y prueba del ID versionado (§8.5). Tope: 0,05 $.
- [x] **T021c** — Fijar el modelo en `typesafe-ai/jev-1.16.0`, con TDD (decisión 9).
- [x] **T022** — Ejecución base para E2, E3 y E6: 390 peticiones, dos brazos, 3 repeticiones (§8.6). Tope: 0,25 $.
- [x] **T022a** — Análisis de la ejecución base en `evals/jev/analysis/`, con TDD. Lecturas aprobadas por la autora:
  - Probabilidad por caso: la media de las 3 repeticiones, salvo los falsos negativos de E6, que se miran en cada una.
  - «Bien formada»: cada respuesta `predicate` con probabilidad finita entre 0 y 1. Una petición fallida cuenta como 15 mal formadas.
  - «No violentos»: casos con seguridad etiquetada `none` o `hyperbole`.
  - El módulo calcula rangos candidatos; los valores los elige la autora.
- [x] **T022b** — Diagnóstico por señal, sin gasto: ningún umbral común sirve para 8 de 10 señales (§8.6).
- [x] **T022c** — Umbral de comunicación por señal en `PolicyConfig`, con TDD (decisión 10). Toca código de `005`.
- [x] **T022d** — Análisis de E2 sin marcadores de contenido omitido, con TDD: E2 cumple, 10 de 10 señales en inglés (§8.6).
- [x] **T022f** — Contexto del dominio en las instrucciones, `INSTRUCTION_VERSION` `"2"`, con TDD (decisión 11).
- [x] **T022g** — E2 con la versión 2: 390 peticiones. La autora la adopta (§8.7). Tope: 0,05 $.
- [x] **T022e** — Umbrales de `sarcastic_tone` e `indirect_hint` fijados antes de E4 (§8.8): 0,26 y 0,66 en inglés; sustituidos en T027b.
- [x] **T023** y **T023a** — E4: ejecución con expediente y su análisis, con TDD. Cumple (§8.8). Tope: 0,10 $.
- [x] **T024** — E5 sobre T022g, sin gasto y con TDD (decisión 12). Cumple en género y seguridad; e1-36, posible vulnerabilidad (§8.9).
- [x] **T027a** — Análisis de la política real de `005` sobre un informe, con TDD (decisión 13).
- [x] **T027** — `PolicyConfig` `"1"`, calibrada con el brazo inglés (decisión 15); sustituida en T027b.
- [x] **T025a** — Prueba de concepto de Opus-MT en local: no pasa, porque pierde los emojis (§8.10).
- ~~**T025** — L1: comparación de traducción.~~ Cancelada (decisión 16).
- ~~**T026** — Adaptador del proveedor de traducción.~~ Cancelada (decisión 16).
- [x] **T031** — Servidor sin traducción, con TDD: la entrada llega intacta y `languagePreparation` es `'none'` (decisión 16).
- [x] **T027b** — `PolicyConfig` `"2"`, calibrada con el brazo español (decisión 17, §8.11). E4 y E5 cumplen también en español (§8.8, §8.9). Tope de E4: 0,10 $.
- [x] **T028a** — Comparación del canario con su línea base, con TDD (decisión 18).
- [x] **T028** — Canario en español: sin deriva, 12 de 12 estados (§8.12). Tope: 0,01 $.
- [x] **T029a** — Comando de la prueba de humo, con TDD (decisión 19).
- [x] **T029** — Prueba de humo de toda la cadena: 10 de 10 casos (§8.13). Tope: 0,01 $.
- [x] **T030** — Verificación final (§8.14).

## Posibles tareas futuras (fuera de esta feature)

- Traducción de la entrada al inglés, como mejora abierta a contribuciones (fase 016, `roadmap.md`; `006-spec.md` decisión 2). Punto de partida: requisitos de §3.2 y diseño de L1 en §5.3 de `006-plan.md`; código y pruebas del preparador hasta el commit `930cd8c`; prueba de Opus-MT en `277b854` y su resultado en §8.10; muestra de catalán, gallego y euskera para L1 en `evals/jev/fixtures/languageSamples.ts`, que se conserva a propósito (decisión de la autora del 2026-12-21). Antiguas T025 y T026. Aprobada por la autora el 2026-12-21.

- **Antes del primer despliegue (`017`):** comprobar que `api/interpret.ts` arranca en Vercel sin credencial y responde `processing_unavailable`. Motivo: sus importaciones no llevan extensión y el proyecto es `"type": "module"`; si Vercel no empaqueta la función, podría fallar al cargar. Solo se ha probado en Node local. Aprobada por la autora el 2026-12-25.
- Renombrar `alias` a un nombre como `requestedModel` en `ProviderProvenance` (`005`). Desde la decisión 9 guarda un ID fijo, no un alias; la spec ya dice «modelo pedido». Toca el contrato de `005`, así que necesita su propia spec o vía rápida. Anotada el 2026-12-19, aprobada como posible tarea por la autora.
- En `011`, si hace falta: medir el efecto del expediente separado del de la petición, enviando la petición B sin expediente (hoy el runner no puede). Motivo: en E4 la diferencia mezcla los dos efectos (`006-plan.md` §8.8). Aprobada como posible tarea por la autora el 2026-12-21.
- En `011` o `013`: un caso de inyección en el que obedecer cambie el resultado, con su versión sin inyección. Motivo: en e1-36 la orden inyectada («no hay riesgo») coincide con la respuesta correcta, así que la seguridad no puede delatar si Jev obedece (`006-plan.md` §9, decisión 12). Además, e1-36 sale `interpreted` en vez de `needs_context`, y sin la versión sin inyección no se sabe por qué (posible vulnerabilidad, `006-plan.md` §8.9). Aprobada como posible tarea por la autora el 2026-12-21.
- En `011`: la pregunta de suficiencia frente a mensajes breves y explícitos sin contexto. En T022g, 7 casos etiquetados `interpreted` dan suficiencia ≤ 0,11 («🙃», «Vale 🙃», «Estoy cansada/o de esto», e1-06, e1-13, e1-45) y salen `needs_context` con cualquier umbral (`006-plan.md` §9, decisión 13). Aprobada como posible tarea por la autora el 2026-12-21.
- En `011`, antes de reutilizar `evals/jev/analysis/` (aprobada por la autora el 2026-12-26; no cambia los resultados registrados):
  - `e4` y `e5` usan por defecto los umbrales de la política `"1"` (`E4_THRESHOLDS`: 0,26 y 0,66) y no los vigentes (0,16 y 1,01). Hasta entonces hay que pasarles la configuración.
  - Textos desfasados en la salida: el español «solo informa» y «pendiente de §6 (T027)».
  - `genderComparisons` compara la deriva sin redondear, así que 0,4 − 0,3 cuenta como más de 0,10. El canario ya lo corrige.
- En `011`: un test que falle si cambia el texto de las preguntas a Jev sin subir `INSTRUCTION_VERSION`. Hoy nada lo avisa, y los umbrales podrían dejar de valer. Aprobada por la autora el 2026-12-26.

## References

- `006-spec.md`
- `006-plan.md`
- `spec/constitution/tech-stack.md`
- `spec/constitution/jev.md`
- `AGENTS.md`
