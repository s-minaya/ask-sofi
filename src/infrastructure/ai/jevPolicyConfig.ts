import type { PolicyConfig } from '../../domain/analysis/analysisPolicy'

// Copia de la tabla de 006-plan.md §6, la fuente normativa de los valores, con
// su procedencia allí: T022g (brazo español, porque Jev recibe el español
// original), `jev-1.16.0`, `instructionVersion` "2", elegidos por la autora en
// T027b (decisiones 15 y 17). Un test comprueba que coinciden con la tabla. Son
// provisionales: cambiar el modelo o las instrucciones obliga a revisarlos con
// el canario (§5.4).
export const JEV_POLICY_CONFIG: PolicyConfig | undefined = {
  policyVersion: '2',
  safety: {
    concernAt: 0.87,
    affectedTypeAt: 0.89,
  },
  sufficiency: {
    insufficientBelow: 0.68,
    sufficientFrom: 0.68,
    requestContextWhenPartial: false,
  },
  signals: {
    communicableAt: {
      literal_meaning: 0.33,
      seeking_reassurance: 0.59,
      inviting_initiative: 0.1,
      requesting_space: 0.7,
      expressing_disappointment: 0.32,
      expressing_annoyance: 0.56,
      setting_boundary: 0.48,
      playful_teasing: 0.4,
      sarcastic_tone: 0.16,
      // En español no separa: la autora eligió no comunicarla nunca. Las
      // estimaciones están en [0, 1], así que ninguna llega a 1,01.
      indirect_hint: 1.01,
    },
  },
}
