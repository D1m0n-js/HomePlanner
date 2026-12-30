import * as g from './geometry'
import type { Item, Kitchen, KitchenArm, KitchenKind, KitchenMod, KitchenUpper, Project, UpperKind } from './types'
import { uid } from './types'

/* Kreator kuchni: z listy modułów powstają szafki, wspólny blat, szafki górne, okap i bateria. */

export const MODS: Record<KitchenKind, { label: string; w: number; min: number; max: number; tall?: boolean; name?: string; ref: string; p?: Record<string, unknown> }> = {
  draw: { label: 'Szuflady', w: 0.6, min: 0.3, max: 1.2, ref: 'std-k-draw' },
  door: { label: 'Szafka z drzwiami', w: 0.6, min: 0.2, max: 1.2, ref: 'std-k-base' },
  open: { label: 'Szafka otwarta', w: 0.4, min: 0.2, max: 1.2, ref: 'std-k-base', name: 'Szafka otwarta z półką', p: { layout: 'o,o' } },
  cargo: { label: 'Cargo', w: 0.3, min: 0.15, max: 0.45, ref: 'std-k-base', name: 'Szafka cargo', p: { layout: 'd' } },
  sink: { label: 'Zlewozmywak', w: 0.6, min: 0.45, max: 1.2, ref: 'std-k-sink', name: 'Szafka ze zlewozmywakiem', p: { white: false } },
  dish: { label: 'Zmywarka', w: 0.6, min: 0.45, max: 0.6, ref: 'std-k-base', name: 'Zmywarka w zabudowie', p: { dish: true } },
  hob: { label: 'Płyta z piekarnikiem', w: 0.6, min: 0.6, max: 0.9, ref: 'std-k-gas', name: 'Płyta indukcyjna z piekarnikiem', p: { hob: 'ind' } },
  washer: { label: 'Pralka pod blatem', w: 0.6, min: 0.6, max: 0.65, ref: 'std-washer' },
  fridge: { label: 'Lodówka w zabudowie', w: 0.6, min: 0.55, max: 0.9, tall: true, ref: 'std-k-tallf' },
  freefridge: { label: 'Lodówka wolnostojąca', w: 0.6, min: 0.5, max: 0.95, tall: true, ref: 'std-fridge' },
  oven: { label: 'Słupek z piekarnikiem', w: 0.6, min: 0.6, max: 0.6, tall: true, ref: 'std-k-tallo' },
  pantry: { label: 'Słupek spiżarniany', w: 0.4, min: 0.3, max: 0.6, tall: true, ref: 'std-k-tall' },
  filler: { label: 'Blenda', w: 0.05, min: 0.02, max: 0.3, ref: 'std-k-filler' },
  gap: { label: 'Przerwa', w: 0.6, min: 0.05, max: 3, ref: '' },
}

export const UPPERS: Record<UpperKind, { label: string; w: number; min: number; max: number }> = {
  door: { label: 'Szafka z drzwiami', w: 0.6, min: 0.2, max: 1.2 },
  glass: { label: 'Witryna', w: 0.4, min: 0.2, max: 1.2 },
  lift: { label: 'Szafka z klapą', w: 0.6, min: 0.3, max: 1.2 },
  open: { label: 'Półki otwarte', w: 0.4, min: 0.2, max: 1.2 },
  micro: { label: 'Szafka z mikrofalą', w: 0.6, min: 0.5, max: 0.8 },
  hood: { label: 'Okap kominowy', w: 0.6, min: 0.5, max: 0.9 },
  hoodflat: { label: 'Okap w szafce', w: 0.6, min: 0.5, max: 0.9 },
  gap: { label: 'Przerwa', w: 0.3, min: 0.02, max: 6 },
}
/** Co może wisieć w drugim rzędzie. */
export const SECOND: UpperKind[] = ['lift', 'door', 'glass', 'open', 'gap']
/** Czy moduł ma jedne drzwi, którym można wybrać stronę zawiasów. */
export const oneDoor = (m: { t: KitchenKind | UpperKind; w: number }, upper = false) => (upper ? (m.t === 'door' || m.t === 'glass') && m.w <= 0.62 : ['fridge', 'freefridge', 'oven', 'pantry'].includes(m.t) || (m.t === 'door' && m.w <= 0.62))

