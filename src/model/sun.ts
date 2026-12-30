import type { Outside, Project, Vec2 } from './types'

/* Strony świata. `north` to kąt między górą rzutu a północą, w stopniach zgodnie z ruchem wskazówek zegara; brak = północ u góry. */

export function compass(north = 0) {
  const a = (north * Math.PI) / 180
  return { north: { x: Math.sin(a), z: -Math.cos(a) } as Vec2, east: { x: Math.cos(a), z: Math.sin(a) } as Vec2 }
}

/** Położenie słońca względem środka mieszkania: wschód o 6, południe o 12, zachód o 18. */
export function sunAt(hour: number, north = 0): { x: number; y: number; z: number; el: number } {
  const a = ((hour - 6) / 12) * Math.PI, el = Math.sin(a), c = compass(north), e = Math.cos(a) * 26, s = 13
  return { x: c.east.x * e - c.north.x * s, y: Math.max(4, el * 26), z: c.east.z * e - c.north.z * s, el }
}

const NAMES = ['północ', 'północny wschód', 'wschód', 'południowy wschód', 'południe', 'południowy zachód', 'zachód', 'północny zachód']
const LIGHT = ['prawie bez bezpośredniego słońca', 'słońce tylko wcześnie rano', 'słońce rano', 'słońce od rana do południa', 'słońce przez większość dnia', 'słońce od południa do wieczora', 'słońce po południu i wieczorem', 'słońce tylko pod wieczór']
export function facing(n: Vec2, north = 0) {
  const c = compass(north), deg = (Math.atan2(n.x * c.east.x + n.z * c.east.z, n.x * c.north.x + n.z * c.north.z) * 180) / Math.PI, i = Math.round(((deg + 360) % 360) / 45) % 8
  return { name: NAMES[i], light: LIGHT[i] }
}

export const OUTSIDE: Outside = { bg: 'none', rot: 0, level: 0 }
export const outsideOf = (p: Pick<Project, 'outside'>) => p.outside ?? OUTSIDE
export const BACKGROUNDS: [Outside['bg'], string][] = [['none', 'Samo niebo'], ['city', 'Miasto'], ['estate', 'Osiedle domów'], ['forest', 'Las'], ['mountains', 'Góry'], ['sea', 'Morze'], ['photo', 'Własne zdjęcie']]
