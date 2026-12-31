import polygonClipping from 'polygon-clipping'
import { resolve } from '../catalog/items'
import { doorZone, footprint } from './checks'
import * as g from './geometry'
import type { Hall, HallFront, HallKind, HallMod, HallOver, HallTop, Item, Project, Vec2 } from './types'
import { uid } from './types'

/* Kreator zabudowy przedpokoju: szafy, siedzisko z wieszakiem, szafki na buty i nadstawki w jednym ciągu przy ścianie. */

type Opt = [string, string]
export interface HallSpec { label: string; w: number; min: number; max: number; tall?: boolean; looks?: Opt[]; overs?: HallOver[] }
export const HALL_MODS: Record<HallKind, HallSpec> = {
  ward: { label: 'Szafa z drzwiami', w: 0.9, min: 0.3, max: 1.2, tall: true, looks: [['full', 'Pełne'], ['mirror', 'Lustro'], ['glass', 'Szkło']] },
  slide: { label: 'Szafa przesuwna', w: 1.8, min: 1.2, max: 3.6, tall: true, looks: [['mix', 'Z lustrem'], ['full', 'Pełne'], ['mirror', 'Same lustra']] },
  shelf: { label: 'Regał otwarty', w: 0.4, min: 0.2, max: 1.2, tall: true },
  seat: { label: 'Siedzisko', w: 1, min: 0.5, max: 2.4, looks: [['drawer', 'Szuflady'], ['open', 'Półka na buty'], ['door', 'Drzwiczki'], ['none', 'Bez siedziska']], overs: ['hooks', 'mirror', 'panel', 'none'] },
  shoe: { label: 'Szafka na buty', w: 0.7, min: 0.4, max: 1.2, overs: ['mirror', 'hooks', 'panel', 'none'] },
  chest: { label: 'Komoda', w: 0.8, min: 0.4, max: 1.6, looks: [['drawer', 'Szuflady'], ['door', 'Drzwiczki']], overs: ['mirror', 'hooks', 'panel', 'none'] },
  filler: { label: 'Blenda', w: 0.05, min: 0.02, max: 0.3, tall: true },
  gap: { label: 'Przerwa', w: 0.9, min: 0.05, max: 6 },
}
export const HALL_OVERS: Record<HallOver, string> = { hooks: 'Panel z wieszakiem', mirror: 'Panel z lustrem', panel: 'Sam panel', none: 'Goła ściana' }
export const HALL_TOPS: Record<HallTop, string> = { door: 'Drzwiczki', lift: 'Klapa', open: 'Półka', none: 'Brak' }

export const SEAT_H = 0.47, CHEST_H = 0.85, SHOE_H = 1.05
export const hallSum = (m: { w: number }[] = []) => m.reduce((s, x) => s + x.w, 0)
export const lookOf = (m: HallMod) => m.look ?? HALL_MODS[m.t].looks?.[0][0] ?? ''
export const overOf = (m: HallMod): HallOver => m.over ?? HALL_MODS[m.t].overs?.[0] ?? 'none'
export const topOf = (k: Hall, m: HallMod): HallTop => (k.top === 'none' ? 'none' : m.top ?? (m.t === 'filler' ? 'none' : k.top))
export const depthOf = (k: Hall, m: HallMod) => m.d ?? (m.t === 'shoe' ? Math.min(0.3, k.d) : k.d)
/** Wysokość części stojącej na podłodze. */
export const lowOf = (m: HallMod) => (m.t === 'seat' ? (lookOf(m) === 'none' ? 0 : SEAT_H) : m.t === 'shoe' ? SHOE_H : m.t === 'chest' ? CHEST_H : 0)
/** Moduł z jednymi drzwiami, którym można wybrać stronę zawiasów. */
export const hallHinge = (m: HallMod, k?: Hall) => (k?.levels?.length ? (m.t === 'ward' || m.t === 'shelf') && m.w <= 0.62 && tiers(k, m, k.h).some((x) => x.f === 'door' || x.f === 'glass') : m.t === 'ward' && m.w <= 0.62 && lookOf(m) !== 'mirror')

export const defaultHall = (wallId: string): Hall => ({ wallId, from: 0, mods: [], h: 2.1, d: 0.6, top: 'door', front: '#f4f4f1', body: '#f4f4f1', panel: 'wood:#c9a477', panelStyle: 'slats', fabric: '#8d9296', metal: '#26282a', handle: 'bar' })