export const BASE_H = 0.9, TOP_T = 0.038, DEPTH = 0.6, CORNER = 0.95, UPPER_Y = 1.45, UPPER_D = 0.35, HOOD_Y = 1.6
export const sumW = (m: { w: number }[] = []) => m.reduce((s, x) => s + x.w, 0)
export const defaultKitchen = (wallId: string): Kitchen => ({ wallId, from: 0, main: [], upper: true, upperH: 0.72, hood: true, front: '#f4f4f1', body: '#f4f4f1', top: 'wood:#c9a477', metal: '#9a9da0', handle: 'bar' })

/** Ściany po bokach głównej, jeśli tworzą z nią wewnętrzny kąt prosty. */
export function arms(p: Project, wallId: string) {
  const e = g.findEdge(p, wallId)
  if (!e) return {}
  const l = g.edgeAt(e.room, e.i - 1), r = g.edgeAt(e.room, e.i + 1)
  const ok = (a: g.Edge, b: g.Edge) => Math.abs(g.dot(a.dir, b.dir)) < 0.02 && a.dir.x * b.dir.z - a.dir.z * b.dir.x > 0
  return { left: ok(l, e) && l.len > CORNER ? l : undefined, right: ok(e, r) && r.len > CORNER ? r : undefined }
}

/** Najdłuższy odcinek ściany bez drzwi i niskich okien. */
export function freeSpan(p: Project, e: g.Edge) {
  const cuts = g.cutsOn(p.openings, g.allEdges(p), e).filter((c) => c.y0 < BASE_H - 0.06).sort((a, b) => a.u0 - b.u0)
  let best = { u0: 0, u1: 0 }, u = 0
  for (const c of [...cuts, { u0: e.len, u1: e.len }]) { if (c.u0 - u > best.u1 - best.u0) best = { u0: u, u1: c.u0 }; u = Math.max(u, c.u1) }
  return best
}

/** Miejsce na moduły na każdej ścianie zabudowy: początek i długość. */
export function runs(p: Project, k: Kitchen) {
  const e = g.findEdge(p, k.wallId)
  if (!e) return null
  const a = arms(p, k.wallId), left = k.left && a.left, right = k.right && a.right
  const u0 = left ? CORNER : k.from
  return {
    main: { e, u0, room: e.len - u0 - (right ? CORNER : 0), mods: k.main },
    left: left ? { e: left, u0: left.len - CORNER - sumW(k.left), room: left.len - CORNER, mods: k.left! } : undefined,
    right: right ? { e: right, u0: CORNER, room: right.len - CORNER, mods: k.right! } : undefined,
  }
}

const split = (len: number, kind: KitchenKind): KitchenMod[] => {
  if (len < 0.02) return []
  if (len < 0.2) return [{ t: 'filler', w: len }]
  const n = Math.ceil(len / 0.8 - 0.01)
  return Array.from({ length: n }, () => ({ t: kind, w: len / n }))
}

export interface AutoOpts { fridge: boolean; oven: boolean; pantry: boolean; dish: boolean; washer: boolean }
/** Układ ciągu: wysoka zabudowa z boku, zlew obok zmywarki, blat roboczy między zlewem a płytą. */
export function autoLayout(len: number, o: AutoOpts, arm = false): KitchenMod[] {
  if (arm) { const d = o.dish && len >= 0.6 - 1e-6 ? 0.6 : o.dish && len >= 0.45 ? 0.45 : 0; return [...(d ? [{ t: 'dish' as const, w: d }] : []), ...split(len - d, 'draw')] }
  const L = Math.floor(len * 1000) / 1000, must: KitchenKind[] = ['sink', 'hob']
  const opt: KitchenKind[] = [...(o.fridge ? ['fridge' as const] : []), ...(o.dish ? ['dish' as const] : []), ...(o.oven ? ['oven' as const] : []), ...(o.washer ? ['washer' as const] : []), ...(o.pantry ? ['pantry' as const] : [])]
  let used = 0
  const has = new Set<KitchenKind>()
  for (const t of [...must, ...opt]) { let w = MODS[t].w; if (t === 'dish' && used + w > L + 1e-6) w = 0.45; if (used + w <= L + 1e-6) { has.add(t); used += w } }
  const mod = (t: KitchenKind): KitchenMod[] => (has.has(t) ? [{ t, w: MODS[t].w }] : [])
  let rest = L - used
  const midW = Math.min(rest, 1.2), endW = rest - midW > 0.35 ? Math.min(rest - midW, 0.8) : 0
  rest -= midW + endW
  return [...mod('fridge'), ...mod('oven'), ...mod('pantry'), ...split(rest, 'door'), ...mod('washer'), ...mod('sink'), ...mod('dish'), ...split(midW, 'draw'), ...mod('hob'), ...split(endW, 'draw')]
}

