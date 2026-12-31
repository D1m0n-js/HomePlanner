import * as g from '../model/geometry'
import { bakeHinge, fitCell, fitCol, formatLayout, parseLayout, scaleRows, type Col } from '../model/layout'
import type { Item, Project } from '../model/types'
import type { Params } from './build'
import { itemParams, resolve } from './items'

/* Warianty mebli IKEA. Wymiary są katalogowe, a wygląd uproszczony; wybór zapisuje się przy meblu jako wymiary, parametry i kolory. */

/** Mebel w trakcie konfiguracji: wymiary w metrach, parametry i kolory z uzupełnionymi wartościami katalogowymi. */
export interface Draft { ref: string; w: number; d: number; h: number; p: Params; colors: Record<string, string> }
export interface Patch { w?: number; d?: number; h?: number; p?: Params; c?: Record<string, string> }
export interface Option { label: string; patch: Patch | ((d: Draft) => Patch); when?: (d: Draft) => boolean }
export interface Choice { label: string; options: Option[]; when?: (d: Draft) => boolean }
/** Edytor korpusów. Szerokości i wysokości w cm; `grid` – stałe przegródki, w których zmienia się tylko wkład. */
export interface Frames {
  key: 'layout' | 'fill'
  widths: number[]
  max: number
  cells: string
  rows: number
  start: string
  presets?: [label: string, rows: string][]
  grid?: { step: number; edge: number }
  unit?: string
  desc?: (cols: Col[]) => string
}
export interface Variants { choices: Choice[]; frames?: Frames }

const OAK = 'wood:#c9a477', WHITE = '#f4f4f1', BLACK = '#2a2826', BLKBRN = 'wood:#3b2d26', BIRCH = 'wood:#dcc097', PINE = 'wood:#d8b27c', WALNUT = 'wood:#7a5338', GREY = '#8f9698', DARK = '#4c5155', RED = '#8a4a3a', BLUE = '#3a4a63', GREEN = '#2f4d44'
const HUES: Record<string, string> = { Biały: WHITE, Czarny: BLACK, Czarnobrąz: BLKBRN, Dąb: OAK, Brzoza: BIRCH, Sosna: PINE, Orzech: WALNUT, Szary: GREY, Ciemnoszary: DARK, Czerwony: RED, Niebieski: BLUE, Zielony: GREEN, Beżowy: '#cbbfa9', Żółty: '#b8953c', Jasnoszary: '#b9bcbc' }

const pick = (label: string, options: [string, Option['patch']][], when?: Choice['when']): Choice => ({ label, options: options.map(([l, patch]) => ({ label: l, patch })), when })
/** Kolor we wskazanych materiałach; „Szary i biały” rozdziela kolory po kolei na `keys`. */
const finish = (names: string[], keys: string[], label = 'Wykończenie') => pick(label, names.map((n) => [n, { c: Object.fromEntries(keys.map((k) => [k, HUES[n]])) }]))
const widths = (cm: number[], label = 'Szerokość', p?: (w: number, d: Draft) => Params) => pick(label, cm.map((w) => [`${w} cm`, p ? (d) => ({ w: w / 100, p: p(w, d) }) : { w: w / 100 }]))
const heights = (cm: number[]) => pick('Wysokość', cm.map((h) => [`${h} cm`, { h: h / 100 }]))
const depths = (cm: [number, string?][]) => pick('Głębokość', cm.map(([d, l]) => [l ?? `${d} cm`, { d: d / 100 }]))
const model = (list: [label: string, w: number, d: number, h: number, p?: Params][], label = 'Model') => pick(label, list.map(([l, w, d, h, p]) => [l, { w: w / 100, d: d / 100, h: h / 100, p }]))
const HANDLES = pick('Uchwyty', [['Relingi', { p: { handle: 'bar' } }], ['Gałki', { p: { handle: 'knob' } }], ['Frezowane', { p: { handle: 'groove' } }], ['Bez', { p: { handle: 'none' } }]])
const STYLE = pick('Fronty', [['Gładkie', { p: { style: 'flat' } }], ['Ramkowe', { p: { style: 'shaker' } }]])
const BODY = ['body', 'front'], TABLE = ['top', 'legs']