/** Wysokości: szafy przycięte do sufitu i to, co zostaje na nadstawki. */
export function hallLevels(k: Hall, ceiling: number) {
  const h = Math.min(k.h, ceiling - 0.02), topH = Math.min(k.topH ?? 9, ceiling - h - 0.01)
  return { h, topH, top: k.top !== 'none' && topH >= 0.15 }
}

export const HALL_FRONTS: Record<HallFront, string> = { door: 'Drzwi', drawer: 'Szuflady', mirror: 'Lustro', glass: 'Szkło', lift: 'Klapa', shelf: 'Otwarte półki', rail: 'Drążek (otwarte)', join: 'Razem z niższym' }
export const LEVEL_NAMES: Record<number, string[]> = { 1: ['Cała wysokość'], 2: ['Dół', 'Góra'], 3: ['Dół', 'Środek', 'Góra'] }
/** Domyślny podział szafy o wysokości h na n poziomów: szuflady na dole, drążek w środku, krótkie drzwi u góry. */
export const defaultLevels = (n: number, h: number): number[] | undefined => (n === 3 ? [0.5, Math.max(0.4, Math.round((h - 0.95) * 100) / 100)] : n === 2 ? [Math.round(h * 50) / 100] : undefined)

const MIN_LEVEL = 0.2
/** Granice poziomów nad podłogą, z podłogą i wierzchem szafy. Poziomy, które się nie mieszczą, znikają. */
export function levelEdges(k: Pick<Hall, 'levels'>, h: number) {
  const out = [0]
  for (const v of (k.levels ?? []).slice(0, 2)) { const y = out[out.length - 1] + Math.max(MIN_LEVEL, v); if (y <= h - MIN_LEVEL + 1e-6) out.push(y) }
  return [...out, h]
}
/** Front poziomu i w module: wybrany albo wynikający z rodzaju modułu. */
export function frontOf(m: HallMod, i: number, n: number): HallFront {
  const own = m.lv?.[i]
  if (own && !(i === 0 && own === 'join')) return own
  if (m.t === 'shelf') return 'shelf'
  if (n === 3 && i === 0) return 'drawer'
  const look = lookOf(m)
  return look === 'mirror' || look === 'glass' ? look : 'door'
}
/** Poziomy szafy od dołu, z połączonymi sąsiadami. */
export function tiers(k: Hall, m: HallMod, h: number) {
  const ys = levelEdges(k, h), n = ys.length - 1, out: { y0: number; y1: number; f: HallFront }[] = []
  for (let i = 0; i < n; i++) { const f = frontOf(m, i, n); if (f === 'join') out[out.length - 1].y1 = ys[i + 1]; else out.push({ y0: ys[i], y1: ys[i + 1], f }) }
  return out
}
const PLINTH = 0.06
/** Pola korpusu od góry: symbol i wysokość w metrach. */
export function tierCells(k: Hall, m: HallMod, h: number) {
  const one = m.w <= 0.62, sym: Record<string, string> = { door: one ? 'l' : 'D', mirror: one ? 'z' : 'Z', glass: one ? 'j' : 'G', lift: 'u', shelf: 'p', rail: 'w' }
  return tiers(k, m, h).flatMap(({ y0, y1, f }) => {
    const v = y1 - Math.max(PLINTH, y0), n = f === 'drawer' ? Math.max(1, Math.round(v / 0.24)) : 1
    return Array.from({ length: n }, () => ({ k: f === 'drawer' ? 'd' : sym[f], v: v / n }))
  }).reverse()
}
/** Dół szafki na górnym poziomie nad siedziskiem, szafką na buty lub komodą; null, gdy jej nie ma. */
export function hiEdge(k: Hall, m: HallMod, h: number) {
  const ys = levelEdges(k, h), y = ys[ys.length - 2]
  return HALL_MODS[m.t].overs && m.hi && m.hi !== 'none' && ys.length > 2 && y >= lowOf(m) + 0.5 ? y : null
}

/** Ile miejsca jest od ściany do przeciwległej, w punkcie u. */
export function roomDepth(e: g.Edge, u: number) {
  const o = g.add(g.add(e.a, e.dir, u), e.n, -0.001), c = e.room.corners
  let best = Infinity
  for (let i = 0; i < c.length; i++) {
    const a = c[i], s = g.sub(c[(i + 1) % c.length], a), den = -e.n.x * s.z + e.n.z * s.x
    if (Math.abs(den) < 1e-9) continue
    const q = g.sub(a, o), t = (q.x * s.z - q.z * s.x) / den, v = (q.x * -e.n.z + q.z * e.n.x) / den
    if (t > 1e-6 && v >= -1e-9 && v <= 1 + 1e-9) best = Math.min(best, t + 0.001)
  }
  return best
}

