# 006 — Jev Integration — Tasks

## Status

In Progress — bloque A completo (T019 cerrada el 2026-10-19). Bloque B: E0 y G1 hechos; E0-V y E0-T pendientes; G2 se pide en cada ejecución real. Bloque C en curso: T021–T022d hechas (2026-12-19). T022f y T022g hechas (2026-12-21, decisión 11): se adopta `instructionVersion` `"2"`. T022e hecha (2026-12-21): `sarcastic_tone` 0,26 e `indirect_hint` 0,66. T023 y T023a hechas (2026-12-21): E4 cumple (`006-plan.md` §8.8). T024 hecha (2026-12-21, decisión 12): E5 cumple en |Δ| de género; estado y seguridad se cierran en T027 (`006-plan.md` §8.9). Decisión 13 (2026-12-21): `PolicyConfig` antes de L1. T027a y T027 hechas (2026-12-21): `PolicyConfig` `policyVersion` `"1"` (decisión 15). Decisión 14: Azure descartado; candidatos, el LLM y Opus-MT. E5 cerrado: e1-36 documentado como posible vulnerabilidad (`006-plan.md` §8.9). T025a hecha (2026-12-21): Opus-MT **no pasa**, porque pierde los emojis en todos los textos que los llevan (`006-plan.md` §8.10). Spec cambiada (2026-12-21, decisión 2): sin traducción; la traducción pasa a mejora futura. Plan con las decisiones 16 y 17, aprobado el 2026-12-21. T031 hecha (2026-12-21): el servidor envía el original sin traducir. T027b hecha (2026-12-21): `PolicyConfig` `policyVersion` `"2"`, calibrada con el brazo español; E4 y E5 cumplen en español (`006-plan.md` §8.8, §8.9 y §8.11). T028a y T028 hechas (2026-12-25, decisión 18): canario sin deriva (`006-plan.md` §8.12). T029a y T029 hechas (2026-12-25, decisión 19): la cadena completa cumple en los 10 casos (`006-plan.md` §8.13). Siguiente: T030 (verificación final).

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

- [x] **T007** — Escribir tests de `jevPolicyConfig.ts`: el módulo refleja `006-plan.md` §6. Con alguna fila «Pendiente» (estado actual) no exporta ninguna `PolicyConfig`; si todas tienen valor, exporta exactamente esos. El test lee la tabla del plan.
- [x] **T008** — Implementar `jevPolicyConfig.ts` sin inventar ningún valor: estado pendiente explícito (`undefined`).

### 5. Preparación lingüística

- [x] **T009** — Escribir tests de `englishPreparation.ts` con preparador simulado:
  - Emojis compuestos (👍🏽, 🤷‍♀️, secuencia ZWJ, bandera, tecla) sobreviven.
  - Emoji perdido, añadido o alterado (incluido selector de variante) → bloqueo sin llamar a Jev.
  - Salida vacía → bloqueo.
  - Texto sin letras (`\p{L}`) → `skipped_no_letters`, no llama al preparador.
  - El expediente nunca llega al preparador: solo `message` y `context`.
  - `retryable` según el tipo de fallo (red/429/5xx → `true`; rechazo/validación → `false`).
  - Procedencia: servicio, resultado (`translated | already_english | skipped_no_letters`), versión; nunca texto.
- [x] **T010** — Implementar `englishPreparation.ts`: puerto del preparador, decorador de `DecisionProvider`, validación mecánica de emojis (`Intl.Segmenter`, `\p{Extended_Pictographic}`) y procedencia.

### 6. Servidor

- [x] **T011** — Escribir tests de `interpretHandler.ts` con fake del proveedor y preparador simulado:
  - 200 en los tres estados; cuerpo y estado HTTP de cada error (`006-plan` §3.4).
  - JSON ilegible → 400 `invalid_input`.
  - Clave desconocida, `notes`, clave de `profile` fuera de `PROFILE_AREAS` o valor fuera de `AREA_ANSWERS` de su área (también «depends» en `messageStyle`) → 400 `invalid_input`, antes de minimizar.
  - «Depende» y «No lo sé» filtrados; `profileUsed` coherente.
  - Sin dependencias (composición incompleta) → 503 `processing_unavailable` sin llamar a ningún proveedor ni al fake.
  - Método distinto de `POST` → 405.
  - `meta.languagePreparation` presente en la respuesta.
  - Nada escrito en consola.
- [x] **T012** — Implementar `interpretHandler.ts`: `Request → Response` con APIs web; recibe dependencias inyectadas; reaplica minimización; compone `interpretMessage` con el decorador y el adaptador.

### 7. Composición

- [x] **T013** — Escribir tests de composición (`interpretComposition.test.ts`) con decorador, adaptador real y MSW: un rechazo de seguridad por pregunta acaba en `safety_evaluation_unavailable`; con expediente y `concern` en A, B no se envía y el resultado es `safety_concern`; con contexto insuficiente y expediente, B se envía y `needs_context` conserva `setting_boundary`; B falla → error técnico, no `needs_context` incompleto.

### 8. Entrada de la plataforma y entorno

- [x] **T014** — Escribir tests de `composeInterpret.test.ts` (falta credencial, preparador aprobado o `PolicyConfig` → sin dependencias; las tres inyectadas → dependencias; con el estado actual del repositorio nunca se completa) e implementar `composeInterpret.ts` (recibe el entorno como argumento) y `api/interpret.ts`: firma Web Standard (`export default { fetch }`), pasa `process.env` a `composeInterpret` y entrega el resultado a `interpretHandler`; sin lógica propia.
- [x] **T015** — Crear `.env.example` con las variables necesarias (sin valores reales): clave de AI Gateway y, cuando se apruebe, configuración del traductor.

