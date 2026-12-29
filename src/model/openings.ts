export interface OpeningType { id: string; kind: 'door' | 'window' | 'pass'; name: string; w: number; h: number; sill: number; color: string; open: number; leaves: number; glazed?: boolean; slide?: boolean; solid?: boolean }

export const OPENING_TYPES: OpeningType[] = [
  { id: 'door', kind: 'door', name: 'Drzwi wewnętrzne', w: 0.9, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1 },
  { id: 'door-glass', kind: 'door', name: 'Drzwi przeszklone', w: 0.9, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 1, glazed: true },
  { id: 'door-double', kind: 'door', name: 'Drzwi dwuskrzydłowe', w: 1.5, h: 2.05, sill: 0, color: '#f4f4f1', open: 0.6, leaves: 2, glazed: true },
  { id: 'door-slide', kind: 'door', name: 'Drzwi przesuwne', w: 0.9, h: 2.05, sill: 0, color: 'wood:#c9a477', open: 0.7, leaves: 1, slide: true },
  { id: 'door-entry', kind: 'door', name: 'Drzwi wejściowe', w: 1, h: 2.1, sill: 0, color: '#3a3f42', open: 0, leaves: 1, solid: true },
  { id: 'pass', kind: 'pass', name: 'Przejście', w: 1.2, h: 2.2, sill: 0, color: '#f4f4f1', open: 0, leaves: 0 },
  { id: 'win-1', kind: 'window', name: 'Okno jednoskrzydłowe', w: 0.9, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 1 },
  { id: 'win-2', kind: 'window', name: 'Okno dwuskrzydłowe', w: 1.5, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 2 },
  { id: 'win-3', kind: 'window', name: 'Okno trzyskrzydłowe', w: 2.1, h: 1.4, sill: 0.85, color: '#f7f7f5', open: 0, leaves: 3 },
  { id: 'win-small', kind: 'window', name: 'Okno łazienkowe', w: 0.6, h: 0.6, sill: 1.5, color: '#f7f7f5', open: 0, leaves: 1 },
  { id: 'win-balcony', kind: 'window', name: 'Drzwi balkonowe', w: 0.9, h: 2.2, sill: 0, color: '#f7f7f5', open: 0, leaves: 1 },
  { id: 'win-terrace', kind: 'window', name: 'Okno tarasowe', w: 2.4, h: 2.25, sill: 0, color: '#3a3f42', open: 0, leaves: 2 },
]
export const openingType = (id: string) => OPENING_TYPES.find((o) => o.id === id) ?? OPENING_TYPES[0]