/** Głębokość, przy której przed szafami zostaje przejście. */
export function goodDepth(e: g.Edge) {
  const room = Math.min(...[0.1, 0.3, 0.5, 0.7, 0.9].map((k) => roomDepth(e, e.len * k)))
  return Math.max(0.35, Math.min(0.6, Math.floor((room - 0.9) * 20 + 1e-6) / 20))
}

/** Odcinki ściany, przy których mebel o głębokości d stanąłby przed innymi drzwiami w pokoju albo na torze ich skrzydeł. */
export function doorBlocks(p: Project, e: g.Edge, d: number) {
  const edges = g.allEdges(p), zones: Vec2[][] = p.openings.flatMap((o) => doorZone(p, edges, o))
  for (const f of g.roomEdges(e.room)) if (f.id !== e.id) for (const c of g.cutsOn(p.openings, edges, f)) {
    if (c.y0 > 0.1) continue
    const at = (u: number, z: number) => g.add(g.add(f.a, f.dir, u), f.n, -z)
    zones.push([at(c.u0 - 0.06, 0), at(c.u1 + 0.06, 0), at(c.u1 + 0.06, 0.6), at(c.u0 - 0.06, 0.6)])
  }
  const strip: [number, number][] = [[0, 0.01], [e.len, 0.01], [e.len, d], [0, d]], out: { u0: number; u1: number }[] = []
  for (const z of zones) {
    const local = z.map((q) => { const v = g.sub(q, e.a); return [g.dot(v, e.dir), -g.dot(v, e.n)] as [number, number] })
    if (Math.max(...local.map((q) => q[1])) < 0.02 || Math.min(...local.map((q) => q[1])) > d - 0.01) continue
    for (const [ring] of polygonClipping.intersection([local], [strip])) { const us = ring.map((q) => q[0]), u0 = Math.min(...us), u1 = Math.max(...us); if (u1 - u0 > 0.01) out.push({ u0, u1 }) }
  }
  return out
}

const FLAT = new Set(['rug', 'curtain', 'blind', 'picture', 'inst', 'wallpanel'])
/** Najdłuższy wolny odcinek ściany: bez drzwi, okien na wysokości szaf i mebli, które już tam stoją. */
export function hallSpan(p: Project, e: g.Edge, k: Pick<Hall, 'h' | 'd'>, group?: string) {
  const busy = g.cutsOn(p.openings, g.allEdges(p), e).filter((c) => c.y0 < k.h - 0.01).map((c) => ({ u0: c.u0 - 0.08, u1: c.u1 + 0.08 })) // opaska drzwi
  busy.push(...doorBlocks(p, e, k.d))
  for (const it of p.items) {
    const r = resolve(it.ref)
    if ((group && it.group === group) || r.mount === 'ceiling' || FLAT.has(r.gen) || it.y > k.h - 0.02) continue
    const pts = footprint(it).flat().map((q) => { const v = g.sub(q, e.a); return { u: g.dot(v, e.dir), z: -g.dot(v, e.n) } })
    if (Math.max(...pts.map((q) => q.z)) < 0.01 || Math.min(...pts.map((q) => q.z)) > k.d - 0.01) continue
    busy.push({ u0: Math.min(...pts.map((q) => q.u)), u1: Math.max(...pts.map((q) => q.u)) })
  }
  let best = { u0: 0, u1: 0 }, u = 0
  for (const c of [...busy.sort((a, b) => a.u0 - b.u0), { u0: e.len, u1: e.len }]) { const to = Math.min(c.u0, e.len); if (to - u > best.u1 - best.u0) best = { u0: u, u1: to }; u = Math.max(u, c.u1) }
  // przy drzwiach i meblach pełne centymetry, przy rogach co do milimetra
  if (best.u0 > 0) best.u0 = Math.ceil(best.u0 * 100 - 1e-6) / 100
  if (best.u1 < e.len) best.u1 = Math.floor(best.u1 * 100 + 1e-6) / 100
  return best
}