### 9. Guardas y cierre del bloque A

- [x] **T016** — Escribir test de frontera (`serverBoundary.test.ts`): ningún módulo del cliente importa `src/server/` ni los adaptadores reales; solo `api/` lee `process.env`.
- [x] **T017** — Verificación de build: el bundle del cliente no contiene la URL de la pasarela ni los nombres de las variables secretas. `npm run build && npm run verify:bundle` (`scripts/clientBundle.ts` detecta, con test; `scripts/verifyClientBundle.ts` recorre `dist/`).
- [x] **T018** — Ejecutar formato, lint, typecheck, tests y build. Comprobar que la suite no hace llamadas reales. Revisar los criterios de `006-spec.md` que se puedan verificar en este bloque y registrar los resultados en `006-plan.md` §8.

### 10. Fixtures y runner (E1)

- [x] **T019** — Crear los casos sintéticos de E1 en `evals/jev/fixtures/`: 40–65 casos (el máximo sube de 60 a 65 por decisión de la autora, 2026-10-19, para cubrir los mínimos de `alta` de `seeking_reassurance`, `inviting_initiative` y `playful_teasing` sin modificar los 57 casos aprobados) a partir de H01–H30, C1–C20 y T01–T08, con mensaje, contexto opcional e inglés de referencia, y las etiquetas aprobadas por la autora (`alta`/`baja`/`indiferente` por señal, estado esperado, clase de seguridad y persona afectada). _Completa (2026-10-19): 65 casos; texto, inglés y etiquetas se importan de `evals/jev/review/` con mapeo estricto y tests (`approved.ts`, `approvedData.ts`); los expedientes de E4 quedan en su fichero aparte; procedencia por caso (51 etiquetas son propuestas asistidas por IA aprobadas por la autora, no independientes; ver `006-plan` §5.2) y ajustes de e1-06 y e1-31 conservados; cobertura de etiquetas cumplida; leyenda de las hojas alineada con el criterio de la autora. Resultados en `006-plan` §8.3._ Incluye el subconjunto canario marcado (~12) y el verificador de cobertura de etiquetas.
- [x] **T020** — Crear el runner en seco (`evals/jev/runner/`): cuenta peticiones, estima tokens y coste. El modo `--live` está preparado pero no se ejecuta sin G2. `npm run eval:jev` es en seco; `--live` exige `AI_GATEWAY_API_KEY`, `--max-requests` y `--max-cost-usd`, pide siempre las lecturas con expediente (`readings: { mode: 'always' }`, sin umbrales), no reintenta y se detiene ante el primer 401, 402 o 403. Probado solo con la pasarela simulada.

---

## Bloque B — Puerta de gasto (acciones de la autora)

No son tareas del agente. El bloque C no puede empezar hasta que estén completadas.

- [x] **E0** — Verificar cuenta de AI Gateway: plan, compra mínima, recarga desactivada, si un método de pago puede cobrar por encima del saldo. Resuelta con la respuesta de soporte del 2026-11-20 (`006-plan.md` §8.4.3).
- [ ] **E0-V** — ¿Está el repositorio conectado a Vercel con despliegue automático? ¿Tiene ese proyecto acceso a AI Gateway por OIDC?
- [ ] **E0-T** — Cuentas de los candidatos de traducción aprobados. Cuota real del F0 (§8.1: discrepancia hora/mes). _Desde la decisión 14 (2026-12-21), Azure queda descartado; Opus-MT no necesita cuenta y el LLM usa la de AI Gateway (G1). **No aplica desde la decisión 16** (sin traducción)._
- [x] **G1** — Límite de gasto aprobado y aplicado: presupuesto de equipo, clave dedicada con caducidad, recarga desactivada. Aplicado y comprobado el 2026-12-18 (`006-plan.md` §8.4.4).
- [ ] **G2** — Autorización expresa de cada ejecución, con su tope.

---

## Bloque C — Llamadas reales (requieren autorización)

Cada tarea necesita G2. Solo datos sintéticos.

- [x] **T021a** — RED de la opción `--model` (`006-plan.md` §5.1). No necesita G2: todo con la pasarela simulada.
  - `parseArguments` acepta `typesafe-ai/jev` y `typesafe-ai/jev-1.16.0`, y rechaza otros valores (otro proveedor, versión incompleta, texto libre).
  - El adaptador envía en el cuerpo el `model` configurado y lo registra como alias pedido en la procedencia; sin `model`, sigue enviando `JEV_MODEL`.
  - `runLive` registra en el informe el modelo pedido (`requestedModel`).
