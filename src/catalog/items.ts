import type { CustomItem, Item } from '../model/types'
import { GENS, slotsOf, type Params, type Slots } from './build'

export type Mount = 'floor' | 'wall' | 'ceiling' | 'surface'
export type Category = 'living' | 'bedroom' | 'storage' | 'dining' | 'kitchen' | 'bath' | 'light' | 'deco' | 'tech' | 'inst'

export const CATEGORIES: Record<Category, string> = {
  living: 'Salon', bedroom: 'Sypialnia i dzieci', storage: 'Przechowywanie', dining: 'Stoły, krzesła, biuro', kitchen: 'Kuchnia',
  bath: 'Łazienka', light: 'Oświetlenie', deco: 'Dodatki', tech: 'Sprzęt i zabudowa', inst: 'Instalacje',
}

export interface CatalogItem {
  id: string
  ikea?: boolean
  name: string
  desc: string
  cat: Category
  gen: string
  p: Params
  /** cm: szerokość × głębokość × wysokość */
  sizes: [number, number, number][]
  colors?: Record<string, string>
  mount: Mount
  /** cm nad podłogą */
  elev: number
}

type Extra = { c?: Record<string, string>; mount?: Mount; elev?: number }
const OAK = 'wood:#c9a477', WHITE = '#f4f4f1', BLACK = '#2a2826', BLKBRN = 'wood:#3b2d26', PINE = 'wood:#d8b27c', BIRCH = 'wood:#dcc097', WALNUT = 'wood:#7a5338', CHROME = '#d9dcde'

let list: CatalogItem[] = []
const mk = (ikea: boolean) => (id: string, name: string, desc: string, cat: Category, gen: string, sizes: [number, number, number][], p: Params = {}, x: Extra = {}) => {
  list.push({ id: (ikea ? 'ikea-' : 'std-') + id, ikea, name, desc, cat, gen, p, sizes, colors: x.c, mount: x.mount ?? 'floor', elev: x.elev ?? 0 })
}
const I = mk(true), S = mk(false)

