export interface Vec2 { x: number; z: number }

/** Wykończenie powierzchni: farba i/lub tekstura (płytki, cegła, tapeta). Wymiary w metrach. */
export interface Finish {
  color: string
  tex?: string
  /** do jakiej wysokości sięga tekstura; brak = cała ściana */
  texHeight?: number
  rot?: number
  scale?: number
}

export interface Wall {
  id: string
  thickness: number
  /** brak = wysokość pomieszczenia; niższa wartość daje ściankę niepełną */
  height?: number
  /** brak = wykończenie całego pomieszczenia */
  finish?: Finish
}

/** Narożnik trzyma ścianę biegnącą do następnego narożnika. Punkty leżą na WEWNĘTRZNYM licu ściany. */
export interface Corner { x: number; z: number; wall: Wall }

export type RoomType = 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'hall' | 'kids' | 'office' | 'other'

export interface Room {
  id: string
  name: string
  type: RoomType
  corners: Corner[]
  height: number
  wallFinish: Finish
  floor: { tex: string; rot: number; scale: number }
  skirting: boolean
}

export interface Opening {
  id: string
  wallId: string
  type: string
  /** odległość środka otworu od początku ściany */
  offset: number
  w: number
  h: number
  sill: number
  color: string
  hinge: 'l' | 'r'
  swing: 'in' | 'out'
  /** 0–1 */
  open: number
}

export interface Item {
  id: string
  ref: string
  x: number
  y: number
  z: number
  rot: number
  w: number
  d: number
  h: number
  colors?: Record<string, string>
  name?: string
  price?: number
  /** światło włączone */
  on?: boolean
}

export type P3 = [number, number, number]
export interface Measure { id: string; a: P3; b: P3 }

export interface Project {
  id: string
  name: string
  updatedAt: number
  exterior: string
  rooms: Room[]
  openings: Opening[]
  items: Item[]
  measures: Measure[]
}

/** Własny mebel: model GLB/OBJ/STL albo parametryczny na bazie wbudowanego generatora. */
export interface CustomItem {
  id: string
  name: string
  w: number
  d: number
  h: number
  model?: { format: 'glb' | 'obj' | 'stl'; data: string }
  base?: string
  colors?: Record<string, string>
  mount?: 'floor' | 'wall' | 'ceiling' | 'surface'
  url?: string
}

export interface CustomTexture { id: string; name: string; data: string; w: number; h: number }

export interface Library { items: CustomItem[]; textures: CustomTexture[] }

export const uid = () => Math.random().toString(36).slice(2, 10)

export const ROOM_TYPES: Record<RoomType, { label: string; w: number; d: number; floor: string; color: string; tiles?: string }> = {
  living: { label: 'Salon', w: 5, d: 4.2, floor: 'oak-natural', color: '#f1efea' },
  bedroom: { label: 'Sypialnia', w: 3.8, d: 3.4, floor: 'oak-natural', color: '#dfe5e2' },
  kitchen: { label: 'Kuchnia', w: 3.4, d: 2.8, floor: 'gres-grey', color: '#f4f4f1' },
  bathroom: { label: 'Łazienka', w: 2.4, d: 2.2, floor: 'gres-graphite', color: '#f2f4f4', tiles: 'metro-white' },
  hall: { label: 'Przedpokój', w: 3, d: 1.6, floor: 'gres-grey', color: '#eceae5' },
  kids: { label: 'Pokój dziecka', w: 3.4, d: 3, floor: 'ash-light', color: '#e4ebf1' },
  office: { label: 'Gabinet', w: 3, d: 2.8, floor: 'herring-oak', color: '#e6e8e4' },
  other: { label: 'Inne', w: 3, d: 3, floor: 'concrete', color: '#f0f0f0' },
}