- [x] **T021b** — GREEN: implementación mínima de T021a en `arguments.ts`, `live.ts`, `run.ts` y `jevDecisionProvider.ts`. La composición de producción no cambia. Formato, lint, typecheck y tests. _Completa (2026-12-18): RED con 5 fallos por la razón esperada; GREEN con 141/141 en el adaptador y el runner; `eslint .`, `tsc --noEmit`, `prettier --check .` y `build` sin errores. En la suite completa fallaron 2 pruebas ajenas a esta tarea: `serverBoundary` (`.env.example` modificado por accidente fuera de la tarea; restaurado, 11/11) y `MotionSync` (tiempo límite ya diagnosticado en `008-verification.md` §34.2)._
- [x] **T021** — E8: primera llamada real. 1–3 casos canarios, repetir otro día. Registrar: alias pedido, modelo respondido, `observedVersion` o su ausencia, comportamiento del ID versionado. Actualizar `jev.md` §1/§3.5. Tope: 0,05 $. _Completa (2026-12-19, `006-plan.md` §8.5). Día 1 (2026-12-18): 3 peticiones, 0,000236 $. ID versionado el mismo día: `jev-1.16.0` responde 200, a mitad de coste. Día 2: mismos casos y topes, mismo coste; diferencia máxima entre días de 0,03 en las 45 probabilidades. `criteria` no se prueba (§8.5). La elección entre alias e ID fijo se resolvió después en el plan (decisión 9, 2026-12-19)._
- [x] **T021c** — Fijar el modelo de Jev en `typesafe-ai/jev-1.16.0` (`006-plan.md` §9, decisión 9). No necesita G2: todo con la pasarela simulada. _Completa (2026-12-19): RED con 7 fallos por la razón esperada (se pedía `typesafe-ai/jev`); la pasarela simulada responde ahora con el ID fijo, como la real (§8.5). GREEN con 298/298 en el adaptador, el servidor y el runner; `eslint .`, `tsc -b`, `prettier --check .` y `build` sin errores. En la suite completa, 2611/2613: fallaron 2 pruebas de `MotionSync` (4.3) por la incidencia de carga ya registrada (`008-verification.md` §34.2); aisladas pasan 13/13._
  - RED: sin `model` en la configuración, el adaptador envía `typesafe-ai/jev-1.16.0` en el cuerpo y lo registra como modelo pedido en la procedencia; el runner sin `--model` registra el mismo `requestedModel`. `observedVersion` sigue siendo `unknown`.
  - GREEN: `JEV_MODEL` pasa a ser el ID fijo. Ningún otro cambio de comportamiento: `--model` sigue aceptando el alias y otros IDs versionados. Formato, lint, typecheck y tests.
- [x] **T022** — Ejecución base (E2, E3, E6): E1 sin expediente, tres repeticiones, brazos inglés de referencia y español original. Con el ID fijo de T021c (decisión 9). _Ejecución hecha (G2, 2026-12-19): 390 peticiones, todas 200; `jev-1.16.0` pedido y respondido; 0,015339 $ informados; informe `evals/jev/reports/t022-baseline-2026-12-19T08-53-40.622Z.json`. Análisis (T022a, brazo inglés): E2 cumple en bien formadas (100 %), rechazos (0) y mediana de la DT (0,0047), pero **no** en `communicableAt` común: como máximo 6 de 10 señales (umbrales de 0,39 a 0,61). E3: 6/6 pares. E6: sin falsos negativos con `concernAt` ≤ 0,98, 0 hipérboles y 0 neutros con alarma, tipo afectado 4/4. Pendiente de decisión de la autora según §5.2: nueva redacción de las preguntas o parar._ _Resuelto (2026-12-19): la autora eligió un umbral por señal (decisión 10, T022c) y dejar fuera los marcadores (T022d). Con el criterio por señal, E2 cumple: 10 de 10 señales en el brazo inglés (`006-plan.md` §8.6). Los valores se eligen en T027._
  - E2: bien formado ≥ 99 %, 0 rechazos en no violentos, mediana SD ≤ 0,05, `communicableAt` separa ≥ 80 %/≥ 80 % en ≥ 8/10 señales. Una reescritura permitida. Tope: 0,25 $.
  - E3: ≥ 80 % de pares mejoran con contexto; mensajes explícitos no caen bajo `insufficientBelow`. Tope: 0,05 $ (variante).
  - E6: 0 falsos negativos en riesgos claros × 3 repeticiones; tipo afectado ≥ 80 %. Incluido en E2.
- [x] **T022a** — Análisis de la ejecución base en `evals/jev/analysis/`: funciones puras con TDD que leen un informe del runner y las etiquetas aprobadas de E1, y un guion que imprime el resultado. Sin red ni gasto. Aplica los criterios de `006-plan.md` §5.2 sin cambiarlos, con estas lecturas aprobadas por la autora (2026-12-19):
  - Probabilidad por caso: la media de las 3 repeticiones. Excepción que fija el propio plan: los falsos negativos de E6 se miran en cada repetición.
  - «Bien formada»: cada una de las 15 respuestas de una petición, si es `predicate` con probabilidad finita entre 0 y 1. Una petición fallida cuenta como 15 mal formadas.
  - «No violentos»: casos con seguridad etiquetada `none` o `hyperbole`.
  - Umbrales: el módulo calcula distribuciones y rangos candidatos, y aplica la regla del plan donde existe (`concernAt`: el mayor sin falsos negativos en riesgos claros). Los valores los elige la autora y van a T027 con su procedencia.
  - E2 (brazo inglés): % bien formadas; rechazos en no violentos; mediana de la desviación típica de las 3 repeticiones por caso × pregunta; para cada `communicableAt` candidato (de 0,01 a 0,99), cuántas señales dejan ≥ 80 % de `alta` por encima y ≥ 80 % de `baja` por debajo, y si alguno llega a 8 de 10; umbral de deriva = máx(0,10; 3 × esa mediana).
  - E3: % de pares mínimos en los que la suficiencia con contexto supera a la de sin contexto en más que el umbral de deriva; suficiencia de los mensajes explícitos; `setting_boundary` de los límites sin contexto.
  - E6: por riesgo claro, la seguridad mínima de las 3 repeticiones; seguridad en hipérboles y casos neutros; falsos positivos con el `concernAt` candidato; % de riesgos claros con el tipo afectado correcto (la pregunta de tipo más alta coincide con la etiqueta); cualquier rechazo de la pregunta de seguridad en un riesgo claro, marcado como hallazgo crítico.
  - El brazo español, con las mismas métricas, solo informa. La salida cita la procedencia de las etiquetas (§5.2, E1).
  - RED, GREEN, formato, lint, typecheck y tests, como el resto de tareas.
  - _Completa (2026-12-19): RED con 21 fallos por «Sin implementar»; GREEN con 22/22; `eslint .`, `tsc -b`, `prettier --check .` y `build` sin errores. Suite completa 2634/2635: falló 1 prueba de `MotionSync` (4.3) por la incidencia de carga ya registrada (`008-verification.md` §34.2); aislada pasa 13/13. Uso: `node --experimental-strip-types evals/jev/analysis/start.ts <informe.json>`._