export interface HallOpts { ward: boolean; slide: boolean; seat: boolean; shoe: boolean; chest: boolean; shelf: boolean }
/** Dobiera moduły do długości: najpierw najmniejsze szerokości, potem reszta miejsca trafia do szaf. */
export function hallLayout(len: number, o: HallOpts, flip = false): HallMod[] {
  const L = Math.floor(len * 1000) / 1000
  const least: Partial<Record<HallKind, [number, number]>> = { ward: [0.45, 1], slide: [1.2, 2], seat: [0.6, 1.1], shoe: [0.5, 0.8], chest: [0.6, 1], shelf: [0.25, 0.4] }
  const got: HallMod[] = []
  let rest = L
  for (const t of ['slide', 'ward', 'seat', 'shoe', 'chest', 'shelf'] as const) if (o[t] && rest >= least[t]![0] - 1e-6) { got.push({ t, w: least[t]![0] }); rest -= least[t]![0] }
  for (let n = 0; n < 8 && rest > 1e-6; n++) { // po równo, aż do wygodnych szerokości
    const open = got.filter((m) => m.w < least[m.t]![1] - 1e-6)
    if (!open.length) break
    const part = rest / open.length
    for (const m of open) { const add = Math.min(part, least[m.t]![1] - m.w); m.w += add; rest -= add }
  }
  if (rest > 1e-6 && (o.ward || o.slide)) {
    const main = got.find((m) => m.t === (o.slide ? 'slide' : 'ward'))
    if (main) {
      const total = main.w + rest, n = Math.max(1, Math.ceil(total / (main.t === 'slide' ? 3 : 1.1) - 0.01))
      got.splice(got.indexOf(main), 1, ...Array.from({ length: n }, () => ({ t: main.t, w: total / n })))
      rest = 0
    }
  }
  // pełne centymetry, a reszta w najszerszym module
  if (got.length) {
    const sum = hallSum(got), wide = got.reduce((a, b) => (b.w > a.w + 1e-6 ? b : a))
    for (const m of got) m.w = Math.floor(m.w * 100 + 1e-6) / 100
    wide.w = Math.round((wide.w + sum - hallSum(got)) * 1000) / 1000
  }
  // szafy z jednej strony, część otwarta bliżej wejścia
  const order: HallKind[] = ['slide', 'ward', 'shelf', 'chest', 'shoe', 'seat'], out = got.sort((a, b) => order.indexOf(a.t) - order.indexOf(b.t))
  return flip ? out.reverse() : out
}

/** Koniec odcinka, który zajmuje zabudowa: do najbliższych drzwi albo mebla, a gdy ma przerwy – do końca ściany. */
export function hallEnd(p: Project, e: g.Edge, k: Hall, group?: string) {
  const s = hallSpan(p, e, k, group)
  return k.mods.some((m) => m.t === 'gap') || k.from < s.u0 - 1e-6 || k.from >= s.u1 ? e.len : s.u1
}

/** Czy drzwi wejściowe są bliżej początku ściany: wtedy siedzisko trafia na lewą stronę. */
export function entryLeft(p: Project, e: g.Edge) {
  const o = p.openings.find((q) => q.type.startsWith('door-entry') && e.room.corners.some((c) => c.wall.id === q.wallId)), d = o && g.findEdge(p, o.wallId)
  return !!d && g.dist(g.add(d.a, d.dir, o.offset), e.a) < g.dist(g.add(d.a, d.dir, o.offset), e.b)
}

/** Rozciąga lub zwęża moduły, żeby wypełniły odcinek. */
export function hallStretch(mods: HallMod[], len: number): HallMod[] {
  const out = mods.filter((m) => m.t !== 'filler').map((m) => ({ ...m })), flex = out.filter((m) => m.t !== 'gap')
  for (let n = 0; n < 8; n++) {
    const diff = len - hallSum(out), open = flex.filter((m) => (diff > 0 ? m.w < HALL_MODS[m.t].max - 1e-6 : m.w > HALL_MODS[m.t].min + 1e-6))
    if (Math.abs(diff) < 1e-6 || !open.length) break
    for (const m of open) m.w = Math.max(HALL_MODS[m.t].min, Math.min(HALL_MODS[m.t].max, m.w + diff / open.length))
  }
  const rest = len - hallSum(out)
  return rest > 0.02 ? [...out, rest > 0.3 ? { t: 'ward', w: Math.min(rest, 1.2) } : { t: 'filler', w: rest }] : out
}