/* ================= IKEA ================= */
I('billy', 'BILLY', 'regał', 'storage', 'shelf', [[80, 28, 202], [40, 28, 202], [80, 28, 106], [160, 28, 202]], { plinth: 0.06 })
I('billy-oxberg', 'BILLY / OXBERG', 'regał z drzwiami szklanymi', 'storage', 'cabinet', [[80, 30, 202], [40, 30, 202]], { layout: 'G', handle: 'knob' })
I('kallax-2x4', 'KALLAX', 'regał 2×4', 'storage', 'shelf', [[77, 39, 147]], { cols: 2, rows: 4, t: 0.038, it: 0.016, back: false })
I('kallax-4x2', 'KALLAX', 'regał poziomy 4×2', 'storage', 'shelf', [[147, 39, 77]], { cols: 4, rows: 2, t: 0.038, it: 0.016, back: false })
I('kallax-2x2', 'KALLAX', 'regał 2×2', 'storage', 'shelf', [[77, 39, 77]], { cols: 2, rows: 2, t: 0.038, it: 0.016, back: false })
I('kallax-4x4', 'KALLAX', 'regał 4×4', 'storage', 'shelf', [[147, 39, 147]], { cols: 4, rows: 4, t: 0.038, it: 0.016, back: false })
I('pax', 'PAX', 'szafa z drzwiami', 'storage', 'cabinet', [[100, 60, 201], [100, 60, 236], [150, 60, 201], [150, 60, 236], [200, 60, 201], [200, 60, 236], [50, 60, 236]], { handle: 'bar' })
I('pax-slide', 'PAX', 'szafa z drzwiami przesuwnymi z lustrem', 'storage', 'cabinet', [[200, 66, 201], [200, 66, 236], [150, 66, 236]], { layout: 'l|z', handle: 'none' })
I('malm-6', 'MALM', 'komoda, 6 szuflad', 'storage', 'cabinet', [[160, 48, 78]], { layout: 'd,d,d|d,d,d', handle: 'groove', top: 0.03 })
I('malm-4', 'MALM', 'komoda, 4 szuflady', 'storage', 'cabinet', [[80, 48, 100]], { layout: 'd,d,d,d', handle: 'groove', top: 0.03 })
I('malm-2', 'MALM', 'komoda / stolik nocny, 2 szuflady', 'bedroom', 'cabinet', [[40, 48, 55]], { layout: 'd,d', handle: 'groove', top: 0.03 })
I('hemnes-8', 'HEMNES', 'komoda, 8 szuflad', 'storage', 'cabinet', [[160, 50, 96]], { layout: 'd*.7,d,d|d*.7,d,d', handle: 'knob', legs: 0.12, top: 0.025, squareLegs: true })
I('hemnes-shoe', 'HEMNES', 'szafka na buty', 'storage', 'cabinet', [[89, 30, 127]], { layout: 'l*.35,d,d|r*.35,d,d', style: 'shaker', handle: 'knob', legs: 0.08, top: 0.02 })
I('besta-tv', 'BESTÅ', 'szafka pod TV', 'living', 'cabinet', [[180, 42, 38], [120, 42, 38], [180, 42, 48]], { layout: 'l|l|r', handle: 'none' })
I('besta-side', 'BESTÅ', 'kombinacja z drzwiami', 'living', 'cabinet', [[120, 42, 74], [180, 42, 74]], { layout: 'l|r|r', handle: 'none', legs: 0.1 })
I('ivar', 'IVAR', 'szafka sosnowa', 'storage', 'cabinet', [[80, 30, 83]], { layout: 'D', handle: 'knob' }, { c: { body: PINE, front: PINE } })
I('trofast', 'TROFAST', 'regał z pojemnikami', 'bedroom', 'cabinet', [[99, 44, 56], [46, 30, 94]], { layout: 'd,d*1.6|d,d*1.6|d,d*1.6', handle: 'groove' }, { c: { front: '#e8efe9' } })
I('lack-shelf', 'LACK', 'półka ścienna', 'storage', 'wallshelf', [[110, 26, 5], [190, 26, 5], [30, 26, 5]], {}, { mount: 'wall', elev: 150 })
I('klippan', 'KLIPPAN', 'sofa 2-osobowa', 'living', 'sofa', [[180, 88, 66]], { seats: 2, armH: 0.6, back: 0.24, arm: 0.2 })
I('glostad', 'GLOSTAD', 'sofa 3-osobowa', 'living', 'sofa', [[171, 78, 68]], { seats: 3, arm: 0.04, armH: 0.5, back: 0.18, seat: 0.41 }, { c: { fabric: '#5f6468' } })
I('kivik', 'KIVIK', 'sofa 3-osobowa', 'living', 'sofa', [[228, 95, 83]], { seats: 2, arm: 0.26, armH: 0.55, legs: 0.05, back: 0.26 }, { c: { fabric: '#cbbfa9' } })
I('kivik-ch', 'KIVIK', 'sofa z szezlongiem', 'living', 'sofa', [[318, 163, 83]], { seats: 3, arm: 0.26, armH: 0.55, legs: 0.05, chaise: 1, main: 0.95 }, { c: { fabric: '#8f9ba0' } })
I('ektorp', 'EKTORP', 'sofa 3-osobowa', 'living', 'sofa', [[218, 88, 88]], { seats: 3, arm: 0.2, armH: 0.62, r: 0.09, legs: 0.04 }, { c: { fabric: '#d9d6cc' } })
I('friheten', 'FRIHETEN', 'narożnik rozkładany', 'living', 'sofa', [[230, 151, 66]], { seats: 3, arm: 0.12, armH: 0.6, legs: 0.05, chaise: 1, main: 0.88 }, { c: { fabric: '#4c5155' } })
I('strandmon', 'STRANDMON', 'fotel uszak', 'living', 'wingchair', [[82, 96, 101]], {})
I('poang', 'POÄNG', 'fotel', 'living', 'cantilever', [[68, 82, 100]], {})
I('lack-table', 'LACK', 'stolik kawowy', 'living', 'table', [[90, 55, 45], [118, 78, 45], [55, 55, 45]], { t: 0.05, legStyle: 'square', shelf: true }, { c: { top: WHITE, legs: WHITE } })
I('gladom', 'GLADOM', 'stolik z tacą', 'living', 'table', [[45, 45, 53]], { round: true, t: 0.02, legStyle: 'cross' }, { c: { top: '#30363a', legs: '#30363a' } })
I('malm-bed', 'MALM', 'rama łóżka, wysoka', 'bedroom', 'bed', [[176, 209, 100], [156, 209, 100], [196, 209, 100], [105, 209, 100]], {})
I('malm-bed-dr', 'MALM', 'rama łóżka z pojemnikami', 'bedroom', 'bed', [[176, 209, 100], [156, 209, 100]], { drawers: true, legs: 0.03 }, { c: { body: BLKBRN } })
I('slattum', 'SLATTUM', 'łóżko tapicerowane', 'bedroom', 'bed', [[164, 206, 85], [144, 206, 85]], { soft: true, hb: 0.08 }, { c: { body: '#9a9da0' } })
I('hemnes-day', 'HEMNES', 'leżanka z szufladami', 'bedroom', 'bed', [[88, 209, 83]], { drawers: true, legs: 0.03 })
I('sniglar', 'SNIGLAR', 'łóżeczko dziecięce', 'bedroom', 'crib', [[124, 66, 82]], {}, { c: { body: 'wood:#dcc097' } })
I('mydal', 'MYDAL', 'łóżko piętrowe', 'bedroom', 'bunk', [[97, 206, 157]], {})
I('lisabo', 'LISABO', 'stół', 'dining', 'table', [[140, 78, 74], [88, 78, 74]], {}, { c: { top: 'wood:#d8bd96', legs: 'wood:#d8bd96' } })
I('ekedalen', 'EKEDALEN', 'stół rozkładany (złożony / rozłożony)', 'dining', 'table', [[120, 80, 75], [180, 80, 75]], { legStyle: 'square', lr: 0.035, apron: true }, { c: { top: WHITE, legs: WHITE } })
I('lerhamn', 'LERHAMN', 'stół', 'dining', 'table', [[118, 74, 75], [74, 74, 75]], { legStyle: 'square', apron: true }, { c: { top: PINE, legs: PINE } })
I('melltorp', 'MELLTORP', 'stół', 'dining', 'table', [[125, 75, 74], [75, 75, 74]], { legStyle: 'square', lr: 0.018 }, { c: { top: WHITE, legs: '#eeeeec' } })
I('docksta', 'DOCKSTA', 'stół okrągły', 'dining', 'table', [[103, 103, 75]], { round: true, legStyle: 'pedestal' }, { c: { top: WHITE, legs: WHITE } })
I('stefan', 'STEFAN', 'krzesło', 'dining', 'chair', [[42, 49, 90]], { slatted: true }, { c: { seat: BLKBRN, legs: BLKBRN } })
I('odger', 'ODGER', 'krzesło', 'dining', 'shell', [[45, 51, 81]], {}, { c: { seat: '#e8e6df', legs: '#e8e6df' } })
I('micke', 'MICKE', 'biurko', 'dining', 'desk', [[105, 50, 75], [142, 50, 75], [73, 50, 75]], { cab: true, handle: 'none', panel: true })
I('lagkapten', 'LAGKAPTEN / ADILS', 'biurko', 'dining', 'desk', [[140, 60, 73], [120, 60, 73], [200, 60, 73]], {})
I('lagkapten-alex', 'LAGKAPTEN / ALEX', 'biurko z szufladami', 'dining', 'desk', [[140, 60, 73]], { cab: true, handle: 'none' })
I('markus', 'MARKUS', 'krzesło biurowe', 'dining', 'officechair', [[62, 60, 129]])
// kuchnia METOD: wysokość z nogami 8 cm i blatem 3,8 cm
const K = (id: string, desc: string, sizes: [number, number, number][], p: Params, x: Extra = {}) => I('metod-' + id, 'METOD', desc, 'kitchen', 'kitchen', sizes, p, { ...x })
K('door', 'szafka stojąca z drzwiami', [[60, 63, 92], [40, 63, 92], [30, 63, 92], [20, 63, 92]], { layout: 'l' })
K('2door', 'szafka stojąca, 2 drzwi', [[80, 63, 92], [60, 63, 92]], { layout: 'D' })
K('draw', 'szafka stojąca z szufladami MAXIMERA', [[60, 63, 92], [40, 63, 92], [80, 63, 92]], { layout: 'd,d*2,d*2' })
K('sink', 'szafka zlewowa ze zlewem', [[60, 63, 92], [80, 63, 92]], { layout: 'D', sink: 1 })
K('sink2', 'szafka zlewowa, zlew 2-komorowy', [[80, 63, 92]], { layout: 'D', sink: 2 })
K('hob', 'szafka na płytę i piekarnik', [[60, 63, 92]], { layout: 'v*3,d', hob: 'ind' })
K('hobd', 'szafka na płytę z szufladami', [[60, 63, 92], [80, 63, 92]], { layout: 'd*2,d*2', hob: 'ind' })
K('dish', 'zmywarka do zabudowy z frontem', [[60, 63, 92], [45, 63, 92]], { dish: true })
K('corner', 'szafka stojąca narożna', [[128, 128, 92]], { corner: 0.62 })
I('metod-wall', 'METOD', 'szafka ścienna, 2 drzwi', 'kitchen', 'cabinet', [[60, 39, 80], [80, 39, 80], [60, 39, 60], [80, 39, 60], [60, 39, 100]], { layout: 'D', handleLow: true }, { mount: 'wall', elev: 145 })
I('metod-wall1', 'METOD', 'szafka ścienna, 1 drzwi', 'kitchen', 'cabinet', [[40, 39, 80], [30, 39, 80], [60, 39, 80], [40, 39, 100]], { layout: 'l', handleLow: true }, { mount: 'wall', elev: 145 })
I('metod-wallg', 'METOD', 'szafka ścienna, drzwi szklane', 'kitchen', 'cabinet', [[60, 39, 80], [40, 39, 80]], { layout: 'g', gl: true, handleLow: true }, { mount: 'wall', elev: 145 })
I('metod-tall', 'METOD', 'szafka wysoka', 'kitchen', 'kitchen', [[60, 62, 208], [40, 62, 208], [60, 62, 228]], { noTop: true, layout: 'l*3,l*2', handleMid: true })
I('metod-tallo', 'METOD', 'słupek na piekarnik i mikrofalę', 'kitchen', 'kitchen', [[60, 62, 208], [60, 62, 228]], { noTop: true, layout: 'l*2,m*1.1,v*1.7,d*1.8', handleMid: true })
I('metod-tallf', 'METOD', 'lodówka w zabudowie', 'kitchen', 'kitchen', [[60, 62, 208], [60, 62, 228]], { noTop: true, layout: 'l*1.8,l', handleMid: true })
I('raskog', 'RÅSKOG', 'wózek', 'kitchen', 'shelf', [[35, 45, 78]], { rows: 3, cols: 1, back: false, t: 0.015 }, { c: { body: '#3d5a5e' } })
I('vadholma', 'VADHOLMA', 'wyspa kuchenna', 'kitchen', 'island', [[126, 79, 90]], { overhang: 0.2 }, { c: { front: BLACK, body: BLACK, top: OAK } })
I('almaren', 'ÄLMAREN', 'bateria kuchenna', 'kitchen', 'faucet', [[6, 24, 45]], { kind: 'arc' }, { mount: 'surface', elev: 92, c: { metal: '#c6c8c9' } })
I('tannforsen', 'TÄNNFORSEN', 'szafka z umywalką, szuflady', 'bath', 'vanity', [[82, 49, 69], [62, 49, 69], [102, 49, 69], [122, 49, 69]], { style: 'shaker', handle: 'knob' }, { mount: 'wall', elev: 18 })
I('havback', 'HAVBÄCK', 'szafka z umywalką, szuflady', 'bath', 'vanity', [[82, 49, 69], [62, 49, 69], [102, 49, 69], [122, 49, 69]], { handle: 'groove' }, { mount: 'wall', elev: 18, c: { front: '#c9c4b8', body: '#c9c4b8' } })
I('angsjon', 'ÄNGSJÖN / BACKSJÖN', 'szafka z umywalką', 'bath', 'vanity', [[102, 49, 71], [82, 49, 71], [62, 49, 71]], { handle: 'none' }, { mount: 'wall', elev: 16, c: { front: WALNUT, body: WALNUT } })
I('enhet-v', 'ENHET', 'szafka z umywalką', 'bath', 'vanity', [[64, 43, 65], [44, 43, 65]], { layout: 'D' }, { mount: 'wall', elev: 20 })
I('enhet-hi', 'ENHET', 'szafka wysoka', 'bath', 'cabinet', [[30, 32, 180], [40, 17, 150]], { layout: 'l*2,o,l*2', handleMid: true }, { mount: 'wall', elev: 20 })
I('godmorgon-m', 'GODMORGON', 'szafka z lustrem', 'bath', 'cabinet', [[80, 14, 96], [60, 14, 96], [100, 14, 96]], { layout: 'z|z', handle: 'none' }, { mount: 'wall', elev: 105 })
I('lindbyn', 'LINDBYN', 'lustro okrągłe', 'bath', 'mirror', [[80, 4, 80], [110, 4, 110], [60, 4, 60]], { round: true }, { mount: 'wall', elev: 115 })
I('nissedal', 'NISSEDAL', 'lustro', 'deco', 'mirror', [[65, 3, 150], [65, 3, 65], [40, 3, 150]], {}, { mount: 'wall', elev: 25, c: { handle: BLACK } })
I('brogrund', 'BROGRUND', 'bateria umywalkowa', 'bath', 'faucet', [[6, 16, 17]], { kind: 'low' }, { mount: 'surface', elev: 87 })
I('brogrund-sh', 'BROGRUND', 'zestaw prysznicowy z baterią', 'bath', 'showerset', [[24, 45, 125]], {}, { mount: 'wall', elev: 95 })
I('regolit', 'REGOLIT', 'klosz okrągły', 'light', 'lamp', [[45, 45, 80]], { globe: true, sh: 0.45 }, { mount: 'ceiling' })
I('hektar', 'HEKTAR', 'lampa wisząca', 'light', 'lamp', [[47, 47, 90], [22, 22, 70]], { dome: true, sh: 0.3 }, { mount: 'ceiling', c: { shade: '#46494b' } })
I('hektar-f', 'HEKTAR', 'lampa podłogowa', 'light', 'lamp', [[45, 45, 181]], { kind: 'stand' }, { c: { shade: '#46494b' } })
I('stoense', 'STOENSE', 'dywan z krótkim włosiem', 'deco', 'rug', [[200, 300, 2], [170, 240, 2], [133, 195, 2]], {}, { c: { fabric: '#7d8184', front: '#7d8184' } })
I('fejka', 'FEJKA', 'sztuczna roślina', 'deco', 'plant', [[60, 60, 140], [40, 40, 90]])