/** Wysokości rzędów wiszących: spód i wysokość szafek, przycięte do sufitu. */
export function levels(k: Kitchen, ceiling: number) {
  const y1 = k.upperY ?? UPPER_Y, y2 = y1 + k.upperH, h1 = Math.min(k.upperH, ceiling - y1 - 0.01), h2 = Math.min(k.secondH ?? 0.4, ceiling - y2 - 0.01)
  return { y1, h1, y2, h2, tall: Math.min(y2, ceiling - 0.02), second: !!k.second && h2 >= 0.15 }
}

/** Odcinek ściany, na którym mogą wisieć szafki. Na ramieniu zaczyna się za szafkami ściany głównej. */
export function upperRange(p: Project, k: Kitchen, arm: KitchenArm): { from: number; to: number } | null {
  const r = runs(p, k), q = r?.[arm]
  if (!q) return null
  return { from: arm === 'right' ? UPPER_D + 0.003 : 0, to: arm === 'left' ? q.e.len - UPPER_D - 0.003 : q.e.len }
}

/** Zajęte odcinki szafek wysokich na danej ścianie. */
const tallSpans = (q: { u0: number; mods: KitchenMod[] }) => {
  let u = q.u0
  return q.mods.flatMap((m) => { const s = { u0: u, u1: u + m.w }; u += m.w; return MODS[m.t].tall ? [s] : [] })
}

/** Układ szafek wiszących wynikający z dolnych: szafka nad szafką, okap nad płytą, przerwy przy oknach i słupkach. */
export function autoRow(p: Project, k: Kitchen, arm: KitchenArm, row: 1 | 2): KitchenUpper[] {
  const r = runs(p, k), q = r?.[arm], range = upperRange(p, k, arm)
  if (!r || !q || !range) return []
  const lv = levels(k, q.e.room.height), bottom = row === 1 ? lv.y1 : lv.y2, windows = g.cutsOn(p.openings, g.allEdges(p), q.e).filter((c) => c.y1 > bottom + 0.02 && c.y0 < bottom + (row === 1 ? 9 : lv.h2))
  const segs: { u0: number; u1: number; t: UpperKind }[] = [], push = (u0: number, u1: number, t: UpperKind) => { if (u1 - u0 > 1e-6) segs.push({ u0, u1, t }) }
  const box: UpperKind = row === 1 ? 'door' : 'lift', head = arm === 'main' ? !!r.left : arm === 'right', tail = arm === 'main' ? !!r.right : arm === 'left'
  push(range.from, q.u0, head ? box : 'gap')
  let u = q.u0
  for (const m of q.mods) {
    const last = segs[segs.length - 1], v = u + m.w
    if (MODS[m.t].tall) push(u, v, row === 1 ? 'gap' : m.t === 'freefridge' ? 'gap' : box)
    else if (m.t === 'gap') push(u, v, 'gap')
    else if (m.t === 'hob' && k.hood) push(u, v, row === 1 ? 'hood' : 'gap')
    else if (m.t === 'filler' && last?.t === box && Math.abs(last.u1 - u) < 1e-6) last.u1 = v
    else push(u, v, box)
    u = v
  }
  if (tail) push(u, range.to, box)
  const out: KitchenUpper[] = [], add = (t: UpperKind, w: number) => { const last = out[out.length - 1]; if (w < 1e-6) return; if (t === 'gap' && last?.t === 'gap') last.w += w; else out.push({ t, w }) }
  for (const s of segs) {
    let a = s.u0, b = s.u1
    // okno skraca albo wyklucza szafkę wiszącą, a okap przed oknem nie wisi wcale
    for (const w of windows) { if (w.u1 <= a + 1e-6 || w.u0 >= b - 1e-6) continue; if (s.t === 'hood') b = a; else if (w.u0 - a >= b - w.u1) b = w.u0; else a = w.u1 }
    if (s.t === 'gap' || b - a <= 0.19) add('gap', s.u1 - s.u0)
    else { add('gap', a - s.u0); add(s.t, b - a); add('gap', s.u1 - b) }
  }
  while (out.length && out[out.length - 1].t === 'gap') out.pop()
  return out
}