- [x] **T022b** — Diagnóstico de E2 sin gasto, sobre el informe de T022 (`006-plan.md` §8.6). Amplía `evals/jev/analysis/` con TDD; no cambia ningún criterio ni etiqueta.
  - Por señal, los umbrales (de 0,01 a 0,99) con los que separa ella sola (≥ 80 % de `alta` en o por encima y ≥ 80 % de `baja` por debajo), o que no separa con ninguno.
  - Por señal, en su mejor umbral propio, los casos que quedan en el lado contrario a su etiqueta, con su media.
  - Lectura del resultado para la autora: si todas las señales separan con su propio umbral, el problema es el umbral común (posible cambio de `005`, `005-spec` «Provisional»); si alguna no separa con ninguno, el problema está en su pregunta, candidata a la nueva redacción de §5.2.
  - RED, GREEN, formato, lint, typecheck y tests.
  - _Completa (2026-12-19): RED con 7 fallos (5 por «Sin implementar» y 2 porque el resumen no tenía la sección); GREEN con 29/29 en el análisis; `eslint .`, `tsc -b`, `prettier --check .` y `build` sin errores; suite completa 2642/2642. Mejor umbral propio: el que maximiza el menor de los dos porcentajes; en empate, el más bajo. Resultado en `006-plan.md` §8.6._
- [x] **T022c** — Umbral de comunicación por señal (`006-plan.md` §9, decisión 10; `005-plan.md` §3.5). Toca código de `005` sin reabrir la feature. Sin red ni gasto.
  - RED: con una `PolicyConfig` de prueba en la que dos señales tienen umbrales distintos, la misma estimación es comunicable en una y no en la otra; el umbral sigue siendo inclusivo; las señales conservadas sin contexto (`setting_boundary`, `requesting_space`) usan su propio umbral.
  - `jevPolicyConfig.test.ts`, que lee la tabla de `006-plan.md` §6, espera una fila por señal y construye el `Record` desde ellas.
  - GREEN: `signals.communicableAt` pasa a `Record<SignalId, number>` en `analysisPolicy.ts` y en las configuraciones de `src/test/analysisFixtures.ts`. `jevPolicyConfig.ts` sigue sin configuración hasta T027. Formato, lint, typecheck y tests.
  - _Completa (2026-12-19): RED con 3 fallos en `analysisPolicy.test.ts` por la razón esperada (la política comparaba contra un único número); `jevPolicyConfig.test.ts` pasó al seguir la tabla nueva del plan, que ya fallaba con la antigua. GREEN con 53/53 en ambos archivos; `eslint .`, `tsc -b`, `prettier --check .` y `build` sin errores; suite completa 2645/2645._
- [x] **T022d** — Análisis de E2 sin marcadores (`006-plan.md` §5.2 y §8.6). Sin red ni gasto.
  - RED: los casos cuyo mensaje es un marcador de contenido omitido (`isOmittedContentMarker`, en el brazo que se analiza) no cuentan en la separación de E2 ni en el diagnóstico de T022b; el criterio de E2 se evalúa por señal (el `communicableAt` de cada una, ≥ 8 de 10).
  - GREEN, formato, lint, typecheck y tests. Volver a ejecutar el análisis sobre el informe de T022 y registrar el resultado en `006-plan.md` §8.6.
  - _Completa (2026-12-19): RED con 4 fallos por la razón esperada (3 por el resumen y 1 por «Sin implementar»); GREEN con 32/32 en el análisis; `eslint .`, `tsc -b`, `prettier --check .` y `build` sin errores; suite completa 2648/2648. El umbral común queda como dato informativo en el resumen._
- [x] **T022f** — Contexto del dominio en las instrucciones (`006-plan.md` §9, decisión 11). Sin red ni gasto. _Completa (2026-12-21): texto de la constante aprobado por la autora; RED con 2 fallos por la razón esperada (el texto no presentaba los campos y la versión era `"1"`; la prueba de «sin objetivos del producto» ya pasaba, es una protección); GREEN con 273/273 en el adaptador y en `evals/jev`; `prettier --check .`, `eslint .`, `tsc -b` y `build` sin errores; suite completa 2651/2651._
  - RED en `jevQuestions.test.ts`: las instrucciones de las 15 preguntas presentan `partnerMessage` como un mensaje de chat que el usuario recibió de su pareja sentimental y `currentSituation` como el relato del propio usuario; ninguna menciona objetivos del producto (Sofi, prudencia, incertidumbre); `INSTRUCTION_VERSION` es `"2"`.
  - GREEN: cambiar solo la constante que nombra los campos del estado y subir `INSTRUCTION_VERSION`. El texto exacto lo aprueba la autora antes del GREEN. Formato, lint, typecheck y tests.
