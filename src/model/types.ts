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
  /** listwa przy tej ścianie; brak = tak jak w całym pomieszczeniu */
  skirting?: boolean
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
  /** brak = biała listwa z wersji 1.0.0 */
  skirt?: Skirt
  /** pasek pod sufitem: wysokość w metrach i kolor; brak = ściana w jednym kolorze aż do sufitu */
  band?: { h: number; color: string }
}

/** Listwa przypodłogowa. Wymiary w metrach. */
export interface Skirt {
  /** kolor, `wood:#…` albo `tex:<id powierzchni>` */
  color: string
  h: number
  t: number
  profile: 'flat' | 'round' | 'bevel' | 'classic'
}

/** Parapet wewnętrzny. Brak pola w oknie = parapet domyślny (tak jak w wersji 1.0.0). */
export interface Ledge {
  on: boolean
  /** wysunięcie przed lico ściany */
  out: number
  /** wystawanie na boki poza otwór, z każdej strony */
  side: number
  t: number
  /** kolor, `wood:#…` albo `tex:<id powierzchni>` */
  color: string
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
  ledge?: Ledge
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
  /** parametry modelu nadpisujące katalogowe (elementy z kreatora kuchni) */
  p?: Record<string, any>
  /** elementy jednej zabudowy kuchennej */
  group?: string
}

export type P3 = [number, number, number]
export interface Measure { id: string; a: P3; b: P3 }

/** Obraz planu pod rzutem 2D. x, z – środek, w – szerokość w metrach. */
export interface Underlay { data: string; ratio: number; x: number; z: number; w: number; rot: number; opacity: number; visible: boolean; locked: boolean }

export type HallKind = 'ward' | 'slide' | 'shelf' | 'seat' | 'shoe' | 'chest' | 'filler' | 'gap'
export type HallOver = 'hooks' | 'mirror' | 'panel' | 'none'
export type HallTop = 'door' | 'lift' | 'open' | 'none'
/** Front jednego poziomu szafy; join – przedłużenie poziomu niżej. */
export type HallFront = 'door' | 'drawer' | 'mirror' | 'glass' | 'lift' | 'shelf' | 'rail' | 'join'
/** Moduł zabudowy przedpokoju. `lv` – fronty poziomów od dołu, `hi` – szafka na górnym poziomie nad panelem. Brak pola = wartość domyślna dla rodzaju albo całej zabudowy. */
export interface HallMod { t: HallKind; w: number; d?: number; look?: string; over?: HallOver; top?: HallTop; hinge?: 'l' | 'r'; lv?: (HallFront | undefined)[]; hi?: HallTop }
/** Zabudowa przedpokoju: `h` – wysokość szaf, `top` – nadstawki nad nimi. Wymiary w metrach. */
export interface Hall {
  wallId: string
  from: number
  mods: HallMod[]
  h: number
  d: number
  top: HallTop
  topH?: number
  /** wysokości dolnych poziomów szafy (bez najwyższego); brak = szafa na całą wysokość */
  levels?: number[]
  front: string
  body: string
  frontTop?: string
  panel: string
  panelStyle: 'slats' | 'flat' | 'soft'
  fabric: string
  metal: string
  handle: 'bar' | 'knob' | 'groove' | 'none'
  style?: 'flat' | 'shaker'
  led?: boolean
}

/** Widok za oknem. `image` – zdjęcie użytkownika osadzone w projekcie, `level` – piętro, `rot` – obrót tła w stopniach. */
export interface Outside { bg: 'none' | 'city' | 'estate' | 'forest' | 'mountains' | 'sea' | 'photo'; image?: string; full?: boolean; rot: number; level: number }

/** Moduł ciągu kuchennego; szerokość w metrach. */
export type KitchenKind = 'draw' | 'door' | 'open' | 'cargo' | 'sink' | 'dish' | 'hob' | 'washer' | 'fridge' | 'freefridge' | 'oven' | 'pantry' | 'filler' | 'gap'
/** `hinge` – po której stronie są zawiasy; brak = z lewej */
export interface KitchenMod { t: KitchenKind; w: number; hinge?: 'l' | 'r' }
export type UpperKind = 'door' | 'glass' | 'lift' | 'open' | 'micro' | 'hood' | 'hoodflat' | 'gap'
export interface KitchenUpper { t: UpperKind; w: number; hinge?: 'l' | 'r' }
export type KitchenArm = 'main' | 'left' | 'right'
export type KitchenRow = Partial<Record<KitchenArm, KitchenUpper[]>>
export interface Kitchen {
  wallId: string
  /** odsunięcie początku ciągu od lewego narożnika ściany */
  from: number
  main: KitchenMod[]
  /** ramiona zabudowy na sąsiednich ścianach (kształt L lub U) */
  left?: KitchenMod[]
  right?: KitchenMod[]
  upper: boolean
  upperH: number
  hood: boolean
  front: string
  body: string
  top: string
  metal: string
  handle: 'bar' | 'knob' | 'groove' | 'none'
  /* Pola dodane po 1.0.1. */
  /** wysokość spodu szafek wiszących */
  upperY?: number
  /** drugi rząd szafek wiszących, nad pierwszym i nad słupkami */
  second?: boolean
  secondH?: number
  /** rzędy ułożone ręcznie; brak = układ wynika z szafek dolnych */
  up?: KitchenRow
  up2?: KitchenRow
  /** osobny kolor frontów wiszących */
  frontUp?: string
  style?: 'flat' | 'shaker'
  /** panel ścienny między blatem a szafkami */
  splash?: string
}

export interface CostSettings { prices: Record<string, number>; waste: number; coats: number; cover: number }

/** Część projektu, która różni się między wariantami. */
export type VariantData = Pick<Project, 'rooms' | 'openings' | 'items' | 'measures' | 'exterior' | 'kitchens' | 'halls'>
/** Aktywny wariant nie ma `data` – jego zawartość leży bezpośrednio w projekcie. */
export interface Variant { id: string; name: string; data?: VariantData }

export interface Project {
  id: string
  name: string
  updatedAt: number
  exterior: string
  rooms: Room[]
  openings: Opening[]
  items: Item[]
  measures: Measure[]
  /* Pola dodane po 1.0.0 są opcjonalne, żeby starsze projekty wczytywały się bez zmian. */
  underlay?: Underlay
  outside?: Outside
  /** północ w stopniach od góry rzutu, zgodnie z ruchem wskazówek zegara */
  north?: number
  kitchens?: Record<string, Kitchen>
  /** zabudowy przedpokoju, klucz jak wyżej */
  halls?: Record<string, Hall>
  cost?: CostSettings
  variants?: Variant[]
  variant?: string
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