/** Obowiązujący układ rzędu: ręczny albo automatyczny. */
export function upperRow(p: Project, k: Kitchen, arm: KitchenArm, row: 1 | 2): KitchenUpper[] {
  if (row === 2 && !k.second) return []
  const own = (row === 1 ? k.up : k.up2)?.[arm]
  if (own) return own
  const list = autoRow(p, k, arm, row)
  return row === 1 && !k.upper ? list.map((m) => (m.t === 'hood' ? m : { t: 'gap', w: m.w })) : list
}

export function kitchenItems(p: Project, k: Kitchen, group: string): Item[] {
  const r = runs(p, k)
  if (!r) return []
  const out: Item[] = [], colors = { front: k.front, body: k.body, top: k.top, handle: k.metal }, edges = g.allEdges(p)
  const place = (ref: string, e: g.Edge, u: number, w: number, d: number, h: number, y = 0, x: Partial<Item> = {}, off = d / 2 + 0.003) => {
    const inward = { x: -e.n.x, z: -e.n.z }, q = g.add(g.add(e.a, e.dir, u), inward, off)
    out.push({ id: uid(), ref, x: q.x, z: q.z, y, rot: g.rotFacing(inward), w, d, h, group, ...x })
  }
  const style = { handle: k.handle, ...(k.style === 'shaker' ? { style: 'shaker' } : {}) }
  const upColors = { front: k.frontUp ?? k.front, body: k.frontUp ?? k.body, handle: k.metal }
  type Span = { u0: number; u1: number; cuts: { x: number; k: string; w: number }[] }

  const hang = (arm: KitchenArm, row: 1 | 2) => {
    const q = r[arm]!, { e } = q, lv = levels(k, e.room.height), talls = tallSpans(q), y = row === 1 ? lv.y1 : lv.y2, h = row === 1 ? lv.h1 : lv.h2
    if (row === 2 && !lv.second) return
    let u = upperRange(p, k, arm)!.from
    for (const m of upperRow(p, k, arm, row)) {
      const c = u + m.w / 2, over = row === 2 && talls.some((t) => t.u0 < u + 0.011 && t.u1 > u + m.w - 0.011)
      u += m.w
      if (m.t === 'gap') continue
      if (m.t === 'hood') { place('std-hood', e, c, m.w, 0.48, Math.min(0.9, e.room.height - HOOD_Y - 0.02), HOOD_Y); continue }
      const cab = (layout: string, y0: number, h0: number, x: Record<string, unknown> = {}) => { if (h0 > 0.1) place('std-k-wall', e, c, m.w, over ? DEPTH : UPPER_D, h0, y0, { colors: upColors, p: { layout, ...style, ...x } }) }
      if (m.t === 'hoodflat') { const y0 = Math.max(y, HOOD_Y); place('std-hood-f', e, c, m.w, UPPER_D, 0.12, y0); cab('u', y0 + 0.12, y + h - y0 - 0.12); continue }
      const wide = m.w > 0.62, hinge = !wide && m.hinge ? { hinge: m.hinge } : {}
      if (m.t === 'door') cab(wide ? 'D' : 'l', y, h, hinge)
      else if (m.t === 'glass') cab(wide ? 'G' : 'g', y, h, wide ? {} : { gl: true, ...hinge })
      else if (m.t === 'lift') cab('u', y, h)
      else if (m.t === 'open') cab(h > 0.45 ? 'o,o' : 'o', y, h)
      else if (m.t === 'micro') cab(h > 0.55 ? `u*${(h - 0.38).toFixed(3)},m*0.38` : 'm', y, h)
    }
  }

  const run = (arm: KitchenArm, topFrom: number | null, topTo: number | null) => {
    const q = r[arm]!, { e, mods } = q, spans: Span[] = [], lv = levels(k, e.room.height)
    let u = q.u0, open: Span | null = topFrom === null ? null : { u0: topFrom, u1: u, cuts: [] }
    if (open) spans.push(open)
    for (const m of mods) {
      const M = MODS[m.t], c = u + m.w / 2, hinge = m.hinge && oneDoor(m) ? { hinge: m.hinge } : {}
      if (m.t === 'gap') open = null
      else if (m.t === 'freefridge') { place(M.ref, e, c, m.w - 0.01, 0.66, Math.min(1.86, e.room.height - 0.02), 0, { p: { hinge: m.hinge ?? 'l' } }); open = null }
      else if (M.tall) { place(M.ref, e, c, m.w, DEPTH, lv.tall, 0, { colors, p: { ...M.p, ...style, ...hinge } }); open = null }
      else {
        if (!open) spans.push((open = { u0: u, u1: u, cuts: [] }))
        if (m.t === 'washer') place(M.ref, e, c, 0.6, 0.57, 0.85)
        else place(M.ref, e, c, m.w, DEPTH, BASE_H, 0, { colors, ...(M.name ? { name: M.name } : {}), p: { ...M.p, ...(m.t === 'door' && m.w > 0.62 ? { layout: 'D' } : {}), ...style, ...hinge, run: true } })
        if (m.t === 'sink' || m.t === 'hob') open.cuts.push({ x: c, k: m.t, w: m.w })
        if (m.t === 'sink') place('std-k-tap', e, c, 0.06, 0.24, 0.36, BASE_H, { colors: { metal: k.metal } }, 0.15)
        open.u1 = u + m.w
      }
      u += m.w
    }
    if (topTo !== null) { if (open) open.u1 = topTo; else spans.push({ u0: u, u1: topTo, cuts: [] }) }
    for (const s of spans) if (s.u1 - s.u0 > 0.01) { const c = (s.u0 + s.u1) / 2; place('std-k-top', e, c, s.u1 - s.u0, DEPTH, TOP_T, BASE_H - TOP_T, { colors: { top: k.top }, ...(s.cuts.length ? { p: { cuts: s.cuts.map((q) => ({ ...q, x: q.x - c })) } } : {}) }) }
    if (k.splash) for (const s of spans) { // panel nad blatem omija okna i drzwi, a pod okapem sięga wyżej
      const cuts = g.cutsOn(p.openings, edges, e), hoods: [number, number][] = []
      let v = upperRange(p, k, arm)!.from
      for (const m of upperRow(p, k, arm, 1)) { if (m.t === 'hood' || m.t === 'hoodflat') hoods.push([v, v + m.w]); v += m.w }
      // na ramieniu panel dochodzi do narożnika, bo blat zaczyna się dopiero za blatem ściany głównej
      const a = arm === 'right' && topFrom !== null ? 0.012 : s.u0, b = arm === 'left' && topTo !== null && s.u1 === topTo ? e.len - 0.012 : s.u1
      const us = [...new Set([a, b, ...cuts.flatMap((c) => [c.u0, c.u1]), ...hoods.flat()])].filter((x) => x >= a - 1e-6 && x <= b + 1e-6).sort((x, y) => x - y)
      for (let i = 1; i < us.length; i++) {
        const mid = (us[i - 1] + us[i]) / 2, w = us[i] - us[i - 1], low = cuts.filter((c) => c.u0 < mid && c.u1 > mid && c.y1 > BASE_H).reduce((t, c) => Math.min(t, c.y0), Infinity)
        const h = Math.min(low, hoods.some(([x, y]) => x < mid && y > mid) ? HOOD_Y : lv.y1) - BASE_H
        if (w > 0.02 && h > 0.04) place('std-k-splash', e, mid, w, 0.008, h, BASE_H, { colors: { top: k.splash }, p: { u: mid } })
      }
    }
    hang(arm, 1)
    hang(arm, 2)
  }
  const { main, left, right } = r, L = main.e.len
  run('main', left ? 0 : null, right ? L : null)
  // blat ramienia zaczyna się za blatem ściany głównej
  if (left) run('left', null, left.e.len - DEPTH - 0.003)
  if (right) run('right', DEPTH + 0.003, null)
  const corner = (e: g.Edge) => place('std-k-corner', e, CORNER / 2 + 0.003, CORNER, CORNER, BASE_H, 0, { colors, p: { ...style, run: true } })
  if (left) corner(main.e)
  if (right) corner(right.e)
  return out
}