/* ================= uniwersalne – pełna zmiana wymiarów ================= */
S('sofa2', 'Sofa', '2-osobowa', 'living', 'sofa', [[165, 90, 82]], {}, { c: { fabric: '#6f8583' } })
S('sofa3', 'Sofa', '3-osobowa', 'living', 'sofa', [[220, 95, 84]], {}, { c: { fabric: '#9a8f80' } })
S('corner-r', 'Narożnik', 'prawy', 'living', 'sofa', [[270, 170, 82]], { chaise: 1, main: 0.95 }, { c: { fabric: '#7b858c' } })
S('corner-l', 'Narożnik', 'lewy', 'living', 'sofa', [[270, 170, 82]], { chaise: 1, main: 0.95, side: -1 }, { c: { fabric: '#7b858c' } })
S('armchair', 'Fotel', 'tapicerowany', 'living', 'sofa', [[85, 85, 80]], { seats: 1 }, { c: { fabric: '#b0644a' } })
S('pouf', 'Puf', 'okrągły', 'living', 'pouf', [[45, 45, 42]], { round: true }, { c: { fabric: '#b8953c' } })
S('coffee-round', 'Stolik kawowy', 'okrągły', 'living', 'table', [[80, 80, 40]], { round: true })
S('side', 'Stolik pomocniczy', 'na jednej nodze', 'living', 'table', [[40, 40, 50]], { round: true, legStyle: 'pedestal', t: 0.018 }, { c: { top: '#2f4d44', legs: '#2f4d44' } })
S('tvbench', 'Szafka RTV', 'wisząca', 'living', 'cabinet', [[200, 40, 35]], { layout: 'l|o|r', handle: 'none' }, { mount: 'wall', elev: 25, c: { body: OAK, front: WHITE } })
S('sideboard', 'Komoda', 'niska z drzwiami', 'living', 'cabinet', [[160, 42, 78]], { layout: 'D=2|d,d,d', legs: 0.15, handle: 'groove', top: 0.02 }, { c: { body: OAK, front: OAK } })
S('fireplace', 'Kominek', 'z obudową', 'living', 'fireplace', [[140, 45, 110]])
S('bed-soft', 'Łóżko', 'tapicerowane', 'bedroom', 'bed', [[180, 215, 110]], { soft: true, hb: 0.1 }, { c: { body: '#7f8a86', front: '#e3ddd0' } })
S('bed-single', 'Łóżko', 'pojedyncze', 'bedroom', 'bed', [[96, 208, 85]], {}, { c: { body: OAK, front: '#8aa3b5' } })
S('night', 'Szafka nocna', 'z szufladą', 'bedroom', 'cabinet', [[45, 40, 50]], { layout: 'd,o', legs: 0.14, handle: 'knob' }, { c: { body: OAK, front: OAK } })
S('vanity-t', 'Toaletka', 'z szufladami', 'bedroom', 'desk', [[110, 45, 76]], { cab: true, handle: 'knob' })
S('wardrobe', 'Szafa', 'na wymiar', 'storage', 'cabinet', [[180, 60, 240]], { handle: 'bar' })
S('wardrobe-o', 'Garderoba', 'otwarta', 'storage', 'cabinet', [[200, 55, 230]], { layout: 'o,o*3|o,o,o,o,d,d|o,o*3' }, { c: { body: OAK, front: OAK } })
S('shelf', 'Regał', 'otwarty', 'storage', 'shelf', [[100, 32, 190]], { back: false }, { c: { body: OAK } })
S('wallshelf', 'Półka', 'na wspornikach', 'storage', 'wallshelf', [[90, 22, 18]], { brackets: true }, { mount: 'wall', elev: 140, c: { body: OAK } })
S('hooks', 'Wieszak', 'ścienny', 'storage', 'hooks', [[80, 10, 14]], {}, { mount: 'wall', elev: 165 })
S('coatrack', 'Wieszak', 'stojący', 'storage', 'coatrack', [[45, 45, 180]])
S('rail', 'Stojak na ubrania', 'z półką', 'storage', 'clothesrail', [[110, 45, 160]])
S('shoebench', 'Ławka', 'z miejscem na buty', 'storage', 'cabinet', [[90, 36, 46]], { layout: 'o,o', top: 0.04 }, { c: { body: OAK, front: OAK } })
S('dining', 'Stół', 'jadalniany', 'dining', 'table', [[180, 90, 75]], { legStyle: 'frame', t: 0.035 }, { c: { legs: '#2b2d2f' } })
S('dining-r', 'Stół', 'okrągły', 'dining', 'table', [[110, 110, 75]], { round: true })
S('chair', 'Krzesło', 'drewniane', 'dining', 'chair', [[45, 50, 82]])
S('chair-s', 'Krzesło', 'tapicerowane', 'dining', 'chair', [[48, 56, 84]], { soft: true }, { c: { seat: '#5e7b77', legs: '#2b2d2f' } })
S('shell', 'Krzesło', 'kubełkowe', 'dining', 'shell', [[48, 52, 82]])
S('hoker', 'Hoker', 'z oparciem', 'dining', 'chair', [[42, 45, 90]], { sh: 0.65, soft: true }, { c: { seat: '#3d4246', legs: '#2b2d2f' } })
S('stool', 'Taboret', 'drewniany', 'dining', 'chair', [[36, 36, 45]], {})
S('desk', 'Biurko', 'na wymiar', 'dining', 'desk', [[160, 70, 74]], {}, { c: { top: OAK, legs: '#2b2d2f' } })
S('office', 'Fotel biurowy', 'z podłokietnikami', 'dining', 'officechair', [[65, 65, 105]])
// kuchnia
S('k-base', 'Szafka dolna', 'na wymiar', 'kitchen', 'kitchen', [[60, 60, 90]], { layout: 'l' })
S('k-draw', 'Szafka dolna', 'z szufladami', 'kitchen', 'kitchen', [[60, 60, 90]], { layout: 'd,d*2,d*2' })
S('k-sink', 'Zlewozmywak', 'biały w szafce', 'kitchen', 'kitchen', [[60, 60, 90]], { layout: 'D', sink: 1, white: true })
S('k-gas', 'Płyta gazowa', 'w szafce z piekarnikiem', 'kitchen', 'kitchen', [[60, 60, 90]], { layout: 'v*3,d', hob: 'gas' })
S('k-corner', 'Szafka dolna', 'narożna', 'kitchen', 'kitchen', [[95, 95, 90]], { corner: 0.6 })
S('k-wall', 'Szafka górna', 'na wymiar', 'kitchen', 'cabinet', [[60, 35, 72]], { layout: 'D', handleLow: true }, { mount: 'wall', elev: 145 })
S('k-top', 'Blat', 'kuchenny', 'kitchen', 'worktop', [[180, 62, 3.8]], {}, { elev: 88 })
S('island', 'Wyspa', 'z miejscem do siedzenia', 'kitchen', 'island', [[180, 95, 92]])
S('fridge', 'Lodówka', 'wolnostojąca', 'kitchen', 'fridge', [[60, 66, 186]])
S('fridge2', 'Lodówka', 'side by side', 'kitchen', 'fridge', [[91, 74, 178]], { double: true })
S('cooker', 'Kuchenka', 'wolnostojąca', 'kitchen', 'cooker', [[60, 60, 85]])
S('hood', 'Okap', 'kominowy', 'kitchen', 'hood', [[60, 48, 90]], {}, { mount: 'wall', elev: 160 })
S('hood-f', 'Okap', 'podszafkowy', 'kitchen', 'hood', [[60, 30, 12]], { flat: true }, { mount: 'wall', elev: 160 })
S('k-tap', 'Bateria', 'kuchenna, wysoka', 'kitchen', 'faucet', [[6, 24, 36]], { kind: 'arc' }, { mount: 'surface', elev: 90 })
S('k-tapb', 'Bateria', 'kuchenna, czarna', 'kitchen', 'faucet', [[6, 23, 32]], { kind: 'arc' }, { mount: 'surface', elev: 90, c: { metal: '#26282a' } })
S('microwave', 'Mikrofalówka', 'wolnostojąca', 'kitchen', 'microwave', [[48, 36, 28]], {}, { mount: 'surface', elev: 90 })
S('kettle', 'Czajnik', 'elektryczny', 'kitchen', 'kettle', [[22, 16, 24]], {}, { mount: 'surface', elev: 90 })
S('coffee', 'Ekspres', 'do kawy', 'kitchen', 'coffee', [[24, 42, 36]], {}, { mount: 'surface', elev: 90 })
// łazienka
S('wc', 'Toaleta', 'kompakt', 'bath', 'wc', [[37, 65, 80]])
S('wc-h', 'Toaleta', 'podwieszana', 'bath', 'wc', [[36, 54, 42]], { hung: true }, { mount: 'wall', elev: 0 })
S('flush', 'Zabudowa stelaża', 'z przyciskiem', 'bath', 'flush', [[60, 18, 115]])
S('bidet', 'Bidet', 'podwieszany', 'bath', 'bidet', [[36, 54, 42]], {}, { mount: 'wall', elev: 0 })
S('tub', 'Wanna', 'z obudową', 'bath', 'bathtub', [[170, 75, 56], [160, 70, 56], [150, 70, 56], [140, 70, 56]])
S('tub-f', 'Wanna', 'wolnostojąca', 'bath', 'bathtub', [[170, 80, 58]], { free: true })
S('shower', 'Kabina', 'prysznicowa z brodzikiem', 'bath', 'shower', [[90, 90, 200], [80, 80, 200], [100, 80, 200]])
S('walkin', 'Prysznic', 'walk-in', 'bath', 'shower', [[120, 90, 200]], { walkin: true, tray: 0.02 })
S('screen', 'Parawan', 'nawannowy', 'bath', 'screen', [[80, 3, 140]], {}, { mount: 'surface', elev: 56 })
S('basin-c', 'Umywalka', 'nablatowa', 'bath', 'washbasin', [[45, 36, 14]], { bowl: true }, { mount: 'surface', elev: 85 })
S('basin-w', 'Umywalka', 'wisząca', 'bath', 'washbasin', [[55, 45, 15]], {}, { mount: 'wall', elev: 70 })
S('basin-p', 'Umywalka', 'z postumentem', 'bath', 'washbasin', [[55, 45, 85]], { pedestal: true })
S('vanity', 'Szafka z umywalką', 'na wymiar', 'bath', 'vanity', [[80, 46, 55]], { handle: 'groove', layout: 'd' }, { mount: 'wall', elev: 30, c: { front: OAK, body: OAK } })
S('b-tap', 'Bateria', 'umywalkowa', 'bath', 'faucet', [[5, 15, 16]], { kind: 'low' }, { mount: 'surface', elev: 85 })
S('b-tapb', 'Bateria', 'umywalkowa wysoka, czarna', 'bath', 'faucet', [[5, 18, 30]], { kind: 'arc' }, { mount: 'surface', elev: 85, c: { metal: '#26282a' } })
S('b-tapw', 'Bateria', 'wannowa ścienna', 'bath', 'faucet', [[26, 20, 14]], { kind: 'wall', spout: true }, { mount: 'wall', elev: 68 })
S('b-tapf', 'Bateria', 'wannowa wolnostojąca', 'bath', 'faucet', [[12, 30, 105]], { kind: 'floor' }, { c: { metal: '#b99a63' } })
S('b-taps', 'Bateria', 'prysznicowa ścienna', 'bath', 'faucet', [[26, 12, 14]], { kind: 'wall' }, { mount: 'wall', elev: 105 })
S('showerset', 'Deszczownica', 'z baterią', 'bath', 'showerset', [[25, 45, 115]], {}, { mount: 'wall', elev: 100 })
S('showersetb', 'Deszczownica', 'czarna', 'bath', 'showerset', [[25, 45, 115]], {}, { mount: 'wall', elev: 100, c: { metal: '#26282a' } })
S('towel', 'Grzejnik', 'drabinkowy', 'bath', 'towelrad', [[50, 8, 120]], {}, { mount: 'wall', elev: 60 })
S('mirror-r', 'Lustro', 'okrągłe', 'bath', 'mirror', [[70, 3, 70]], { round: true }, { mount: 'wall', elev: 115 })
S('mirror-l', 'Lustro', 'z oświetleniem', 'bath', 'mirror', [[80, 4, 70]], { lit: true }, { mount: 'wall', elev: 115, c: { handle: CHROME } })
S('b-tall', 'Słupek', 'łazienkowy', 'bath', 'cabinet', [[35, 32, 160]], { layout: 'l,o*.5,l', handle: 'groove' }, { mount: 'wall', elev: 30 })
S('washer', 'Pralka', 'ładowana od przodu', 'bath', 'washer', [[60, 60, 85], [60, 45, 85]])
S('dryer', 'Suszarka', 'bębnowa', 'bath', 'washer', [[60, 62, 85]])
// baterie – ciąg dalszy
S('b-tap-sq', 'Bateria', 'umywalkowa kanciasta', 'bath', 'faucet', [[5, 16, 17]], { kind: 'square' }, { mount: 'surface', elev: 85 })
S('b-tap-hi', 'Bateria', 'umywalkowa wysoka', 'bath', 'faucet', [[5, 18, 30]], { kind: 'arc' }, { mount: 'surface', elev: 85 })
S('b-tap-hisq', 'Bateria', 'umywalkowa wysoka, kanciasta', 'bath', 'faucet', [[5, 19, 30]], { kind: 'square' }, { mount: 'surface', elev: 85, c: { metal: '#26282a' } })
S('b-tap-cas', 'Bateria', 'umywalkowa kaskadowa', 'bath', 'faucet', [[6, 17, 18]], { kind: 'cascade' }, { mount: 'surface', elev: 85 })
S('b-tap-retro', 'Bateria', 'umywalkowa retro, dwa kurki', 'bath', 'faucet', [[20, 17, 18]], { kind: 'retro' }, { mount: 'surface', elev: 85, c: { metal: '#b99a63' } })
S('b-tap-3', 'Bateria', 'umywalkowa trzyotworowa', 'bath', 'faucet', [[22, 18, 20]], { kind: 'three' }, { mount: 'surface', elev: 85, c: { metal: '#8d8678' } })
S('b-tap-in', 'Bateria', 'umywalkowa podtynkowa', 'bath', 'faucet', [[20, 20, 10]], { kind: 'built' }, { mount: 'wall', elev: 100, c: { metal: '#26282a' } })
S('b-tap-insq', 'Bateria', 'umywalkowa podtynkowa z płytką', 'bath', 'faucet', [[22, 20, 9]], { kind: 'built', sq: true }, { mount: 'wall', elev: 100 })
S('b-tap-rim', 'Bateria', 'wannowa na brzeg, ze słuchawką', 'bath', 'faucet', [[42, 20, 20]], { kind: 'rim' }, { mount: 'surface', elev: 56 })
S('b-tap-bcas', 'Bateria', 'wannowa kaskadowa', 'bath', 'faucet', [[16, 18, 14]], { kind: 'cascade' }, { mount: 'surface', elev: 56, c: { metal: '#26282a' } })
S('b-tap-ther', 'Bateria', 'prysznicowa termostatyczna', 'bath', 'faucet', [[32, 9, 8]], { kind: 'thermo' }, { mount: 'wall', elev: 105 })
S('b-tap-thera', 'Bateria', 'wannowa termostatyczna', 'bath', 'faucet', [[32, 20, 14]], { kind: 'wall', spout: true }, { mount: 'wall', elev: 68, c: { metal: '#26282a' } })
S('b-tap-hyg', 'Bateria', 'bidetowa ze słuchawką', 'bath', 'faucet', [[14, 8, 45]], { kind: 'hygienic' }, { mount: 'wall', elev: 45 })
S('b-tap-bid', 'Bateria', 'bidetowa stojąca', 'bath', 'faucet', [[5, 13, 13]], { kind: 'low' }, { mount: 'surface', elev: 42 })
// prysznice i odpływy
S('sh-sq', 'Deszczownica', 'kwadratowa, z baterią', 'bath', 'showerset', [[25, 45, 115]], { sq: true }, { mount: 'wall', elev: 100 })
S('sh-gold', 'Deszczownica', 'złota szczotkowana', 'bath', 'showerset', [[25, 45, 115]], {}, { mount: 'wall', elev: 100, c: { metal: '#b99a63' } })
S('sh-in', 'Zestaw podtynkowy', 'okrągły, ze słuchawką', 'bath', 'showerset', [[45, 45, 120]], { kind: 'built' }, { mount: 'wall', elev: 95 })
S('sh-insq', 'Zestaw podtynkowy', 'kwadratowy, czarny', 'bath', 'showerset', [[45, 45, 120]], { kind: 'built', sq: true }, { mount: 'wall', elev: 95, c: { metal: '#26282a' } })
S('sh-ceil', 'Deszczownica', 'sufitowa', 'bath', 'showerset', [[30, 30, 25], [40, 40, 25]], { kind: 'ceiling' }, { mount: 'ceiling' })
S('sh-panel', 'Panel prysznicowy', 'z dyszami', 'bath', 'showerset', [[20, 40, 150]], { kind: 'panel' }, { mount: 'wall', elev: 60 })
S('sh-rail', 'Drążek prysznicowy', 'ze słuchawką', 'bath', 'showerset', [[12, 16, 75]], { kind: 'rail' }, { mount: 'wall', elev: 115 })
S('drain-l', 'Odpływ liniowy', 'z rusztem', 'bath', 'drain', [[80, 7, 0.6], [60, 7, 0.6], [100, 7, 0.6]])
S('drain-lp', 'Odpływ liniowy', 'pełna maskownica', 'bath', 'drain', [[80, 5, 0.6]], { plain: true }, { c: { metal: '#26282a' } })
S('drain-p', 'Kratka ściekowa', 'punktowa', 'bath', 'drain', [[12, 12, 0.6]])
S('shower-q', 'Kabina', 'półokrągła', 'bath', 'shower', [[90, 90, 195], [80, 80, 195]], { quad: true })
S('shower-n', 'Drzwi prysznicowe', 'wnękowe, z brodzikiem', 'bath', 'shower', [[120, 80, 200], [100, 80, 200], [140, 90, 200]], { niche: true })
S('shower-b', 'Kabina', 'z czarnymi profilami', 'bath', 'shower', [[90, 90, 200], [100, 80, 200]], {}, { c: { metal: '#26282a' } })
S('walkin-b', 'Prysznic', 'walk-in, czarny', 'bath', 'shower', [[120, 90, 200]], { walkin: true, tray: 0.02 }, { c: { metal: '#26282a' } })
S('tray', 'Brodzik', 'płaski', 'bath', 'shower', [[120, 80, 3], [90, 90, 3], [100, 80, 3]], { trayOnly: true, tray: 0.03 })
// ceramika
S('tub-cl', 'Wanna', 'narożna asymetryczna, lewa', 'bath', 'bathtub', [[150, 100, 57], [160, 100, 57]], { corner: true })
S('tub-cr', 'Wanna', 'narożna asymetryczna, prawa', 'bath', 'bathtub', [[150, 100, 57], [160, 100, 57]], { corner: true, side: -1 })
S('basin-sq', 'Umywalka', 'nablatowa prostokątna', 'bath', 'washbasin', [[50, 36, 12], [60, 40, 12]], { slab: true }, { mount: 'surface', elev: 85 })
S('basin-round', 'Umywalka', 'nablatowa okrągła', 'bath', 'washbasin', [[40, 40, 14]], { bowl: true }, { mount: 'surface', elev: 85, c: { ceramic: '#2b2d30' } })
S('basin-slab', 'Umywalka', 'wisząca prostokątna', 'bath', 'washbasin', [[80, 46, 12], [60, 46, 12], [120, 46, 12]], { slab: true }, { mount: 'wall', elev: 73 })
S('basin-mini', 'Umywalka', 'mała, do toalety', 'bath', 'washbasin', [[40, 22, 12]], { slab: true }, { mount: 'wall', elev: 73 })
S('basin-col', 'Umywalka', 'wolnostojąca kolumna', 'bath', 'washbasin', [[42, 42, 87]], { column: true })
S('b-top', 'Blat', 'pod umywalkę', 'bath', 'worktop', [[100, 46, 5]], {}, { mount: 'wall', elev: 80 })
S('wc-sq', 'Toaleta', 'podwieszana, kanciasta', 'bath', 'wc', [[36, 52, 42]], { hung: true, square: true }, { mount: 'wall', elev: 0 })
S('wc-smart', 'Toaleta', 'myjąca, podwieszana', 'bath', 'wc', [[38, 58, 44]], { hung: true, square: true, smart: true }, { mount: 'wall', elev: 0 })
S('wc-back', 'Toaleta', 'stojąca przyścienna', 'bath', 'wc', [[36, 56, 42]], { square: true })
S('urinal', 'Pisuar', 'ścienny', 'bath', 'urinal', [[35, 34, 60]], {}, { mount: 'wall', elev: 55 })
S('towel-b', 'Grzejnik', 'drabinkowy, czarny', 'bath', 'towelrad', [[50, 8, 120], [40, 8, 160], [60, 8, 80]], {}, { mount: 'wall', elev: 60, c: { metal: '#26282a' } })
// dodatki łazienkowe
S('a-paper', 'Uchwyt', 'na papier', 'bath', 'bathacc', [[16, 12, 14]], { kind: 'paper' }, { mount: 'wall', elev: 65 })
S('a-brush', 'Szczotka', 'do WC', 'bath', 'bathacc', [[10, 10, 38]], { kind: 'brush' })
S('a-hook', 'Haczyk', 'na ręcznik', 'bath', 'bathacc', [[5, 5, 7]], { kind: 'hook' }, { mount: 'wall', elev: 165 })
S('a-hooks', 'Listwa', 'z 3 haczykami', 'bath', 'bathacc', [[36, 5, 7]], { kind: 'hook' }, { mount: 'wall', elev: 165 })
S('a-bar', 'Wieszak', 'na ręcznik', 'bath', 'bathacc', [[60, 8, 5]], { kind: 'bar', towel: true }, { mount: 'wall', elev: 120 })
S('a-bar2', 'Wieszak', 'podwójny', 'bath', 'bathacc', [[60, 13, 5]], { kind: 'bar', n: 2 }, { mount: 'wall', elev: 120 })
S('a-ring', 'Wieszak', 'okrągły', 'bath', 'bathacc', [[18, 7, 22]], { kind: 'ring' }, { mount: 'wall', elev: 110 })
S('a-grab', 'Poręcz', 'dla bezpieczeństwa', 'bath', 'bathacc', [[60, 9, 7]], { kind: 'grab' }, { mount: 'wall', elev: 80 })
S('a-shelf', 'Półka', 'szklana z relingiem', 'bath', 'bathacc', [[50, 13, 9]], { kind: 'shelf' }, { mount: 'wall', elev: 110 })
S('a-basket', 'Koszyk', 'pod prysznic', 'bath', 'bathacc', [[25, 12, 7]], { kind: 'basket' }, { mount: 'wall', elev: 110 })
S('a-soap', 'Dozownik', 'na mydło', 'bath', 'bathacc', [[7, 7, 18]], { kind: 'soap' }, { mount: 'surface', elev: 85 })
S('a-cup', 'Kubek', 'ze szczoteczkami', 'bath', 'bathacc', [[8, 8, 19]], { kind: 'cup' }, { mount: 'surface', elev: 85 })
S('a-laundry', 'Kosz', 'na pranie', 'bath', 'bathacc', [[40, 32, 60]], { kind: 'laundry' })
S('a-bin', 'Kosz', 'na śmieci, z pedałem', 'bath', 'bathacc', [[20, 20, 27]], { kind: 'bin' })
// światło
S('l-pendant', 'Lampa wisząca', 'z abażurem', 'light', 'lamp', [[45, 45, 90]], { sh: 0.28 }, { mount: 'ceiling' })
S('l-dome', 'Lampa wisząca', 'metalowa', 'light', 'lamp', [[35, 35, 100]], { dome: true, sh: 0.22 }, { mount: 'ceiling', c: { shade: '#2f4d44' } })
S('l-globe', 'Lampa wisząca', 'kula', 'light', 'lamp', [[25, 25, 80]], { globe: true, sh: 0.25 }, { mount: 'ceiling' })
S('l-ceil', 'Plafon', 'sufitowy', 'light', 'lamp', [[40, 40, 10]], { kind: 'ceiling' }, { mount: 'ceiling' })
S('l-spots', 'Szynoprzewód', 'z reflektorami', 'light', 'lamp', [[120, 6, 16]], { kind: 'spots' }, { mount: 'ceiling' })
S('l-floor', 'Lampa podłogowa', 'z abażurem', 'light', 'lamp', [[40, 40, 155]], { kind: 'stand' })
S('l-arc', 'Lampa podłogowa', 'łukowa', 'light', 'lamp', [[130, 36, 195]], { kind: 'arc' }, { c: { shade: '#e8e4da' } })
S('l-table', 'Lampka', 'stołowa', 'light', 'lamp', [[26, 26, 42]], { kind: 'stand' }, { mount: 'surface', elev: 50 })
S('l-wall', 'Kinkiet', 'ścienny', 'light', 'lamp', [[16, 20, 26]], { kind: 'wall' }, { mount: 'wall', elev: 165 })
// dodatki
S('rug', 'Dywan', 'z ramką', 'deco', 'rug', [[200, 140, 1.5]])
S('rug-l', 'Dywan', 'w pasy', 'deco', 'rug', [[230, 160, 1.5]], { lines: true }, { c: { fabric: '#e6e1d6', front: '#4e6a68' } })
S('rug-r', 'Dywan', 'okrągły', 'deco', 'rug', [[160, 160, 1.5]], { round: true })
S('plant', 'Fikus', 'w donicy', 'deco', 'plant', [[80, 80, 160]])
S('plant-s', 'Sansewieria', 'w doniczce', 'deco', 'plant', [[30, 30, 75]], { kind: 'snake' }, { c: { pot: '#b0644a' } })
S('curtain', 'Zasłony', 'z karniszem', 'deco', 'curtain', [[200, 14, 245]], {}, { mount: 'wall', elev: 5 })
S('blind', 'Roleta', 'materiałowa', 'deco', 'blind', [[120, 6, 150]], {}, { mount: 'wall', elev: 90 })
S('picture', 'Obraz', 'grafika w ramie', 'deco', 'picture', [[50, 3, 70]], {}, { mount: 'wall', elev: 130 })
S('picture-w', 'Obraz', 'poziomy', 'deco', 'picture', [[100, 3, 70]], {}, { mount: 'wall', elev: 130, c: { front: '#4e6a68' } })
S('mirror-f', 'Lustro', 'prostokątne', 'deco', 'mirror', [[60, 3, 170]], {}, { mount: 'wall', elev: 15 })
S('vase', 'Wazon', 'ceramiczny', 'deco', 'vase', [[18, 18, 28]], {}, { mount: 'surface', elev: 75 })
S('books', 'Książki', 'rząd', 'deco', 'books', [[40, 18, 25]], {}, { mount: 'surface', elev: 75 })
// sprzęt
S('tv55', 'Telewizor 55"', 'na szafkę', 'tech', 'tv', [[123, 24, 78]], {}, { mount: 'surface', elev: 40 })
S('tvw65', 'Telewizor 65"', 'na ścianę', 'tech', 'tv', [[145, 7, 83]], { wall: true }, { mount: 'wall', elev: 95 })
S('radiator', 'Grzejnik', 'płytowy', 'tech', 'radiator', [[100, 10, 60]], {}, { mount: 'wall', elev: 12 })
S('boiler', 'Kocioł gazowy', 'wiszący', 'tech', 'boiler', [[42, 32, 72]], {}, { mount: 'wall', elev: 130 })
S('heater', 'Bojler', 'okrągły', 'tech', 'boiler', [[45, 45, 80]], { round: true }, { mount: 'wall', elev: 130 })
S('pillar', 'Słup / komin', 'prostokątny', 'tech', 'block', [[40, 40, 260]])
S('pillar-r', 'Słup', 'okrągły', 'tech', 'block', [[30, 30, 260]], { round: true })
S('wallblock', 'Ścianka', 'działowa / zabudowa g-k', 'tech', 'block', [[120, 10, 260]])