const V: Record<string, Variants> = {}
const add = (ids: string, choices: Choice[], frames?: Frames) => { for (const id of ids.split(' ')) V['ikea-' + id] = { choices: choices.map((c) => withStandard('ikea-' + id, c)), frames } }
/** Wybór samych kolorów dostaje opcję z kolorem katalogowym, jeśli żadna inna go nie opisuje. */
function withStandard(ref: string, c: Choice): Choice {
  const slots = resolve(ref).slots, own = c.options.map((o) => (typeof o.patch === 'object' && o.patch.c && Object.keys(o.patch).length === 1 ? o.patch.c : null))
  if (own.some((x) => !x) || own.some((x) => Object.entries(x!).every(([k, v]) => slots[k][1] === v))) return c
  return { ...c, options: [{ label: 'Standardowe', patch: { c: Object.fromEntries(Object.keys(own[0]!).map((k) => [k, slots[k][1]])) } }, ...c.options] }
}

/* ---------- przechowywanie ---------- */
add('pax', [heights([201, 236]), depths([[37, '37 cm (płytka)'], [60]]), STYLE, HANDLES, finish(['Biały', 'Czarnobrąz', 'Dąb', 'Ciemnoszary'], BODY)], {
  key: 'layout', widths: [50, 75, 100], max: 8, cells: 'lrDjgGzZpwodq', rows: 8, start: 'D', unit: 'korpus',
  presets: [['Drzwi', 'D'], ['Drzwi z lustrem', 'Z'], ['Szklane drzwi', 'G'], ['Garderoba: drążek i szuflady', 'o*30,w*110,d*20,d*20,d*20'], ['Dwa drążki', 'w,w'], ['Same półki', 'p'], ['Półki i szuflady', 'p*120,d*20,d*20,d*20,d*20'], ['Drzwi nad szufladami', 'D*140,d*30,d*30']],
  desc: (c) => `szafa, ${c.length > 1 ? 'korpusy' : 'korpus'} ${c.map((x) => x.w).join(' + ')} cm`,
})
add('pax-slide', [
  widths([150, 200]), heights([201, 236]), depths([[44, '44 cm (płytka)'], [66]]),
  pick('Drzwi przesuwne', [['Pełne i lustro', { p: { layout: 'l|z' } }], ['Lustro i pełne', { p: { layout: 'z|l' } }], ['Dwa lustra', { p: { layout: 'z|z' } }], ['Pełne', { p: { layout: 'l|r' } }], ['Szklane', { p: { layout: 'g|g' } }], ['Pełne i szklane', { p: { layout: 'l|g' } }]]),
  finish(['Biały', 'Czarnobrąz', 'Dąb', 'Ciemnoszary'], BODY)])
const BILLY: Frames = {
  key: 'layout', widths: [40, 80], max: 6, cells: 'plrDjgG', rows: 3, start: 'p', unit: 'regał',
  presets: [['Otwarte półki', 'p'], ['Szklane drzwi', 'G'], ['Pełne drzwi', 'D'], ['Szkło u góry, pełne na dole', 'G*2,D'], ['Półki, a na dole drzwi', 'p*2,D']],
  desc: (c) => `regał ${c.map((x) => x.w).join(' + ')} cm${c.some((x) => x.rows.some((r) => r.k !== 'p')) ? ' z drzwiami OXBERG' : ''}`,
}
add('billy billy-oxberg', [heights([106, 202, 237]), HANDLES, finish(['Biały', 'Czarny', 'Dąb', 'Brzoza'], BODY)], BILLY)
const KALLAX: [number, number][] = [[1, 2], [1, 4], [2, 1], [2, 2], [2, 4], [3, 4], [4, 1], [4, 2], [4, 4], [5, 5]]
const cube = (n: number) => (n * 35 + 7) / 100
add('kallax-2x4 kallax-4x2 kallax-2x2 kallax-4x4', [
  pick('Układ (kolumny × rzędy)', KALLAX.map(([c, r]) => [`${c} × ${r}`, { w: cube(c), h: cube(r), p: { cols: c, rows: r, desc: `regał ${c}×${r}` } }])),
  finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary'], ['body'], 'Regał'), finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary', 'Niebieski', 'Zielony'], ['front'], 'Wkłady')],
{ key: 'fill', widths: [35], max: 5, cells: 'oilrejgb', rows: 5, start: 'o', grid: { step: 35, edge: 3.5 } })
const MALM: [string, number, number, number, Params?][] = [
  ['2 szuflady, 40 × 55', 40, 48, 55, { layout: 'd,d', desc: 'komoda, 2 szuflady' }], ['3 szuflady, 80 × 78', 80, 48, 78, { layout: 'd,d,d', desc: 'komoda, 3 szuflady' }], ['4 szuflady, 80 × 100', 80, 48, 100, { layout: 'd,d,d,d', desc: 'komoda, 4 szuflady' }],
  ['6 szuflad, 80 × 123', 80, 48, 123, { layout: 'q*.7,d,d,d,d', desc: 'komoda, 6 szuflad' }], ['6 szuflad, 40 × 123', 40, 48, 123, { layout: 'd,d,d,d,d,d', desc: 'komoda wąska, 6 szuflad' }], ['6 szuflad, 160 × 78', 160, 48, 78, { layout: 'd,d,d|d,d,d', desc: 'komoda, 6 szuflad' }]]