export function kitchenWarnings(p: Project, k: Kitchen): string[] {
  const r = runs(p, k), out: string[] = []
  if (!r) return ['Wybierz ścianę.']
  const edges = g.allEdges(p)
  for (const [q, name] of [[r.main, 'głównej ścianie'], [r.left, 'lewej ścianie'], [r.right, 'prawej ścianie']] as const) {
    if (!q) continue
    const over = sumW(q.mods) - q.room
    if (over > 0.004) { out.push(`Na ${name} brakuje ${Math.ceil(over * 100)} cm.`); continue }
    let u = q.u0, door = false, win = false
    for (const m of q.mods) { if (m.t !== 'gap') for (const c of g.cutsOn(p.openings, edges, q.e)) if (c.u0 < u + m.w - 0.01 && c.u1 > u + 0.01) { if (c.y0 < 0.1) door = true; else if (c.y0 < BASE_H - 0.06 || (MODS[m.t].tall && c.y0 < 2)) win = true } u += m.w }
    if (door) out.push(`Szafki na ${name} zastawiają drzwi lub przejście.`)
    if (win) out.push(`Szafki na ${name} zasłaniają okno.`)
  }
  for (const [arm, name] of [['main', 'głównej ścianie'], ['left', 'lewej ścianie'], ['right', 'prawej ścianie']] as const) {
    const q = r[arm], range = upperRange(p, k, arm)
    if (!q || !range) continue
    const lv = levels(k, q.e.room.height), cuts = g.cutsOn(p.openings, edges, q.e), talls = tallSpans(q), hoods: { u0: number; u1: number }[] = []
    for (const row of [1, 2] as const) {
      const list = upperRow(p, k, arm, row), over = range.from + sumW(list) - range.to, y = row === 1 ? lv.y1 : lv.y2, h = row === 1 ? lv.h1 : lv.h2, what = row === 1 ? 'Szafki wiszące' : 'Szafki drugiego rzędu'
      if (row === 2 && !lv.second) break
      if (over > 0.004) out.push(`${what} na ${name} wystają o ${Math.ceil(over * 100)} cm.`)
      let u = range.from, win = false, tall = false, pipe = false
      for (const m of list) {
        const a = u + 0.01, b = u + m.w - 0.01
        if (m.t === 'hood' && row === 1) hoods.push({ u0: u, u1: u + m.w })
        if (m.t !== 'gap') {
          if (cuts.some((c) => c.u0 < b && c.u1 > a && c.y0 < y + h - 0.01 && c.y1 > y + 0.01)) win = true
          if (row === 1 && talls.some((t) => t.u0 < b && t.u1 > a)) tall = true
          if (row === 2 && hoods.some((t) => t.u0 < b && t.u1 > a)) pipe = true
        }
        u += m.w
      }
      if (win) out.push(`${what} na ${name} zasłaniają okno lub drzwi.`)
      if (tall) out.push(`${what} na ${name} wchodzą w szafkę wysoką lub lodówkę.`)
      if (pipe) out.push(`${what} na ${name} nachodzą na komin okapu. Wybierz „Okap w szafce” albo zostaw tam przerwę.`)
    }
  }
  if (k.second && !levels(k, r.main.e.room.height).second) out.push('Drugi rząd nie zmieści się pod sufitem. Obniż szafki wiszące albo zmniejsz ich wysokość.')
  return out
}