S('ac', 'Klimatyzator', 'ścienny', 'tech', 'ac', [[80, 21, 29], [95, 23, 31]], {}, { mount: 'wall', elev: 220 })
S('k-tall', 'Szafka wysoka', 'spiżarniana', 'kitchen', 'kitchen', [[40, 60, 217], [60, 60, 217]], { noTop: true, layout: 'l*3,l*2', handleMid: true })
S('k-tallo', 'Słupek', 'na piekarnik i mikrofalę', 'kitchen', 'kitchen', [[60, 60, 217]], { noTop: true, layout: 'l*2,m*1.1,v*1.7,d*1.8', handleMid: true })
S('k-tallf', 'Lodówka', 'w zabudowie', 'kitchen', 'kitchen', [[60, 60, 217]], { noTop: true, layout: 'l*1.8,l', handleMid: true })
S('k-splash', 'Panel ścienny', 'nad blat', 'kitchen', 'splash', [[180, 0.8, 55]], {}, { mount: 'wall', elev: 90, c: { top: '#f1f0ec' } })
S('h-ward', 'Szafa', 'do zabudowy', 'storage', 'cabinet', [[90, 60, 210], [60, 60, 210]], { layout: 'D', legs: 0.06, plinth: true })
S('h-slide', 'Szafa przesuwna', 'do zabudowy', 'storage', 'cabinet', [[180, 60, 210]], { layout: 'l|z', handle: 'none', legs: 0.06, plinth: true })
S('h-open', 'Regał', 'do zabudowy', 'storage', 'cabinet', [[40, 60, 210], [40, 35, 210]], { layout: 'o,o,o,o,o,o', legs: 0.06, plinth: true })
S('h-shoe', 'Szafka na buty', 'uchylna, płytka', 'storage', 'cabinet', [[70, 30, 105], [70, 20, 105]], { layout: 'd,d,d', legs: 0.06, plinth: true, top: 0.02 })
S('h-chest', 'Komoda', 'do przedpokoju', 'storage', 'cabinet', [[80, 45, 85]], { layout: 'd,d,d', legs: 0.06, plinth: true, top: 0.02 })
S('h-top', 'Nadstawka', 'na szafę, pod sufit', 'storage', 'cabinet', [[90, 60, 45]], { layout: 'D', handleLow: true }, { mount: 'wall', elev: 211 })
S('h-seat', 'Siedzisko', 'z poduszką i schowkiem', 'storage', 'hallseat', [[100, 45, 47], [120, 45, 47]], { layout: 'd' })
S('h-panel', 'Panel ścienny', 'z wieszakiem', 'storage', 'wallpanel', [[100, 11, 160]], { kind: 'slats', hooks: 1.2 }, { mount: 'wall', elev: 47 })
S('h-panel-led', 'Panel ścienny', 'z wieszakiem i światłem', 'storage', 'wallpanel', [[100, 11, 160]], { kind: 'slats', hooks: 1.2, lit: true }, { mount: 'wall', elev: 47 })
S('h-filler', 'Blenda', 'do zabudowy', 'storage', 'kitchen', [[5, 60, 210]], { filler: true, noTop: true })
S('k-filler', 'Blenda', 'maskująca', 'kitchen', 'kitchen', [[5, 60, 90]], { filler: true })
// instalacje: sym = oznaczenie na rzucie, col = kolor grupy
const E = '#e09a00', T = '#6b56c9', H2O = '#1f7fc4', KAN = '#7a5a3c', AIR = '#5f7a77', GAS = '#d24a35'
const N = (id: string, name: string, desc: string, sym: string, col: string, size: [number, number, number], elev: number, p: Params = {}, mount: Mount = 'wall') => S('inst-' + id, name, desc, 'inst', 'inst', [size], { sym, col, ...p }, { mount, elev })
N('g1', 'Gniazdo', 'pojedyncze', 'G', E, [8, 1.2, 8], 30, { n: 1 })
N('g2', 'Gniazdo', 'podwójne', 'G2', E, [15.2, 1.2, 8], 30, { n: 2 })
N('g3', 'Gniazdo', 'potrójne', 'G3', E, [22.4, 1.2, 8], 30, { n: 3 })
N('gk', 'Gniazdo', 'nad blatem', 'G2', E, [15.2, 1.2, 8], 110, { n: 2 })
N('gh', 'Gniazdo', 'bryzgoszczelne z klapką', 'GH', E, [8, 2, 8], 110, { n: 1, lid: true })
N('gusb', 'Gniazdo', 'z USB', 'GU', E, [15.2, 1.2, 8], 60, { n: 2, usb: true })
N('gf', 'Gniazdo', 'podłogowe', 'GP', E, [14, 14, 0.8], 0, { kind: 'floor' }, 'floor')
N('g400', 'Przyłącze', 'siłowe 400 V', '3F', E, [10, 3, 10], 40, { kind: 'box' })
N('l1', 'Łącznik', 'pojedynczy', 'Ł', E, [8, 1.2, 8], 105, { keys: 1 })
N('l2', 'Łącznik', 'podwójny', 'Ł2', E, [8, 1.2, 8], 105, { keys: 2 })
N('ls', 'Łącznik', 'schodowy', 'ŁS', E, [8, 1.2, 8], 105, { keys: 1 })
N('ld', 'Ściemniacz', 'pokrętny', 'ŚC', E, [8, 1.8, 8], 105, { knob: true })
N('lr', 'Łącznik', 'rolet', 'ŁR', E, [8, 1.2, 8], 105, { keys: 2 })
N('ws', 'Wypust', 'oświetlenia sufitowego', 'O', E, [10, 10, 2], 0, { kind: 'point' }, 'ceiling')
N('wk', 'Wypust', 'kinkietu', 'OK', E, [8, 2, 8], 180, { kind: 'box' })
N('re', 'Rozdzielnica', 'elektryczna', 'RE', E, [36, 10, 45], 150, { kind: 'panel' })
N('rj', 'Gniazdo', 'internetowe RJ45', 'NET', T, [8, 1.2, 8], 30, { port: true })
N('tv', 'Gniazdo', 'antenowe TV', 'TV', T, [8, 1.2, 8], 30, { port: true })
N('vd', 'Wideodomofon', 'panel', 'VD', T, [20, 2, 14], 145, { kind: 'screen' })
N('cd', 'Czujnik', 'dymu', 'CD', T, [11, 11, 4], 0, { kind: 'point' }, 'ceiling')
N('t', 'Termostat', 'ścienny', 'T', GAS, [8, 1.8, 8], 140, { knob: true })
N('gz', 'Przyłącze', 'gazowe z zaworem', 'GZ', GAS, [6, 9, 6], 60, { kind: 'valve', n: 1 })
N('wcz', 'Przyłącze wody', 'zimna i ciepła', 'W', H2O, [20, 7, 6], 55, { kind: 'valve', n: 2 })
N('wz', 'Przyłącze wody', 'zimna', 'WZ', H2O, [6, 7, 6], 60, { kind: 'valve', n: 1 })
N('kan', 'Odpływ', 'kanalizacyjny', 'K', KAN, [6, 6, 6], 45, { kind: 'pipe' })
N('kan110', 'Odpływ', 'do WC, 110 mm', 'K110', KAN, [12, 8, 12], 18, { kind: 'pipe' })
N('went', 'Kratka', 'wentylacyjna', 'WK', AIR, [15, 1.5, 15], 235, { kind: 'grille' })
N('anem', 'Anemostat', 'rekuperacji', 'AN', AIR, [16, 16, 3], 0, { kind: 'point' }, 'ceiling')

