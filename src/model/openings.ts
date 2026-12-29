import type { Ledge, Opening } from './types'

export interface OpeningType {
  id: string; kind: 'door' | 'window' | 'pass'; name: string; w: number; h: number; sill: number; color: string; open: number; leaves: number
  glazed?: boolean; slide?: boolean; solid?: boolean
  /** gładkie skrzydło bez tłoczeń */
  flat?: boolean
  /** całe skrzydło ze szkła */
  full?: boolean
  /** przeszklenie tylko u góry */
  half?: boolean
  /** szprosy: kolumny, rzędy */
  grid?: [number, number]
  /** skrzydło chowane w ścianie */
  pocket?: boolean
  /** skrzydło łamane */
  fold?: boolean
  /** otwory wentylacyjne u dołu */
  vents?: boolean
  /** doświetle obok skrzydła */
  side?: number
  barn?: boolean
  /** bez skrzydeł otwieranych */
  fixed?: boolean
  /** naświetle nad skrzydłami */
  transom?: number
}

export const OPENING_TYPES: OpeningType[] = [
  { id: 'door', kind: 'door', name: 'Drzwi wewnętrzne', w: 0.9, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1 },
  { id: 'door-flat', kind: 'door', name: 'Drzwi gładkie', w: 0.9, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1, flat: true },
  { id: 'door-glass', kind: 'door', name: 'Drzwi przeszklone', w: 0.9, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1, glazed: true },
  { id: 'door-half', kind: 'door', name: 'Drzwi z szybą u góry', w: 0.9, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1, glazed: true, half: true },
  { id: 'door-full', kind: 'door', name: 'Drzwi szklane', w: 0.9, h: 2.05, sill: 0, color: '#c9ccd0', open: 0.6, leaves: 1, full: true },
  { id: 'door-loft', kind: 'door', name: 'Drzwi loftowe', w: 0.9, h: 2.1, sill: 0, color: '#232527', open: 0.6, leaves: 1, grid: [2, 4] },
  { id: 'door-loft-2', kind: 'door', name: 'Drzwi loftowe podwójne', w: 1.6, h: 2.2, sill: 0, color: '#232527', open: 0.6, leaves: 2, grid: [2, 4] },
  { id: 'door-bath', kind: 'door', name: 'Drzwi łazienkowe', w: 0.8, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1, flat: true, vents: true },
  { id: 'door-double', kind: 'door', name: 'Drzwi dwuskrzydłowe', w: 1.5, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 2, glazed: true },
  { id: 'door-slide', kind: 'door', name: 'Drzwi przesuwne', w: 0.9, h: 2.05, sill: 0, color: 'wood:#c9a477', open: 0.7, leaves: 1, slide: true },
  { id: 'door-slide-2', kind: 'door', name: 'Drzwi przesuwne podwójne', w: 1.6, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.7, leaves: 2, slide: true, flat: true },
  { id: 'door-barn', kind: 'door', name: 'Drzwi stodolne', w: 1, h: 2.1, sill: 0, color: 'wood:#a47b52', open: 0.7, leaves: 1, slide: true, barn: true },
  { id: 'door-pocket', kind: 'door', name: 'Drzwi chowane w ścianie', w: 0.8, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.7, leaves: 1, slide: true, pocket: true, flat: true },
  { id: 'door-fold', kind: 'door', name: 'Drzwi łamane', w: 0.8, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.7, leaves: 1, fold: true, flat: true },
  { id: 'door-entry', kind: 'door', name: 'Drzwi wejściowe', w: 1, h: 2.1, sill: 0, color: '#3a3f42', open: 0, leaves: 1, solid: true },
  { id: 'door-entry-side', kind: 'door', name: 'Drzwi wejściowe z doświetlem', w: 1.4, h: 2.15, sill: 0, color: '#3a3f42', open: 0, leaves: 1, solid: true, side: 0.36 },
  { id: 'pass', kind: 'pass', name: 'Przejście', w: 1.2, h: 2.2, sill: 0, color: '#f4f4f1', open: 0, leaves: 0 },
  { id: 'win-1', kind: 'window', name: 'Okno jednoskrzydłowe', w: 0.9, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 1 },
  { id: 'win-2', kind: 'window', name: 'Okno dwuskrzydłowe', w: 1.5, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 2 },
  { id: 'win-3', kind: 'window', name: 'Okno trzyskrzydłowe', w: 2.1, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 3 },
  { id: 'win-4', kind: 'window', name: 'Okno czteroskrzydłowe', w: 2.8, h: 1.5, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 4 },
  { id: 'win-grid', kind: 'window', name: 'Okno ze szprosami', w: 1.5, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 2, grid: [2, 3] },
  { id: 'win-loft', kind: 'window', name: 'Okno loftowe', w: 1.8, h: 1.6, sill: 0.8, color: '#232527', open: 0, leaves: 2, grid: [2, 4] },
  { id: 'win-wood', kind: 'window', name: 'Okno drewniane', w: 1.2, h: 1.4, sill: 0.85, color: 'wood:#a47b52', open: 0, leaves: 2 },
  { id: 'win-top', kind: 'window', name: 'Okno z naświetlem', w: 1.5, h: 1.75, sill: 0.8, color: '#f7f7f5', open: 0, leaves: 2, transom: 0.4 },
  { id: 'win-fix', kind: 'window', name: 'Okno stałe', w: 1, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 1, fixed: true },
  { id: 'win-pano', kind: 'window', name: 'Okno panoramiczne', w: 2.4, h: 1.6, sill: 0.6, color: '#3a3f42', open: 0, leaves: 1, fixed: true },
  { id: 'win-strip', kind: 'window', name: 'Okno pasmowe pod sufitem', w: 1.8, h: 0.45, sill: 1.95, color: '#f7f7f5', open: 0, leaves: 2 },
  { id: 'win-small', kind: 'window', name: 'Okno łazienkowe', w: 0.6, h: 0.6, sill: 1.5, color: '#f7f7f5', open: 0, leaves: 1 },
  { id: 'win-balcony', kind: 'window', name: 'Drzwi balkonowe', w: 0.9, h: 2.2, sill: 0, color: '#f7f7f5', open: 0, leaves: 1 },
  { id: 'win-french', kind: 'window', name: 'Drzwi balkonowe podwójne', w: 1.5, h: 2.25, sill: 0, color: '#f7f7f5', open: 0, leaves: 2, grid: [1, 4] },
  { id: 'win-terrace', kind: 'window', name: 'Okno tarasowe', w: 2.4, h: 2.25, sill: 0, color: '#3a3f42', open: 0, leaves: 2 },
  { id: 'win-hs', kind: 'window', name: 'Okno tarasowe przesuwne', w: 3, h: 2.3, sill: 0, color: '#3a3f42', open: 0, leaves: 2, slide: true },
]
export const openingType = (id: string) => OPENING_TYPES.find((o) => o.id === id) ?? OPENING_TYPES[0]

/** Okno sięga podłogi albo prawie – parapetu nie ma. */
export const hasLedge = (o: Pick<Opening, 'type' | 'sill' | 'ledge'>) => openingType(o.type).kind === 'window' && (o.ledge ? o.ledge.on && o.sill > 0.05 : o.sill > 0.3)
/** Domyślne wartości odpowiadają parapetowi z wersji 1.0.0. */
export const ledgeOf = (o: Pick<Opening, 'color' | 'ledge' | 'sill'>): Ledge => o.ledge ?? { on: o.sill > 0.3, out: 0.05, side: 0.04, t: 0.025, color: o.color }
/** Górna powierzchnia parapetu względem dołu otworu. */
export const LEDGE_TOP = 0.013