/** Zmiana szerokości szafki wiszącej kosztem przerwy po prawej, żeby pozostałe szafki nie zmieniły miejsca. */
export function resizeUpper(list: KitchenUpper[], i: number, w: number): KitchenUpper[] {
  const next = list[i + 1], diff = w - list[i].w
  return list.map((m, j) => (j === i ? { ...m, w } : j === i + 1 && next?.t === 'gap' ? { ...m, w: m.w - diff } : m)).filter((m) => m.t !== 'gap' || m.w > 0.005)
}
/** Usunięta szafka zostawia przerwę; usunięta przerwa zsuwa szafki. */
export function dropUpper(list: KitchenUpper[], i: number): KitchenUpper[] {
  if (list[i].t === 'gap') return list.filter((_, j) => j !== i)
  const out: KitchenUpper[] = []
  list.forEach((m, j) => { const q: KitchenUpper = j === i ? { t: 'gap', w: m.w } : m, last = out[out.length - 1]; if (q.t === 'gap' && last?.t === 'gap') out[out.length - 1] = { ...last, w: last.w + q.w }; else out.push(q) })
  if (out[out.length - 1]?.t === 'gap') out.pop()
  return out
}

/** Rozciąga lub zwęża zwykłe szafki tak, żeby ciąg miał zadaną długość; reszta trafia w blendę. */
export function stretch(mods: KitchenMod[], len: number): KitchenMod[] {
  const out = mods.filter((m) => m.t !== 'filler').map((m) => ({ ...m })), flex = out.filter((m) => m.t === 'draw' || m.t === 'door')
  for (let n = 0; n < 6; n++) {
    const diff = len - sumW(out), open = flex.filter((m) => (diff > 0 ? m.w < 1.2 : m.w > MODS[m.t].min))
    if (Math.abs(diff) < 1e-6 || !open.length) break
    for (const m of open) m.w = Math.max(MODS[m.t].min, Math.min(1.2, m.w + diff / open.length))
  }
  const rest = len - sumW(out)
  return rest > 0.02 ? [...out, { t: rest > 0.3 ? 'draw' : 'filler', w: rest }] : out
}