export const CATALOG = list
list = []
const byId = new Map(CATALOG.map((c) => [c.id, c]))

let customs: CustomItem[] = []
export const setCustomItems = (c: CustomItem[]) => { customs = c }
export const customById = (id: string) => customs.find((c) => c.id === id)

export interface Resolved { name: string; desc: string; ikea: boolean; gen: string; p: Params; slots: Slots; sizes: [number, number, number][]; mount: Mount; elev: number; cat?: Category; custom?: CustomItem; url?: string; missing?: boolean }

export function resolve(ref: string): Resolved {
  const c = byId.get(ref)
  if (c) return { ...c, ikea: !!c.ikea, slots: slotsOf(c.gen, c.colors), url: c.ikea ? `https://www.ikea.com/pl/pl/search/?q=${encodeURIComponent(c.name.split(' / ')[0] + ' ' + c.desc.split(/[,(]/)[0])}` : undefined }
  const u = customById(ref)
  const base = u?.base ? byId.get(u.base) : undefined
  const gen = base?.gen ?? 'block'
  return {
    name: u?.name ?? 'Brakujący mebel', desc: u?.model ? 'model 3D' : u ? 'własny' : 'nie ma go w bibliotece', ikea: false, gen, p: base?.p ?? {}, slots: slotsOf(gen, { ...base?.colors, ...u?.colors }),
    sizes: u ? [[u.w * 100, u.d * 100, u.h * 100]] : [[60, 60, 60]], mount: u?.mount ?? base?.mount ?? 'floor', elev: base?.elev ?? (u?.mount === 'wall' ? 100 : 0), custom: u, url: u?.url, missing: !u,
  }
}