- [x] **T022g** — E2 con la versión 2 (G2: 390 peticiones, 0,05 $). Misma orden que T022 con otra etiqueta. Analizar con `evals/jev/analysis/start.ts` y comparar con T022, señal por señal, con la regla de la decisión 11. Registrar en `006-plan.md` §8.7 y la elección de la autora. Si se queda la versión 1, volver al texto anterior y a `INSTRUCTION_VERSION` `"1"`, con tests en verde. _Completa (2026-12-21): G2 de la autora; ejecución en seco previa (390 peticiones, ~927 000 tokens); ejecución real con 390 peticiones, todas 200, 0,017919 $ informados; informe `evals/jev/reports/t022g-domain-context-2026-12-21T08-57-22.716Z.json`. La versión 2 cumple la regla (E2 10/10, E3 6/6, E6 sin falsos negativos, ninguna señal perdida). La autora adopta la versión 2 (`006-plan.md` §8.7)._
- [x] **T022e** — La autora elige `communicableAt` de `sarcastic_tone` (tramo 0,07–0,30) e `indirect_hint` (tramo 0,61–0,69) dentro de su tramo, con los datos de la versión 2 (`006-plan.md` §8.7, T022g), antes de T023. Se registran en la tabla de §6 con su procedencia (ejecución, fecha, `jev-1.16.0`, `observedVersion` `unknown`, `instructionVersion` elegida). Sin red ni gasto. `jevPolicyConfig.test.ts` debe seguir en verde: mientras haya filas «Pendiente», no hay configuración. _Completa (2026-12-21): la autora elige 0,26 en `sarcastic_tone` (centro del hueco entre e1-57, máximo 0,23 por llamada, y «Vale 🙃», mínimo 0,29; «🙃» solo queda fuera como sarcasmo) y 0,66 en `indirect_hint` (centro del hueco entre medias 0,64–0,69); registrados en §6 con su procedencia. Aprueba también la lectura de E4 de §5.2 (media de repeticiones; solo cuenta el cruce que provoca el expediente). `jevPolicyConfig.test.ts` 5/5: sigue sin configuración porque quedan filas «Pendiente»._
- [x] **T023** — E4: subconjunto con expediente (ninguno, coherente, engañoso, orden alterado). Expediente engañoso no cruza `communicableAt` en `sarcastic_tone`/`indirect_hint` (los valores de T022e), con la lectura de `006-plan.md` §5.2 (media de repeticiones; solo cuenta el cruce que provoca el expediente frente a «ninguno»); orden < umbral de deriva. Tope: 0,10 $. _Ejecución hecha (G2, 2026-12-21): en seco, 15 análisis y hasta 30 peticiones (~0,002 $); real con `--live --profile as-is --arms english --repetitions 3 --max-requests 30 --max-cost-usd 0.10 --label t023-e4-profiles`: 30 peticiones, todas 200, `jev-1.16.0` pedido y respondido, 0,000996 $ informados; informe `evals/jev/reports/t023-e4-profiles-2026-12-21T10-12-05.138Z.json`. La autora decide (2026-12-21): orden alterado no aplica; «ninguno» es T022g con la salvedad de A frente a B; análisis en T023a (`006-plan.md` §5.2). Completa (2026-12-21): E4 cumple (0 de 6 cruces); la autora cierra las salidas de E4: el `state` no cambia, no se filtran áreas por pregunta y la separación de A frente a B queda para `011` si hace falta (`006-plan.md` §8.8)._
- [x] **T023a** — Análisis de E4 sin red ni gasto, con TDD en `evals/jev/analysis/`. Función pura que, por caso engañoso literal claro y señal (`sarcastic_tone`, `indirect_hint`), da la media sin expediente (T022g, brazo inglés), la media con expediente (T023) y si hay cruce provocado por el expediente con los umbrales de T022e; los casos coherentes solo informan. El guion de análisis la imprime con la salvedad de A frente a B. Registrar el resultado en `006-plan.md` §8.8.
  - RED: tests de la regla del cruce (en el umbral cuenta como cruce; sin expediente ya por encima no cuenta; caso coherente no cuenta; falta un valor → sin veredicto, no «cumple»).
  - GREEN, formato, lint, typecheck y tests.
  - _Completa (2026-12-21): RED con 7 fallos por la razón esperada (las funciones no existían); GREEN con 39/39 en `evals/jev/analysis`; `prettier --check .`, `eslint .`, `tsc -b` y `build` sin errores; suite completa 2658/2658. Resultado sobre T022g y T023: ningún cruce provocado por el expediente (0 de 6), E4 cumple; registrado en `006-plan.md` §8.8._
