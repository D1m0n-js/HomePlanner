import type { Room, Skirt, Wall } from './types'

/** Wartości domyślne odpowiadają listwie z wersji 1.0.0. */
export const SKIRT: Skirt = { color: '#f7f7f5', h: 0.07, t: 0.014, profile: 'flat' }
export const skirtOf = (r: Pick<Room, 'skirt'>): Skirt => r.skirt ?? SKIRT
/** Ustawienie ściany ma pierwszeństwo przed ustawieniem pomieszczenia. */
export const hasSkirt = (r: Pick<Room, 'skirting'>, w: Pick<Wall, 'skirting'>) => w.skirting ?? r.skirting

export const SKIRT_PROFILES: [Skirt['profile'], string][] = [['flat', 'Prosta'], ['round', 'Zaokrąglona'], ['bevel', 'Fazowana'], ['classic', 'Frezowana, klasyczna']]

/** Przekrój listwy od podłogi do góry: [odległość od ściany, wysokość]. */
export function skirtProfile({ h, t, profile }: Skirt): [number, number][] {
  if (profile === 'round') { const r = Math.min(t, h / 2); return [[t, 0], ...Array.from({ length: 7 }, (_, i): [number, number] => { const a = (i / 6) * (Math.PI / 2); return [t - r + r * Math.cos(a), h - r + r * Math.sin(a)] }), [0, h]] }
  if (profile === 'bevel') return [[t, 0], [t, h - Math.min(t, h / 3)], [t * 0.35, h], [0, h]]
  if (profile === 'classic') return [[t, 0], [t, h * 0.62], [t * 0.78, h * 0.66], [t * 0.78, h * 0.73], [t * 0.5, h * 0.82], [t * 0.4, h * 0.94], [t * 0.4, h], [0, h]]
  return [[t, 0], [t, h], [0, h]]
}
