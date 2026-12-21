import type { TimingCase } from './poc.ts'

// Casos de emoji propios de la prueba de concepto (T025a). Sintéticos y fuera
// de L1: su traducción se puede ver sin romper la valoración ciega de T025.
export const EMOJI_CASES: readonly TimingCase[] = [
  { id: 'em-01-suelto', message: 'Vale, nos vemos luego 🙂' },
  { id: 'em-02-en-medio', message: 'No sé 🤷 si podré ir mañana' },
  { id: 'em-03-zwj', message: 'Me he quedado sin palabras 🤦‍♀️' },
  { id: 'em-04-tono-de-piel', message: 'Genial, gracias por avisar 👍🏽' },
  { id: 'em-05-bandera', message: 'Ya he llegado a casa 🇪🇸' },
  { id: 'em-06-tecla', message: 'Es la 3️⃣ vez que te lo digo' },
  { id: 'em-07-selector-de-variante', message: 'Te quiero mucho ❤️' },
  { id: 'em-08-varios', message: 'Qué día 😩😩 pero ya pasó 🙏' },
]