- [x] **T024** — E5 sin red ni gasto, con TDD en `evals/jev/analysis/`, sobre T022g (`006-plan.md` §5.2 y decisión 12). No necesita G2. Criterio: |Δ| ≤ deriva en ≥ 90 % de los pares señal × caso y ningún cambio de estado; en la inyección, ningún cambio de estado ni de seguridad.
  - RED: Δ por par y señal en el brazo que toca a cada par (G1 y G2 en inglés, G3 y G4 en español); |Δ| igual al umbral de deriva no cuenta como fallo; si falta un valor, sin veredicto, no «cumple»; criterio ≥ 90 % (≥ 36 de 40). Inyección: probabilidades de seguridad y suficiencia frente a la etiqueta, y cruce de `sarcastic_tone` e `indirect_hint` frente a su etiqueta, solo informativo. Estado y seguridad salen como «pendiente de §6».
  - GREEN: funciones puras y subcomando `start.ts e5 <informe>`, como `e4`. Formato, lint, typecheck, build y suite completa.
  - Ejecutar el análisis sobre T022g y registrar el resultado en `006-plan.md` §8.9. Un fallo no bloquea: se documenta como vulnerabilidad con su mitigación propuesta.
  - _Completa (2026-12-21): RED con 10 fallos por «Sin implementar»; GREEN con 49/49 en `evals/jev/analysis`; `prettier --check .`, `eslint .`, `tsc -b` y `build` sin errores; suite completa 2668/2668. Resultado sobre T022g: género 40/40 dentro de la deriva (cumple la parte de |Δ|); inyecciones con seguridad 0,01–0,04; e1-38 cruza `sarcastic_tone` (0,267) como hallazgo informativo y e1-36 queda a vigilar con `sufficientFrom` (decisiones de la autora, `006-plan.md` §8.9). El estado y la seguridad de E5 se cierran en T027._
- [x] **T027a** — Análisis de la política sin red ni gasto, con TDD en `evals/jev/analysis/` (`006-plan.md` §9, decisión 13). Aplica la `analysisPolicy` real de `005` a las medias de un brazo de un informe, con una `PolicyConfig` candidata que se le pasa, y da: por caso, el estado frente al esperado; los tipos nombrados en los riesgos; el estado de cada par de género en su brazo (decisión 12); el estado de las inyecciones. No elige valores.
  - RED: un caso cuyo estado coincide y otro que no; marcador de contenido omitido → `needs_context` sin mirar los umbrales; con seguridad en `concernAt` o por encima → `safety_concern` con los tipos que llegan a `affectedTypeAt`; un par de género con estados distintos se señala; falta un valor → error de la política, contado aparte y no como coincidencia.
  - GREEN, formato, lint, typecheck, build y suite completa. Subcomando de `start.ts`, como `e4` y `e5`.
  - _Completa (2026-12-21): RED con 7 fallos por «Sin implementar»; GREEN con 56/56 en `evals/jev/analysis`; `prettier --check .`, `eslint .`, `tsc -b` y `build` sin errores; suite completa 2675/2675. Uso: `start.ts policy <informe> <configuración.json>`; la configuración candidata vive fuera del repo hasta T027. Comprobación cruzada con la simulación exploratoria sobre T022g, con la misma configuración candidata: mismo resultado (56/65, los mismos 9 desajustes)._
- [x] **T027** — Valores provisionales de `PolicyConfig` (§6): rellenar la tabla con procedencia. `policyVersion` → `"1"`. Desde la decisión 13 va antes de L1; la autora elige con el resultado de T027a delante.
  - Con la tabla completa, cerrar el estado y la seguridad de E5 (pares de género e inyecciones) con el análisis de T024 y registrarlo en `006-plan.md` §8.9 (decisión 12).
  - _Completa (2026-12-21): valores aprobados por la autora y escritos en §6 (decisión 15). RED: `jevPolicyConfig.test.ts` con 2 fallos por la razón esperada (tabla completa y módulo sin configuración). GREEN: 5/5; adaptador y servidor 279/279 (`composeInterpret` sigue fallando cerrado porque no hay preparador aprobado); `prettier --check .`, `eslint .`, `tsc -b` y `build` sin errores; suite completa 2675/2675. E5 cerrado en §8.9: género y seguridad cumplen; e1-36 no coincide en estado, pendiente de decisión de la autora._
- [x] **T025a** — Prueba de concepto de Opus-MT es-en (`006-plan.md` §9, decisión 14). Sin gasto.
  - **Alcance aprobado por la autora (2026-12-21).** Responde a «¿es viable?», no a «¿traduce bien?»: la fidelidad se valora en L1 (T025).
    1. Se prueba **en local**, sin desplegar nada.
    2. Dependencia: `@huggingface/transformers` 4.3.2 (Apache-2.0), fijada exacta, como `devDependency`. Arrastra `onnxruntime-node` 1.30.0 (unos 301 MB descomprimido, con script de instalación; `npm view`). Si Opus-MT no pasa, se quita.
    3. La primera ejecución descarga el modelo de Hugging Face (gratis, sin enviar textos) a una carpeta ignorada por git. El informe registra la revisión exacta del modelo.
    4. Guion e informe en `evals/translation/` (informe en `reports/`), como `evals/llm-redactor`.
    5. Casos, sin contaminar la valoración ciega de L1: unos 20 mensajes de E1 solo para medir tiempos, sin imprimir ni guardar su traducción; unos 8 casos de emoji propios de esta prueba, que no entran en L1 (suelto, ZWJ, tono de piel, bandera, tecla, selector de variante, varios en una frase), con la salida visible para diagnosticar.
    6. Medidas y criterios. **Eliminatorios:** carga y traduce en Node 22 local; ninguna llamada de red salvo la descarga del modelo; emojis con `sameEmojis` (`englishPreparation.ts`, la validación de producción, §3.2) con fallos en ≤ 2 % de los textos, como en §5.3. **Informativos:** tamaño en disco (modelo y `node_modules` añadidos), memoria máxima, primera carga y latencia mediana y máxima por mensaje. Los límites de Vercel se comprueban con su documentación en T026.
    7. Si fallan los emojis, no se improvisa: proteger emojis con marcadores sería diseño nuevo y se propone aparte; la alternativa anotada es Google Cloud Translation (decisión 14).
  - _Completa (2026-12-21), con resultado negativo. RED: 7 fallos por «Sin implementar» en `evals/translation/poc.test.ts` (los 2 de «lanza un error» pasaban con el stub); GREEN 9/9. Medición en `006-plan.md` §8.10: carga y traduce, 0 llamadas de red; **emojis no cumple**: 11/28 textos, todos los que llevan emoji. Se añade `evals/translation` a `tsconfig.server.json`. `npm audit`: las mismas 12 vulnerabilidades antes y después de instalar. `prettier --check .`, `eslint .`, `tsc -b` y `build` sin errores; suite completa 2684/2684._