/** Parametry modelu: katalogowe z nadpisaniami zapisanymi przy meblu. */
export const itemParams = (it: Pick<Item, 'ref' | 'p'>): Params => ({ ...resolve(it.ref).p, ...it.p })
export const itemName = (it: Item) => it.name || (() => { const r = resolve(it.ref); return `${r.name} ${it.p?.desc ?? r.desc}` })()
/** Strona zawiasów mebla z pojedynczymi drzwiami; null, gdy nie ma czego przekładać. */
export function hingeOf(it: Pick<Item, 'ref' | 'p'>): 'l' | 'r' | null {
  const { gen } = resolve(it.ref), p = itemParams(it), lay = String(p.layout ?? '')
  if (gen === 'fridge') return p.double ? null : p.hinge || 'r'
  if ((gen !== 'kitchen' && gen !== 'cabinet') || p.dish || p.corner || p.filler || lay.includes('|') || !/[lrjg]/.test(lay)) return null
  return p.hinge || (/r/.test(lay) || (/g/.test(lay) && !p.gl) ? 'r' : 'l')
}

export const canLight = (ref: string) => ['lamp', 'hood', 'mirror'].includes(resolve(ref).gen) || (resolve(ref).gen === 'wallpanel' && !!resolve(ref).p.lit)

