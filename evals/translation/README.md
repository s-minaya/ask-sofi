# Prueba de concepto de Opus-MT (T025a)

Resultado: Opus-MT es-en **no pasa**. Pierde los emojis en todos los textos que los llevan, porque la mayoría no están en el vocabulario del modelo. Análisis completo en `spec/features/006-jev-integration/006-plan.md` §8.10.

El informe de la medición está en `reports/`. El guion, sus pruebas y la dependencia (`@huggingface/transformers` 4.3.2) se quitaron después de la prueba. Para repetirla, recupera el commit `277b854` (`feat(006): run the Opus-MT proof of concept locally (T025a)`), instala las dependencias y ejecuta:

```bash
node --experimental-strip-types evals/translation/start.ts download
node --experimental-strip-types evals/translation/start.ts measure
```