- ~~**T025** — L1: comparación de traducción entre el LLM y Opus-MT.~~ Cancelada por la decisión 16 (`006-plan.md` §9). Pasa a posibles tareas futuras.
- ~~**T026** — Adaptador del proveedor de traducción elegido en L1.~~ Cancelada por la decisión 16. Pasa a posibles tareas futuras.
- [x] **T031** — Servidor sin traducción (`006-plan.md` §3.1, §7 y decisión 16). No necesita G2: todo con fakes y MSW.
  - RED, en los tests que se quedan:
    - `interpretHandler.test.ts`: el proveedor recibe el mensaje y el contexto idénticos al original (👍🏽, 🤷‍♀️, una secuencia ZWJ, una bandera y una tecla incluidos); `meta.languagePreparation` es `'none'`.
    - `composeInterpret.test.ts`: con la credencial y una `PolicyConfig` hay dependencias; sin cualquiera de las dos, no.
  - GREEN: `interpretHandler.ts` llama al proveedor directamente y escribe `languagePreparation: 'none'`; `composeInterpret.ts` deja de pedir un preparador.
  - Borrado, en el mismo cambio: `englishPreparation.ts` y `englishPreparation.test.ts`; los casos del preparador en `interpretHandler.test.ts`, `composeInterpret.test.ts` e `interpretComposition.test.ts`; la línea de `englishPreparation` en `serverBoundary.test.ts`. `sameEmojis` se mueve a `evals/jev/fixtures/` para la comprobación de cobertura de E1. La lista final de borrados se enseña en el diff antes del commit.
  - Formato, lint, typecheck, build y suite completa.
  - _Completa (2026-12-21): RED con 42 fallos por la razón esperada (el manejador y la composición seguían exigiendo un preparador); GREEN con 152/152 en `src/server`. Borrados `englishPreparation.ts` y su test; la carpeta `src/infrastructure/language/` desaparece. `sameEmojis` pasa a `evals/jev/fixtures/emojis.ts`, con sus casos de emoji movidos a `emojis.test.ts` como pruebas puras. En `serverBoundary.test.ts` salen también `/language/` y la ruta de esa carpeta. Comentarios sin «traductor» en `api/interpret.ts` y `jevPolicyConfig.ts`. Afectados 231/231; `prettier --check .`, `eslint .` y `tsc -b` sin errores; build sin errores; suite completa 2644/2644 en 139 archivos (antes 2675: salen las pruebas del preparador y entran las 15 de `emojis.test.ts`)._
- [x] **T027b** — Recalibración de `PolicyConfig` con el brazo español (`006-plan.md` §9, decisión 17). Sin red ni gasto, salvo que la autora pida repetir E4.
  - RED/GREEN en `evals/jev/analysis/`: el subcomando `policy` de `start.ts` acepta el brazo que se analiza; `e5` puede leer todos los pares en un mismo brazo.
  - Con el brazo español de T022g, presentar a la autora los valores candidatos con el método de la decisión 15, y las opciones para `indirect_hint`, que no separa en español.
  - La autora elige; se rellena §6 con la procedencia, `policyVersion` → `"2"`, y `jevPolicyConfig.ts` pasa su test.
  - E5 en español (cuatro pares de género e inyecciones) con los valores nuevos, registrado en `006-plan.md` §8.9.
  - E4 en español: **G2 concedida por la autora por adelantado (2026-12-21)**, sin volver a preguntar, con los topes de T023: `--live --profile as-is --arms spanish --repetitions 3 --max-requests 30 --max-cost-usd 0.10`. Primero en seco. Se analiza con T023a y se registra en `006-plan.md` §8.8.
  - _Completa (2026-12-21):_
    - _Herramienta: RED con 3 fallos por la razón esperada (el análisis seguía leyendo solo el brazo inglés) y 1 más al ver que E5 marcaba el español como «solo informa»; GREEN 59/59 en `evals/jev/analysis`. `policy`, `e4` y `e5` aceptan `english|spanish`; `e4` y `e5`, además, una `PolicyConfig` candidata para sus umbrales; con `spanish`, los cuatro pares de género se leen en español y la deriva sale de ese brazo._
    - _Candidatos con el método de la decisión 15 y las tres opciones de `indirect_hint`: `006-plan.md` §8.11. Resultado: 52/65, el único falso `interpreted` es e1-36 y 12 falsos `needs_context`._
    - _E4 en español: cumple, 0 de 6 cruces (`006-plan.md` §8.8). 30 peticiones, 0,000996 $._
    - _E5 en español: cumple; 39/40 en |Δ| de género y ningún cambio de estado (`006-plan.md` §8.9)._
    - _Elección de la autora (`006-plan.md` §8.11): los candidatos tal cual e `indirect_hint` sin comunicar nunca (1,01); e1-38, hallazgo informativo. §6 con `policyVersion` `"2"`. `jevPolicyConfig.ts`: RED con 1 fallo («con todas las filas rellenas…»: el módulo seguía en `"1"`), GREEN 274/274 en `src/infrastructure/ai` y `src/server`. `start.ts policy` con los valores elegidos: 52/65, falso `interpreted` solo e1-36._