export const slideLayout = (w: number, look: string) => Array.from({ length: Math.max(2, Math.round(w / 0.95)) }, (_, i) => (look === 'mirror' || (look === 'mix' && i % 2) ? 'z' : 'l')).join('|')
const rows = (h: number, step: number) => Array(Math.max(2, Math.round(h / step))).fill('o').join(',')

export function hallItems(p: Project, k: Hall, group: string): Item[] {
  const e = g.findEdge(p, k.wallId)
  if (!e) return []
  const out: Item[] = [], lv = hallLevels(k, e.room.height), inward = { x: -e.n.x, z: -e.n.z }, rot = g.rotFacing(inward)
  const place = (ref: string, u: number, w: number, d: number, h: number, y = 0, x: Partial<Item> = {}, off = d / 2 + 0.003) => {
    const q = g.add(g.add(e.a, e.dir, u), inward, off)
    out.push({ id: uid(), ref, x: q.x, z: q.z, y, rot, w, d, h, group, ...x })
  }
  const style = { handle: k.handle, ...(k.style === 'shaker' ? { style: 'shaker' } : {}) }
  const colors = { front: k.front, body: k.body, handle: k.metal }, topColors = { front: k.frontTop ?? k.front, body: k.frontTop ?? k.body, handle: k.metal }
  let u = k.from
  for (const m of k.mods) {
    const c = u + m.w / 2, d = depthOf(k, m), look = lookOf(m), hinge = m.hinge && hallHinge(m, k) ? { hinge: m.hinge } : {}
    u += m.w
    if ((m.t === 'ward' || m.t === 'shelf') && levelEdges(k, lv.h).length > 2) {
      const layout = tierCells(k, m, lv.h).map((r) => `${r.k}*${Math.round(r.v * 1000) / 1000}`).join(',')
      place(m.t === 'ward' ? 'std-h-ward' : 'std-h-open', c, m.w, d, lv.h, 0, { colors, p: { layout, ...style, ...hinge } })
    } else if (m.t === 'ward') {
      const one = m.w <= 0.62, layout = look === 'mirror' ? (one ? 'z' : 'z|z') : look === 'glass' ? (one ? 'g' : 'G') : one ? 'l' : 'D'
      place('std-h-ward', c, m.w, d, lv.h, 0, { colors, p: { layout, ...style, ...(look === 'mirror' ? { handle: 'none' } : {}), ...(look === 'glass' && one ? { gl: true } : {}), ...hinge } })
    } else if (m.t === 'slide') place('std-h-slide', c, m.w, d, lv.h, 0, { colors, p: { layout: slideLayout(m.w, look), ...style, handle: 'none' } })
    else if (m.t === 'shelf') place('std-h-open', c, m.w, d, lv.h, 0, { colors: { body: k.body, front: k.front }, p: { layout: rows(lv.h, 0.36) } })
    else if (m.t === 'filler') place('std-h-filler', c, m.w, d, lv.h, 0, { colors: { front: k.front } })
    else if (m.t === 'shoe') place('std-h-shoe', c, m.w, d, SHOE_H, 0, { colors: { ...colors, body: k.body }, p: style })
    else if (m.t === 'chest') place('std-h-chest', c, m.w, d, CHEST_H, 0, { colors, p: { ...style, layout: look === 'door' ? (m.w > 0.62 ? 'D' : 'l') : m.w > 1.1 ? 'd,d,d|d,d,d' : 'd,d,d' } })
    else if (m.t === 'seat' && look !== 'none') {
      const n = Math.max(1, Math.round(m.w / 0.7)), cell = look === 'open' ? 'o' : look === 'door' ? 'l' : 'd'
      place('std-h-seat', c, m.w, d, SEAT_H, 0, { colors: { ...colors, fabric: k.fabric }, p: { ...style, layout: Array(n).fill(cell).join('|') } })
    }
    // to, co nad niską częścią: panel aż do nadstawek
    const over = overOf(m), y = lowOf(m), hi = hiEdge(k, m, lv.h), room = (hi ?? lv.h) - y
    if (HALL_MODS[m.t].overs && over !== 'none' && room > 0.3) {
      place(k.led ? 'std-h-panel-led' : 'std-h-panel', c, m.w, 0.11, room, y, { colors: { body: k.panel, handle: k.metal }, p: { kind: k.panelStyle, hooks: over === 'hooks' ? Math.max(0.15, Math.min(room - 0.2, 1.68 - y)) : 0 }, ...(over === 'hooks' ? {} : { name: k.led ? 'Panel ścienny z oświetleniem' : 'Panel ścienny' }), ...(k.led ? { on: true } : {}) })
      const mh = Math.min(room - 0.24, 1.3), mw = Math.min(m.w - 0.16, 0.9)
      if (over === 'mirror' && mh > 0.3 && mw > 0.2) place('std-mirror-f', c, mw, 0.02, mh, y + Math.min(0.14, (room - mh) / 2), { colors: { handle: k.metal } }, 0.045)
    }
    const top = topOf(k, m), cab = (kind: HallTop, y0: number, h0: number) => {
      const top = kind, n = Math.max(1, Math.ceil(m.w / (top === 'lift' ? 1 : 1.2) - 0.01)), w = m.w / n
      for (let i = 0; i < n; i++) place('std-h-top', u - m.w + (i + 0.5) * w, w, k.d, h0, y0, { colors: topColors, p: { ...style, layout: top === 'open' ? 'o' : top === 'lift' ? 'u' : w > 0.62 ? 'D' : 'l', ...(top === 'door' && w <= 0.62 && m.hinge ? { hinge: m.hinge } : {}) } })
    }
    if (hi !== null) cab(m.hi!, hi, lv.h - hi)
    if (lv.top && top !== 'none') cab(top, lv.h, lv.topH)
  }
  return out
}

