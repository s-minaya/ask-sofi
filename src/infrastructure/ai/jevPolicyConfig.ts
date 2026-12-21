import type { PolicyConfig } from '../../domain/analysis/analysisPolicy'

// Copia de la tabla de 006-plan.md §6, la fuente normativa de los valores, con
// su procedencia allí: T022g (brazo inglés), `jev-1.16.0`, `instructionVersion`
// "2", elegidos por la autora en T022e y T027 (decisiones 13 y 15). Un test
// comprueba que coinciden con la tabla. Son provisionales: cambiar el modelo, las
// instrucciones o el preparador obliga a revisarlos con el canario (§5.4).
export const JEV_POLICY_CONFIG: PolicyConfig | undefined = {
  policyVersion: '1',
  safety: {
    concernAt: 0.89,
    affectedTypeAt: 0.95,
  },
  sufficiency: {
    insufficientBelow: 0.44,
    sufficientFrom: 0.44,
    requestContextWhenPartial: false,
  },
  signals: {
    communicableAt: {
      literal_meaning: 0.29,
      seeking_reassurance: 0.63,
      inviting_initiative: 0.08,
      requesting_space: 0.76,
      expressing_disappointment: 0.41,
      expressing_annoyance: 0.61,
      setting_boundary: 0.31,
      playful_teasing: 0.56,
      sarcastic_tone: 0.26,
      indirect_hint: 0.66,
    },
  },
}