/** Palety podpowiadane w inspektorze zależnie od materiału. */
export const SWATCHES = {
  hard: [WHITE, '#d9d6cc', '#b9b4a8', '#8f9698', '#4c5155', BLACK, '#2f4d44', '#4e6a68', '#3a4a63', '#8a4a3a', 'wood:#dcc097', OAK, 'wood:#a47b52', WALNUT, BLKBRN],
  fabric: ['#e3ddd0', '#cbbfa9', '#a89a86', '#9a9da0', '#5f6468', '#2f3336', '#6f8583', '#2f4d44', '#4a6076', '#3a4a63', '#b8953c', '#b0644a', '#8c4a4f', '#c99a93'],
  metal: [CHROME, '#a9acaf', '#8d8678', '#5b5e61', '#26282a', '#f1f1ee', '#b99a63', '#d0b27a', '#a86f4c'],
  top: [OAK, 'wood:#dcc097', WALNUT, '#f1f0ec', '#c9c5bd', '#8d8f90', '#35383a', '#1d1f21', 'tex:slab-carrara', 'tex:slab-calacatta', 'tex:slab-conglomerate', 'tex:slab-granite', 'tex:slab-granite-black', 'tex:slab-travertine'],
  skirt: ['#f7f7f5', '#d9d6cc', '#b9b4a8', '#8f9698', '#3a3f42', '#1d1f21', '#2f4d44', '#3a4a63', 'wood:#dcc097', OAK, 'wood:#a47b52', WALNUT, BLKBRN],
  ledge: ['#f7f7f5', '#d9d6cc', '#8f9698', '#3a3f42', 'wood:#dcc097', OAK, 'wood:#a47b52', WALNUT, 'tex:slab-carrara', 'tex:slab-calacatta', 'tex:slab-conglomerate', 'tex:slab-granite', 'tex:slab-granite-black', 'tex:slab-travertine'],
}

export const PAINTS: [string, string][] = [
  ['Biel czysta', '#ffffff'], ['Biel złamana', '#f1efea'], ['Len', '#e6dfd1'], ['Piasek', '#d8c9b0'], ['Glina', '#c4a68c'], ['Terakota', '#b8745a'],
  ['Brudny róż', '#d3aaa1'], ['Musztarda', '#c9a24a'], ['Szałwia', '#aebca8'], ['Oliwka', '#7c8264'], ['Butelkowa zieleń', '#2f4d44'], ['Morski', '#4e7a7c'],
  ['Błękit', '#bdd0da'], ['Dżins', '#6d88a0'], ['Granat', '#2c3e57'], ['Lawenda', '#b9b3cc'], ['Szary jasny', '#d9dbdb'], ['Szary średni', '#a3a7a8'], ['Grafit', '#4a4e52'], ['Czerń', '#232527'],
]

export { GENS }