export function hallWarnings(p: Project, k: Hall): string[] {
  const e = g.findEdge(p, k.wallId), out: string[] = []
  if (!e) return ['Nie ma już ściany, przy której stała zabudowa. Wskaż nową.']
  const lv = hallLevels(k, e.room.height), cuts = g.cutsOn(p.openings, g.allEdges(p), e), over = k.from + hallSum(k.mods) - e.len
  if (over > 0.004) out.push(`Zabudowa jest za długa o ${Math.ceil(over * 100)} cm.`)
  let u = k.from, blocked = false, high = false, narrow = Infinity, thin = false, side = false
  for (const m of k.mods) {
    const a = u + 0.01, b = u + m.w - 0.01, hit = cuts.filter((c) => c.u0 < b && c.u1 > a), d = depthOf(k, m), wall = HALL_MODS[m.t].tall || overOf(m) !== 'none' ? lv.h : lowOf(m)
    if (m.t !== 'gap' && hit.some((c) => c.y0 < wall - 0.01)) blocked = true
    if (lv.top && topOf(k, m) !== 'none' && hit.some((c) => c.y1 > lv.h + 0.01 && c.y0 < lv.h + lv.topH)) high = true
    if (m.t !== 'gap' && (HALL_MODS[m.t].tall || lowOf(m))) for (const v of [a, (a + b) / 2, b]) if (v > 0 && v < e.len) narrow = Math.min(narrow, roomDepth(e, v) - d)
    if (m.t !== 'gap' && (HALL_MODS[m.t].tall || lowOf(m)) && doorBlocks(p, e, d).some((c) => c.u0 < b && c.u1 > a)) side = true
    if ((m.t === 'ward' || m.t === 'slide') && d < 0.5) thin = true
    u += m.w
  }
  if (blocked) out.push('Zabudowa zasłania drzwi lub okno. Wstaw w tym miejscu przerwę.')
  if (side) out.push('Zabudowa stoi przed drzwiami na innej ścianie albo na torze ich otwierania. Odsuń ją lub zmniejsz głębokość.')
  if (high) out.push('Nadstawki zachodzą na drzwi lub okno. Podnieś wysokość szaf albo wyłącz nadstawkę nad tym modułem.')
  if (k.top !== 'none' && !lv.top) out.push('Nadstawki nie zmieszczą się pod sufitem. Obniż wysokość szaf.')
  if (narrow < 0.8) out.push(narrow <= 0 ? 'Zabudowa jest głębsza niż pomieszczenie.' : `Przed zabudową zostaje tylko ${Math.round(narrow * 100)} cm. Zmniejsz głębokość, wygodne przejście ma co najmniej 90 cm.`)
  if ((k.levels?.length ?? 0) > levelEdges(k, lv.h).length - 2) out.push('Poziomy szafy nie mieszczą się w jej wysokości. Obniż dolny albo środkowy.')
  if (thin) out.push('Przy głębokości poniżej 50 cm ubrania wiesza się przodem, na wysuwanym drążku.')
  return out
}