add('malm-6 malm-4 malm-2', [model(MALM), finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary'], BODY)])
add('hemnes-8', [model([
  ['2 szuflady, 54 × 66', 54, 38, 66, { layout: 'd,d', desc: 'komoda, 2 szuflady' }], ['3 szuflady, 108 × 96', 108, 50, 96, { layout: 'd,d,d', desc: 'komoda, 3 szuflady' }],
  ['6 szuflad, 108 × 131', 108, 50, 131, { layout: 'q*.7,d,d,d,d', desc: 'komoda, 6 szuflad' }], ['8 szuflad, 160 × 96', 160, 50, 96, { layout: 'd*.7,d,d|d*.7,d,d', desc: 'komoda, 8 szuflad' }]]), finish(['Biały', 'Czarnobrąz', 'Sosna', 'Żółty'], BODY)])
add('hemnes-shoe', [model([['89 × 30 × 127 cm', 89, 30, 127, { layout: 'l*.35,d,d|r*.35,d,d' }], ['107 × 22 × 101 cm, 4 komory', 107, 22, 101, { layout: 'd,d|d,d', desc: 'szafka na buty, 4 komory' }]]), finish(['Biały', 'Czarnobrąz', 'Sosna'], BODY)])
const LEGS = pick('Nogi', [['Bez', (d) => ({ h: d.h - (d.p.legs || 0), p: { legs: 0 } })], ['10 cm', (d) => ({ h: d.h - (d.p.legs || 0) + 0.1, p: { legs: 0.1 } })]])
add('besta-tv besta-side', [pick('Wysokość korpusu', [38, 64, 128, 192].map((h) => [`${h} cm`, (d) => ({ h: h / 100 + (d.p.legs || 0) })])), depths([[22], [42]]), LEGS, STYLE, HANDLES, finish(['Biały', 'Czarnobrąz', 'Dąb', 'Ciemnoszary'], ['body'], 'Korpus'), finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary', 'Zielony', 'Niebieski'], ['front'], 'Fronty – kolor')], {
  key: 'layout', widths: [60], max: 6, cells: 'lrjgdpo', rows: 5, start: 'l', unit: 'korpus',
  presets: [['Drzwi', 'l'], ['Szklane drzwi', 'j'], ['Szuflada', 'd'], ['Dwie szuflady', 'd,d'], ['Otwarty', 'p'], ['Szkło nad drzwiami', 'j*2,l']],
  desc: (c) => `kombinacja, ${c.length} × 60 cm`,
})
add('ivar', [depths([[30], [50]]), pick('Fronty', [['Drzwi', { p: { layout: 'D' } }], ['Otwarta', { p: { layout: 'p' } }], ['Szuflady', { p: { layout: 'd,d,d' } }]]), finish(['Sosna', 'Biały', 'Szary', 'Zielony', 'Niebieski'], BODY)])
const bins = (label: string, one: string): [string, Option['patch']] => [label, (d) => ({ p: { layout: Array(d.w > 0.7 ? 3 : 1).fill(one).join('|') } })]
add('trofast', [
  pick('Rama', ([['99 × 44 × 56 cm', 99, 44, 56], ['46 × 30 × 94 cm', 46, 30, 94], ['99 × 44 × 94 cm', 99, 44, 94]] as const).map(([l, w, d, h]) => [l, (x) => ({ w: w / 100, d: d / 100, h: h / 100, p: { layout: Array(w > 70 ? 3 : 1).fill(String(x.p.layout).split('|')[0]).join('|') } })])),
  pick('Pojemniki', [bins('Płytki i głęboki', 'd,d*1.6'), bins('Płytkie', 'd,d,d'), bins('Głębokie', 'd,d'), bins('Płytkie i półka', 'd,d,o*1.5')]), finish(['Biały', 'Sosna'], ['body'], 'Kolor ramy'), finish(['Biały', 'Szary', 'Żółty', 'Zielony', 'Czerwony'], ['front'], 'Kolor pojemników')])
add('lack-shelf', [widths([30, 110, 190], 'Długość'), finish(['Biały', 'Czarnobrąz', 'Dąb'], ['body'])])

/* ---------- salon ---------- */
const COVER = ['Szary', 'Ciemnoszary', 'Beżowy', 'Czarny', 'Niebieski', 'Zielony', 'Czerwony'], cover = finish(COVER, ['fabric'], 'Pokrycie')
const SIDE = pick('Szezlong', [['Z lewej', { p: { side: -1 } }], ['Z prawej', { p: { side: 1 } }]], (d) => !!d.p.chaise)
const SOFALEGS = pick('Nogi', [['Czarne', { c: { legs: '#2b2d2f' } }], ['Drewniane', { c: { legs: OAK } }]])
add('klippan', [cover, SOFALEGS])
add('glostad', [model([['2-osobowa, 121 cm', 121, 78, 68, { seats: 2, desc: 'sofa 2-osobowa' }], ['3-osobowa, 171 cm', 171, 78, 68, { seats: 3, desc: 'sofa 3-osobowa' }]]), cover])
add('kivik kivik-ch', [model([
  ['2-osobowa, 190 cm', 190, 95, 83, { seats: 2, chaise: 0, desc: 'sofa 2-osobowa' }], ['3-osobowa, 228 cm', 228, 95, 83, { seats: 2, chaise: 0, desc: 'sofa 3-osobowa' }],
  ['3-osobowa z szezlongiem, 280 cm', 280, 163, 83, { seats: 3, chaise: 1, main: 0.95, desc: 'sofa 3-osobowa z szezlongiem' }], ['4-osobowa z szezlongiem, 318 cm', 318, 163, 83, { seats: 3, chaise: 1, main: 0.95, desc: 'sofa 4-osobowa z szezlongiem' }]]), SIDE, cover])
add('ektorp', [model([['2-osobowa, 179 cm', 179, 88, 88, { seats: 2, desc: 'sofa 2-osobowa' }], ['3-osobowa, 218 cm', 218, 88, 88, { seats: 3, desc: 'sofa 3-osobowa' }]]), cover])
add('friheten', [SIDE, cover])
add('strandmon', [finish(['Żółty', 'Szary', 'Ciemnoszary', 'Zielony', 'Niebieski', 'Beżowy'], ['fabric'], 'Pokrycie'), pick('Nogi', [['Brązowe', { c: { legs: 'wood:#5b4030' } }], ['Czarne', { c: { legs: BLACK } }]])])
add('poang', [finish(['Brzoza', 'Czarnobrąz', 'Dąb', 'Biały'], ['legs'], 'Stelaż'), finish(['Beżowy', 'Szary', 'Ciemnoszary', 'Czarny', 'Niebieski', 'Zielony'], ['fabric'], 'Poduszka')])
add('lack-table', [model([['55 × 55 cm', 55, 55, 45], ['90 × 55 cm', 90, 55, 45], ['118 × 78 cm', 118, 78, 45]], 'Rozmiar'), pick('Dolna półka', [['Z półką', { p: { shelf: true } }], ['Bez', { p: { shelf: false } }]]), finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary'], TABLE)])
add('gladom', [finish(['Ciemnoszary', 'Czarny', 'Biały', 'Beżowy', 'Zielony'], TABLE)])

/* ---------- sypialnia ---------- */
const bedWidths = (o: number) => pick('Materac', [90, 140, 160, 180].map((w) => [`${w} × 200 cm`, { w: (w + o) / 100 }]))
add('malm-bed malm-bed-dr', [bedWidths(16), pick('Pojemniki', [['Bez', { p: { drawers: false, legs: 0.1 } }], ['Z szufladami', { p: { drawers: true, legs: 0.03 } }]]), finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary'], ['body'])])
add('slattum', [pick('Materac', [[140, 144], [160, 164]].map(([m, w]) => [`${m} × 200 cm`, { w: w / 100 }])), finish(['Szary', 'Ciemnoszary', 'Beżowy'], ['body'], 'Tapicerka')])
add('hemnes-day', [pick('Ustawienie', [['Złożona, 88 cm', { w: 0.88 }], ['Rozłożona, 168 cm', { w: 1.68 }]]), finish(['Biały', 'Szary', 'Czarnobrąz'], ['body'])])
add('sniglar mydal', [finish(['Brzoza', 'Sosna', 'Biały'], ['body'])])

/* ---------- stoły, krzesła, biurka ---------- */
add('lisabo', [model([['88 × 78 cm', 88, 78, 74], ['140 × 78 cm', 140, 78, 74]], 'Rozmiar'), pick('Wykończenie', [['Jesion', { c: { top: 'wood:#d8bd96', legs: 'wood:#d8bd96' } }], ['Czarny', { c: { top: BLACK, legs: BLACK } }]])])
add('ekedalen', [pick('Ustawienie', [['Złożony, 120 cm', { w: 1.2 }], ['Rozłożony, 180 cm', { w: 1.8 }]]), finish(['Biały', 'Dąb', 'Czarnobrąz'], TABLE)])
add('lerhamn', [model([['74 × 74 cm', 74, 74, 75], ['118 × 74 cm', 118, 74, 75]], 'Rozmiar'), finish(['Sosna', 'Biały', 'Czarnobrąz'], TABLE)])
add('melltorp', [model([['75 × 75 cm', 75, 75, 74], ['125 × 75 cm', 125, 75, 74]], 'Rozmiar')])
add('docksta', [finish(['Biały', 'Czarny'], TABLE)])
add('stefan', [finish(['Czarnobrąz', 'Sosna', 'Biały'], ['seat', 'legs'])])
add('odger', [finish(['Biały', 'Niebieski', 'Ciemnoszary', 'Beżowy', 'Czerwony'], ['seat', 'legs'])])
const CAB = pick('Szafka po stronie', [['Prawej', { p: { cabSide: 'r' } }], ['Lewej', { p: { cabSide: 'l' } }]], (d) => !!d.p.cab && d.p.cab !== 2)
add('micke', [widths([73, 105, 142]), pick('Szuflady', [['Z szafką', { p: { cab: true } }], ['Bez szafki', { p: { cab: false } }]]), CAB, finish(['Biały', 'Czarnobrąz', 'Dąb'], ['top', 'body', 'front'])])
add('lagkapten lagkapten-alex', [widths([120, 140, 200], 'Długość blatu'), pick('Podstawa', [['Nogi ADILS', { p: { cab: false, desc: 'biurko' } }], ['Szafka ALEX', { p: { cab: true, desc: 'biurko z szafką ALEX' } }], ['Dwie szafki ALEX', { p: { cab: 2, desc: 'biurko z dwiema szafkami ALEX' } }]]), CAB, finish(['Biały', 'Czarnobrąz', 'Dąb', 'Szary'], ['top'], 'Blat'), finish(['Biały', 'Ciemnoszary', 'Zielony'], ['body', 'front'], 'Szafki')])
add('markus', [finish(['Ciemnoszary', 'Czarny', 'Szary'], ['fabric'], 'Pokrycie')])

/* ---------- kuchnia METOD ---------- */
const kw = (cm: number[]) => widths(cm, 'Szerokość', (w, d) => ({ layout: fitAll(String(d.p.layout), w) }))
const fitAll = (s: string, w: number) => s.replace(/[lrDjgGzZ]/g, (k) => fitCell(k, w))
const one = (d: Draft) => d.w <= 0.62, two = (d: Draft) => d.w > 0.5
const front = (list: [string, string, string?][]): Choice => ({
  label: 'Fronty', options: list.flatMap(([label, lay, desc]): Option[] => {
    const to = (l: string) => ({ p: { layout: l, ...(desc ? { desc } : {}) } })
    if (lay !== 'D' && lay !== 'G') return [{ label, patch: (d) => to(fitAll(lay, d.w * 100)) }]
    return [{ label: `${label}, jedno skrzydło`, patch: to(lay === 'D' ? 'l' : 'j'), when: one }, { label: `${label}, dwa skrzydła`, patch: to(lay), when: two }]
  }),
})
const KDEPTH = depths([[40, '37 cm (płytka)'], [63, '60 cm']])
const KFRONT = finish(['Biały', 'Szary', 'Ciemnoszary', 'Zielony', 'Dąb', 'Orzech', 'Czarny'], ['front'], 'Kolor frontów')
add('metod-door metod-2door metod-draw', [kw([20, 30, 40, 60, 80]), KDEPTH, front([['Drzwi', 'D', 'szafka stojąca z drzwiami'], ['Drzwi i szuflada', 'd,D*3', 'szafka stojąca, drzwi i szuflada'], ['2 szuflady', 'd,d', 'szafka stojąca, 2 szuflady'], ['3 szuflady', 'd,d*2,d*2', 'szafka stojąca, 3 szuflady'], ['4 szuflady', 'd,d,d,d', 'szafka stojąca, 4 szuflady'], ['Szklane drzwi', 'G', 'szafka stojąca, szklane drzwi'], ['Otwarta', 'p', 'szafka stojąca otwarta']]), STYLE, HANDLES, KFRONT])
add('metod-sink metod-sink2', [kw([60, 80]), pick('Zlew', [['1 komora', { p: { sink: 1 } }], ['2 komory', (d) => ({ w: Math.max(0.8, d.w), p: { sink: 2 } })]]), front([['Drzwi', 'D'], ['Szuflady', 'd,d']]), STYLE, HANDLES, KFRONT])
add('metod-hob metod-hobd', [kw([60, 80]), pick('Płyta', [['Indukcyjna', { p: { hob: 'ind' } }], ['Gazowa', { p: { hob: 'gas' } }]]), front([['Piekarnik i szuflada', 'v*3,d', 'szafka na płytę i piekarnik'], ['2 szuflady', 'd*2,d*2', 'szafka na płytę z szufladami'], ['3 szuflady', 'd,d*2,d*2', 'szafka na płytę, 3 szuflady'], ['Drzwi', 'D', 'szafka na płytę z drzwiami']]), STYLE, HANDLES, KFRONT])
add('metod-dish', [widths([45, 60]), STYLE, HANDLES, KFRONT])
add('metod-corner', [STYLE, HANDLES, KFRONT])
add('metod-wall metod-wall1 metod-wallg', [kw([20, 30, 40, 60, 80]), heights([40, 60, 80, 100]), front([['Drzwi', 'D', 'szafka ścienna z drzwiami'], ['Szklane drzwi', 'G', 'szafka ścienna, szklane drzwi'], ['Klapa', 'u', 'szafka ścienna z klapą'], ['Dwie klapy', 'u,u', 'szafka ścienna, 2 klapy'], ['Otwarta', 'p', 'szafka ścienna otwarta']]), STYLE, HANDLES, KFRONT])
add('metod-tall metod-tallo metod-tallf', [heights([208, 228, 248]), STYLE, HANDLES, KFRONT], {
  key: 'layout', widths: [40, 60], max: 1, cells: 'lrjgduvmpo', rows: 7, start: 'l*3,l*2', unit: 'słupek',
  presets: [['Dwoje drzwi', 'l*3,l*2'], ['Lodówka', 'l*1.8,l'], ['Piekarnik i mikrofala', 'l*2,m*1.1,v*1.7,d*1.8'], ['Piekarnik i szuflady', 'l*2,v*1.6,d,d'], ['Spiżarnia: drzwi i szuflady', 'l*3,d,d,d'], ['Szkło u góry', 'j*2,l*3']],
})
add('raskog', [finish(['Niebieski', 'Biały', 'Czarny', 'Czerwony', 'Zielony'], ['body'])])
add('vadholma', [pick('Blat', [['Z miejscem do siedzenia', { p: { overhang: 0.2 } }], ['Bez wysunięcia', { p: { overhang: 0.02 } }]]), finish(['Dąb', 'Czarny', 'Biały'], ['top'], 'Kolor blatu'), finish(['Czarny', 'Biały', 'Dąb'], BODY, 'Korpus')])
const METAL = pick('Wykończenie', [['Chrom', { c: { metal: '#d9dcde' } }], ['Stal', { c: { metal: '#c6c8c9' } }], ['Czarne', { c: { metal: '#26282a' } }], ['Mosiądz', { c: { metal: '#b99a63' } }]])
add('almaren brogrund brogrund-sh', [METAL])

/* ---------- łazienka ---------- */
const sink = (cm: number[]) => widths(cm, 'Szerokość', (w) => ({ basins: w > 110 ? 2 : 1 })), BASINS = pick('Umywalka', [['Jedna', { p: { basins: 1 } }], ['Dwie', { p: { basins: 2 } }]], (d) => d.w > 1)
const VFRONT = pick('Fronty szafki', [['2 szuflady', { p: { layout: 'd,d' } }], ['1 szuflada', { p: { layout: 'd' } }], ['Drzwi', (d) => ({ p: { layout: fitCell('D', d.w * 100) } })], ['4 szuflady', { p: { layout: 'd,d|d,d' } }]])
const VC = finish(['Biały', 'Szary', 'Beżowy', 'Ciemnoszary', 'Dąb', 'Orzech', 'Zielony'], BODY)
add('tannforsen havback', [sink([62, 82, 102, 122]), BASINS, VFRONT, STYLE, HANDLES, VC])
add('angsjon', [sink([62, 82, 102]), BASINS, VFRONT, STYLE, HANDLES, VC])
add('enhet-v', [kw([44, 64]), pick('Fronty szafki', [['Drzwi', (d) => ({ p: { layout: fitCell('D', d.w * 100) } })], ['Szuflady', { p: { layout: 'd,d' } }], ['Otwarta', { p: { layout: 'o' } }]]), HANDLES, VC])
add('enhet-hi', [model([['30 × 32 × 180 cm', 30, 32, 180], ['40 × 17 × 150 cm', 40, 17, 150]], 'Rozmiar'), pick('Układ', [['Drzwi i wnęka', { p: { layout: 'l*2,o,l*2' } }], ['Pełne drzwi', { p: { layout: 'l' } }], ['Drzwi u góry', { p: { layout: 'l,p' } }], ['Drzwi na dole', { p: { layout: 'p,l' } }], ['Otwarta', { p: { layout: 'p' } }]]), HANDLES, VC])
add('godmorgon-m', [widths([60, 80, 100]), pick('Drzwi', [['Dwoje', { p: { layout: 'z|z' } }], ['Jedne', { p: { layout: 'z' } }]]), finish(['Biały', 'Szary', 'Dąb'], ['body'], 'Korpus')])
const FRAME = pick('Rama', [['Czarna', { c: { handle: BLACK } }], ['Biała', { c: { handle: '#f1f1ee' } }], ['Złota', { c: { handle: '#d0b27a' } }], ['Dąb', { c: { handle: OAK } }]])
add('lindbyn', [pick('Średnica', [60, 80, 110].map((w) => [`${w} cm`, { w: w / 100, h: w / 100 }])), FRAME])
add('nissedal', [model([['40 × 150 cm', 40, 3, 150], ['65 × 65 cm', 65, 3, 65], ['65 × 150 cm', 65, 3, 150]], 'Rozmiar'), FRAME])

/* ---------- światło i dodatki ---------- */
const SHADE = finish(['Biały', 'Beżowy', 'Ciemnoszary', 'Czarny'], ['shade'], 'Klosz')
add('regolit', [SHADE])
add('hektar', [model([['Mała, 22 cm', 22, 22, 70], ['Duża, 47 cm', 47, 47, 90]], 'Rozmiar'), SHADE])
add('hektar-f', [SHADE])
add('stoense', [model([['133 × 195 cm', 133, 195, 2, { round: false }], ['170 × 240 cm', 170, 240, 2, { round: false }], ['200 × 300 cm', 200, 300, 2, { round: false }], ['Okrągły, 130 cm', 130, 130, 2, { round: true }]], 'Rozmiar'), finish(['Szary', 'Beżowy', 'Ciemnoszary', 'Niebieski', 'Zielony', 'Czerwony'], ['fabric', 'front'], 'Kolor')])
add('fejka', [model([['Mała, 90 cm', 40, 40, 90], ['Duża, 140 cm', 60, 60, 140]], 'Rozmiar'), pick('Roślina', [['Liściasta', { p: { kind: 'leafy' } }], ['Sansewieria', { p: { kind: 'snake' } }]])])

export const VARIANTS = V
export const variantsOf = (ref: string): Variants | undefined => V[ref]

/* ---------- stan i zmiany ---------- */
export function draftOf(it: Pick<Item, 'ref' | 'w' | 'd' | 'h' | 'p' | 'colors'>): Draft {
  const r = resolve(it.ref)
  const raw = itemParams(it), p: Params = { ...(r.gen === 'vanity' ? { layout: 'd,d', basins: it.w > 1.1 ? 2 : 1 } : r.gen === 'bed' ? { legs: 0.1 } : {}), ...raw }
  if (raw.gl && raw.layout) Object.assign(p, { layout: bakeHinge(String(raw.layout), raw.hinge, true), gl: false, hinge: '' })
  return { ref: it.ref, w: it.w, d: it.d, h: it.h, p, colors: { ...Object.fromEntries(Object.entries(r.slots).map(([k, s]) => [k, s[1]])), ...it.colors } }
}
export function applyOption(d: Draft, o: Option): Draft {
  const x = typeof o.patch === 'function' ? o.patch(d) : o.patch
  return { ref: d.ref, w: x.w ?? d.w, d: x.d ?? d.d, h: x.h ?? d.h, p: { ...d.p, ...x.p }, colors: { ...d.colors, ...x.c } }
}
const DEF: Params = { handle: 'bar', style: 'flat', side: 1, cabSide: 'r', kind: 'leafy' }
const bare = (k: string, v: unknown) => (v === undefined || v === null || v === false || v === 0 || v === '' || v === DEF[k] ? '' : v === true ? '1' : String(v))
/** Czy opcja opisuje obecny stan mebla (jej wybranie nic nie zmienia). */
export function isChosen(d: Draft, o: Option) {
  const x = applyOption(d, o), near = (a: number, b: number) => Math.abs(a - b) < 0.006
  return near(x.w, d.w) && near(x.d, d.d) && near(x.h, d.h) && Object.keys(x.colors).every((k) => x.colors[k] === d.colors[k]) && Object.keys(x.p).every((k) => k === 'desc' || bare(k, x.p[k]) === bare(k, d.p[k]))
}

/** Korpusy mebla: szerokości w cm, wysokości rzędów w cm. */
export function framesOf(d: Draft, f: Frames): Col[] {
  if (f.grid) {
    const cols = d.p.cols ?? 1, rows = d.p.rows ?? 1, has = d.p.fill ? parseLayout(String(d.p.fill)) : []
    return Array.from({ length: cols }, (_, i) => ({ w: f.grid!.step, rows: Array.from({ length: rows }, (_, j) => ({ k: has[i]?.rows[j]?.k ?? 'o', v: f.grid!.step })) }))
  }
  const W = d.w * 100, H = d.h * 100, raw = d.p.layout ? parseLayout(bakeHinge(String(d.p.layout), d.p.hinge, d.p.gl)) : null, near = (w: number) => f.widths.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))
  let cols: Col[] = []
  if (raw) {
    const sum = raw.reduce((s, c) => s + c.w, 0)
    cols = raw.map((c) => fitCol(c, near((W * c.w) / sum)))
  }
  if (!raw || Math.abs(cols.reduce((s, c) => s + c.w, 0) - W) > 3) { // mebel bez opisanego układu: jak najszersze korpusy
    const kind = raw?.[0] ?? parseLayout(f.start)[0]
    cols = []
    for (let rest = W; rest > Math.min(...f.widths) - 3 && cols.length < f.max;) { const w = [...f.widths].sort((a, b) => b - a).find((x) => x <= rest + 3)!; cols.push(fitCol(kind, w)); rest -= w }
    if (!cols.length) cols = [fitCol(kind, near(W))]
  }
  return cols.map((c) => scaleRows(c, H))
}
export function withFrames(d: Draft, f: Frames, cols: Col[]): Draft {
  if (f.grid) return { ...d, p: { ...d.p, fill: cols.some((c) => c.rows.some((r) => r.k !== 'o')) ? cols.map((c) => c.rows.map((r) => r.k).join(',')).join('|') : '' } }
  return { ...d, w: cols.reduce((s, c) => s + c.w, 0) / 100, p: { ...d.p, layout: formatLayout(cols), hinge: '', gl: false, ...(f.desc ? { desc: f.desc(cols) } : {}) } }
}

/** Nowe miejsce mebla po zmianie wymiarów: plecy i bok dosunięte do ściany zostają przy niej, a lampa przy suficie. */
export function placeResized(p: Project, it: Item, w: number, d: number, h: number): Pick<Item, 'x' | 'y' | 'z' | 'w' | 'd' | 'h'> {
  const room = g.roomAt(p.rooms, it), mount = resolve(it.ref).mount
  const touch = (k: number) => !!room && !g.pointInPoly(g.add(it, g.front(it.rot + (k * Math.PI) / 2), (k % 2 ? it.w : it.d) / 2 + 0.03), room.corners)
  const back = touch(2) || mount === 'wall', fr = touch(0), right = touch(1), left = touch(3), sx = right === left ? 0 : left ? 1 : -1, sz = back ? 1 : fr ? -1 : 0
  const q = g.add(g.add(it, g.front(it.rot + Math.PI / 2), (sx * (w - it.w)) / 2), g.front(it.rot), (sz * (d - it.d)) / 2)
  return { x: q.x, z: q.z, y: mount === 'ceiling' ? Math.max(0, it.y + it.h - h) : it.y, w, d, h }
}
/** Zapisuje konfigurację w meblu; przy meblu zostaje tylko to, co różni się od katalogu. */
export function saveDraft(p: Project, it: Item, d: Draft) {
  const base = resolve(it.ref), own: Params = {}, colors: Record<string, string> = {}
  for (const [k, v] of Object.entries(d.p)) if (JSON.stringify(v) !== JSON.stringify(base.p[k]) && !(base.p[k] === undefined && (v === '' || v === undefined))) own[k] = v
  for (const [k, v] of Object.entries(d.colors)) if (v !== base.slots[k]?.[1] || it.colors?.[k]) colors[k] = v
  Object.assign(it, placeResized(p, it, d.w, d.d, d.h))
  if (Object.keys(own).length) it.p = own; else delete it.p
  if (Object.keys(colors).length) it.colors = colors; else delete it.colors
}
