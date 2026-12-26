# Ask Sofi

Aplicación mínima para validar la base del proyecto.

## Requisitos

- Node.js 24
- npm

## Instalación y uso

```bash
# Clonar repositorio
git clone <repo-url>
cd ask-sofi

# Instalar dependencias
npm ci

# Desarrollo
npm run dev

# Verificación
npm run lint
npm run format:check
npm run typecheck
npm run test
npm run build
```

## Limitación conocida: el español

Ask Sofi interpreta los mensajes con Jev, un modelo entrenado sobre todo en inglés. El mensaje se le envía en español, sin traducir, y el resultado es algo peor que en inglés.

Lo hemos medido con 65 casos inventados, en español y en su versión inglesa:

| | Inglés | Español |
| --- | --- | --- |
| Señales que Jev distingue bien | 10 de 10 | 9 de 10 |
| Casos con el resultado esperado | 54 de 65 | 52 de 65 |
| Riesgos claros detectados | 4 de 4 | 4 de 4 |

Cada idioma se mide con los umbrales ajustados para él. Con los del inglés, el español acertaba 51 de 65.

Qué significa en la práctica:

- De los 13 fallos en español, 12 consisten en pedir más contexto cuando no hacía falta. En el otro, da una interpretación cuando debería haber pedido contexto.
- Las indirectas no se distinguen bien en español, así que Ask Sofi no las señala nunca.
- Los umbrales se ajustaron con estos mismos 65 casos. Las cifras no garantizan el mismo acierto con mensajes reales.

Traducir la entrada al inglés es una mejora abierta a contribuciones. El detalle de las mediciones y lo que ya se ha probado está en el [plan de la integración con Jev](spec/features/006-jev-integration/006-plan.md) (§8.7, §8.10 y §8.11).

## Documentación adicional

- [AGENTS.md](AGENTS.md) — guías para agentes
- [Especificaciones](spec/) — specs, planes y tareas