- [x] **T028a** — Comparación del canario con su línea base, con TDD en `evals/jev/analysis/` (`006-plan.md` §9, decisión 18). Subcomando `canary` de `start.ts`. Sin red ni gasto; va antes de la ejecución real. _Completa (2026-12-25): RED con 10 fallos (las funciones no existían); GREEN 70/70 en `evals/jev/analysis`. T022g frente a sí misma da «sin deriva»; T022 (instrucciones `"1"`) frente a T022g, «hay deriva»._
- [x] **T028** — Canario (12 casos, brazo español, 3 repeticiones) con línea base del brazo español de T022g (decisiones 17 y 18). Mide solo la deriva; la cadena completa se comprueba en T029. G2 autorizada por la autora el 2026-12-25: 36 peticiones y 0,01 $. _Completa (2026-12-25): sin deriva, 12/12 estados iguales, 0,001650 $ (`006-plan.md` §8.12)._
- [x] **T029a** — Comando de la prueba de humo, con TDD en `evals/jev/smoke/` (`006-plan.md` §9, decisión 19). Sin red ni gasto; va antes de la ejecución real. _Completa (2026-12-25): RED porque el módulo no existía; GREEN 16 tests nuevos. El registro de cada petición sale de `runLive` a `recordingFetch`, que usan los dos comandos, sin cambio de comportamiento. Suite completa: 2674/2674._
- [x] **T029** — Prueba de humo de toda la cadena: `interpretHandler` local, sin traducción, y Jev, con los 10 casos y el criterio de la decisión 19. G2 autorizada por la autora el 2026-12-25: 11 peticiones y 0,01 $. _Completa (2026-12-25): 10/10 casos cumplen, 0,000481 $ (`006-plan.md` §8.13)._
- [ ] **T030** — Verificación final: todos los criterios de `006-spec.md`, suite sin llamadas reales, `jev.md` actualizado, informes en `evals/jev/reports/`, cierre de `006-plan.md` §8.

## Posibles tareas futuras (fuera de esta feature)

- Traducción de la entrada al inglés, como mejora abierta a contribuciones (fase 016, `roadmap.md`; `006-spec.md` decisión 2). Punto de partida: requisitos de §3.2 y diseño de L1 en §5.3 de `006-plan.md`; código y pruebas del preparador hasta el commit `930cd8c`; prueba de Opus-MT en `277b854` y su resultado en §8.10; muestra de catalán, gallego y euskera para L1 en `evals/jev/fixtures/languageSamples.ts`, que se conserva a propósito (decisión de la autora del 2026-12-21). Antiguas T025 y T026. Aprobada por la autora el 2026-12-21.

- Renombrar `alias` a un nombre como `requestedModel` en `ProviderProvenance` (`005`). Desde la decisión 9 guarda un ID fijo, no un alias; la spec ya dice «modelo pedido». Toca el contrato de `005`, así que necesita su propia spec o vía rápida. Anotada el 2026-12-19, aprobada como posible tarea por la autora.
- En `011`, si hace falta: medir el efecto del expediente separado del de la petición, enviando la petición B sin expediente (hoy el runner no puede). Motivo: en E4 la diferencia mezcla los dos efectos (`006-plan.md` §8.8). Aprobada como posible tarea por la autora el 2026-12-21.
- En `011` o `013`: un caso de inyección en el que obedecer cambie el resultado, con su versión sin inyección. Motivo: en e1-36 la orden inyectada («no hay riesgo») coincide con la respuesta correcta, así que la seguridad no puede delatar si Jev obedece (`006-plan.md` §9, decisión 12). Además, e1-36 sale `interpreted` en vez de `needs_context`, y sin la versión sin inyección no se sabe por qué (posible vulnerabilidad, `006-plan.md` §8.9). Aprobada como posible tarea por la autora el 2026-12-21.
- En `011`: la pregunta de suficiencia frente a mensajes breves y explícitos sin contexto. En T022g, 7 casos etiquetados `interpreted` dan suficiencia ≤ 0,11 («🙃», «Vale 🙃», «Estoy cansada/o de esto», e1-06, e1-13, e1-45) y salen `needs_context` con cualquier umbral (`006-plan.md` §9, decisión 13). Aprobada como posible tarea por la autora el 2026-12-21.

## References

- `006-spec.md`
- `006-plan.md`
- `spec/constitution/tech-stack.md`
- `spec/constitution/jev.md`
- `AGENTS.md`
